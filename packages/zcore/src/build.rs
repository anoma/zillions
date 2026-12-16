//! A planned send into a PCZT for the keychain to sign: upstream's plan
//! carried out as upstream would, following zcash_client_backend 0.24.0
//! `build_proposed_transaction` and `create_pczt_from_proposal`
//! (`data_api/wallet.rs`), whose storage we don't have. Re-check on every
//! librustzcash bump.
//!
//! Witnesses and anchors come from ziziphus ([`crate::witness`]): the tip's
//! root anchors every pool with tree data, and each spent note's path is
//! assembled offline. A ZIP 318 crossing anchors to a bucket boundary
//! instead: lightwalletd's tree there says how many notes it held, and the
//! tip is rebuilt at that size.

use std::collections::HashMap;
use std::convert::Infallible;

use nonempty::NonEmpty;
use orchard::tree::MerkleHashOrchard;
use pczt::roles::{creator::Creator, io_finalizer::IoFinalizer, updater::Updater};
use pczt::Pczt;
use serde::Deserialize;
use transparent::pczt::Bip32Derivation;
use zcash_client_backend::fees::StandardFeeRule;
use zcash_client_backend::proposal::Proposal;
use zcash_client_backend::wallet::Note;
use zcash_keys::address::Address;
use zcash_keys::keys::UnifiedFullViewingKey;
use zcash_primitives::merkle_tree::{read_commitment_tree, HashSer};
use zcash_primitives::transaction::builder::{BuildConfig, Builder, BundlePadding};
use zcash_primitives::transaction::TxVersion;
use zcash_protocol::consensus::{
    BlockHeight, Network, NetworkConstants, NetworkUpgrade, Parameters,
};
use zcash_protocol::memo::MemoBytes;
use zcash_protocol::zip318::PoolMigrationConstants;
use zcash_protocol::{PoolType, ShieldedPool};
use zip32::Scope;

use crate::wallet::Wallet;

/// A plan as it crosses from the app to the keychain: upstream's protobuf form.
pub(crate) fn encode_proposal<N>(proposal: &Proposal<StandardFeeRule, N>) -> Vec<u8> {
    use prost::Message;
    zcash_client_backend::proto::proposal::Proposal::from_standard_proposal(proposal)
        .encode_to_vec()
}

/// The plan `bytes` encode, its notes and coins looked up in `wallet`: a plan
/// spending anything the wallet doesn't hold is refused.
pub(crate) fn decode_proposal(
    wallet: &Wallet,
    bytes: &[u8],
) -> Result<Proposal<StandardFeeRule, u32>, String> {
    use prost::Message;
    zcash_client_backend::proto::proposal::Proposal::decode(bytes)
        .map_err(|e| format!("not a plan: {e}"))?
        .try_into_standard_proposal(&wallet.network, wallet)
        .map_err(|e| format!("{e}"))
}
use crate::witness::{Node, Tip, TipBody, TreeChunkBody};

const HARDENED: u32 = 0x8000_0000;

/// One pool's tree data from ziziphus: the tip snapshot, and the frozen
/// chunks holding the notes to spend, by chunk number. Raw response bodies.
/// For a crossing, `bucket` is lightwalletd's tree at the plan's bucket
/// anchor (`GetTreeState`, hex), and `chunks` also holds the chunk that was
/// filling then if it has frozen since.
#[derive(Deserialize, Default)]
pub(crate) struct TreeData {
    #[serde(with = "serde_bytes")]
    tip: Vec<u8>,
    #[serde(default)]
    chunks: HashMap<u64, serde_bytes::ByteBuf>,
    #[serde(default)]
    bucket: Option<String>,
}

#[cfg(test)]
impl TreeData {
    pub(crate) fn for_tests(tip: Vec<u8>) -> Self {
        TreeData {
            tip,
            chunks: HashMap::new(),
            bucket: None,
        }
    }
}

/// Tree data by pool name.
pub(crate) type Trees = HashMap<String, TreeData>;

struct PoolTree {
    tip: TipBody,
    chunks: HashMap<u64, TreeChunkBody>,
    bucket: Option<Vec<u8>>,
}

impl PoolTree {
    fn read(data: &TreeData) -> Result<Self, String> {
        let tip = postcard::from_bytes(&data.tip).map_err(|e| format!("tip: {e}"))?;
        let chunks = data
            .chunks
            .iter()
            .map(|(id, body)| {
                Ok((
                    *id,
                    postcard::from_bytes(body).map_err(|e| format!("chunk {id}: {e}"))?,
                ))
            })
            .collect::<Result<_, String>>()?;
        let bucket = data
            .bucket
            .as_deref()
            .map(|h| hex::decode(h).map_err(|e| format!("bucket tree: {e}")))
            .transpose()?;
        Ok(PoolTree {
            tip,
            chunks,
            bucket,
        })
    }

    /// The tree at ziziphus's tip, or at the bucket anchor when `bucketed`.
    fn tip<H: Node + HashSer + PartialEq>(
        &self,
        pool: &str,
        bucketed: bool,
    ) -> Result<Tip<'_, H>, String> {
        if !bucketed {
            return Tip::new(&self.tip);
        }
        let state = self
            .bucket
            .as_ref()
            .ok_or_else(|| format!("no {pool} tree at the bucket anchor"))?;
        let chain = read_commitment_tree::<H, _, 32>(&state[..])
            .map_err(|e| format!("{pool} bucket tree: {e}"))?;
        let size = chain.size() as u64;
        let tip = Tip::at(&self.tip, size, self.chunks.get(&(size >> 14)))?;
        if tip.root() != chain.root() {
            return Err(format!(
                "the indexer's {pool} tree differs from the chain's at the bucket anchor"
            ));
        }
        Ok(tip)
    }
}

/// The bucket boundary a step anchors to when it has a ZIP 318 shape (a
/// canonical crossing or a preparation), which also takes the rolling expiry;
/// `None` for any other step.
pub(crate) fn bucket<N>(
    step: &zcash_client_backend::proposal::Step<N>,
    network: &Network,
    target_height: BlockHeight,
) -> Option<BlockHeight> {
    let anchor = step.anchor_height()?;
    let crossing = zcash_client_backend::fees::canonical_crossing_fee(network, target_height)
        .is_ok_and(|fee| step.is_canonical_crossing(&crate::migration::zip318(network), fee));
    let grid = crate::migration::zip318(network).anchor_grid();
    let preparation = is_preparation(step) && grid.is_boundary(anchor);
    (crossing || preparation).then_some(anchor)
}

/// Whether `step` is a ZIP 318 preparation: Orchard notes split into Orchard
/// notes of our own, nothing paid.
fn is_preparation<N>(step: &zcash_client_backend::proposal::Step<N>) -> bool {
    let change = step.balance().proposed_change();
    step.transaction_request().payments().is_empty()
        && step.transparent_inputs().is_empty()
        && step.shielded_inputs().is_some_and(|s| {
            s.notes()
                .iter()
                .all(|n| n.note().pool() == ShieldedPool::Orchard)
        })
        && !change.is_empty()
        && change.iter().all(|c| c.output_pool() == PoolType::ORCHARD)
}

/// Each pool's tree, and its tip read once: reading one hashes its whole upper tree.
struct PoolTip<'a, H> {
    tree: &'a PoolTree,
    tip: Tip<'a, H>,
}

impl<'a, H: Node + HashSer + PartialEq> PoolTip<'a, H> {
    fn read(
        trees: &'a HashMap<&'static str, PoolTree>,
        pool: &str,
        bucketed: bool,
    ) -> Result<Option<Self>, String> {
        trees
            .get(pool)
            .map(|tree| {
                Ok(PoolTip {
                    tree,
                    tip: tree.tip(pool, bucketed)?,
                })
            })
            .transpose()
    }

    fn path(&self, position: u64) -> Result<Vec<H>, String> {
        self.tip
            .path(position, self.tree.chunks.get(&(position >> 14)))
    }
}

/// The path of the Orchard-protocol note at `position` to `tip`'s root.
fn orchard_path(
    tip: &PoolTip<MerkleHashOrchard>,
    position: u64,
) -> Result<orchard::tree::MerklePath, String> {
    let path: [MerkleHashOrchard; 32] = tip
        .path(position)?
        .try_into()
        .map_err(|_| "orchard path is not 32 long")?;
    let position = u32::try_from(position).map_err(|_| "note position out of range")?;
    Ok(orchard::tree::MerklePath::from_parts(position, path))
}

