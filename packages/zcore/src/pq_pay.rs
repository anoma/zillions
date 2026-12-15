//! Payments to post-quantum transparent addresses (NU8): upstream's
//! `pq_transparent::payment::propose`, which builds a v7 transaction as a
//! v3 PCZT. It spends Ironwood notes or P2PKH coins, never both.
//!
//! The app quotes without keys: the same inputs, rebuilt under a stand-in key
//! in a tree of their own, cost what the real ones do, since upstream's fee
//! depends on sizes and values only. The keychain then builds with the
//! account's keys and ziziphus's paths, signs and proves.

use orchard::note::{RandomSeed, Rho};
use orchard::tree::{MerkleHashOrchard, MerklePath};
use serde::{Deserialize, Serialize};
use transparent::address::TransparentAddress;
use transparent::bundle::TxOut;
use transparent::keys::{IncomingViewingKey, NonHardenedChildIndex, TransparentKeyScope};
use wasm_bindgen::prelude::*;
use zcash_address::unified::PqScheme;
use zcash_client_backend::data_api::wallet::TargetHeight;
use zcash_client_backend::pq_transparent::payment::{
    propose, Change, Destination, PaymentAmount, PaymentError, QuotedPayment, SelectedCoin,
    MAX_IRONWOOD_PAYMENT_NOTES,
};
use zcash_keys::address::{Address, UnifiedAddress};
use zcash_keys::keys::{UnifiedFullViewingKey, UnifiedSpendingKey};
use zcash_primitives::transaction::fees::zip317::FeeRule;
use zcash_protocol::consensus::{BlockHeight, Network, Parameters};
use zcash_protocol::value::Zatoshis;
use zeroize::Zeroizing;
use zip32::{AccountId, Scope};

use crate::build::{ironwood_paths, Trees};
use crate::parse_network;
use crate::wallet::{Wallet, WalletData};

/// A payment to a post-quantum address, as the app asks for it.
#[derive(Deserialize)]
pub(crate) struct PqSend {
    to: String,
    /// Ignored with `max`.
    amount: u64,
    #[serde(default)]
    max: bool,
    /// `"shielded"` (Ironwood notes) or `"transparent"` (P2PKH coins).
    from: String,
}

/// What a payment spends and costs, values in zatoshis.
#[derive(Serialize, Debug, PartialEq)]
pub(crate) struct PqQuote {
    amount: u64,
    fee: u64,
    change: u64,
    /// The Ironwood notes it spends, by tree position.
    notes: Vec<u64>,
    /// The coins it spends, as `txid:index` in explorer byte order.
    coins: Vec<String>,
}

/// The inputs a payment may draw on, in the order it takes them.
enum Inputs<'a> {
    Notes(Vec<zcash_client_backend::wallet::ReceivedNote<u32, orchard::Note>>),
    Coins(
        Vec<&'a (
            zcash_client_backend::wallet::WalletTransparentOutput<u32>,
            TransparentKeyScope,
            u32,
        )>,
    ),
}

impl Inputs<'_> {
    fn of<'a>(wallet: &'a Wallet, from: &str) -> Result<Inputs<'a>, String> {
        let target = TargetHeight::from(wallet.tip + 1);
        match from {
            "shielded" => Ok(Inputs::Notes(wallet.spendable_ironwood(target))),
            "transparent" => Ok(Inputs::Coins(wallet.spendable_coins(target))),
            _ => Err(format!("unknown source {from}")),
        }
    }

    fn len(&self) -> usize {
        match self {
            Inputs::Notes(n) => n.len(),
            Inputs::Coins(c) => c.len(),
        }
    }
}

/// The keys a payment is built with: the account's, or the stand-in's.
struct Keys<'a> {
    network: Network,
    fvk: orchard::keys::FullViewingKey,
    /// The public key of each coin, in [`Inputs::Coins`] order.
    coin_key: Box<dyn Fn(usize) -> Result<(secp256k1::PublicKey, TxOut), String> + 'a>,
    /// Each note's spendable copy and its path, every path to one root.
    notes: Box<dyn Fn(&[usize]) -> Result<Vec<(orchard::Note, MerklePath)>, String> + 'a>,
    /// Where transparent change goes, when there is one.
    legacy_change: Option<TransparentAddress>,
}

fn payment_error(e: PaymentError) -> String {
    match e {
        PaymentError::InsufficientFunds => "Insufficient balance".into(),
        PaymentError::Dust => "The amount is too small for this address".into(),
        PaymentError::TooLarge => {
            "This payment needs too many notes: send less, or consolidate first".into()
        }
        PaymentError::UnsupportedAddressExpiry => "This address has an expiry".into(),
        PaymentError::ChangeUnavailable => "Transparent change needs an unused address".into(),
        PaymentError::Inactive => "Post-quantum payments start at NU8".into(),
        e => format!("{e:?}"),
    }
}

/// Why shielded funds can't pay: only Ironwood notes can.
pub(crate) const IRONWOOD_ONLY: &str =
    "Not enough Ironwood funds: only Ironwood can pay a post-quantum address. Move funds to Ironwood first.";

