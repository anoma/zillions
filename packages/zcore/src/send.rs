//! Planning a send with upstream's policy: `zcash_client_backend` picks the
//! notes, change and fee; this module only feeds it our wallet ([`Wallet`])
//! and reports the plan.

use serde::{Deserialize, Serialize};
use std::num::NonZeroU32;
use wasm_bindgen::prelude::*;
use zcash_address::ZcashAddress;
use zcash_client_backend::data_api::wallet::input_selection::{
    GreedyInputSelector, InputSelector, InputSelectorError, NoteSelection, ShieldingSelector,
    SpendPolicy, TransparentSpendPolicy,
};
use zcash_client_backend::data_api::wallet::{ConfirmationsPolicy, TargetHeight};
use zcash_client_backend::fees::zip317::SingleOutputChangeStrategy;
use zcash_client_backend::fees::{DustOutputPolicy, StandardFeeRule, TransparentChangePolicy};
use zcash_client_backend::proposal::{Proposal, ProposalError};
use zcash_client_backend::zip321::{Payment, TransactionRequest};
use zcash_keys::address::Address;
use zcash_keys::encoding::AddressCodec;
use zcash_primitives::transaction::fees::zip317::MARGINAL_FEE;
use zcash_protocol::consensus::{BlockHeight, Network, NetworkUpgrade, Parameters};
use zcash_protocol::memo::{Memo, MemoBytes};
use zcash_protocol::value::Zatoshis;

use rand_core::Rng;
use zcash_protocol::zip318::{AnchorGrid, PoolMigrationConstants, ANCHOR_AGE_CAP};
use zcash_protocol::{PoolType, ShieldedPool};

use crate::parse_network;
use crate::wallet::{Wallet, WalletData, ACCOUNT};

/// What the user asked to send.
#[derive(Deserialize)]
pub(crate) struct SendRequest {
    to: String,
    amount: u64,
    memo: Option<String>,
    /// A binary memo, hex (a payment link's), instead of a text one.
    memo_hex: Option<String>,
    /// `"shielded"` or `"transparent"`: which balance pays. Within the
    /// shielded one, Zakura picks the pools. `"orchard"` is the migration's.
    from: String,
    /// Pay a unified address's transparent receiver instead of the shielded
    /// one upstream would pick: for an account (a Trezor's) whose keys can
    /// only name transparent payments.
    #[serde(default)]
    transparent_receiver: bool,
    /// More payees, each paid `amount` too, with its own binary memo: a
    /// round of payment links (payment-links.md, several links at once).
    #[serde(default)]
    also: Vec<Payee>,
}

#[derive(Deserialize)]
pub(crate) struct Payee {
    to: String,
    memo_hex: Option<String>,
}

type WalletProposal = Proposal<StandardFeeRule, u32>;

fn spend_policy(from: &str) -> Result<SpendPolicy, String> {
    match from {
        "shielded" => Ok(SpendPolicy::shielded_pools([
            ShieldedPool::Sapling,
            ShieldedPool::Orchard,
            ShieldedPool::Ironwood,
        ])),
        "transparent" => Ok(SpendPolicy::shielded_pools([])
            .with_transparent(TransparentSpendPolicy::any_account_addr())),
        // Moving Orchard funds to Ironwood (product.md 2.9): upstream's pool
        // preference would otherwise spend Ironwood notes first.
        "orchard" => Ok(SpendPolicy::shielded_pools([ShieldedPool::Orchard])),
        _ => Err(format!("unknown source {from}")),
    }
}

fn request(
    network: &Network,
    send: &SendRequest,
    amount: Zatoshis,
) -> Result<TransactionRequest, String> {
    let to = ZcashAddress::try_from_encoded(&send.to)
        .map_err(|e| format!("not a Zcash address: {e}"))?;
    // An account that can only pay transparent (a Trezor's) pays a unified
    // address's transparent receiver: upstream would pick its shielded ones
    // (Orchard first), which such an account's keys can't sign. One without
    // a transparent receiver keeps failing, as it must.
    let to = if send.transparent_receiver {
        match Address::decode(network, &send.to) {
            Some(Address::Unified(ua)) => ua
                .transparent()
                .map(|receiver| receiver.encode(network))
                .and_then(|t| ZcashAddress::try_from_encoded(&t).ok()),
            _ => None,
        }
        .unwrap_or(to)
    } else {
        to
    };
    let text = send
        .memo
        .as_deref()
        .filter(|m| !m.is_empty())
        .map(|m| {
            m.parse::<Memo>()
                .map(|memo| MemoBytes::from(&memo))
                .map_err(|e| format!("{e:?}"))
        })
        .transpose()?;
    let memo = match (text, binary_memo(send.memo_hex.as_deref())?) {
        (Some(_), Some(_)) => return Err("a send carries one memo".into()),
        (text, binary) => text.or(binary),
    };
    let pay = |to, memo| {
        Payment::new(to, Some(amount), memo, None, None, vec![]).map_err(|e| format!("{e}"))
    };
    let mut payments = vec![pay(to, memo)?];
    for payee in &send.also {
        let to = ZcashAddress::try_from_encoded(&payee.to)
            .map_err(|e| format!("not a Zcash address: {e}"))?;
        payments.push(pay(to, binary_memo(payee.memo_hex.as_deref())?)?);
    }
    TransactionRequest::new(payments).map_err(|e| format!("{e}"))
}

fn binary_memo(hex: Option<&str>) -> Result<Option<MemoBytes>, String> {
    hex.map(|m| {
        let bytes = hex::decode(m).map_err(|e| format!("memo isn't hex: {e}"))?;
        MemoBytes::from_bytes(&bytes).map_err(|e| format!("{e:?}"))
    })
    .transpose()
}

/// The confirmations policy anchoring a transaction at `target` to
/// `boundary`, as upstream's `ConfirmationsPolicy::bucketed` builds one.
fn at_boundary(
    policy: ConfirmationsPolicy,
    target: TargetHeight,
    boundary: BlockHeight,
) -> Option<ConfirmationsPolicy> {
    let trusted =
        NonZeroU32::new(u32::from(BlockHeight::from(target)).checked_sub(u32::from(boundary))?)?;
    ConfirmationsPolicy::new(
        trusted,
        trusted.max(policy.untrusted()),
        policy.allow_zero_conf_shielding(),
    )
    .ok()
}