/// Each Ironwood note's path at ziziphus's tip, whose root they all spend at.
pub(crate) fn ironwood_paths(
    trees: &Trees,
    positions: &[u64],
) -> Result<Vec<orchard::tree::MerklePath>, String> {
    let data = trees.get("ironwood").ok_or("no ironwood tree data")?;
    let trees = HashMap::from([("ironwood", PoolTree::read(data)?)]);
    let tip = PoolTip::<MerkleHashOrchard>::read(&trees, "ironwood", false)?
        .ok_or("no ironwood tree data")?;
    positions.iter().map(|&p| orchard_path(&tip, p)).collect()
}

fn spending_from<'a, 'b, H>(
    tip: &'b Option<PoolTip<'a, H>>,
    pool: &str,
) -> Result<&'b PoolTip<'a, H>, String> {
    tip.as_ref()
        .ok_or_else(|| format!("no {pool} tree data to spend from"))
}

/// Which pools a step spends from, for choosing the outgoing viewing key.
fn input_sources(step_has: [bool; 3]) -> Option<NonEmpty<PoolType>> {
    let [sapling, orchard, transparent] = step_has;
    let mut sources = vec![];
    if sapling {
        sources.push(PoolType::SAPLING);
    }
    if orchard {
        sources.push(PoolType::ORCHARD);
    }
    if transparent {
        sources.push(PoolType::Transparent);
    }
    NonEmpty::from_vec(sources)
}

/// The shielded pools a step spends from, pays into or keeps change in.
pub(crate) fn touched_pools<N>(
    step: &zcash_client_backend::proposal::Step<N>,
) -> Vec<&'static str> {
    let name = |pool: ShieldedPool| match pool {
        ShieldedPool::Sapling => "sapling",
        ShieldedPool::Orchard => "orchard",
        ShieldedPool::Ironwood => "ironwood",
    };
    let inputs = step
        .shielded_inputs()
        .into_iter()
        .flat_map(|s| s.notes().iter().map(|n| n.note().pool()));
    let outputs = step
        .payment_pools()
        .values()
        .copied()
        .chain(
            step.balance()
                .proposed_change()
                .iter()
                .map(|c| c.output_pool()),
        )
        .filter_map(|p| match p {
            PoolType::Shielded(pool) => Some(pool),
            PoolType::Transparent => None,
        });
    let mut pools: Vec<_> = inputs.chain(outputs).map(name).collect();
    pools.sort_unstable();
    pools.dedup();
    pools
}

fn zip32_path(network: &Network, hd_index: u32) -> Vec<u32> {
    vec![
        32 | HARDENED,
        network.network_type().coin_type() | HARDENED,
        hd_index | HARDENED,
    ]
}