/// The post-quantum receiver `to` names: the only receiver it must pay.
fn recipient(network: &Network, target: BlockHeight, to: &str) -> Result<Destination, String> {
    match Destination::from_payment_address(network, target, to).map_err(payment_error)? {
        Some(to @ Destination::PqTransparent(_)) => Ok(to),
        _ => Err("not a post-quantum address".into()),
    }
}

/// The quote for spending the first `count` inputs, or why it can't pay.
fn quote_with(
    wallet: &Wallet,
    inputs: &Inputs,
    count: usize,
    keys: &Keys,
    send: &PqSend,
) -> Result<QuotedPayment, PaymentError> {
    let network = keys.network;
    let target = wallet.tip + 1;
    let (selected, change) = match inputs {
        Inputs::Notes(_) => {
            let notes = (keys.notes)(&(0..count).collect::<Vec<_>>())
                .map_err(|_| PaymentError::InvalidInput)?;
            let selected = notes
                .into_iter()
                .map(|(note, path)| SelectedCoin::Ironwood {
                    note,
                    path,
                    fvk: keys.fvk.clone(),
                })
                .collect::<Vec<_>>();
            let change = Change::Ironwood {
                network: network.network_type(),
                address: keys.fvk.address_at(0u32, Scope::Internal),
                ovk: None,
            };
            (selected, Some(change))
        }
        Inputs::Coins(coins) => {
            let selected = coins[..count]
                .iter()
                .enumerate()
                .map(|(i, (output, _, _))| {
                    let (public_key, coin) =
                        (keys.coin_key)(i).map_err(|_| PaymentError::InvalidInput)?;
                    Ok(SelectedCoin::Legacy {
                        outpoint: output.outpoint().clone(),
                        coin,
                        public_key,
                    })
                })
                .collect::<Result<Vec<_>, PaymentError>>()?;
            let change = keys.legacy_change.map(|address| Change::Legacy {
                network: network.network_type(),
                address,
            });
            (selected, change)
        }
    };
    let amount = if send.max {
        PaymentAmount::Max
    } else {
        PaymentAmount::Exact(
            Zatoshis::from_u64(send.amount).map_err(|_| PaymentError::InvalidAmount)?,
        )
    };
    let to = recipient(&network, BlockHeight::from(target), &send.to)
        .map_err(|_| PaymentError::InvalidOutput)?;
    propose(
        &network,
        BlockHeight::from(target),
        &selected,
        &to,
        amount,
        change.as_ref(),
        #[allow(deprecated)]
        &FeeRule::standard(),
    )
}

/// The fewest inputs, taken in order, that pay `send`; all of them, up to
/// what fits, for `max`.
fn quote(
    wallet: &Wallet,
    inputs: &Inputs,
    keys: &Keys,
    send: &PqSend,
) -> Result<(usize, QuotedPayment), String> {
    recipient(&keys.network, wallet.tip + 1, &send.to)?;
    let shielded = matches!(inputs, Inputs::Notes(_));
    let payment_error = |e| match e {
        PaymentError::InsufficientFunds if shielded => IRONWOOD_ONLY.to_string(),
        e => payment_error(e),
    };
    let limit = match inputs {
        Inputs::Notes(_) => inputs.len().min(MAX_IRONWOOD_PAYMENT_NOTES),
        Inputs::Coins(_) => inputs.len(),
    };
    if limit == 0 {
        return Err(payment_error(PaymentError::InsufficientFunds));
    }
    if send.max {
        return quote_with(wallet, inputs, limit, keys, send)
            .map(|q| (limit, q))
            .map_err(payment_error);
    }
    for count in 1..=limit {
        match quote_with(wallet, inputs, count, keys, send) {
            Ok(q) => return Ok((count, q)),
            Err(PaymentError::InsufficientFunds) if count < limit => continue,
            Err(e) => return Err(payment_error(e)),
        }
    }
    unreachable!("the last count returns")
}

fn summary(inputs: &Inputs, count: usize, q: &QuotedPayment) -> PqQuote {
    let (notes, coins) = match inputs {
        Inputs::Notes(n) => (
            n[..count]
                .iter()
                .map(|n| u64::from(n.note_commitment_tree_position()))
                .collect(),
            vec![],
        ),
        Inputs::Coins(c) => (
            vec![],
            c[..count]
                .iter()
                .map(|(o, _, _)| format!("{}:{}", o.outpoint().txid(), o.outpoint().n()))
                .collect(),
        ),
    };
    PqQuote {
        amount: q.recipient_value.into_u64(),
        fee: q.fee.into_u64(),
        change: q.change_value.into_u64(),
        notes,
        coins,
    }
}