/// An anchor age, in bucket boundaries: ZIP 318's geometric draw with
/// parameter 1/2, at least 1, redrawn above `cap`.
fn draw_age(rng: &mut impl Rng, cap: u32) -> u32 {
    loop {
        let age = 1 + rng.next_u32().trailing_ones();
        if age <= cap {
            return age;
        }
    }
}

/// ZIP 318's anchor for a crossing, [`draw_age`] boundaries below `newest`. A
/// boundary at or below `activation`, or one `crossing_at` finds no note mined
/// by, truncates the draw below it and redraws.
fn draw_crossing(
    rng: &mut impl Rng,
    grid: AnchorGrid,
    newest: BlockHeight,
    activation: BlockHeight,
    mut crossing_at: impl FnMut(BlockHeight) -> Result<Option<WalletProposal>, String>,
) -> Result<Option<WalletProposal>, String> {
    let mut cap = ANCHOR_AGE_CAP;
    while cap > 0 {
        let age = draw_age(rng, cap);
        let boundary = (0..age)
            .try_fold(newest, |b, _| grid.boundary_before(b))
            .filter(|b| *b > activation);
        if let Some(proposal) = boundary.map(&mut crossing_at).transpose()?.flatten() {
            return Ok(Some(proposal));
        }
        cap = age - 1;
    }
    Ok(None)
}

/// Zakura's `propose_transfer` over our wallet, as it needs a full `WalletWrite`.
/// A migration transfer (`from: "orchard"`) of a ZIP 318 denomination is first
/// tried as a canonical crossing: one Orchard note, bucketed anchor.
///
/// TODO: call Zakura's `propose_transfer` instead once it takes only an
/// `InputSource` (our `Wallet`).
fn propose(
    wallet: &Wallet,
    send: &SendRequest,
    amount: Zatoshis,
) -> Result<WalletProposal, String> {
    let params = wallet.network;
    let request = request(&params, send, amount)?;
    let spend_policy = spend_policy(&send.from)?;
    let policy = ConfirmationsPolicy::MIN;
    let target_height = TargetHeight::from(wallet.tip + 1);
    let anchor_height = policy.anchor_height(target_height);
    let zip318 = crate::migration::zip318(&params);
    let selector = GreedyInputSelector::<Wallet>::new();
    // A fully transparent send keeps its change transparent, on an internal
    // address: shielding it would need a proof and an anchor, cost more, and
    // move funds the user chose to send transparently (product.md 1).
    let change = SingleOutputChangeStrategy::<StandardFeeRule, Wallet>::new(
        StandardFeeRule::Zip317,
        None,
        ShieldedPool::Ironwood,
        DustOutputPolicy::default(),
    )
    .with_transparent_change_policy(TransparentChangePolicy::TransparentChangeAllowed);

    // The canonical-crossing attempt (zcash_client_backend 0.25.0's
    // `canonical_crossing_candidate`).
    let nu6_3 = params.activation_height(NetworkUpgrade::Nu6_3);
    let candidate = params.is_nu_active(NetworkUpgrade::Nu6_3, target_height.into())
        && send.from == "orchard"
        && request.payments().len() == 1
        && request.payments().values().all(|p| {
            p.amount()
                .is_some_and(|v| zip318.is_canonical_denomination(v))
        });
    let canonical_fee =
        zcash_client_backend::fees::canonical_crossing_fee(&params, target_height.into()).ok();
    let orchard_only = SpendPolicy::shielded_pools([ShieldedPool::Orchard])
        .with_locked_input_policy(spend_policy.locked_input_policy().clone())
        .with_note_selection(NoteSelection::PreferConsolidation);
    // A crossing anchored at `boundary`, if one note mined by then funds it.
    let crossing_at = |boundary: BlockHeight| -> Result<Option<WalletProposal>, String> {
        let Some(bucketed) = at_boundary(policy, target_height, boundary) else {
            return Ok(None);
        };
        match selector.propose_transaction(
            &params,
            wallet,
            target_height,
            boundary,
            bucketed,
            ACCOUNT,
            request.clone(),
            &change,
            &orchard_only,
            None,
        ) {
            Ok(proposal) => Ok((proposal.steps().len() == 1
                && canonical_fee.is_some_and(|fee| {
                    proposal.steps().first().is_canonical_crossing(&zip318, fee)
                }))
            .then_some(proposal)),
            Err(InputSelectorError::InsufficientFunds { .. }) => Ok(None),
            Err(e) => Err(e.to_string()),
        }
    };
    let canonical = match nu6_3 {
        Some(activation) if candidate && spend_policy.permits_shielded(ShieldedPool::Orchard) => {
            let grid = zip318.anchor_grid();
            let newest = grid.boundary_at_or_below(policy.anchor_height(target_height));
            draw_crossing(&mut crate::rng(), grid, newest, activation, crossing_at)?
        }
        _ => None,
    };

    let proposal = match canonical {
        Some(proposal) => proposal,
        None => selector
            .propose_transaction(
                &params,
                wallet,
                target_height,
                anchor_height,
                policy,
                ACCOUNT,
                request,
                &change,
                &spend_policy,
                None,
            )
            .map_err(|e| {
                let sapling_nu8 = params.is_nu_active(NetworkUpgrade::Nu8, target_height.into())
                    && pays_sapling(&params, send);
                match e {
                    // A policy that rules out Sapling (a transparent send) can't pay it at all.
                    InputSelectorError::Proposal(ProposalError::SaplingOutputWithExternalInput)
                        if sapling_nu8 =>
                    {
                        SAPLING_NOT_FROM_TRANSPARENT.to_string()
                    }
                    // Upstream narrows a Sapling payment to Sapling funds and
                    // reports the shortfall as if the wallet held nothing else.
                    InputSelectorError::InsufficientFunds { .. } if sapling_nu8 => {
                        SAPLING_FUNDS_ONLY.to_string()
                    }
                    e => e.to_string(),
                }
            })?,
    };
    check_block_limits(&params, target_height.into(), &proposal)?;
    check_proof_size(&proposal)?;
    Ok(proposal)
}

/// Spends and outputs per shielded pool of one step: (sapling, orchard, ironwood) actions.
fn actions<N>(step: &zcash_client_backend::proposal::Step<N>) -> (usize, usize, usize) {
    let spends = |pool| step.input_count_in_pool(pool);
    let outputs = |pool| {
        step.change_count_in_pool(pool)
            + step
                .payment_pools()
                .values()
                .filter(|p| **p == pool)
                .count()
    };
    (
        spends(PoolType::SAPLING) + outputs(PoolType::SAPLING),
        // Since NU6.3 an Orchard action can't hold a spend and an output.
        spends(PoolType::ORCHARD) + outputs(PoolType::ORCHARD),
        spends(PoolType::IRONWOOD).max(outputs(PoolType::IRONWOOD)),
    )
}