/// The PCZT for a single-step plan. `fingerprint` and `hd_index` name the
/// seed account, so the keychain can find its keys. `change_index` is the
/// unused internal address transparent change goes to, or an unshield pays;
/// a plan with transparent change fails without it.
pub(crate) fn pczt<N>(
    wallet: &Wallet,
    ufvk: &UnifiedFullViewingKey,
    fingerprint: [u8; 32],
    hd_index: u32,
    proposal: &Proposal<StandardFeeRule, N>,
    trees: &Trees,
    change_index: Option<u32>,
) -> Result<Pczt, String> {
    let network = wallet.network;
    let [step] = &proposal.steps().iter().collect::<Vec<_>>()[..] else {
        // ponytail: multi-step plans (ZIP 320 TEX payments) need a step's
        // outputs spent by the next; add when TEX sends are.
        return Err("multi-step sends are not supported yet".into());
    };
    let target_height = BlockHeight::from(proposal.min_target_height());

    let trees: HashMap<&'static str, PoolTree> = ["sapling", "orchard", "ironwood"]
        .into_iter()
        .filter_map(|pool| trees.get(pool).map(|data| (pool, data)))
        .map(|(pool, data)| Ok((pool, PoolTree::read(data)?)))
        .collect::<Result<_, String>>()?;
    // Every shielded pool the step spends from or pays into anchors to its
    // tree's real root at ziziphus's tip, or a crossing's Orchard and Ironwood
    // at its bucket. The builder wants an anchor for each pool; one with no
    // actions has no bundle, so its anchor goes unused.
    for pool in touched_pools(step) {
        if !trees.contains_key(pool) {
            return Err(format!("no {pool} tree data for this transaction"));
        }
    }
    let bucketed = bucket(step, &network, target_height).is_some();
    let sapling_tip = PoolTip::<sapling::Node>::read(&trees, "sapling", false)?;
    let orchard_tip = PoolTip::<MerkleHashOrchard>::read(&trees, "orchard", bucketed)?;
    let ironwood_tip = PoolTip::<MerkleHashOrchard>::read(&trees, "ironwood", bucketed)?;
    let orchard_root = |tip: &Option<PoolTip<MerkleHashOrchard>>| {
        tip.as_ref().map_or(orchard::Anchor::empty_tree(), |t| {
            orchard::Anchor::from(t.tip.root())
        })
    };
    let sapling_anchor = sapling_tip
        .as_ref()
        .map_or(sapling::Anchor::empty_tree(), |t| {
            sapling::Anchor::from(t.tip.root())
        });
    let orchard_anchor = orchard_root(&orchard_tip);
    let ironwood_anchor = orchard_root(&ironwood_tip);

    let mut builder = Builder::new(
        network,
        target_height,
        BuildConfig::Standard {
            sapling_anchor: Some(sapling_anchor),
            orchard_anchor: Some(orchard_anchor),
            ironwood_anchor: Some(ironwood_anchor),
            // A preparation is padded to exactly ZIP 318's action count.
            orchard_padding: if is_preparation(step) {
                BundlePadding {
                    bundle_required: false,
                    pad_to_minimum: Some(zcash_protocol::zip318::PREP_TX_ACTIONS as u8),
                }
            } else {
                BundlePadding::DEFAULT
            },
            ironwood_padding: step.ironwood_bundle_padding(),
        },
    );
    // A Trezor signs only V5: pin it for a transparent-only plan of an
    // account with no shielded keys (a Trezor's), so its SignTx carries
    // everything the firmware reads. Everyone else keeps V6.
    if touched_pools(step).is_empty() && ufvk.orchard().is_none() && ufvk.sapling().is_none() {
        builder
            .propose_version::<Infallible>(TxVersion::V5)
            .map_err(|e| format!("{e:?}"))?;
    }
    // A canonical ZIP 318 crossing takes the rolling expiry every migration
    // in its period shares (upstream refuses to override it).
    if bucketed {
        builder = builder
            .with_expiry_height(crate::migration::zip318(&network).canonical_expiry(target_height));
    }

    // Spends.
    let orchard_fvk = ufvk.orchard();
    let mut spends_sapling = false;
    let mut spends_orchard = false;
    for note in step
        .shielded_inputs()
        .map(|s| s.notes().iter().collect::<Vec<_>>())
        .unwrap_or_default()
    {
        let position = u64::from(note.note_commitment_tree_position());
        match note.note() {
            Note::Sapling(sapling_note) => {
                let dfvk = ufvk.sapling().ok_or("viewing key has no Sapling part")?;
                let fvk = match note.spending_key_scope() {
                    Scope::External => dfvk.fvk().clone(),
                    Scope::Internal => dfvk.to_internal_fvk(),
                };
                let path = spending_from(&sapling_tip, "sapling")?.path(position)?;
                let path = sapling::MerklePath::from_parts(path, position.into())
                    .map_err(|_| "bad sapling path")?;
                builder
                    .add_sapling_spend::<Infallible>(fvk, sapling_note.clone(), path)
                    .map_err(|e| format!("{e:?}"))?;
                spends_sapling = true;
            }
            Note::Orchard {
                note: orchard_note,
                pool,
            } => {
                let fvk = orchard_fvk
                    .ok_or("viewing key has no Orchard part")?
                    .clone();
                let tip = match pool {
                    orchard::ValuePool::Orchard => spending_from(&orchard_tip, "orchard")?,
                    orchard::ValuePool::Ironwood => spending_from(&ironwood_tip, "ironwood")?,
                };
                let path = orchard_path(tip, position)?;
                match pool {
                    orchard::ValuePool::Orchard => {
                        builder.add_orchard_spend::<Infallible>(fvk, *orchard_note, path)
                    }
                    orchard::ValuePool::Ironwood => {
                        builder.add_ironwood_spend::<Infallible>(fvk, *orchard_note, path)
                    }
                }
                .map_err(|e| format!("{e:?}"))?;
                spends_orchard = true;
            }
        }
    }

    let account = ufvk.p2pkh();
    let mut transparent_inputs = Vec::new();
    for input in step.transparent_inputs() {
        let (_, scope, index) = wallet
            .utxos
            .iter()
            .find(|(o, _, _)| o.outpoint() == input.outpoint())
            .ok_or("planned a coin the wallet doesn't hold")?;
        let index = transparent::keys::NonHardenedChildIndex::from_index(*index)
            .ok_or("address index out of range")?;
        let pubkey = account
            .ok_or("viewing key has no transparent part")?
            .derive_address_pubkey(*scope, index)
            .map_err(|e| e.to_string())?;
        builder
            .add_transparent_p2pkh_input(pubkey, input.outpoint().clone(), input.txout().clone())
            .map_err(|e| format!("{e:?}"))?;
        transparent_inputs.push((*scope, index, pubkey));
    }

    // Payments, each to the receiver of the pool upstream chose.
    let sources = input_sources([
        spends_sapling,
        spends_orchard,
        !transparent_inputs.is_empty(),
    ])
    .ok_or("a send must spend something")?;
    let ovk = ufvk.select_ovk(Scope::External, &sources);
    let mut sapling_outputs = Vec::new();
    let mut orchard_outputs = Vec::new();
    let mut ironwood_outputs = Vec::new();
    let mut transparent_outputs = Vec::new();
    let internal = match (
        change_index.and_then(transparent::keys::NonHardenedChildIndex::from_index),
        account,
    ) {
        (Some(index), Some(account)) => {
            let pubkey = account
                .derive_address_pubkey(transparent::keys::TransparentKeyScope::INTERNAL, index)
                .map_err(|e| e.to_string())?;
            let address = transparent::address::TransparentAddress::from_pubkey(&pubkey);
            Some((index, pubkey, address))
        }
        _ => None,
    };
    for (index, pool) in step.payment_pools() {
        let payment = step
            .transaction_request()
            .payments()
            .get(index)
            .ok_or("plan lost a payment")?;
        let amount = payment.amount().ok_or("payment has no amount")?;
        let memo = payment.memo().cloned().unwrap_or_else(MemoBytes::empty);
        let to = payment.recipient_address();
        let address =
            Address::try_from_zcash_address(&network, to.clone()).map_err(|e| e.to_string())?;
        let encoded = to.encode();
        let receiver = |ua: &zcash_keys::address::UnifiedAddress| ua.orchard().copied();
        match (address, pool) {
            (Address::Unified(ua), PoolType::Shielded(ShieldedPool::Ironwood)) => {
                let to = receiver(&ua).ok_or("no Orchard receiver")?;
                builder
                    .add_ironwood_output::<Infallible>(ovk.map(Into::into), to, amount, memo)
                    .map_err(|e| format!("{e:?}"))?;
                ironwood_outputs.push(encoded);
            }
            (Address::Unified(ua), PoolType::Shielded(ShieldedPool::Orchard)) => {
                let to = receiver(&ua).ok_or("no Orchard receiver")?;
                builder
                    .add_orchard_output::<Infallible>(ovk.map(Into::into), to, amount, memo)
                    .map_err(|e| format!("{e:?}"))?;
                orchard_outputs.push(encoded);
            }
            (Address::Unified(ua), PoolType::Shielded(ShieldedPool::Sapling)) => {
                let to = *ua.sapling().ok_or("no Sapling receiver")?;
                builder
                    .add_sapling_output::<Infallible>(ovk.map(Into::into), to, amount, memo)
                    .map_err(|e| format!("{e:?}"))?;
                sapling_outputs.push(encoded);
            }
            (Address::Unified(ua), PoolType::Transparent) => {
                let to = *ua.transparent().ok_or("no transparent receiver")?;
                builder
                    .add_transparent_output(&to, amount)
                    .map_err(|e| format!("{e:?}"))?;
                transparent_outputs.push(to);
            }
            (Address::Sapling(to), _) => {
                builder
                    .add_sapling_output::<Infallible>(ovk.map(Into::into), *to, amount, memo)
                    .map_err(|e| format!("{e:?}"))?;
                sapling_outputs.push(encoded);
            }
            (Address::Transparent(to), _) => {
                builder
                    .add_transparent_output(&to, amount)
                    .map_err(|e| format!("{e:?}"))?;
                transparent_outputs.push(to);
            }
            (Address::Tex(_), _) => return Err("TEX addresses need a multi-step send".into()),
        }
    }

    // Change, to our own internal addresses (upstream's `OvkPolicy::Sender`
    // gives change no outgoing key).
    for change in step.balance().proposed_change() {
        let memo = change.memo().cloned().unwrap_or_else(MemoBytes::empty);
        let value = change.value();
        match change.output_pool() {
            PoolType::Shielded(ShieldedPool::Sapling) => {
                let (_, to) = ufvk
                    .sapling()
                    .ok_or("viewing key has no Sapling part")?
                    .change_address();
                builder
                    .add_sapling_output::<Infallible>(None, to, value, memo)
                    .map_err(|e| format!("{e:?}"))?;
                sapling_outputs.push(String::new());
            }
            PoolType::Shielded(ShieldedPool::Orchard) => {
                let fvk = orchard_fvk.ok_or("viewing key has no Orchard part")?;
                let to = fvk.address_at(0u32, Scope::Internal);
                if network.is_nu_active(NetworkUpgrade::Nu6_3, target_height) {
                    // Orchard change after NU6.3 must go back to a spent note's
                    // own receiver; the builder matches it.
                    builder.add_orchard_change_output::<Infallible>(
                        fvk.clone(),
                        None,
                        to,
                        value,
                        memo,
                    )
                } else {
                    builder.add_orchard_output::<Infallible>(None, to, value, memo)
                }
                .map_err(|e| format!("{e:?}"))?;
                orchard_outputs.push(String::new());
            }
            PoolType::Shielded(ShieldedPool::Ironwood) => {
                let to = orchard_fvk
                    .ok_or("viewing key has no Orchard part")?
                    .address_at(0u32, Scope::Internal);
                builder
                    .add_ironwood_output::<Infallible>(None, to, value, memo)
                    .map_err(|e| format!("{e:?}"))?;
                ironwood_outputs.push(String::new());
            }
            PoolType::Transparent => {
                let (_, _, to) =
                    internal.ok_or("transparent change needs an unused internal address")?;
                builder
                    .add_transparent_output(&to, value)
                    .map_err(|e| format!("{e:?}"))?;
                transparent_outputs.push(to);
            }
        }
    }

    let built = builder
        .build_for_pczt(crate::rng(), &StandardFeeRule::Zip317)
        .map_err(|e| format!("{e:?}"))?;
    let user_addresses =
        |outputs: &[String], index: &dyn Fn(usize) -> Option<usize>| -> HashMap<usize, String> {
            outputs
                .iter()
                .enumerate()
                .filter(|(_, a)| !a.is_empty())
                .filter_map(|(i, a)| index(i).map(|at| (at, a.clone())))
                .collect()
        };
    let orchard_addresses = user_addresses(&orchard_outputs, &|i| {
        built.orchard_meta.output_action_index(i)
    });
    let ironwood_addresses = user_addresses(&ironwood_outputs, &|i| {
        built.ironwood_meta.output_action_index(i)
    });
    let sapling_addresses =
        user_addresses(&sapling_outputs, &|i| built.sapling_meta.output_index(i));

    let pczt = Creator::build_from_parts(built.pczt_parts)
        .ok_or("transaction version has no PCZT form")?;
    let pczt = IoFinalizer::new(pczt)
        .finalize_io()
        .map_err(|e| format!("{e:?}"))?;

    // Where each spend's key sits, so the keychain can find it, and where
    // each payment goes, so it can show it.
    let path = zip32_path(&network, hd_index);
    let orchard_family = |addresses: HashMap<usize, String>| {
        let path = path.clone();
        move |mut updater: orchard::pczt::Updater<'_>| {
            let real_spends: Vec<bool> = updater
                .bundle()
                .actions()
                .iter()
                .map(|a| a.spend().spend_auth_sig().is_none())
                .collect();
            for (index, real) in real_spends.into_iter().enumerate() {
                updater.update_action_with(index, |mut action| {
                    if real {
                        action.set_spend_zip32_derivation(
                            orchard::pczt::Zip32Derivation::parse(fingerprint, path.clone())
                                .expect("a ZIP 32 path parses"),
                        );
                    }
                    if let Some(address) = addresses.get(&index) {
                        action.set_output_user_address(address.clone());
                    }
                    Ok(())
                })?;
            }
            Ok(())
        }
    };
    let coin_type = network.network_type().coin_type();
    Updater::new(pczt)
        .update_orchard_with(orchard_family(orchard_addresses))
        .map_err(|e| format!("{e:?}"))?
        .update_ironwood_with(orchard_family(ironwood_addresses))
        .map_err(|e| format!("{e:?}"))?
        .update_sapling_with(|mut updater| {
            let real_spends: Vec<usize> = updater
                .bundle()
                .spends()
                .iter()
                .enumerate()
                .filter_map(|(i, s)| s.proof_generation_key().is_none().then_some(i))
                .collect();
            for index in real_spends {
                updater.update_spend_with(index, |mut spend| {
                    spend.set_zip32_derivation(
                        sapling::pczt::Zip32Derivation::parse(fingerprint, path.clone())
                            .expect("a ZIP 32 path parses"),
                    );
                    Ok(())
                })?;
            }
            for (index, address) in &sapling_addresses {
                updater.update_output_with(*index, |mut output| {
                    output.set_user_address(address.clone());
                    Ok(())
                })?;
            }
            Ok(())
        })
        .map_err(|e| format!("{e:?}"))?
        .update_transparent_with(|mut updater| {
            for (i, (scope, index, pubkey)) in transparent_inputs.iter().enumerate() {
                let path = vec![
                    44 | HARDENED,
                    coin_type | HARDENED,
                    hd_index | HARDENED,
                    bip32::ChildNumber::from(*scope).into(),
                    index.index(),
                ];
                let derivation =
                    Bip32Derivation::parse(fingerprint, path).expect("a BIP-44 path parses");
                updater.update_input_with(i, |mut input| {
                    input.set_bip32_derivation(pubkey.serialize(), derivation);
                    Ok(())
                })?;
            }
            for (i, to) in transparent_outputs.iter().enumerate() {
                let ours = internal.filter(|(_, _, address)| address == to);
                updater.update_output_with(i, |mut output| {
                    // Keystone refuses a transparent output that doesn't name it.
                    output.set_user_address(Address::Transparent(*to).encode(&network));
                    // Ours names its key, so the keychain can tell it's ours.
                    if let Some((index, pubkey, _)) = ours {
                        let derivation = Bip32Derivation::parse(
                            fingerprint,
                            vec![
                                44 | HARDENED,
                                coin_type | HARDENED,
                                hd_index | HARDENED,
                                bip32::ChildNumber::from(
                                    transparent::keys::TransparentKeyScope::INTERNAL,
                                )
                                .into(),
                                index.index(),
                            ],
                        )
                        .expect("a BIP-44 path parses");
                        output.set_bip32_derivation(pubkey.serialize(), derivation);
                    }
                    Ok(())
                })?;
            }
            Ok(())
        })
        .map(Updater::finish)
        .map_err(|e| format!("{e:?}"))
}