/// The stand-in account: any key prices a payment the same.
fn stand_in(network: Network, inputs: &Inputs) -> Result<Keys<'static>, String> {
    let usk = UnifiedSpendingKey::from_seed(&network, &[0u8; 32], AccountId::ZERO)
        .map_err(|e| format!("{e:?}"))?;
    let ufvk = usk.to_unified_full_viewing_key();
    let fvk = ufvk.orchard().ok_or("stand-in has no Orchard key")?.clone();
    let pubkey = ufvk
        .p2pkh()
        .ok_or("stand-in has no transparent key")?
        .derive_address_pubkey(TransparentKeyScope::EXTERNAL, NonHardenedChildIndex::ZERO)
        .map_err(|e| e.to_string())?;
    let address = TransparentAddress::from_pubkey(&pubkey);
    let values: Vec<u64> = match inputs {
        Inputs::Notes(n) => n.iter().map(|n| n.note().value().inner()).collect(),
        Inputs::Coins(c) => c.iter().map(|(o, _, _)| u64::from(o.value())).collect(),
    };
    let to = fvk.address_at(0u32, Scope::External);
    let coin_values = values.clone();
    Ok(Keys {
        network,
        fvk,
        coin_key: Box::new(move |i| {
            let value = Zatoshis::from_u64(coin_values[i]).map_err(|_| "value out of range")?;
            Ok((pubkey, TxOut::new(value, address.script().into())))
        }),
        notes: Box::new(move |which| {
            let notes = which
                .iter()
                .map(|&i| stand_in_note(to, values[i], i))
                .collect::<Result<Vec<_>, _>>()?;
            let leaves: Vec<_> = notes
                .iter()
                .map(|n| MerkleHashOrchard::from_cmx(&n.commitment().into()))
                .collect();
            Ok(notes.into_iter().zip(tree_paths(&leaves)).collect())
        }),
        legacy_change: Some(address),
    })
}

/// A note of `value` to `to`, the `i`th of a stand-in set: each differs.
fn stand_in_note(to: orchard::Address, value: u64, i: usize) -> Result<orchard::Note, String> {
    // A few seeds fail as field elements or keys; the next one does.
    for attempt in 0u8..=255 {
        let mut bytes = [0u8; 32];
        bytes[..8].copy_from_slice(&(i as u64).to_le_bytes());
        bytes[8] = attempt;
        let Some(rho) = Option::from(Rho::from_bytes(&bytes)) else {
            continue;
        };
        let Some(rseed) = Option::from(RandomSeed::from_bytes(bytes, &rho)) else {
            continue;
        };
        if let Some(note) = Option::from(orchard::Note::from_parts(
            to,
            orchard::value::NoteValue::from_raw(value),
            rho,
            rseed,
            orchard::NoteVersion::V3,
        )) {
            return Ok(note);
        }
    }
    Err("no stand-in note".into())
}

/// The path of each leaf of a tree holding just `leaves`, from position 0.
fn tree_paths(leaves: &[MerkleHashOrchard]) -> Vec<MerklePath> {
    use incrementalmerkletree::{Hashable, Level};
    let mut paths = vec![Vec::with_capacity(32); leaves.len()];
    let mut row = leaves.to_vec();
    for level in 0..32u8 {
        let empty = MerkleHashOrchard::empty_root(Level::from(level));
        for (i, path) in paths.iter_mut().enumerate() {
            path.push(row.get((i >> level) ^ 1).copied().unwrap_or(empty));
        }
        row = row
            .chunks(2)
            .map(|pair| {
                MerkleHashOrchard::combine(
                    Level::from(level),
                    &pair[0],
                    pair.get(1).unwrap_or(&empty),
                )
            })
            .collect();
    }
    paths
        .into_iter()
        .enumerate()
        .map(|(i, path)| MerklePath::from_parts(i as u32, path.try_into().expect("32 levels")))
        .collect()
}

pub(crate) fn plan(network: Network, data: &WalletData, send: &PqSend) -> Result<PqQuote, String> {
    let wallet = Wallet::new(network, data)?;
    let inputs = Inputs::of(&wallet, &send.from)?;
    let keys = stand_in(network, &inputs)?;
    let (count, q) = quote(&wallet, &inputs, &keys, send)?;
    Ok(summary(&inputs, count, &q))
}

/// What paying the post-quantum address `send.to` spends and costs:
/// `{ amount, fee, change, notes, coins }` (see [`PqQuote`]). Throws a
/// message the app can show when it can't pay.
#[wasm_bindgen]
pub fn plan_pq_payment(network: &str, wallet: JsValue, send: JsValue) -> Result<JsValue, JsError> {
    let network = parse_network(network).map_err(|e| JsError::new(&e))?;
    let data: WalletData = serde_wasm_bindgen::from_value(wallet)?;
    let send: PqSend = serde_wasm_bindgen::from_value(send)?;
    let quote = plan(network, &data, &send).map_err(|e| JsError::new(&e))?;
    serde_wasm_bindgen::to_value(&quote).map_err(|e| JsError::new(&e.to_string()))
}

/// The opening of [`Envelope`]'s encoding: never a PCZT's `PCZT`.
const MAGIC: &[u8; 4] = b"ZPQ1";