/// Refuses a plan no block could hold from NU7 (ZIP 218's action limits, which
/// `check_transaction_size` doesn't know): 330 shielded actions, Sapling spends
/// and outputs in all, at most 300 of them Sapling's.
fn check_block_limits(
    network: &Network,
    target: BlockHeight,
    proposal: &WalletProposal,
) -> Result<(), String> {
    if !network.is_nu_active(NetworkUpgrade::Nu7, target) {
        return Ok(());
    }
    for step in proposal.steps() {
        let (sapling, orchard, ironwood) = actions(step);
        if sapling > 300 || orchard + ironwood + sapling > 330 {
            return Err("this spends too many notes for one transaction".into());
        }
    }
    Ok(())
}

/// Most actions one Halo2 bundle may have. Its proof takes about 16 MiB an
/// action and the Keychain's threaded prover has 1 GiB, past which it hangs
/// instead of failing (payment-links.md, why 40).
const MAX_HALO2_ACTIONS: usize = 45;

/// Refuses a plan whose Orchard or Ironwood proof the browser can't make.
fn check_proof_size(proposal: &WalletProposal) -> Result<(), String> {
    for step in proposal.steps() {
        let (_, orchard, ironwood) = actions(step);
        if orchard.max(ironwood) > MAX_HALO2_ACTIONS {
            return Err(format!(
                "this needs more than {MAX_HALO2_ACTIONS} notes and payments in one transaction"
            ));
        }
    }
    Ok(())
}

/// Least a shielding may move: below it the fee eats too much of the value.
/// The previous app's rule, and the mobile Zcash SDKs' default.
const SHIELDING_THRESHOLD: Zatoshis = Zatoshis::const_from_u64(100_000);

/// Upstream's shielding: every transparent coin into the account's own
/// Ironwood, as change on its internal address.
fn propose_shield(
    wallet: &Wallet,
) -> Result<Proposal<StandardFeeRule, std::convert::Infallible>, String> {
    let params = wallet.network;
    let policy = ConfirmationsPolicy::MIN;
    let target_height = TargetHeight::from(wallet.tip + 1);
    let mut from: Vec<_> = wallet
        .utxos
        .iter()
        .map(|(o, _, _)| *o.recipient_address())
        .collect();
    from.sort_unstable();
    from.dedup();
    let change = SingleOutputChangeStrategy::<StandardFeeRule, Wallet>::new(
        StandardFeeRule::Zip317,
        None,
        ShieldedPool::Ironwood,
        DustOutputPolicy::default(),
    );
    let proposal = GreedyInputSelector::<Wallet>::new()
        .propose_shielding(
            &params,
            wallet,
            &change,
            SHIELDING_THRESHOLD,
            &from,
            ACCOUNT,
            target_height,
            policy.anchor_height(target_height),
            policy,
            zcash_client_backend::data_api::CoinbaseFilter::default(),
        )
        .map_err(|e| e.to_string())?;
    Ok(proposal)
}

/// What the app shows when NU8's rule leaves a Sapling recipient unpayable.
pub(crate) const SAPLING_FUNDS_ONLY: &str = "Since the NU8 upgrade, a Sapling address can only be paid from Sapling funds, and there aren't enough. Ask for a unified address instead.";
pub(crate) const SAPLING_NOT_FROM_TRANSPARENT: &str = "Since the NU8 upgrade, a Sapling address can't be paid from transparent funds. Ask for a unified address instead.";

/// Whether upstream pays `send` into Sapling: a Sapling address, or a unified
/// one with no Orchard-format receiver to prefer.
fn pays_sapling(network: &Network, send: &SendRequest) -> bool {
    match Address::decode(network, &send.to) {
        Some(Address::Sapling(_)) => true,
        Some(Address::Unified(ua)) => {
            !send.transparent_receiver && ua.has_sapling() && !ua.has_orchard()
        }
        _ => false,
    }
}

/// The largest amount upstream will plan: its own fees decide, so this only
/// searches. ponytail: ~40 plans per call. TODO: switch to upstream's
/// `propose_send_max_transfer` once it takes only an `InputSource` (0.25's
/// needs `WalletWrite`; the `propose_send_max` it wraps is crate-private).
fn max_amount(wallet: &Wallet, send: &SendRequest) -> Result<u64, String> {
    let plans = |amount: u64| -> Result<Option<WalletProposal>, String> {
        let amount = Zatoshis::from_u64(amount).map_err(|_| "amount out of range")?;
        Ok(propose(wallet, send, amount).ok())
    };
    let (mut low, mut high) = (0u64, wallet.total(&send.from) + 1);
    while low + 1 < high {
        let mid = low + (high - low) / 2;
        if plans(mid)?.is_some() {
            low = mid;
        } else {
            high = mid;
        }
    }
    // The search assumes that whatever is below a plannable amount plans too.
    // Spending everything with nothing left over breaks that: no change output
    // means fewer actions and a lower fee, so that amount can sit above ones
    // that fail. Try it for each fee `low`'s plan could come down to, largest
    // amount first.
    let Some(plan) = plans(low)? else {
        return Ok(low);
    };
    let summary = summarize(&plan);
    let inputs: u64 = summary
        .steps
        .iter()
        .flat_map(|s| &s.inputs)
        .map(|f| f.value)
        .sum();
    let marginal = u64::from(MARGINAL_FEE);
    for fee in (2..=summary.fee / marginal).map(|k| k * marginal) {
        match inputs.checked_sub(fee) {
            Some(amount) if amount > low => {
                if plans(amount)?.is_some() {
                    return Ok(amount);
                }
            }
            _ => break,
        }
    }
    Ok(low)
}

fn pool_name(pool: PoolType) -> &'static str {
    match pool {
        PoolType::Transparent => "transparent",
        PoolType::Shielded(ShieldedPool::Sapling) => "sapling",
        PoolType::Shielded(ShieldedPool::Orchard) => "orchard",
        PoolType::Shielded(ShieldedPool::Ironwood) => "ironwood",
    }
}

#[derive(Serialize)]
struct Flow {
    pool: &'static str,
    value: u64,
}

/// A note a plan spends: its witness needs its pool's tree at `position`.
#[derive(Serialize)]
struct Spent {
    pool: &'static str,
    position: u64,
}