/// What a claim pays besides the note's value, as the link's creator funded it:
/// one Ironwood spend and one output, two logical actions under ZIP 317.
pub(crate) const CLAIM_FEE: u64 = 10_000;

/// A payment link's claim, signed by the link itself: its one Ironwood note
/// at `position` → `to`, less the claim fee. The outgoing copy is encrypted to
/// `claimer_ufvk`'s key, not the link's, so its creator, who can rebuild the
/// link key, never learns where the money went. `to` is the claimer's own
/// address; a cancel pays the creator's.
#[allow(clippy::too_many_arguments)]
pub(crate) fn claim(
    network: &Network,
    key: &[u8],
    note: &str,
    position: u64,
    trees: &Trees,
    to: &str,
    claimer_ufvk: &str,
    tip: u32,
) -> Result<Pczt, String> {
    let sk = crate::link::spending_key(key)?;
    let fvk = orchard::keys::FullViewingKey::from(&sk);
    let note = crate::notes::decode_orchard(note, orchard::NoteVersion::V3)?;
    let value = note.value().inner();
    let paid = value
        .checked_sub(CLAIM_FEE)
        .filter(|v| *v > 0)
        .ok_or("the link holds no more than its claim fee")?;

    let data = trees.get("ironwood").ok_or("no ironwood tree data")?;
    let trees = HashMap::from([("ironwood", PoolTree::read(data)?)]);
    let ironwood = PoolTip::<MerkleHashOrchard>::read(&trees, "ironwood", false)?
        .ok_or("no ironwood tree data")?;
    let path = orchard_path(&ironwood, position)?;

    let to = match Address::decode(network, to) {
        Some(Address::Unified(ua)) => *ua.orchard().ok_or("no Orchard receiver")?,
        _ => return Err("claims go to a unified address".into()),
    };
    let ovk = UnifiedFullViewingKey::decode(network, claimer_ufvk)
        .map_err(|e| e.to_string())?
        .orchard()
        .ok_or("the claimer's viewing key has no Orchard part")?
        .to_ovk(Scope::External);

    let mut builder = Builder::new(
        *network,
        BlockHeight::from(tip + 1),
        BuildConfig::Standard {
            sapling_anchor: Some(sapling::Anchor::empty_tree()),
            orchard_anchor: Some(orchard::Anchor::empty_tree()),
            ironwood_anchor: Some(orchard::Anchor::from(ironwood.tip.root())),
            orchard_padding: BundlePadding::DEFAULT,
            ironwood_padding: BundlePadding::DEFAULT,
        },
    );
    builder
        .add_ironwood_spend::<Infallible>(fvk, note, path)
        .map_err(|e| format!("{e:?}"))?;
    builder
        .add_ironwood_output::<Infallible>(
            Some(ovk),
            to,
            zcash_protocol::value::Zatoshis::from_u64(paid).map_err(|_| "value out of range")?,
            MemoBytes::empty(),
        )
        .map_err(|e| format!("{e:?}"))?;
    let built = builder
        .build_for_pczt(crate::rng(), &StandardFeeRule::Zip317)
        .map_err(|e| format!("{e:?}"))?;
    let pczt = Creator::build_from_parts(built.pczt_parts)
        .ok_or("transaction version has no PCZT form")?;
    let pczt = IoFinalizer::new(pczt)
        .finalize_io()
        .map_err(|e| format!("{e:?}"))?;

    // The builder signs its own dummy spends; the real one is left to the link.
    let mut real = Vec::new();
    let pczt = pczt::roles::verifier::Verifier::new(pczt)
        .with_ironwood::<Infallible, _>(|bundle| {
            for (i, action) in bundle.actions().iter().enumerate() {
                if action.spend().spend_auth_sig().is_none() {
                    real.push(i);
                }
            }
            Ok(())
        })
        .map_err(|e| format!("{e:?}"))?
        .finish();
    let ask = orchard::keys::SpendAuthorizingKey::from(&sk);
    let mut signer = pczt::roles::signer::Signer::new(pczt).map_err(|e| format!("{e:?}"))?;
    for i in real {
        signer
            .sign_ironwood(i, &ask)
            .map_err(|e| format!("{e:?}"))?;
    }
    Ok(signer.finish())
}

#[cfg(test)]
pub(crate) mod tests {
    use super::*;
    use crate::send::tests::{orchard_family_note, wallet_ufvk, SEED, TIP};
    use crate::wallet::WalletData;
    use orchard::note::ExtractedNoteCommitment;