/// A v3 PCZT and what the keychain needs to sign it that v3 has no field
/// for: each legacy input's key, as `(scope, index)` in input order, and
/// the internal index transparent change pays. It never leaves the keychain.
#[derive(Serialize, Deserialize)]
struct Envelope {
    pczt: Vec<u8>,
    coins: Vec<(u32, u32)>,
    change_index: Option<u32>,
}

impl Envelope {
    fn encode(&self) -> Result<Vec<u8>, String> {
        let mut out = MAGIC.to_vec();
        out.extend(postcard::to_allocvec(self).map_err(|e| e.to_string())?);
        Ok(out)
    }

    fn decode(bytes: &[u8]) -> Result<Self, String> {
        let body = bytes
            .strip_prefix(MAGIC)
            .ok_or("not a post-quantum payment")?;
        postcard::from_bytes(body).map_err(|e| e.to_string())
    }

    fn pczt(&self, network: &Network) -> Result<pczt::v3::Pczt, String> {
        pczt::v3::Pczt::parse_on_device(&self.pczt, network.network_type())
            .map_err(|e| format!("{e:?}"))
    }
}

fn scope_of(scope: TransparentKeyScope) -> u32 {
    if scope == TransparentKeyScope::INTERNAL {
        1
    } else {
        0
    }
}

fn key_scope(scope: u32) -> Result<TransparentKeyScope, String> {
    match scope {
        0 => Ok(TransparentKeyScope::EXTERNAL),
        1 => Ok(TransparentKeyScope::INTERNAL),
        _ => Err(format!("unknown scope {scope}")),
    }
}

pub(crate) fn build(
    network: Network,
    ufvk: &UnifiedFullViewingKey,
    data: &WalletData,
    send: &PqSend,
    trees: &Trees,
    change_index: Option<u32>,
) -> Result<Vec<u8>, String> {
    let wallet = Wallet::new(network, data)?;
    let inputs = Inputs::of(&wallet, &send.from)?;
    let fvk = ufvk
        .orchard()
        .ok_or("viewing key has no Orchard part")?
        .clone();
    let account = ufvk.p2pkh().cloned();
    let legacy_change = match (&account, change_index) {
        (Some(account), Some(i)) => {
            let i = NonHardenedChildIndex::from_index(i).ok_or("address index out of range")?;
            Some(
                account
                    .derive_internal_ivk()
                    .and_then(|ivk| ivk.derive_address(i))
                    .map_err(|e| e.to_string())?,
            )
        }
        _ => None,
    };
    let (positions, coin_paths) = match &inputs {
        Inputs::Notes(n) => (
            n.iter()
                .map(|n| u64::from(n.note_commitment_tree_position()))
                .collect::<Vec<_>>(),
            vec![],
        ),
        Inputs::Coins(c) => (
            vec![],
            c.iter()
                .map(|(o, scope, index)| (o.txout().clone(), *scope, *index))
                .collect::<Vec<_>>(),
        ),
    };
    let notes: Vec<orchard::Note> = match &inputs {
        Inputs::Notes(n) => n.iter().map(|n| *n.note()).collect(),
        Inputs::Coins(_) => vec![],
    };
    let paths_for = coin_paths.clone();
    let keys = Keys {
        network,
        fvk,
        coin_key: Box::new(move |i| {
            let (coin, scope, index) = &paths_for[i];
            let index =
                NonHardenedChildIndex::from_index(*index).ok_or("address index out of range")?;
            let pubkey = account
                .as_ref()
                .ok_or("viewing key has no transparent part")?
                .derive_address_pubkey(*scope, index)
                .map_err(|e| e.to_string())?;
            Ok((pubkey, coin.clone()))
        }),
        notes: Box::new(move |which| {
            let at: Vec<u64> = which.iter().map(|&i| positions[i]).collect();
            let paths = ironwood_paths(trees, &at)?;
            Ok(which.iter().map(|&i| notes[i]).zip(paths).collect())
        }),
        legacy_change,
    };
    let (count, q) = quote(&wallet, &inputs, &keys, send)?;
    let mut pczt = q.pczt;
    pczt.finalize_io().map_err(|e| format!("{e:?}"))?;
    let coins = coin_paths[..coin_paths.len().min(count)]
        .iter()
        .map(|(_, scope, index)| (scope_of(*scope), *index))
        .collect();
    Envelope {
        pczt: pczt.serialize(),
        coins,
        change_index,
    }
    .encode()
}

/// The keychain's PCZT for paying the post-quantum address `send.to`, from
/// `ufvk`'s account: the inputs the app's quote picked, at ziziphus's paths.
#[wasm_bindgen]
pub fn pq_payment_pczt(
    network: &str,
    ufvk: &str,
    wallet: JsValue,
    send: JsValue,
    trees: JsValue,
    change_index: Option<u32>,
) -> Result<Vec<u8>, JsError> {
    let network = parse_network(network).map_err(|e| JsError::new(&e))?;
    let ufvk =
        UnifiedFullViewingKey::decode(&network, ufvk).map_err(|e| JsError::new(&e.to_string()))?;
    let data: WalletData = serde_wasm_bindgen::from_value(wallet)?;
    let send: PqSend = serde_wasm_bindgen::from_value(send)?;
    let trees: Trees = serde_wasm_bindgen::from_value(trees)?;
    build(network, &ufvk, &data, &send, &trees, change_index).map_err(|e| JsError::new(&e))
}