/// One transaction of a plan: what it spends, pays, keeps as change, and costs.
#[derive(Serialize)]
struct StepSummary {
    inputs: Vec<Flow>,
    notes: Vec<Spent>,
    payments: Vec<Flow>,
    change: Vec<Flow>,
    fee: u64,
}

#[derive(Serialize)]
pub(crate) struct PlanSummary {
    steps: Vec<StepSummary>,
    fee: u64,
    /// The bucket boundary a ZIP 318 crossing anchors to, whose trees the
    /// build needs from lightwalletd.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub(crate) bucket: Option<u32>,
    /// The plan itself, for [`proposal_pczt`] to build exactly.
    #[serde(with = "serde_bytes")]
    proposal: Vec<u8>,
}

pub(crate) fn summarize<N>(proposal: &Proposal<StandardFeeRule, N>) -> PlanSummary {
    let steps: Vec<_> = proposal
        .steps()
        .iter()
        .map(|step| {
            let mut inputs: Vec<_> = step
                .transparent_inputs()
                .iter()
                .map(|o| Flow {
                    pool: "transparent",
                    value: o.value().into(),
                })
                .collect();
            let mut notes = Vec::new();
            if let Some(shielded) = step.shielded_inputs() {
                for n in shielded.notes() {
                    let pool = pool_name(PoolType::Shielded(n.note().pool()));
                    inputs.push(Flow {
                        pool,
                        value: n.note().value().into(),
                    });
                    notes.push(Spent {
                        pool,
                        position: n.note_commitment_tree_position().into(),
                    });
                }
            }
            let request = step.transaction_request();
            let payments = step
                .payment_pools()
                .iter()
                .map(|(i, pool)| Flow {
                    pool: pool_name(*pool),
                    value: request
                        .payments()
                        .get(i)
                        .and_then(|p| p.amount())
                        .map_or(0, u64::from),
                })
                .collect();
            let change = step
                .balance()
                .proposed_change()
                .iter()
                .map(|c| Flow {
                    pool: pool_name(c.output_pool()),
                    value: c.value().into(),
                })
                .collect();
            StepSummary {
                inputs,
                notes,
                payments,
                change,
                fee: step.balance().fee_required().into(),
            }
        })
        .collect();
    PlanSummary {
        fee: steps.iter().map(|s| s.fee).sum(),
        steps,
        bucket: None,
        proposal: crate::build::encode_proposal(proposal),
    }
}

fn inputs(network: &str, wallet: JsValue, send: JsValue) -> Result<(Wallet, SendRequest), String> {
    let network = parse_network(network)?;
    let data: WalletData = serde_wasm_bindgen::from_value(wallet).map_err(|e| e.to_string())?;
    let send: SendRequest = serde_wasm_bindgen::from_value(send).map_err(|e| e.to_string())?;
    Ok((Wallet::new(network, &data)?, send))
}

/// Plans a send: `wallet` is `{ tip, notes, utxos }` (unspent only), `send`
/// is `{ to, amount, memo?, memo_hex?, from, also? }`. Returns `{ steps: [{ inputs, payments,
/// change, fee }], fee, bucket? }`, values in zatoshis.
#[wasm_bindgen]
pub fn plan_send(network: &str, wallet: JsValue, send: JsValue) -> Result<JsValue, JsError> {
    let (wallet, send) = inputs(network, wallet, send).map_err(|e| JsError::new(&e))?;
    let amount =
        Zatoshis::from_u64(send.amount).map_err(|_| JsError::new("amount out of range"))?;
    let proposal = propose(&wallet, &send, amount).map_err(|e| JsError::new(&e))?;
    let mut summary = summarize(&proposal);
    let target = BlockHeight::from(proposal.min_target_height());
    summary.bucket =
        crate::build::bucket(proposal.steps().first(), &wallet.network, target).map(u32::from);
    serde_wasm_bindgen::to_value(&summary).map_err(|e| JsError::new(&e.to_string()))
}

/// Plans shielding every transparent coin: the same summary as [`plan_send`],
/// with the shielded value as change.
#[wasm_bindgen]
pub fn plan_shield(network: &str, wallet: JsValue) -> Result<JsValue, JsError> {
    let wallet = shield_wallet(network, wallet).map_err(|e| JsError::new(&e))?;
    let proposal = propose_shield(&wallet).map_err(|e| JsError::new(&e))?;
    serde_wasm_bindgen::to_value(&summarize(&proposal)).map_err(|e| JsError::new(&e.to_string()))
}

/// The unsigned PCZT of the plan `proposal`, as [`plan_send`], [`plan_shield`]
/// or `plan_preparation` return it, for the seed account (`seed_fingerprint`,
/// `hd_index`) behind `ufvk`. Its notes and coins must be in `wallet`. `trees`
/// maps each pool it touches to `{ tip, chunks: { [chunk]: body }, bucket? }`:
/// ziziphus's raw tip snapshot, the frozen chunks holding its notes, and for a
/// crossing lightwalletd's tree at its anchor. Transparent change goes to
/// internal address `change_index`, which the caller keeps unused.
///
/// Nothing in the plan is trusted: upstream's decoding refuses one that
/// doesn't balance, and the builder one whose fee isn't ZIP 317's for the
/// transaction it makes. Change always goes to the account's own addresses.
#[wasm_bindgen]
#[allow(clippy::too_many_arguments)]
pub fn proposal_pczt(
    network: &str,
    ufvk: &str,
    seed_fingerprint: &str,
    hd_index: u32,
    wallet: JsValue,
    proposal: &[u8],
    trees: JsValue,
    change_index: Option<u32>,
) -> Result<Vec<u8>, JsError> {
    let wallet = shield_wallet(network, wallet).map_err(|e| JsError::new(&e))?;
    let trees: crate::build::Trees =
        serde_wasm_bindgen::from_value(trees).map_err(|e| JsError::new(&e.to_string()))?;
    let ufvk = zcash_keys::keys::UnifiedFullViewingKey::decode(&wallet.network, ufvk)
        .map_err(|e| JsError::new(&e.to_string()))?;
    let fingerprint = crate::hex_n::<32>(seed_fingerprint).map_err(|e| JsError::new(&e))?;
    let proposal =
        crate::build::decode_proposal(&wallet, proposal).map_err(|e| JsError::new(&e))?;
    crate::build::pczt(
        &wallet,
        &ufvk,
        fingerprint,
        hd_index,
        &proposal,
        &trees,
        change_index,
    )
    .map_err(|e| JsError::new(&e))?
    .serialize()
    .map_err(|e| JsError::new(&format!("{e:?}")))
}