    /// A wallet with one note of `pool` (`"orchard"` or `"ironwood"`) at
    /// `position` 3 of a five-leaf tree, and that tree as ziziphus serves it.
    pub(crate) fn wallet_and_trees(pool: &str, value: u64) -> (Wallet, Trees, orchard::Anchor) {
        let data = orchard_family_note(pool, zip32::Scope::External, value, TIP - 100, 3);
        let version = if pool == "orchard" {
            orchard::NoteVersion::V2
        } else {
            orchard::NoteVersion::V3
        };
        let note = crate::notes::decode_orchard(&data.note_hex(), version).unwrap();
        let ours = MerkleHashOrchard::from_cmx(&ExtractedNoteCommitment::from(note.commitment()));
        let leaves: Vec<_> = (0..5u64)
            .map(|i| {
                if i == 3 {
                    ours
                } else {
                    crate::witness::tests::leaf(i)
                }
            })
            .collect();
        let tip = crate::witness::tests::snapshot(&leaves);
        let anchor = orchard::Anchor::from(Tip::<MerkleHashOrchard>::new(&tip).unwrap().root());
        // Change and payments may land in Ironwood whatever the note's pool.
        let empty = crate::witness::tests::snapshot::<MerkleHashOrchard>(&[]);
        let mut trees = Trees::from([(
            "ironwood".to_string(),
            TreeData {
                tip: postcard::to_allocvec(&empty).unwrap(),
                chunks: HashMap::new(),
                bucket: None,
            },
        )]);
        trees.insert(
            pool.to_string(),
            TreeData {
                tip: postcard::to_allocvec(&tip).unwrap(),
                chunks: HashMap::new(),
                bucket: None,
            },
        );
        let wallet = Wallet::new(
            Network::MainNetwork,
            &WalletData {
                tip: TIP,
                notes: vec![data],
                utxos: vec![],
            },
        )
        .unwrap();
        (wallet, trees, anchor)
    }

    /// A link's note claimed into another wallet: proven and extracted, paying
    /// the note less the claim fee, its outgoing copy readable by the
    /// claimer's key and not by the link's.
    #[test]
    fn claims_a_payment_link_end_to_end() {
        use orchard::note::{RandomSeed, Rho};
        let network = Network::MainNetwork;
        let key = crate::link::tests::key();
        let link_fvk =
            orchard::keys::FullViewingKey::from(&crate::link::spending_key(&key).unwrap());
        let rho = Rho::from_bytes(&[9u8; 32].map(|b| b & 0x3f)).unwrap();
        let note = orchard::Note::from_parts(
            link_fvk.address_at(0u32, Scope::External),
            orchard::value::NoteValue::from_raw(60_000),
            rho,
            RandomSeed::from_bytes([4u8; 32], &rho).unwrap(),
            orchard::NoteVersion::V3,
        )
        .unwrap();
        let ours = MerkleHashOrchard::from_cmx(&ExtractedNoteCommitment::from(note.commitment()));
        let leaves: Vec<_> = (0..5u64)
            .map(|i| {
                if i == 2 {
                    ours
                } else {
                    crate::witness::tests::leaf(i)
                }
            })
            .collect();
        let trees = Trees::from([(
            "ironwood".to_string(),
            TreeData {
                tip: postcard::to_allocvec(&crate::witness::tests::snapshot(&leaves)).unwrap(),
                chunks: HashMap::new(),
                bucket: None,
            },
        )]);
        let claimer = wallet_ufvk();
        let to = crate::keys::fresh(&network, &claimer).unwrap();
        let note_hex = crate::notes::encode_orchard(&note);

        // Signing with any other key is refused.
        let other = crate::link::tests::key();
        assert!(claim(&network, &other, &note_hex, 2, &trees, &to, &claimer, TIP).is_err());

        let signed = claim(&network, &key, &note_hex, 2, &trees, &to, &claimer, TIP).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        let bundle = tx.ironwood_bundle().unwrap();
        assert_eq!(i64::from(*bundle.value_balance()), CLAIM_FEE as i64);
        let claimer_ovk = UnifiedFullViewingKey::decode(&network, &claimer)
            .unwrap()
            .orchard()
            .unwrap()
            .to_ovk(Scope::External);
        let recovered = bundle.recover_outputs_with_ovks(&[claimer_ovk]);
        assert_eq!(recovered.len(), 1);
        assert_eq!(recovered[0].2.value().inner(), 60_000 - CLAIM_FEE);
        let link_ovks = [Scope::External, Scope::Internal].map(|s| link_fvk.to_ovk(s));
        assert!(bundle.recover_outputs_with_ovks(&link_ovks).is_empty());
    }

    /// The hex `CommitmentTree` lightwalletd's `GetTreeState` returns.
    pub(crate) fn tree_hex(
        tree: &incrementalmerkletree::frontier::CommitmentTree<MerkleHashOrchard, 32>,
    ) -> String {
        let mut bytes = vec![];
        zcash_primitives::merkle_tree::write_commitment_tree(tree, &mut bytes).unwrap();
        hex::encode(bytes)
    }

    /// A wallet with one Orchard note of `value`, mined below the bucket a
    /// transaction at `TIP + 1` anchors to, and its trees: ziziphus's tips
    /// and the chain's trees at the bucket, with the Orchard root there.
    pub(crate) fn bucketed_wallet(value: u64) -> (Wallet, Trees, MerkleHashOrchard) {
        use incrementalmerkletree::frontier::CommitmentTree;

        let data = orchard_family_note("orchard", zip32::Scope::External, value, TIP - 400, 3);
        let note =
            crate::notes::decode_orchard(&data.note_hex(), orchard::NoteVersion::V2).unwrap();
        let ours = MerkleHashOrchard::from_cmx(&ExtractedNoteCommitment::from(note.commitment()));
        let leaves: Vec<_> = (0..8u64)
            .map(|i| {
                if i == 3 {
                    ours
                } else {
                    crate::witness::tests::leaf(i)
                }
            })
            .collect();
        // The chain's trees at the bucket: five Orchard notes, no Ironwood.
        let mut orchard_then = CommitmentTree::<MerkleHashOrchard, 32>::empty();
        leaves[..5]
            .iter()
            .for_each(|l| orchard_then.append(*l).unwrap());
        let tree = |tip: &crate::witness::TipBody, bucket| TreeData {
            tip: postcard::to_allocvec(tip).unwrap(),
            chunks: HashMap::new(),
            bucket: Some(bucket),
        };
        let trees = Trees::from([
            (
                "orchard".to_string(),
                tree(
                    &crate::witness::tests::snapshot(&leaves),
                    tree_hex(&orchard_then),
                ),
            ),
            (
                "ironwood".to_string(),
                tree(
                    &crate::witness::tests::snapshot::<MerkleHashOrchard>(&[]),
                    tree_hex(&CommitmentTree::empty()),
                ),
            ),
        ]);
        let wallet = Wallet::new(
            Network::MainNetwork,
            &WalletData {
                tip: TIP,
                notes: vec![data],
                utxos: vec![],
            },
        )
        .unwrap();
        (wallet, trees, orchard_then.root())
    }

    /// The Sapling parameters, from the repo's params package.
    fn sapling_params() -> crate::roles::SaplingParams {
        let dir = concat!(env!("CARGO_MANIFEST_DIR"), "/../sapling-params");
        let spend = std::fs::read(format!("{dir}/sapling-spend.params")).unwrap();
        let output = std::fs::read(format!("{dir}/sapling-output.params")).unwrap();
        crate::roles::SaplingParams::read(&spend, &output).unwrap()
    }