/// Whether `bytes` is a post-quantum payment's PCZT, which only the
/// `pq_*` functions read.
#[wasm_bindgen]
pub fn is_pq_pczt(bytes: &[u8]) -> bool {
    bytes.starts_with(MAGIC)
}

/// One value flow, in the shape of `pczt_summary`'s.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Flow {
    address: Option<String>,
    value: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    mine: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    path: Option<ChangePath>,
}

#[derive(Serialize)]
struct ChangePath {
    scope: u32,
    index: u32,
}

/// `pczt_summary`'s shape: a post-quantum payment shows among the
/// transparent outputs, at its `tu` address.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Summary {
    network: &'static str,
    transparent_inputs: Vec<Flow>,
    transparent_outputs: Vec<Flow>,
    sapling_inputs: Vec<Flow>,
    sapling_outputs: Vec<Flow>,
    orchard_inputs: Vec<Flow>,
    orchard_outputs: Vec<Flow>,
    ironwood_inputs: Vec<Flow>,
    ironwood_outputs: Vec<Flow>,
    fee: String,
}

fn summarize(
    network: &Network,
    envelope: &Envelope,
    ufvk: &UnifiedFullViewingKey,
) -> Result<Summary, String> {
    let pczt = envelope.pczt(network)?;
    let err = |e: pczt::v3::Error| format!("{e:?}");
    pczt.review_shielded().map_err(err)?;
    let encode = |a: TransparentAddress| Address::Transparent(a).encode(network);
    let change = match (ufvk.p2pkh(), envelope.change_index) {
        (Some(account), Some(i)) => {
            let i = NonHardenedChildIndex::from_index(i).ok_or("address index out of range")?;
            Some((
                account
                    .derive_internal_ivk()
                    .and_then(|ivk| ivk.derive_address(i))
                    .map_err(|e| e.to_string())?,
                i.index(),
            ))
        }
        _ => None,
    };

    let legacy = pczt.transparent();
    let transparent_inputs = legacy
        .inputs()
        .iter()
        .map(|i| Flow {
            address: TransparentAddress::from_script_from_chain(i.script_pubkey()).map(encode),
            value: i.value().into_u64().to_string(),
            mine: None,
            path: None,
        })
        .collect();
    let mut transparent_outputs: Vec<Flow> = legacy
        .outputs()
        .iter()
        .map(|o| {
            let to = TransparentAddress::from_script_pubkey(o.script_pubkey());
            let ours = change.filter(|(address, _)| Some(*address) == to);
            Flow {
                address: to.map(encode),
                value: o.value().into_u64().to_string(),
                mine: Some(ours.is_some()),
                path: ours.map(|(_, index)| ChangePath { scope: 1, index }),
            }
        })
        .collect();
    for output in pczt.pq_transparent().outputs() {
        let coin = output.txout();
        let to = UnifiedAddress::from_pq_transparent_receiver(
            PqScheme::Bonsai,
            *coin.commitment(),
            None,
            None,
        );
        transparent_outputs.push(Flow {
            address: Some(to.encode(network)),
            value: coin.value().into_u64().to_string(),
            // This wallet holds no post-quantum keys yet.
            mine: Some(false),
            path: None,
        });
    }

    let fvk = ufvk.orchard().ok_or("viewing key has no Orchard part")?;
    let outputs = pczt.ironwood_outputs().map_err(err)?;
    let paid: u64 = outputs.iter().map(|o| o.value.into_u64()).sum();
    let ironwood_outputs = outputs
        .iter()
        .map(|o| {
            let mine = fvk.scope_for_address(&o.recipient).is_some();
            Flow {
                address: (!mine).then(|| {
                    UnifiedAddress::from_receivers(Some(o.recipient), None, None, None, None)
                        .expect("an Orchard receiver")
                        .encode(network)
                }),
                value: o.value.into_u64().to_string(),
                mine: Some(mine),
                path: None,
            }
        })
        .collect();
    let net = i64::from(pczt.ironwood_value_balance().map_err(err)?);
    let spent = i128::from(paid) + i128::from(net);
    let ironwood_inputs = if spent > 0 {
        vec![Flow {
            address: None,
            value: spent.to_string(),
            mine: None,
            path: None,
        }]
    } else {
        vec![]
    };
    Ok(Summary {
        network: match network {
            Network::MainNetwork => "main",
            Network::TestNetwork => "test",
        },
        transparent_inputs,
        transparent_outputs,
        sapling_inputs: vec![],
        sapling_outputs: vec![],
        orchard_inputs: vec![],
        orchard_outputs: vec![],
        ironwood_inputs,
        ironwood_outputs,
        fee: pczt.fee().map_err(err)?.into_u64().to_string(),
    })
}