fn shield_wallet(network: &str, wallet: JsValue) -> Result<Wallet, String> {
    let network = parse_network(network)?;
    let data: WalletData = serde_wasm_bindgen::from_value(wallet).map_err(|e| e.to_string())?;
    Wallet::new(network, &data)
}

/// What `from` (`"shielded"` or `"transparent"`) can spend before fees, in
/// zatoshis: `{ now, later }`, `later` once every note is confirmed. Dust,
/// which [`plan_send`] never picks, counts in neither.
#[wasm_bindgen]
pub fn spendable(network: &str, wallet: JsValue, from: &str) -> Result<JsValue, JsError> {
    let wallet = shield_wallet(network, wallet).map_err(|e| JsError::new(&e))?;
    let (now, later) = wallet.spendable(from);
    serde_wasm_bindgen::to_value(&Spendable { now, later })
        .map_err(|e| JsError::new(&e.to_string()))
}

#[derive(Serialize)]
struct Spendable {
    now: u64,
    later: u64,
}

/// The most `send` (its `amount` ignored) can pay after fees, in zatoshis.
#[wasm_bindgen]
pub fn max_send(network: &str, wallet: JsValue, send: JsValue) -> Result<u64, JsError> {
    let (wallet, send) = inputs(network, wallet, send).map_err(|e| JsError::new(&e))?;
    max_amount(&wallet, &send).map_err(|e| JsError::new(&e))
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::wallet::{NoteData, UtxoData};
    use orchard::note::{RandomSeed, Rho};
    use zcash_keys::keys::UnifiedSpendingKey;
    use zcash_protocol::consensus::Network;
    use zip32::{AccountId, Scope};

    pub(crate) const SEED: [u8; 32] = [7u8; 32];
    pub(crate) const TIP: u32 = 3_450_000;

    pub(crate) fn plan_shield(
        wallet: &Wallet,
    ) -> Proposal<StandardFeeRule, std::convert::Infallible> {
        propose_shield(wallet).unwrap()
    }

    /// Plans `amount` from the shielded balance to `to`.
    pub(crate) fn plan(wallet: &Wallet, to: &str, amount: u64) -> WalletProposal {
        plan_from(wallet, to, amount, "shielded")
    }

    /// Plans `amount` from the balance `from` names to `to`.
    pub(crate) fn plan_from(wallet: &Wallet, to: &str, amount: u64, from: &str) -> WalletProposal {
        propose(
            wallet,
            &send_from(to, amount, from),
            Zatoshis::from_u64(amount).unwrap(),
        )
        .unwrap()
    }

    /// An Ironwood note of `value` to our own address, mined at `height`.
    pub(crate) fn ironwood_note(value: u64, height: u32, position: u64) -> NoteData {
        orchard_family_note("ironwood", Scope::External, value, height, position)
    }

    /// An Orchard (`"orchard"`, V2) or Ironwood (V3) note of `value` to our
    /// own address on `scope`, mined at `height`.
    pub(crate) fn orchard_family_note(
        pool: &str,
        scope: Scope,
        value: u64,
        height: u32,
        position: u64,
    ) -> NoteData {
        let usk =
            UnifiedSpendingKey::from_seed(&Network::MainNetwork, &SEED, AccountId::ZERO).unwrap();
        let fvk = usk.to_unified_full_viewing_key().orchard().unwrap().clone();
        let rho =
            Rho::from_bytes(&[(position as u8).wrapping_add(1); 32].map(|b| b & 0x3f)).unwrap();
        let rseed = RandomSeed::from_bytes([position as u8; 32], &rho).unwrap();
        let version = if pool == "orchard" {
            orchard::NoteVersion::V2
        } else {
            orchard::NoteVersion::V3
        };
        let note = orchard::Note::from_parts(
            fvk.address_at(0u32, scope),
            orchard::value::NoteValue::from_raw(value),
            rho,
            rseed,
            version,
        )
        .unwrap();
        let mut data =
            NoteData::for_tests(pool, crate::notes::encode_orchard(&note), position, height);
        if scope == Scope::Internal {
            data.set_internal();
        }
        data
    }

    fn wallet(notes: Vec<NoteData>) -> Wallet {
        Wallet::new(
            Network::MainNetwork,
            &WalletData {
                tip: TIP,
                notes,
                utxos: Vec::<UtxoData>::new(),
            },
        )
        .unwrap()
    }

    fn send(to: &str, amount: u64) -> SendRequest {
        send_from(to, amount, "shielded")
    }

    fn send_from(to: &str, amount: u64, from: &str) -> SendRequest {
        SendRequest {
            to: to.into(),
            amount,
            memo: None,
            memo_hex: None,
            from: from.into(),
            transparent_receiver: false,
            also: vec![],
        }
    }

    #[test]
    fn plans_a_shielded_payment_with_upstream_fees() {
        let wallet = wallet(vec![ironwood_note(200_000, TIP - 100, 1)]);
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let plan = summarize(
            &propose(
                &wallet,
                &send(&to, 50_000),
                Zatoshis::from_u64(50_000).unwrap(),
            )
            .unwrap(),
        );
        assert_eq!(plan.steps.len(), 1);
        let step = &plan.steps[0];
        assert_eq!((step.inputs.len(), step.inputs[0].pool), (1, "ironwood"));
        assert_eq!(step.payments[0].pool, "transparent");
        // Whatever upstream charged, value is conserved and change goes to Ironwood.
        assert_eq!(step.change[0].pool, "ironwood");
        assert_eq!(50_000 + step.change[0].value + step.fee, 200_000);
    }

    #[test]
    fn from_nu8_pays_a_sapling_address_from_sapling_funds_only() {
        let network = Network::MainNetwork;
        let before = wallet(vec![ironwood_note(200_000, TIP - 100, 1)]);
        let mut after = wallet(vec![ironwood_note(200_000, TIP - 100, 1)]);
        after.tip = network.activation_height(NetworkUpgrade::Nu8).unwrap();
        let usk = UnifiedSpendingKey::from_seed(&network, &SEED, AccountId::ZERO).unwrap();
        let (_, sapling) = usk
            .to_unified_full_viewing_key()
            .sapling()
            .unwrap()
            .default_address();
        let to = Address::Sapling(Box::new(sapling)).encode(&network);
        assert!(propose(
            &before,
            &send(&to, 50_000),
            Zatoshis::from_u64(50_000).unwrap()
        )
        .is_ok());
        let err = propose(
            &after,
            &send(&to, 50_000),
            Zatoshis::from_u64(50_000).unwrap(),
        )
        .expect_err("refused");
        assert_eq!(err, SAPLING_FUNDS_ONLY);
    }

    #[test]
    fn from_nu8_a_transparent_send_cant_pay_a_sapling_address() {
        let network = Network::MainNetwork;
        let ours = crate::transparent_tx::derive(&network, &wallet_ufvk(), "external", 0, 1)
            .unwrap()
            .remove(0);
        let utxo = crate::wallet::UtxoData::for_tests(&ours, 200_000, 1, TIP - 50);
        let mut wallet = Wallet::new(
            network,
            &WalletData {
                tip: TIP,
                notes: vec![],
                utxos: vec![utxo],
            },
        )
        .unwrap();
        wallet.tip = network.activation_height(NetworkUpgrade::Nu8).unwrap();
        let usk = UnifiedSpendingKey::from_seed(&network, &SEED, AccountId::ZERO).unwrap();
        let (_, sapling) = usk
            .to_unified_full_viewing_key()
            .sapling()
            .unwrap()
            .default_address();
        let to = Address::Sapling(Box::new(sapling)).encode(&network);
        let err = propose(
            &wallet,
            &send_from(&to, 50_000, "transparent"),
            Zatoshis::from_u64(50_000).unwrap(),
        )
        .expect_err("refused");
        assert_eq!(err, SAPLING_NOT_FROM_TRANSPARENT);
    }

    #[test]
    fn refuses_what_it_cannot_fund_and_unconfirmed_notes() {
        let wallet_ = wallet(vec![ironwood_note(200_000, TIP + 1, 1)]);
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        // Mined past the tip read: no confirmation yet.
        assert!(propose(
            &wallet_,
            &send(&to, 50_000),
            Zatoshis::from_u64(50_000).unwrap()
        )
        .is_err());
        let wallet_ = wallet(vec![ironwood_note(200_000, TIP - 100, 1)]);
        assert!(propose(
            &wallet_,
            &send(&to, 300_000),
            Zatoshis::from_u64(300_000).unwrap()
        )
        .is_err());
    }

    #[test]
    fn max_send_leaves_only_the_fee() {
        let wallet = wallet(vec![
            ironwood_note(200_000, TIP - 100, 1),
            ironwood_note(100_000, TIP - 90, 2),
        ]);
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let max = max_amount(&wallet, &send(&to, 0)).unwrap();
        let plan = summarize(
            &propose(&wallet, &send(&to, max), Zatoshis::from_u64(max).unwrap()).unwrap(),
        );
        assert!(plan.steps[0].change.iter().all(|c| c.value == 0));
        assert_eq!(max + plan.fee, 300_000);
        assert!(propose(
            &wallet,
            &send(&to, max + 1),
            Zatoshis::from_u64(max + 1).unwrap()
        )
        .is_err());
    }

    #[test]
    fn max_send_spends_everything_when_that_needs_no_change() {
        let ufvk = wallet_ufvk();
        let derive = |index| {
            crate::transparent_tx::derive(&Network::MainNetwork, &ufvk, "external", index, 1)
                .unwrap()
                .remove(0)
        };
        let data = WalletData {
            tip: TIP,
            notes: vec![],
            utxos: vec![UtxoData::for_tests(&derive(0), 200_000, 0, TIP - 50)],
        };
        let wallet = Wallet::new(Network::MainNetwork, &data).unwrap();
        let request = SendRequest {
            to: derive(5),
            amount: 0,
            memo: None,
            memo_hex: None,
            from: "transparent".into(),
            transparent_receiver: false,
            also: vec![],
        };
        // 190,000 + the 10,000 fee is the whole coin: no change, no shielded
        // part. Amounts just below it leave change too small to carry.
        let max = max_amount(&wallet, &request).unwrap();
        assert_eq!(max, 190_000);
        let plan =
            summarize(&propose(&wallet, &request, Zatoshis::from_u64(max).unwrap()).unwrap());
        assert!(plan.steps[0].change.is_empty());
    }

    #[test]
    fn migrating_moves_every_orchard_note_into_ironwood_and_nothing_else() {
        // Upstream would spend the Ironwood note first; the Orchard source
        // leaves it alone.
        let wallet = wallet(vec![
            ironwood_note(200_000, TIP - 100, 1),
            orchard_family_note("orchard", Scope::External, 100_000, TIP - 90, 2),
            orchard_family_note("orchard", Scope::Internal, 50_000, TIP - 80, 3),
        ]);
        let request = SendRequest {
            to: crate::keys::fresh(&Network::MainNetwork, &wallet_ufvk()).unwrap(),
            amount: 0,
            memo: None,
            memo_hex: None,
            from: "orchard".into(),
            transparent_receiver: false,
            also: vec![],
        };
        let max = max_amount(&wallet, &request).unwrap();
        let plan =
            summarize(&propose(&wallet, &request, Zatoshis::from_u64(max).unwrap()).unwrap());
        let step = &plan.steps[0];
        assert!(step.inputs.iter().all(|i| i.pool == "orchard"));
        assert_eq!(step.inputs.len(), 2);
        assert_eq!(step.payments[0].pool, "ironwood");
        assert!(step.change.iter().all(|c| c.value == 0));
        assert_eq!(max + plan.fee, 150_000);
    }

    #[test]
    fn a_payment_link_is_funded_in_ironwood_with_its_binary_memo() {
        let key = crate::link::tests::key();
        let link = crate::link::tests::address(&key);
        let memo = format!("ff{}", hex::encode(b"PAYLINK"));
        // Even when only Orchard money pays for it.
        let wallet = wallet(vec![orchard_family_note(
            "orchard",
            Scope::External,
            200_000,
            TIP - 100,
            1,
        )]);
        let mut request = send(&link, 60_000);
        request.memo_hex = Some(memo.clone());
        let proposal = propose(&wallet, &request, Zatoshis::from_u64(60_000).unwrap()).unwrap();
        let step = &summarize(&proposal).steps[0];
        assert_eq!(step.payments[0].pool, "ironwood");
        let payment = proposal.steps().first().transaction_request().payments()[&0].clone();
        assert_eq!(
            &payment.memo().unwrap().as_slice()[..8],
            &hex::decode(&memo).unwrap()[..]
        );

        request.memo = Some("hi".into());
        assert!(propose(&wallet, &request, Zatoshis::from_u64(60_000).unwrap()).is_err());
    }

    /// `n` payment links of `amount` each, as one send.
    fn links(n: usize, amount: u64) -> SendRequest {
        let memo = Some(format!("ff{}", hex::encode(b"PAYLINK")));
        let mut payees = (0..n).map(|_| Payee {
            to: crate::link::tests::address(&crate::link::tests::key()),
            memo_hex: memo.clone(),
        });
        let first = payees.next().unwrap();
        let mut request = send(&first.to, amount);
        request.memo_hex = first.memo_hex;
        request.also = payees.collect();
        request
    }

    #[test]
    fn forty_payment_links_are_one_transaction() {
        let wallet = wallet(vec![ironwood_note(10_000_000, TIP - 100, 1)]);
        let proposal = propose(
            &wallet,
            &links(40, 60_000),
            Zatoshis::from_u64(60_000).unwrap(),
        )
        .unwrap();
        let plan = summarize(&proposal);
        assert_eq!(plan.steps.len(), 1);
        let step = &plan.steps[0];
        assert_eq!(step.payments.len(), 40);
        assert!(step
            .payments
            .iter()
            .all(|p| p.pool == "ironwood" && p.value == 60_000));
        // 40 links and the change: 41 Ironwood actions.
        assert_eq!(plan.fee, 41 * 5_000);
        let request = proposal.steps().first().transaction_request();
        assert!(request.payments().values().all(|p| p
            .memo()
            .unwrap()
            .as_slice()
            .starts_with(b"\xffPAYLINK")));
    }

    #[test]
    fn a_proof_the_browser_cannot_make_is_refused() {
        let wallet = wallet(vec![ironwood_note(10_000_000, TIP - 100, 1)]);
        let amount = Zatoshis::from_u64(60_000).unwrap();
        assert!(propose(&wallet, &links(44, 60_000), amount).is_ok());
        assert_eq!(
            propose(&wallet, &links(45, 60_000), amount)
                .err()
                .as_deref(),
            Some("this needs more than 45 notes and payments in one transaction")
        );
    }

    #[test]
    fn a_plan_no_block_can_hold_is_refused_from_nu7() {
        let activation = u32::from(
            Network::MainNetwork
                .activation_height(NetworkUpgrade::Nu7)
                .unwrap(),
        );
        let at = |tip: u32| {
            let notes = (0..400)
                .map(|i| ironwood_note(100_000, TIP - 100, i))
                .collect();
            let wallet = Wallet::new(
                Network::MainNetwork,
                &WalletData {
                    tip,
                    notes,
                    utxos: vec![],
                },
            )
            .unwrap();
            let to = crate::keys::fresh(&wallet.network, &wallet_ufvk()).unwrap();
            let amount = Zatoshis::from_u64(33_000_000).unwrap();
            propose(&wallet, &send(&to, 33_000_000), amount)
        };
        // Before NU7 only the browser's proof limit refuses it.
        assert_eq!(
            at(activation - 2).err().as_deref(),
            Some("this needs more than 45 notes and payments in one transaction")
        );
        assert_eq!(
            at(activation - 1).err().as_deref(),
            Some(
                "Input selection attempted to generate an invalid proposal: Oversized shielded transaction: NU7 Orchard or Ironwood actions exceed the per-pool limit; reduce the payment or split the inputs"
            )
        );
    }

    #[test]
    fn a_memo_to_a_transparent_address_is_refused() {
        let wallet = wallet(vec![ironwood_note(200_000, TIP - 100, 1)]);
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let mut request = send(&to, 50_000);
        request.memo = Some("hi".into());
        assert!(propose(&wallet, &request, Zatoshis::from_u64(50_000).unwrap()).is_err());
    }

    #[test]
    fn plans_a_payment_from_the_transparent_balance() {
        let ufvk = wallet_ufvk();
        let ours = crate::transparent_tx::derive(&Network::MainNetwork, &ufvk, "external", 0, 1)
            .unwrap()
            .remove(0);
        let utxo = |value, index| UtxoData::for_tests(&ours, value, index, TIP - 50);
        let data = WalletData {
            tip: TIP,
            notes: vec![],
            utxos: vec![utxo(30_000, 0), utxo(200_000, 1)],
        };
        let wallet = Wallet::new(Network::MainNetwork, &data).unwrap();
        let to = crate::transparent_tx::derive(&Network::MainNetwork, &ufvk, "external", 5, 1)
            .unwrap()
            .remove(0);
        let request = SendRequest {
            to,
            amount: 50_000,
            memo: None,
            memo_hex: None,
            from: "transparent".into(),
            transparent_receiver: false,
            also: vec![],
        };
        let plan =
            summarize(&propose(&wallet, &request, Zatoshis::from_u64(50_000).unwrap()).unwrap());
        let step = &plan.steps[0];
        // The largest coin alone covers it.
        assert_eq!(
            step.inputs
                .iter()
                .map(|f| (f.pool, f.value))
                .collect::<Vec<_>>(),
            [("transparent", 200_000)]
        );
        let change: u64 = step.change.iter().map(|c| c.value).sum();
        assert_eq!(50_000 + change + step.fee, 200_000);
        // All transparent: the change stays transparent, and with no shielded
        // part the fee is ZIP 317's floor.
        assert_eq!(
            step.change.iter().map(|c| c.pool).collect::<Vec<_>>(),
            ["transparent"]
        );
        assert_eq!(step.fee, 10_000);
    }

    /// A unified address of the test account with an Orchard and a
    /// transparent receiver.
    fn unified_with_transparent() -> String {
        use zcash_keys::keys::{ReceiverRequirement, UnifiedAddressRequest};
        use zip32::DiversifierIndex;
        let ufvk =
            zcash_keys::keys::UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk())
                .unwrap();
        let request = UnifiedAddressRequest::unsafe_custom(
            ReceiverRequirement::Require,
            ReceiverRequirement::Omit,
            ReceiverRequirement::Require,
        );
        let (address, _) = ufvk
            .find_address(DiversifierIndex::from([0u8; 11]), request)
            .unwrap();
        address.encode(&Network::MainNetwork)
    }

    #[test]
    fn a_transparent_only_account_pays_a_unified_address_transparent_receiver() {
        let ufvk = wallet_ufvk();
        let ours = crate::transparent_tx::derive(&Network::MainNetwork, &ufvk, "external", 0, 1)
            .unwrap()
            .remove(0);
        let data = WalletData {
            tip: TIP,
            notes: vec![],
            utxos: vec![UtxoData::for_tests(&ours, 200_000, 0, TIP - 50)],
        };
        let wallet = Wallet::new(Network::MainNetwork, &data).unwrap();
        let mut request = send(&unified_with_transparent(), 50_000);
        request.from = "transparent".into();
        request.transparent_receiver = true;
        let plan =
            summarize(&propose(&wallet, &request, Zatoshis::from_u64(50_000).unwrap()).unwrap());
        // The transparent receiver, not the shielded one upstream prefers.
        assert_eq!(plan.steps[0].payments[0].pool, "transparent");
    }

    #[test]
    fn without_the_flag_a_unified_address_still_pays_its_shielded_receiver() {
        let wallet = wallet(vec![ironwood_note(200_000, TIP - 100, 1)]);
        let request = send(&unified_with_transparent(), 50_000);
        let plan =
            summarize(&propose(&wallet, &request, Zatoshis::from_u64(50_000).unwrap()).unwrap());
        // Upstream's Orchard-first choice stands, transparent receiver or not.
        assert_eq!(plan.steps[0].payments[0].pool, "ironwood");
        assert!(plan.steps[0].inputs.iter().all(|i| i.pool != "transparent"));
    }

    /// Plans moving every Orchard note to one of our own addresses: a migration.
    pub(crate) fn plan_migration(wallet: &Wallet) -> WalletProposal {
        let request = SendRequest {
            to: crate::keys::fresh(&wallet.network, &wallet_ufvk()).unwrap(),
            amount: 0,
            memo: None,
            memo_hex: None,
            from: "orchard".into(),
            transparent_receiver: false,
            also: vec![],
        };
        let max = max_amount(wallet, &request).unwrap();
        propose(wallet, &request, Zatoshis::from_u64(max).unwrap()).unwrap()
    }

    #[test]
    fn only_a_migration_transfer_takes_the_crossing_shape() {
        let amount = 5_000_000;
        let fee = u64::from(
            zcash_client_backend::fees::canonical_crossing_fee(
                &Network::MainNetwork,
                BlockHeight::from(TIP + 1),
            )
            .unwrap(),
        );
        // The second note covers an ordinary send's higher fee.
        let wallet = wallet(vec![
            orchard_family_note("orchard", Scope::External, amount + fee, TIP - 400, 3),
            orchard_family_note("orchard", Scope::External, 100_000, TIP - 400, 4),
        ]);
        let bucketed = |from: &str| {
            let request = SendRequest {
                to: crate::keys::fresh(&wallet.network, &wallet_ufvk()).unwrap(),
                amount,
                memo: None,
                memo_hex: None,
                from: from.into(),
                transparent_receiver: false,
                also: vec![],
            };
            let plan = propose(&wallet, &request, Zatoshis::from_u64(amount).unwrap()).unwrap();
            let target = BlockHeight::from(plan.min_target_height());
            crate::build::bucket(plan.steps().first(), &Network::MainNetwork, target).is_some()
        };

        assert!(bucketed("orchard"));
        assert!(!bucketed("shielded"));
    }

    /// Plans `amount` from Orchard to our own address.
    pub(crate) fn plan_to_self(wallet: &Wallet, amount: u64) -> WalletProposal {
        let request = SendRequest {
            to: crate::keys::fresh(&wallet.network, &wallet_ufvk()).unwrap(),
            amount,
            memo: None,
            memo_hex: None,
            from: "orchard".into(),
            transparent_receiver: false,
            also: vec![],
        };
        propose(wallet, &request, Zatoshis::from_u64(amount).unwrap()).unwrap()
    }

    /// Plans `amount` from the transparent balance to `to`.
    pub(crate) fn plan_from_transparent(wallet: &Wallet, to: &str, amount: u64) -> WalletProposal {
        let request = SendRequest {
            to: to.into(),
            amount,
            memo: None,
            memo_hex: None,
            from: "transparent".into(),
            transparent_receiver: false,
            also: vec![],
        };
        propose(wallet, &request, Zatoshis::from_u64(amount).unwrap()).unwrap()
    }

    #[test]
    fn draws_anchor_ages_as_zip_318_says() {
        let draws: Vec<u32> = (0..20_000)
            .map(|_| draw_age(&mut crate::rng(), 4))
            .collect();
        assert!(draws.iter().all(|a| (1..=4).contains(a)));
        // Geometric(1/2) truncated at 4: 8/15 of draws are age 1.
        let ones = draws.iter().filter(|a| **a == 1).count() as f64 / 20_000.0;
        assert!((ones - 8.0 / 15.0).abs() < 0.02, "{ones}");
        assert!(draws.contains(&4));
    }

    #[test]
    fn redraws_below_a_boundary_the_note_missed() {
        // Only the newest two candidates hold the note: any older draw
        // fails, and the redraw stays below it, so it always lands.
        let newest = BlockHeight::from(144 * 1_000);
        let mined = u32::from(newest) - 2 * 144;
        let mut tried = vec![];
        for _ in 0..200 {
            let grid = crate::migration::zip318(&Network::MainNetwork).anchor_grid();
            let found = draw_crossing(&mut crate::rng(), grid, newest, BlockHeight::from(0), |b| {
                tried.push(u32::from(newest) - u32::from(b));
                Ok((u32::from(b) >= mined).then(|| plan_migration(&wallet_one(1_000_000))))
            })
            .unwrap();
            assert!(found.is_some());
        }
        assert!(tried
            .iter()
            .all(|d| d % 144 == 0 && (144..=576).contains(d)));
        // Never one past activation.
        let grid = crate::migration::zip318(&Network::MainNetwork).anchor_grid();
        let none =
            draw_crossing(&mut crate::rng(), grid, newest, newest, |_| unreachable!()).unwrap();
        assert!(none.is_none());
    }

    fn wallet_one(value: u64) -> Wallet {
        Wallet::new(
            Network::MainNetwork,
            &WalletData {
                tip: TIP,
                notes: vec![orchard_family_note(
                    "orchard",
                    Scope::External,
                    value,
                    TIP - 400,
                    1,
                )],
                utxos: vec![],
            },
        )
        .unwrap()
    }

    pub(crate) fn wallet_ufvk() -> String {
        UnifiedSpendingKey::from_seed(&Network::MainNetwork, &SEED, AccountId::ZERO)
            .unwrap()
            .to_unified_full_viewing_key()
            .encode(&Network::MainNetwork)
            .unwrap()
    }
}