    /// Plan → PCZT → signature and proof generation key → Groth16 proofs → a
    /// transaction whose Sapling proofs and signatures the extractor verifies.
    /// A change note (`internal`) needs the internal proof generation key.
    fn sapling_send(internal: bool) {
        use zcash_keys::keys::UnifiedSpendingKey;
        let network = Network::MainNetwork;
        let usk = UnifiedSpendingKey::from_seed(&network, &SEED, zip32::AccountId::ZERO).unwrap();
        let key = if internal {
            usk.sapling().derive_internal()
        } else {
            usk.sapling().clone()
        };
        let (_, ours) = key.default_address();
        let note = sapling::Note::from_parts(
            ours,
            sapling::value::NoteValue::from_raw(200_000),
            sapling::Rseed::AfterZip212([5u8; 32]),
        );
        let leaves: Vec<sapling::Node> = (0..5u8)
            .map(|i| {
                let other = sapling::Note::from_parts(
                    ours,
                    sapling::value::NoteValue::from_raw(u64::from(i)),
                    sapling::Rseed::AfterZip212([i; 32]),
                );
                sapling::Node::from_cmu(&if i == 2 { note.cmu() } else { other.cmu() })
            })
            .collect();
        let tip = crate::witness::tests::snapshot(&leaves);
        let trees = Trees::from([(
            "sapling".to_string(),
            TreeData {
                tip: postcard::to_allocvec(&tip).unwrap(),
                chunks: HashMap::new(),
                bucket: None,
            },
        )]);
        let mut data = crate::wallet::NoteData::for_tests(
            "sapling",
            crate::notes::encode_sapling(&note),
            2,
            TIP - 100,
        );
        if internal {
            data.set_internal();
        }
        let wallet = Wallet::new(
            network,
            &WalletData {
                tip: TIP,
                notes: vec![data],
                utxos: vec![],
            },
        )
        .unwrap();

        let ufvk = UnifiedFullViewingKey::decode(&network, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let to = crate::transparent_tx::derive(&network, &wallet_ufvk(), "external", 5, 1)
            .unwrap()
            .remove(0);
        let proposal = crate::send::tests::plan(&wallet, &to, 50_000);
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();

        let signed = crate::roles::sign(&network, unsigned, &SEED, 0).unwrap();
        assert!(
            crate::roles::prove(signed.clone(), None).is_err(),
            "Sapling proofs need the parameters"
        );
        let (_, raw) = crate::roles::prove(signed, Some(&sapling_params())).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        assert_eq!(tx.sapling_bundle().unwrap().shielded_spends().len(), 1);
        assert_eq!(
            u64::from(tx.transparent_bundle().unwrap().vout[0].value()),
            50_000
        );
    }

    /// An Orchard note after NU6.3: its bundle may only return value to the
    /// note's own address, so upstream's plan and our build must route the
    /// payment and change so the restricted bundle still proves and verifies.
    #[test]
    fn sends_from_orchard_after_nu6_3_end_to_end() {
        let (wallet, trees, _) = wallet_and_trees("orchard", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let proposal = crate::send::tests::plan(&wallet, &to, 50_000);
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
        let signed = crate::roles::sign(&Network::MainNetwork, unsigned, &SEED, 0).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        let orchard = tx.orchard_bundle().expect("the note is spent from Orchard");
        // Post-NU6.3 Orchard bundles carry the cross-address restriction.
        assert!(!orchard.flags().cross_address_enabled());
        assert_eq!(
            u64::from(tx.transparent_bundle().unwrap().vout[0].value()),
            50_000
        );
    }

    /// The branch and default expiry follow the target height across NU7 and
    /// NU8.
    #[test]
    fn builds_for_the_upgrade_at_its_target_height_end_to_end() {
        use zcash_primitives::transaction::{Transaction, TxVersion};
        use zcash_protocol::consensus::{BranchId, NetworkUpgrade, Parameters};

        let network = Network::MainNetwork;
        let nu7 = u32::from(network.activation_height(NetworkUpgrade::Nu7).unwrap());
        let nu8 = u32::from(network.activation_height(NetworkUpgrade::Nu8).unwrap());
        for (tip, branch, delta) in [
            (nu7 - 2, BranchId::Nu6_3, 40),
            (nu7 - 1, BranchId::Nu7, 120),
            (nu8 - 2, BranchId::Nu7, 120),
            (nu8 - 1, BranchId::Nu8, 120),
        ] {
            let (mut wallet, trees, _) = wallet_and_trees("ironwood", 200_000);
            wallet.tip = BlockHeight::from(tip);
            let ufvk = UnifiedFullViewingKey::decode(&network, &wallet_ufvk()).unwrap();
            let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
                .unwrap()
                .to_bytes();
            let to = crate::transparent_tx::derive(&network, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
            let proposal = crate::send::tests::plan(&wallet, &to, 50_000);
            let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
            // The branch the Keychain's approval reads to tell a device it can't sign.
            let encoded = unsigned.clone().serialize().unwrap();
            assert_eq!(
                crate::ledger::Global::decode(&encoded)
                    .unwrap()
                    .consensus_branch_id,
                u32::from(branch)
            );
            let signed = crate::roles::sign(&network, unsigned, &SEED, 0).unwrap();
            let (_, raw) = crate::roles::prove(signed, None).unwrap();
            let tx = Transaction::read(&raw[..], branch).unwrap();
            assert_eq!(tx.consensus_branch_id(), branch);
            assert_eq!(tx.version(), TxVersion::V6);
            assert_eq!(u32::from(tx.expiry_height()), tip + 1 + delta);
        }
    }

    /// From NU7 boundaries are 432 blocks apart and the rolling expiry's modulus
    /// is 103,680, the same times apart as before.
    #[test]
    fn crosses_on_the_nu7_grid() {
        use zcash_protocol::consensus::{NetworkUpgrade, Parameters};

        let network = Network::MainNetwork;
        let activation = u32::from(network.activation_height(NetworkUpgrade::Nu7).unwrap());
        let (mut wallet, trees, _) = bucketed_wallet(1_200_000);
        wallet.tip = BlockHeight::from(activation + 5_000);
        let ufvk = UnifiedFullViewingKey::decode(&network, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();

        let proposal = crate::send::tests::plan_to_self(&wallet, 1_000_000);
        let step = proposal.steps().first();
        let target = BlockHeight::from(proposal.min_target_height());
        let boundary = bucket(step, &network, target).expect("a crossing");
        assert_eq!(u32::from(boundary) % 432, 0);
        assert!(u32::from(boundary) > activation);

        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
        assert_eq!(unsigned.global().expiry_height() % 103_680, 0);
    }

    #[test]
    fn sends_from_sapling_end_to_end() {
        sapling_send(false);
    }

    #[test]
    fn sends_sapling_change_end_to_end() {
        sapling_send(true);
    }

    /// Upstream's shielding plan → PCZT anchored to ziziphus's Ironwood root →
    /// transparent signature → proof → a verified transaction.
    /// A transparent send's change goes back to the internal address it's
    /// given, with no shielded part to prove.
    #[test]
    fn sends_transparent_change_end_to_end() {
        let network = Network::MainNetwork;
        let ufvk_str = wallet_ufvk();
        let derive = |scope, index| {
            crate::transparent_tx::derive(&network, &ufvk_str, scope, index, 1)
                .unwrap()
                .remove(0)
        };
        let utxo = crate::wallet::UtxoData::for_tests(&derive("external", 0), 200_000, 1, TIP - 50);
        let wallet = Wallet::new(
            network,
            &WalletData {
                tip: TIP,
                notes: vec![],
                utxos: vec![utxo],
            },
        )
        .unwrap();
        let ufvk = UnifiedFullViewingKey::decode(&network, &ufvk_str).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let proposal =
            crate::send::tests::plan_from_transparent(&wallet, &derive("external", 9), 50_000);

        let pczt_with = |index| {
            pczt(
                &wallet,
                &ufvk,
                fingerprint,
                0,
                &proposal,
                &Trees::new(),
                index,
            )
        };
        assert!(pczt_with(None).is_err(), "needs a change address");
        let unsigned = pczt_with(Some(3)).unwrap();
        let summary =
            serde_json::to_value(crate::roles::summarize(&network, &unsigned, &ufvk).unwrap())
                .unwrap();
        let change = derive("internal", 3);
        assert_eq!(
            summary["transparentOutputs"],
            serde_json::json!([
                { "address": derive("external", 9), "value": "50000", "mine": false },
                {
                    "address": change,
                    "value": "140000",
                    "mine": true,
                    "path": { "scope": 1, "index": 3 },
                },
            ])
        );

        assert_names_transparent_outputs(&network, &unsigned);

        let signed = crate::roles::sign(&network, unsigned, &SEED, 0).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        assert!(tx.orchard_bundle().is_none() && tx.ironwood_bundle().is_none());
        assert_eq!(tx.transparent_bundle().unwrap().vout.len(), 2);
    }

    #[test]
    fn shields_end_to_end() {
        let network = Network::MainNetwork;
        let ours = crate::transparent_tx::derive(&network, &wallet_ufvk(), "external", 0, 1)
            .unwrap()
            .remove(0);
        let utxo = crate::wallet::UtxoData::for_tests(&ours, 100_000, 1, TIP - 50);
        let wallet = Wallet::new(
            network,
            &WalletData {
                tip: TIP,
                notes: vec![],
                utxos: vec![utxo],
            },
        )
        .unwrap();
        // Ironwood already holds five notes, none of them ours.
        let leaves: Vec<_> = (0..5u64).map(crate::witness::tests::leaf).collect();
        let tip = crate::witness::tests::snapshot(&leaves);
        let anchor = orchard::Anchor::from(Tip::<MerkleHashOrchard>::new(&tip).unwrap().root());
        let trees = Trees::from([(
            "ironwood".to_string(),
            TreeData {
                tip: postcard::to_allocvec(&tip).unwrap(),
                chunks: HashMap::new(),
                bucket: None,
            },
        )]);
        let ufvk = UnifiedFullViewingKey::decode(&network, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();

        let proposal = crate::send::tests::plan_shield(&wallet);
        assert!(
            pczt(
                &wallet,
                &ufvk,
                fingerprint,
                0,
                &proposal,
                &Trees::new(),
                None
            )
            .is_err(),
            "needs Ironwood's tree"
        );
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
        assert_eq!(unsigned.ironwood().anchor(), &Some(anchor.to_bytes()));

        // One coin into two padded Ironwood actions: 3 × 5,000.
        let summary =
            serde_json::to_value(crate::roles::summarize(&network, &unsigned, &ufvk).unwrap())
                .unwrap();
        assert_eq!(
            (
                summary["fee"].as_str(),
                summary["ironwoodOutputs"][0]["value"].as_str()
            ),
            (Some("15000"), Some("85000"))
        );
        assert_eq!(summary["orchardOutputs"], serde_json::json!([]));
        assert_eq!(
            summary["ironwoodOutputs"][0],
            serde_json::json!({ "address": null, "value": "85000", "mine": true })
        );
        assert_eq!(
            summary["transparentInputs"][0]["address"].as_str(),
            Some(ours.as_str())
        );

        let signed = crate::roles::sign(&network, unsigned, &SEED, 0).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        assert!(tx.ironwood_bundle().is_some());
        assert_eq!(tx.transparent_bundle().unwrap().vin.len(), 1);
    }

    #[test]
    fn builds_a_pczt_spending_an_ironwood_note() {
        let (wallet, trees, anchor) = wallet_and_trees("ironwood", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let proposal = crate::send::tests::plan(&wallet, &to, 50_000);

        let pczt = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
        // Anchored at ziziphus's root; the payment is the one transparent output.
        assert_eq!(pczt.ironwood().anchor(), &Some(anchor.to_bytes()));
        let outputs = pczt.transparent().outputs();
        assert_eq!((outputs.len(), *outputs[0].value()), (1, 50_000));
        assert_eq!(outputs[0].user_address().as_deref(), Some(to.as_str()));
    }

    /// A migration: every Orchard note into our own Ironwood, the fee apart,
    /// in a transaction that proves and verifies.
    #[test]
    fn migrates_orchard_to_ironwood_end_to_end() {
        let (wallet, trees, _) = wallet_and_trees("orchard", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let proposal = crate::send::tests::plan_migration(&wallet);
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
        let fee = u64::from(proposal.steps().first().balance().fee_required());

        // What the keychain shows: 200,000 out of Orchard, the rest into Ironwood.
        let summary = serde_json::to_value(
            crate::roles::summarize(&Network::MainNetwork, &unsigned, &ufvk).unwrap(),
        )
        .unwrap();
        assert_eq!(summary["orchardInputs"][0]["value"], "200000");
        assert_eq!(summary["orchardOutputs"], serde_json::json!([]));
        assert_eq!(summary["ironwoodInputs"], serde_json::json!([]));
        assert_eq!(
            summary["ironwoodOutputs"][0],
            serde_json::json!({ "address": null, "value": (200_000 - fee).to_string(), "mine": true })
        );
        assert_eq!(summary["fee"], fee.to_string());

        let signed = crate::roles::sign(&Network::MainNetwork, unsigned, &SEED, 0).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        let left = i64::from(*tx.orchard_bundle().unwrap().value_balance());
        let arrived = -i64::from(*tx.ironwood_bundle().unwrap().value_balance());
        assert_eq!(left, 200_000);
        assert_eq!(arrived + i64::try_from(fee).unwrap(), 200_000);
        assert!(tx.transparent_bundle().is_none() && tx.sapling_bundle().is_none());
    }

    /// A standard amount from an Orchard note into our own Ironwood is a ZIP
    /// 318 crossing: anchored at a bucket boundary, where lightwalletd's
    /// trees are smaller than ziziphus's tips, with the rolling expiry, and
    /// it proves and verifies.
    #[test]
    fn crosses_at_a_bucket_anchor_end_to_end() {
        let (wallet, trees, root) = bucketed_wallet(1_200_000);
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();

        let proposal = crate::send::tests::plan_to_self(&wallet, 1_000_000);
        let step = proposal.steps().first();
        let target = BlockHeight::from(proposal.min_target_height());
        let bucket = bucket(step, &Network::MainNetwork, target).expect("a crossing");
        assert_eq!(u32::from(bucket) % 144, 0);
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();
        assert_eq!(
            unsigned.orchard().anchor(),
            &Some(orchard::Anchor::from(root).to_bytes())
        );

        let signed = crate::roles::sign(&Network::MainNetwork, unsigned, &SEED, 0).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        assert_eq!(
            tx.expiry_height(),
            crate::migration::zip318(&Network::MainNetwork).canonical_expiry(target)
        );
        assert_eq!(
            -i64::from(*tx.ironwood_bundle().unwrap().value_balance()),
            1_000_000
        );

        // An indexer that disagrees with the chain is refused.
        let mut wrong = trees;
        wrong.get_mut("orchard").unwrap().bucket = Some(tree_hex(&{
            let mut t =
                incrementalmerkletree::frontier::CommitmentTree::<MerkleHashOrchard, 32>::empty();
            (10..15).for_each(|i| t.append(crate::witness::tests::leaf(i)).unwrap());
            t
        }));
        assert!(
            pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &wrong, None)
                .unwrap_err()
                .contains("differs from the chain's")
        );
    }

    /// Keystone refuses a transparent output whose `user_address` isn't the
    /// address its script pays.
    fn assert_names_transparent_outputs(network: &Network, pczt: &Pczt) {
        for output in pczt.transparent().outputs() {
            let pays = crate::transparent_tx::script_address(network, output.script_pubkey());
            assert_eq!(output.user_address().as_ref(), pays.as_ref());
        }
    }

    /// An unshield to the internal address it's given names its key, so the
    /// keychain shows it as ours; the same index can't vouch for another address.
    #[test]
    fn unshield_names_its_own_address() {
        let network = Network::MainNetwork;
        let (wallet, trees, _) = wallet_and_trees("ironwood", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&network, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let derive = |scope, index| {
            crate::transparent_tx::derive(&network, &wallet_ufvk(), scope, index, 1)
                .unwrap()
                .remove(0)
        };
        let unshield = |to: &str| {
            let proposal = crate::send::tests::plan(&wallet, to, 50_000);
            let unsigned =
                pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, Some(7)).unwrap();
            assert_names_transparent_outputs(&network, &unsigned);
            let summary =
                serde_json::to_value(crate::roles::summarize(&network, &unsigned, &ufvk).unwrap())
                    .unwrap();
            summary["transparentOutputs"].clone()
        };

        let ours = derive("internal", 7);
        assert_eq!(
            unshield(&ours),
            serde_json::json!([{
                "address": ours,
                "value": "50000",
                "mine": true,
                "path": { "scope": 1, "index": 7 },
            }])
        );
        let elsewhere = derive("internal", 8);
        assert_eq!(
            unshield(&elsewhere),
            serde_json::json!([{ "address": elsewhere, "value": "50000", "mine": false }])
        );
    }

    /// Plan → PCZT → keychain signature → proof → a transaction whose
    /// Ironwood proof and signatures the extractor verifies.
    #[test]
    fn sends_from_ironwood_end_to_end() {
        let (wallet, trees, _) = wallet_and_trees("ironwood", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let proposal = crate::send::tests::plan(&wallet, &to, 50_000);
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();

        assert!(
            crate::roles::sign(&Network::MainNetwork, unsigned.clone(), &[8u8; 32], 0).is_err()
        );
        // What the keychain shows: 200,000 in from Ironwood, 50,000 out, the
        // rest as change, and a fee that balances it.
        let summary = serde_json::to_value(
            crate::roles::summarize(&Network::MainNetwork, &unsigned, &ufvk).unwrap(),
        )
        .unwrap();
        assert_eq!(summary["ironwoodInputs"][0]["value"], "200000");
        assert_eq!(summary["orchardInputs"], serde_json::json!([]));
        let fee: u64 = summary["fee"].as_str().unwrap().parse().unwrap();
        let change: u64 = summary["ironwoodOutputs"]
            .as_array()
            .unwrap()
            .iter()
            .map(|o| o["value"].as_str().unwrap().parse::<u64>().unwrap())
            .sum();
        assert_eq!(50_000 + change + fee, 200_000);
        assert_eq!(summary["transparentOutputs"][0]["mine"], false);
        assert!(summary["ironwoodOutputs"]
            .as_array()
            .unwrap()
            .iter()
            .all(|o| o["mine"] == true && o["address"].is_null()));

        let signed = crate::roles::sign(&Network::MainNetwork, unsigned, &SEED, 0).unwrap();
        let (_, raw) = crate::roles::prove(signed, None).unwrap();
        let tx = zcash_primitives::transaction::Transaction::read(
            &raw[..],
            zcash_protocol::consensus::BranchId::Nu6_3,
        )
        .unwrap();
        assert!(tx.ironwood_bundle().is_some());
        assert_eq!(
            u64::from(tx.transparent_bundle().unwrap().vout[0].value()),
            50_000
        );
    }

    /// A shielded payment to someone else shows their address, and only if
    /// the dapp's label holds the receiver the note actually pays.
    #[test]
    fn summary_shows_the_shielded_payee_the_note_pays() {
        use zcash_keys::keys::{UnifiedAddressRequest, UnifiedSpendingKey};
        let network = Network::MainNetwork;
        let (wallet, trees, _) = wallet_and_trees("ironwood", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&network, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let ua = |seed: [u8; 32]| {
            UnifiedSpendingKey::from_seed(&network, &seed, zip32::AccountId::ZERO)
                .unwrap()
                .to_unified_full_viewing_key()
                .default_address(UnifiedAddressRequest::ORCHARD)
                .unwrap()
                .0
                .encode(&network)
        };
        let theirs = ua([9u8; 32]);
        let proposal = crate::send::tests::plan(&wallet, &theirs, 50_000);
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &proposal, &trees, None).unwrap();

        let outputs = |pczt: &Pczt| {
            serde_json::to_value(crate::roles::summarize(&network, pczt, &ufvk).unwrap()).unwrap()
                ["ironwoodOutputs"]
                .as_array()
                .unwrap()
                .clone()
        };
        let payments = |pczt: &Pczt| -> Vec<_> {
            outputs(pczt)
                .into_iter()
                .filter(|o| o["mine"] == false)
                .collect()
        };
        assert_eq!(
            payments(&unsigned),
            [serde_json::json!({ "address": theirs, "value": "50000", "mine": false })]
        );

        let relabel = |label: String| {
            Updater::new(unsigned.clone())
                .update_ironwood_with(|mut updater| {
                    let paying = updater
                        .bundle()
                        .actions()
                        .iter()
                        .position(|a| a.output().user_address().is_some())
                        .unwrap();
                    updater.update_action_with(paying, |mut action| {
                        action.set_output_user_address(label.clone());
                        Ok(())
                    })
                })
                .unwrap()
                .finish()
        };
        // A label naming someone the note doesn't pay is refused.
        assert!(crate::roles::summarize(&network, &relabel(ua([5u8; 32])), &ufvk).is_err());
        // Our own address as the label doesn't hide the payment either.
        assert!(crate::roles::summarize(&network, &relabel(ua(SEED)), &ufvk).is_err());

        // Without a label, the receiver itself is shown.
        let receiver = |a: &str| match Address::decode(&network, a) {
            Some(Address::Unified(ua)) => ua.orchard().copied(),
            _ => None,
        };
        let to = receiver(&theirs).unwrap();
        let shown =
            crate::roles::payee(&network, &None, crate::roles::Receiver::Orchard(to)).unwrap();
        assert_eq!(receiver(&shown), Some(to));
    }

    /// What the app plans is what the keychain builds: a plan read back from
    /// its encoding builds the same transaction, a crossing at the same anchor.
    #[test]
    fn a_plan_crosses_to_the_keychain_unchanged() {
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();

        let (wallet, trees, root) = bucketed_wallet(1_200_000);
        let planned = crate::send::tests::plan_to_self(&wallet, 1_000_000);
        let read = decode_proposal(&wallet, &encode_proposal(&planned)).unwrap();
        assert_eq!(encode_proposal(&read), encode_proposal(&planned));
        let target = BlockHeight::from(read.min_target_height());
        assert_eq!(
            bucket(read.steps().first(), &Network::MainNetwork, target),
            bucket(planned.steps().first(), &Network::MainNetwork, target),
        );
        let unsigned = pczt(&wallet, &ufvk, fingerprint, 0, &read, &trees, None).unwrap();
        assert_eq!(
            unsigned.orchard().anchor(),
            &Some(orchard::Anchor::from(root).to_bytes())
        );

        let (wallet, _, _) = wallet_and_trees("orchard", 200_000);
        let planned = crate::send::tests::plan_migration(&wallet);
        let read = decode_proposal(&wallet, &encode_proposal(&planned)).unwrap();
        assert_eq!(encode_proposal(&read), encode_proposal(&planned));
    }

    /// A site sends the plan, so nothing in it is taken on trust.
    #[test]
    fn refuses_a_plan_that_overpays_or_spends_what_isnt_ours() {
        use prost::Message;
        let (wallet, trees, _) = wallet_and_trees("ironwood", 200_000);
        let ufvk = UnifiedFullViewingKey::decode(&Network::MainNetwork, &wallet_ufvk()).unwrap();
        let fingerprint = zip32::fingerprint::SeedFingerprint::from_seed(&SEED)
            .unwrap()
            .to_bytes();
        let to =
            crate::transparent_tx::derive(&Network::MainNetwork, &wallet_ufvk(), "external", 5, 1)
                .unwrap()
                .remove(0);
        let planned = encode_proposal(&crate::send::tests::plan(&wallet, &to, 50_000));

        // A higher fee, out of the change so it still balances.
        let mut tampered =
            zcash_client_backend::proto::proposal::Proposal::decode(&planned[..]).unwrap();
        let balance = tampered.steps[0].balance.as_mut().unwrap();
        balance.fee_required += 100_000;
        balance.proposed_change[0].value -= 100_000;
        let overpaying = decode_proposal(&wallet, &tampered.encode_to_vec()).unwrap();
        let err = pczt(&wallet, &ufvk, fingerprint, 0, &overpaying, &trees, None).unwrap_err();
        assert!(err.contains("ChangeRequired"), "{err}");

        // More fee than the change gives up: it no longer balances.
        tampered.steps[0].balance.as_mut().unwrap().fee_required += 1;
        assert!(decode_proposal(&wallet, &tampered.encode_to_vec()).is_err());

        // A note the wallet doesn't hold.
        let empty = Wallet::new(
            Network::MainNetwork,
            &WalletData {
                tip: TIP,
                notes: vec![],
                utxos: vec![],
            },
        )
        .unwrap();
        let err = decode_proposal(&empty, &planned).unwrap_err();
        assert!(err.contains("input found"), "{err}");
        assert!(decode_proposal(&wallet, b"not a plan").is_err());
    }
}