/// [`pczt_summary`](crate::roles::pczt_summary) for a post-quantum payment.
#[wasm_bindgen]
pub fn pq_pczt_summary(network: &str, pczt: &[u8], ufvk: &str) -> Result<JsValue, JsError> {
    let network = parse_network(network).map_err(|e| JsError::new(&e))?;
    let ufvk =
        UnifiedFullViewingKey::decode(&network, ufvk).map_err(|e| JsError::new(&e.to_string()))?;
    let envelope = Envelope::decode(pczt).map_err(|e| JsError::new(&e))?;
    let summary = summarize(&network, &envelope, &ufvk).map_err(|e| JsError::new(&e))?;
    serde_wasm_bindgen::to_value(&summary).map_err(|e| JsError::new(&e.to_string()))
}

pub(crate) fn sign(
    network: &Network,
    bytes: &[u8],
    seed: &[u8],
    hd_index: u32,
) -> Result<Vec<u8>, String> {
    let envelope = Envelope::decode(bytes)?;
    let account = AccountId::try_from(hd_index).map_err(|_| "account index out of range")?;
    let usk =
        UnifiedSpendingKey::from_seed(network, seed, account).map_err(|e| format!("{e:?}"))?;
    // The checks the approval's summary made, again on what is signed.
    summarize(network, &envelope, &usk.to_unified_full_viewing_key())?;
    let mut pczt = envelope.pczt(network)?;
    let err = |e: pczt::v3::Error| format!("{e:?}");
    let ask = orchard::keys::SpendAuthorizingKey::from(usk.orchard());
    let signed = pczt.sign_ironwood(&ask).map_err(err)?;
    if pczt.transparent().inputs().len() != envelope.coins.len() {
        return Err("a coin's key is missing".into());
    }
    for (i, (scope, index)) in envelope.coins.iter().enumerate() {
        let index =
            NonHardenedChildIndex::from_index(*index).ok_or("address index out of range")?;
        let sk = usk
            .transparent()
            .derive_secret_key(key_scope(*scope)?, index)
            .map_err(|e| format!("{e:?}"))?;
        pczt.sign_legacy(i, &sk).map_err(err)?;
    }
    if signed == 0 && envelope.coins.is_empty() {
        return Err("no input belongs to this account".into());
    }
    Envelope {
        pczt: pczt.serialize(),
        ..envelope
    }
    .encode()
}

/// [`sign_pczt`](crate::roles::sign_pczt) for a post-quantum payment.
#[wasm_bindgen]
pub fn pq_sign_pczt(
    network: &str,
    pczt: &[u8],
    seed: Vec<u8>,
    hd_index: u32,
) -> Result<Vec<u8>, JsError> {
    let network = parse_network(network).map_err(|e| JsError::new(&e))?;
    // The wasm copy of the seed is zero-filled when the call ends.
    sign(&network, pczt, &Zeroizing::new(seed), hd_index).map_err(|e| JsError::new(&e))
}

pub(crate) fn prove(
    network: &Network,
    bytes: &[u8],
    stage: &mut dyn FnMut(&'static str),
) -> Result<(String, Vec<u8>), String> {
    let mut pczt = Envelope::decode(bytes)?.pczt(network)?;
    let err = |e: pczt::v3::Error| format!("{e:?}");
    if pczt.spends_ironwood_notes().map_err(err)?
        || !pczt.ironwood_outputs().map_err(err)?.is_empty()
    {
        if !crate::roles::proving_key_ready() {
            stage("proving-key");
        }
        let pk = crate::roles::proving_key();
        stage("ironwood-proof");
        pczt.prove(pk).map_err(err)?;
    }
    stage("verifying");
    let tx = pczt.finalize().map_err(err)?.extract().map_err(err)?;
    if let Some(bundle) = tx.ironwood_bundle() {
        bundle
            .verify_proof(crate::roles::verifying_key())
            .map_err(|_| "the Ironwood proof doesn't verify")?;
    }
    let mut raw = Vec::new();
    tx.write(&mut raw).map_err(|e| e.to_string())?;
    Ok((tx.txid().to_string(), raw))
}

#[derive(Serialize)]
struct Extracted {
    txid: String,
    raw: Vec<u8>,
    expiry_height: u32,
}

/// [`prove_pczt`](crate::roles::prove_pczt) for a signed post-quantum
/// payment: `{ txid, raw, expiry_height }`, calling `on_stage` with
/// `proving-key`, `ironwood-proof` and `verifying` as each starts.
#[wasm_bindgen]
pub fn pq_prove_pczt(
    network: &str,
    pczt: &[u8],
    on_stage: Option<js_sys::Function>,
) -> Result<JsValue, JsError> {
    let network = parse_network(network).map_err(|e| JsError::new(&e))?;
    let expiry_height = u32::from(
        Envelope::decode(pczt)
            .and_then(|e| e.pczt(&network))
            .map_err(|e| JsError::new(&e))?
            .expiry_height(),
    );
    let mut stage = |name: &'static str| {
        if let Some(f) = &on_stage {
            let _ = f.call1(&JsValue::NULL, &JsValue::from_str(name));
        }
    };
    let (txid, raw) = prove(&network, pczt, &mut stage).map_err(|e| JsError::new(&e))?;
    serde_wasm_bindgen::to_value(&Extracted {
        txid,
        raw,
        expiry_height,
    })
    .map_err(|e| JsError::new(&e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::build::TreeData;
    use crate::send::tests::{orchard_family_note, wallet_ufvk, SEED};
    use crate::wallet::{NoteData, UtxoData};
    use orchard::note::ExtractedNoteCommitment;
    use zcash_protocol::consensus::NetworkUpgrade;

    const NETWORK: Network = Network::MainNetwork;
    const COMMITMENT: [u8; 32] = [0x2a; 32];

    fn tip() -> u32 {
        u32::from(NETWORK.activation_height(NetworkUpgrade::Nu8).unwrap()) + 200
    }

    fn pq_address() -> String {
        UnifiedAddress::from_pq_transparent_receiver(PqScheme::Bonsai, COMMITMENT, None, None)
            .encode(&NETWORK)
    }

    fn send(amount: u64, from: &str) -> PqSend {
        PqSend {
            to: pq_address(),
            amount,
            max: false,
            from: from.into(),
        }
    }

    /// Ironwood notes of `values` at positions 1, 3, 5…, and their tree as
    /// ziziphus serves it.
    fn notes_and_trees(values: &[u64]) -> (Vec<NoteData>, Trees) {
        let notes: Vec<_> = values
            .iter()
            .enumerate()
            .map(|(i, &v)| {
                orchard_family_note(
                    "ironwood",
                    Scope::External,
                    v,
                    tip() - 100,
                    2 * i as u64 + 1,
                )
            })
            .collect();
        let leaves: Vec<_> = (0..2 * values.len() as u64 + 1)
            .map(|p| {
                if p % 2 == 1 {
                    let note = crate::notes::decode_orchard(
                        &notes[(p / 2) as usize].note_hex(),
                        orchard::NoteVersion::V3,
                    )
                    .unwrap();
                    MerkleHashOrchard::from_cmx(&ExtractedNoteCommitment::from(note.commitment()))
                } else {
                    crate::witness::tests::leaf(p)
                }
            })
            .collect();
        let trees = Trees::from([(
            "ironwood".to_string(),
            TreeData::for_tests(
                postcard::to_allocvec(&crate::witness::tests::snapshot(&leaves)).unwrap(),
            ),
        )]);
        (notes, trees)
    }

    fn data(notes: Vec<NoteData>, utxos: Vec<UtxoData>) -> WalletData {
        WalletData {
            tip: tip(),
            notes,
            utxos,
        }
    }

    /// The transaction `bytes` (a signed post-quantum PCZT) proves to.
    fn proved(bytes: &[u8]) -> crate::transparent_tx::TransparentTx {
        let (_, raw) = prove(&NETWORK, bytes, &mut |_| {}).unwrap();
        crate::transparent_tx::parse(&NETWORK, tip() + 1, &raw).unwrap()
    }

    #[test]
    fn pays_a_post_quantum_address_from_ironwood_notes() {
        let (notes, trees) = notes_and_trees(&[30_000, 200_000]);
        let wallet = data(notes, vec![]);
        let quote = plan(NETWORK, &wallet, &send(50_000, "shielded")).unwrap();
        // The first note alone can't pay: the quote takes both, oldest first.
        assert_eq!(quote.notes, [1, 3]);
        assert_eq!(quote.amount, 50_000);
        assert_eq!(quote.amount + quote.fee + quote.change, 230_000);

        let ufvk = UnifiedFullViewingKey::decode(&NETWORK, &wallet_ufvk()).unwrap();
        let unsigned = build(
            NETWORK,
            &ufvk,
            &wallet,
            &send(50_000, "shielded"),
            &trees,
            None,
        )
        .unwrap();
        assert!(is_pq_pczt(&unsigned));
        // The real keys and paths cost what the stand-ins did.
        let summary = summarize(&NETWORK, &Envelope::decode(&unsigned).unwrap(), &ufvk).unwrap();
        assert_eq!(summary.fee, quote.fee.to_string());
        let paid: Vec<_> = summary
            .transparent_outputs
            .iter()
            .map(|f| (f.address.clone(), f.value.clone(), f.mine))
            .collect();
        assert_eq!(paid, [(Some(pq_address()), "50000".into(), Some(false))]);
        assert!(summary
            .ironwood_outputs
            .iter()
            .all(|f| f.mine == Some(true)));

        let signed = sign(&NETWORK, &unsigned, &SEED, 0).unwrap();
        let mut stages = vec![];
        prove(&NETWORK, &signed, &mut |s| stages.push(s)).unwrap();
        assert!(stages.contains(&"ironwood-proof"));
        let tx = proved(&signed);
        assert_eq!(tx.outputs.len(), 1);
        assert_eq!((tx.outputs[0].index, tx.outputs[0].value), (0, 50_000));
        assert_eq!(tx.nullifiers.len(), 2);
    }

    #[test]
    fn pays_a_post_quantum_address_from_transparent_coins() {
        let ufvk = UnifiedFullViewingKey::decode(&NETWORK, &wallet_ufvk()).unwrap();
        let ours = ufvk
            .p2pkh()
            .unwrap()
            .derive_external_ivk()
            .unwrap()
            .derive_address(NonHardenedChildIndex::ZERO)
            .unwrap();
        let address = Address::Transparent(ours).encode(&NETWORK);
        let wallet = data(
            vec![],
            vec![UtxoData::for_tests(&address, 400_000, 0, tip() - 100)],
        );
        let quote = plan(NETWORK, &wallet, &send(50_000, "transparent")).unwrap();
        assert_eq!(quote.coins.len(), 1);

        // Change needs an unused internal address.
        assert!(build(
            NETWORK,
            &ufvk,
            &wallet,
            &send(50_000, "transparent"),
            &Trees::new(),
            None
        )
        .is_err());
        let unsigned = build(
            NETWORK,
            &ufvk,
            &wallet,
            &send(50_000, "transparent"),
            &Trees::new(),
            Some(4),
        )
        .unwrap();
        let summary = summarize(&NETWORK, &Envelope::decode(&unsigned).unwrap(), &ufvk).unwrap();
        assert_eq!(summary.fee, quote.fee.to_string());
        let change = summary
            .transparent_outputs
            .iter()
            .find(|f| f.mine == Some(true))
            .unwrap();
        assert_eq!(change.value, quote.change.to_string());
        assert_eq!(
            change.path.as_ref().map(|p| (p.scope, p.index)),
            Some((1, 4))
        );

        // Another seed's keys can't sign the coin.
        assert!(sign(&NETWORK, &unsigned, &[9u8; 32], 0).is_err());
        let tx = proved(&sign(&NETWORK, &unsigned, &SEED, 0).unwrap());
        assert_eq!(tx.inputs.len(), 1);
        // The legacy change output first, then the post-quantum payment.
        let values: Vec<_> = tx.outputs.iter().map(|o| (o.index, o.value)).collect();
        assert_eq!(values, [(0, quote.change), (1, 50_000)]);
    }

    #[test]
    fn max_pays_everything_less_the_fee() {
        let (notes, _) = notes_and_trees(&[30_000, 200_000]);
        let wallet = data(notes, vec![]);
        let max = plan(
            NETWORK,
            &wallet,
            &PqSend {
                max: true,
                ..send(0, "shielded")
            },
        )
        .unwrap();
        assert_eq!((max.amount + max.fee, max.change), (230_000, 0));
        assert_eq!(
            plan(NETWORK, &wallet, &send(max.amount + 1, "shielded")).unwrap_err(),
            IRONWOOD_ONLY
        );
    }

    #[test]
    fn refuses_what_it_cannot_pay() {
        let (notes, _) = notes_and_trees(&[200_000]);
        let wallet = data(notes, vec![]);
        // Orchard funds can't pay one.
        let orchard = orchard_family_note("orchard", Scope::External, 900_000, tip() - 100, 9);
        assert_eq!(
            plan(
                NETWORK,
                &data(vec![orchard], vec![]),
                &send(50_000, "shielded")
            )
            .unwrap_err(),
            IRONWOOD_ONLY
        );
        // Only post-quantum recipients come this way.
        let unified = crate::keys::fresh(&NETWORK, &wallet_ufvk()).unwrap();
        let to_unified = PqSend {
            to: unified,
            ..send(50_000, "shielded")
        };
        assert_eq!(
            plan(NETWORK, &wallet, &to_unified).unwrap_err(),
            "not a post-quantum address"
        );
        // Nothing to spend from transparent.
        assert_eq!(
            plan(NETWORK, &wallet, &send(50_000, "transparent")).unwrap_err(),
            "Insufficient balance"
        );
        // Below the post-quantum dust floor.
        assert!(plan(NETWORK, &wallet, &send(50, "shielded"))
            .unwrap_err()
            .contains("too small"));
    }

    #[test]
    fn stand_in_paths_all_reach_one_root() {
        let to = UnifiedSpendingKey::from_seed(&NETWORK, &[0u8; 32], AccountId::ZERO)
            .unwrap()
            .to_unified_full_viewing_key()
            .orchard()
            .unwrap()
            .address_at(0u32, Scope::External);
        let notes: Vec<_> = (0..5)
            .map(|i| stand_in_note(to, 1_000, i).unwrap())
            .collect();
        let leaves: Vec<_> = notes
            .iter()
            .map(|n| MerkleHashOrchard::from_cmx(&n.commitment().into()))
            .collect();
        let roots: Vec<_> = notes
            .iter()
            .zip(tree_paths(&leaves))
            .map(|(n, p)| p.root(n.commitment().into()))
            .collect();
        assert!(roots.windows(2).all(|w| w[0] == w[1]));
    }
}
