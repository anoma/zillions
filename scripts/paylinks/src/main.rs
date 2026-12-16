//! Many payment links from the terminal, funded from one account's Ironwood
//! notes. Same keys, memo and URL as the app (docs/design/payment-links.md), so
//! the app lists them, shows them again and cancels them like its own.
//!
//! `cargo run --release -- [main|test]`. The seed and the wallet live in memory;
//! the only file written is the links CSV, before anything is broadcast.

use std::collections::BTreeMap;
use std::fs::OpenOptions;
use std::io::Write;
use std::os::unix::fs::OpenOptionsExt;
use std::sync::Mutex;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use anyhow::{anyhow, bail, Context, Result};
use async_trait::async_trait;
use base64::Engine;
use bip0039::{English, Mnemonic};
use secrecy::{ExposeSecret, SecretVec};
use zcash_address::ZcashAddress;
use zcash_client_backend::data_api::chain::{error as chain_error, BlockCache, BlockSource};
use zcash_client_backend::data_api::scanning::ScanRange;
use zcash_client_backend::data_api::transparent_ledger::TransparentLedgerMode;
use zcash_client_backend::data_api::wallet::input_selection::{GreedyInputSelector, SpendPolicy};
use zcash_client_backend::data_api::wallet::{
    create_proposed_transactions, propose_transfer, ConfirmationsPolicy, SpendingKeys,
};
use zcash_client_backend::data_api::{Account, AccountBirthday, WalletRead, WalletWrite};
use zcash_client_backend::fees::zip317::SingleOutputChangeStrategy;
use zcash_client_backend::fees::{DustOutputPolicy, StandardFeeRule};
use zcash_client_backend::proto::compact_formats::CompactBlock;
use zcash_client_backend::proto::service::{
    compact_tx_streamer_client::CompactTxStreamerClient, BlockId, RawTransaction,
};
use zcash_client_backend::wallet::OvkPolicy;
use zcash_client_backend::zip321::{Payment, TransactionRequest};
use zcash_client_sqlite::util::SystemClock;
use zcash_client_sqlite::wallet::init::init_wallet_db;
use zcash_client_sqlite::WalletDb;
use zcash_proofs::prover::LocalTxProver;
use zcash_protocol::consensus::{BlockHeight, Network, NetworkUpgrade, Parameters};
use zcash_protocol::memo::MemoBytes;
use zcash_protocol::value::Zatoshis;
use zcash_protocol::ShieldedPool;
use zcore::link::{self, MEMO_HEADER};
use zeroize::Zeroizing;

/// Paid on top of each link, so its claimer receives exactly the amount (the app's CLAIM_FEE).
const CLAIM_FEE: u64 = 10_000;
/// Links per transaction. ZIP 218 allows 330 Ironwood actions a block, from NU7
/// and still at NU8; 100 leaves room for the spends, the change and others'
/// transactions in the same block.
// ponytail: native proof memory at 100 outputs is unmeasured; lower it if proving runs out.
const BATCH: usize = 100;
/// The memo's 512 bytes less its 73-byte header (the app's DESCRIPTION_BYTES).
const DESCRIPTION_BYTES: usize = 512 - 73;

struct Link {
    url: String,
    address: ZcashAddress,
    memo: MemoBytes,
}

#[tokio::main]
async fn main() -> Result<()> {
    let (network, net, default_server) = match std::env::args().nth(1).as_deref() {
        Some("main") => (Network::MainNetwork, "main", "https://zec.rocks:443"),
        Some("test") | None => (
            Network::TestNetwork,
            "test",
            "https://testnet.zec.rocks:443",
        ),
        Some(other) => bail!("the network is main or test, not {other}"),
    };
    let server = std::env::var("PAYLINKS_SERVER").unwrap_or(default_server.into());
    let app_url =
        std::env::var("PAYLINKS_APP_URL").unwrap_or("https://app.zillions.money/".into());
    println!("Network: {net}, lightwalletd: {server}, links to: {app_url}claim");

    let phrase = Zeroizing::new(rpassword::prompt_password("Seed phrase (hidden): ")?);
    let mnemonic = Mnemonic::<English>::from_phrase(phrase.trim())
        .map_err(|e| anyhow!("not a seed phrase: {e}"))?;
    let seed = SecretVec::new(mnemonic.to_seed("").to_vec());
    // The Keychain account's index: links sealed to another one can't be shown again or cancelled.
    let hd_index: u32 = match ask("Account index [0]: ")?.as_str() {
        "" => 0,
        n => n.parse().context("not an account index")?,
    };

    let mut client = CompactTxStreamerClient::connect(server).await?;
    let mut db = WalletDb::for_path(
        ":memory:",
        network,
        SystemClock,
        rand_core::UnwrapErr(getrandom::SysRng),
    )?;
    init_wallet_db(&mut db, None).map_err(|e| anyhow!("wallet init: {e}"))?;
    // No transparent address is ever asked of the server: links spend Ironwood only.
    db.set_transparent_ledger_mode(TransparentLedgerMode::PrivateRequired);

    // Ironwood notes can't predate the pool, so its activation is the birthday.
    let ironwood = network.activation_height(NetworkUpgrade::Nu6_3).unwrap();
    let tree_state = client
        .get_tree_state(block_id(ironwood - 1))
        .await?
        .into_inner();
    let birthday = AccountBirthday::from_treestate(tree_state, None)
        .map_err(|e| anyhow!("birthday: {e:?}"))?;
    let (account, usk) = db.import_account_hd(
        "paylinks",
        &seed,
        zip32::AccountId::try_from(hd_index).map_err(|_| anyhow!("account index out of range"))?,
        &birthday,
        None,
    )?;

    let cache = MemoryCache::default();
    sync(&mut client, &network, &cache, &mut db).await?;
    let spendable = ironwood_spendable(&db, account.id())?;
    println!("Spendable in Ironwood: {} ZEC", zec(spendable));

    let amount = parse_zec(&ask("ZEC per link: ")?)?;
    let count: usize = ask("Number of links: ")?.parse().context("not a number")?;
    let description = ask("Description (optional, the claimer sees it): ")?;
    if count == 0 || amount == 0 {
        bail!("nothing to create");
    }
    if description.len() > DESCRIPTION_BYTES {
        bail!("the description is over {DESCRIPTION_BYTES} bytes");
    }
    let batches = count.div_ceil(BATCH);
    // ZIP 317: 5,000 zat an action; each batch is its links, its change and
    // usually fewer spends than that.
    let fees = 5_000 * (count + batches) as u64;
    let total = count as u64 * (amount + CLAIM_FEE) + fees;
    println!(
        "{count} links of {} ZEC in {batches} transaction(s): {} ZEC with claim fees and about {} ZEC network fee.",
        zec(amount),
        zec(total),
        zec(fees)
    );
    if total > spendable {
        println!("That's more than is spendable now; later batches wait for change.");
    }
    if ask("Type yes to create them: ")? != "yes" {
        bail!("cancelled");
    }

    // The note lands at or after this size, so claimers start reading there.
    let tree_size = client
        .get_block(block_id(db.chain_height()?.context("not synced")?))
        .await?
        .into_inner()
        .chain_metadata
        .context("the server sent no tree sizes")?
        .ironwood_commitment_tree_size;
    let created_at = SystemTime::now().duration_since(UNIX_EPOCH)?.as_secs();
    let links = (0..count)
        .map(|_| {
            new_link(
                &network,
                net,
                &seed,
                hd_index,
                amount,
                &description,
                tree_size,
                created_at,
                &app_url,
            )
        })
        .collect::<Result<Vec<_>>>()?;

    // Written before any broadcast: a crash or a failed batch can't lose a funded link.
    let path = format!("paylinks-{created_at}.csv");
    let mut file = OpenOptions::new()
        .write(true)
        .create_new(true)
        .mode(0o600)
        .open(&path)?;
    writeln!(file, "link,amount,description")?;
    for link in &links {
        writeln!(file, "{},{},{}", link.url, zec(amount), csv(&description))?;
    }
    file.sync_all()?;
    println!("Links saved to {path}. Anyone with the file can claim them.");

    let prover = LocalTxProver::bundled();
    let keys = SpendingKeys::from_unified_spending_key(usk);
    let change = SingleOutputChangeStrategy::<StandardFeeRule, _>::new(
        StandardFeeRule::Zip317,
        None,
        ShieldedPool::Ironwood,
        DustOutputPolicy::default(),
    );
    // Spending Orchard would put its amounts on-chain (product.md 1).
    let only_ironwood = SpendPolicy::shielded_pools([ShieldedPool::Ironwood]);
    for (i, batch) in links.chunks(BATCH).enumerate() {
        let payments = batch
            .iter()
            .map(|l| {
                Payment::new(
                    l.address.clone(),
                    Some(Zatoshis::from_u64(amount + CLAIM_FEE)?),
                    Some(l.memo.clone()),
                    None,
                    None,
                    vec![],
                )
                .map_err(|e| anyhow!("{e}"))
            })
            .collect::<Result<Vec<_>>>()?;
        let request = TransactionRequest::new(payments).map_err(|e| anyhow!("{e}"))?;
        let first = i * BATCH + 1;
        let last = first + batch.len() - 1;

        // A later batch waits for the previous one's change to be mined.
        let mut tries = 0;
        let proposal = loop {
            match propose_transfer::<_, _, _, _, std::convert::Infallible>(
                &mut db,
                &network,
                account.id(),
                &GreedyInputSelector::new(),
                &change,
                request.clone(),
                ConfirmationsPolicy::MIN,
                &only_ironwood,
                None,
                None,
            ) {
                Ok(p) => break p,
                Err(e) if i > 0 && tries < 40 => {
                    tries += 1;
                    println!("Links {first}–{last}: waiting for change ({e})");
                    tokio::time::sleep(Duration::from_secs(25)).await;
                    sync(&mut client, &network, &cache, &mut db).await?;
                }
                Err(e) => bail!(
                    "links {first}–{last} not funded: {e}. Links from {first} on hold nothing."
                ),
            }
        };
        println!("Links {first}–{last}: proving…");
        // OVK: Sender, so the app's sync opens these outputs and finds the links.
        let txids = create_proposed_transactions::<
            _,
            _,
            std::convert::Infallible,
            _,
            std::convert::Infallible,
            _,
        >(
            &mut db,
            &network,
            &prover,
            &prover,
            &keys,
            OvkPolicy::Sender,
            &proposal,
            None,
        )
        .map_err(|e| anyhow!("links {first}–{last} not funded: {e}"))?;
        for txid in txids {
            let tx = db
                .get_transaction(txid)?
                .context("built transaction missing")?;
            let mut data = vec![];
            tx.write(&mut data)?;
            let sent = client
                .send_transaction(RawTransaction { data, height: 0 })
                .await?
                .into_inner();
            if sent.error_code != 0 {
                bail!("links {first}–{last} not broadcast: {}", sent.error_message);
            }
            println!("Links {first}–{last}: broadcast {txid}");
        }
    }
    println!("Done: {count} links in {path}.");
    Ok(())
}

#[allow(clippy::too_many_arguments)]
fn new_link(
    network: &Network,
    net: &str,
    seed: &SecretVec<u8>,
    hd_index: u32,
    amount: u64,
    description: &str,
    tree_size: u32,
    created_at: u64,
    app_url: &str,
) -> Result<Link> {
    let key = Zeroizing::new(link::new_key());
    let info = link::info(network, key.as_slice()).map_err(|e| anyhow!(e))?;
    let sealed = link::seal(network, seed.expose_secret(), hd_index, key.as_slice())
        .map_err(|e| anyhow!(e))?;
    let mut memo = MEMO_HEADER.to_vec();
    memo.extend(hex::decode(&info.nk)?);
    memo.extend(sealed);
    memo.extend(description.as_bytes());
    // The app's linkUrl: URLSearchParams in this order, `d` only when set.
    let mut fields = form_urlencoded::Serializer::new(String::new());
    fields
        .append_pair("v", "1")
        .append_pair(
            "k",
            &base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(key.as_slice()),
        )
        .append_pair("a", &zec(amount))
        .append_pair("s", &tree_size.to_string())
        .append_pair("n", net)
        .append_pair("t", &created_at.to_string());
    if !description.is_empty() {
        fields.append_pair("d", description);
    }
    Ok(Link {
        url: format!("{app_url}claim#{}", fields.finish()),
        address: ZcashAddress::try_from_encoded(&info.address)?,
        memo: MemoBytes::from_bytes(&memo).map_err(|e| anyhow!("{e:?}"))?,
    })
}

async fn sync(
    client: &mut CompactTxStreamerClient<tonic::transport::Channel>,
    network: &Network,
    cache: &MemoryCache,
    db: &mut Db,
) -> Result<()> {
    println!("Syncing…");
    // ponytail: every shielded pool is downloaded. The scanner checks each
    // pool's tree size per block, so lightwalletd's poolTypes pruning breaks it;
    // a pruning-aware scanner or zcrawler's Ironwood chunks would be the fix.
    zcash_client_backend::sync::run(client, network, cache, db, 1_000)
        .await
        .map_err(|e| anyhow!("sync: {e}"))
}

type Db =
    WalletDb<rusqlite::Connection, Network, SystemClock, rand_core::UnwrapErr<getrandom::SysRng>>;

fn ironwood_spendable(db: &Db, account: <Db as WalletRead>::AccountId) -> Result<u64> {
    let summary = db
        .get_wallet_summary(ConfirmationsPolicy::MIN)?
        .context("not synced")?;
    Ok(summary
        .account_balances()
        .get(&account)
        .map_or(0, |b| b.ironwood_balance().spendable_value().into_u64()))
}

fn block_id(height: BlockHeight) -> BlockId {
    BlockId {
        height: u32::from(height).into(),
        hash: vec![],
    }
}

fn ask(prompt: &str) -> Result<String> {
    print!("{prompt}");
    std::io::stdout().flush()?;
    let mut line = String::new();
    std::io::stdin().read_line(&mut line)?;
    Ok(line.trim().to_string())
}

/// The app's zatoshiToZec: no trailing zeros, no point for whole amounts.
fn zec(zat: u64) -> String {
    let frac = format!("{:08}", zat % 100_000_000);
    let frac = frac.trim_end_matches('0');
    if frac.is_empty() {
        format!("{}", zat / 100_000_000)
    } else {
        format!("{}.{frac}", zat / 100_000_000)
    }
}

fn parse_zec(text: &str) -> Result<u64> {
    let (whole, frac) = text.split_once('.').unwrap_or((text, ""));
    if frac.len() > 8 || !(whole.chars().chain(frac.chars())).all(|c| c.is_ascii_digit()) {
        bail!("not a ZEC amount: {text}");
    }
    let whole: u64 = if whole.is_empty() { 0 } else { whole.parse()? };
    let frac: u64 = format!("{frac:0<8}").parse()?;
    whole
        .checked_mul(100_000_000)
        .and_then(|w| w.checked_add(frac))
        .context("amount too large")
}

fn csv(field: &str) -> String {
    if field.contains([',', '"', '\n', '\r']) {
        format!("\"{}\"", field.replace('"', "\"\""))
    } else {
        field.to_string()
    }
}

/// Compact blocks between download and scan; `sync::run` deletes them once scanned.
#[derive(Default)]
struct MemoryCache(Mutex<BTreeMap<u32, CompactBlock>>);

impl BlockSource for MemoryCache {
    type Error = std::convert::Infallible;

    fn with_blocks<F, WalletErrT>(
        &self,
        from_height: Option<BlockHeight>,
        limit: Option<usize>,
        mut with_block: F,
    ) -> Result<(), chain_error::Error<WalletErrT, Self::Error>>
    where
        F: FnMut(&CompactBlock) -> Result<(), chain_error::Error<WalletErrT, Self::Error>>,
    {
        let blocks = self.0.lock().unwrap();
        let from = from_height.map_or(0, u32::from);
        for block in blocks
            .range(from..)
            .map(|(_, b)| b)
            .take(limit.unwrap_or(usize::MAX))
        {
            with_block(block)?;
        }
        Ok(())
    }
}

#[async_trait]
impl BlockCache for MemoryCache {
    fn get_tip_height(
        &self,
        range: Option<&ScanRange>,
    ) -> Result<Option<BlockHeight>, Self::Error> {
        let blocks = self.0.lock().unwrap();
        let tip = match range {
            Some(r) => blocks
                .range(u32::from(r.block_range().start)..u32::from(r.block_range().end))
                .next_back(),
            None => blocks.iter().next_back(),
        };
        Ok(tip.map(|(h, _)| BlockHeight::from_u32(*h)))
    }

    async fn read(&self, range: &ScanRange) -> Result<Vec<CompactBlock>, Self::Error> {
        let blocks = self.0.lock().unwrap();
        Ok(blocks
            .range(u32::from(range.block_range().start)..u32::from(range.block_range().end))
            .map(|(_, b)| b.clone())
            .collect())
    }

    async fn insert(&self, compact_blocks: Vec<CompactBlock>) -> Result<(), Self::Error> {
        let mut blocks = self.0.lock().unwrap();
        for block in compact_blocks {
            blocks.insert(block.height as u32, block);
        }
        Ok(())
    }

    async fn delete(&self, range: ScanRange) -> Result<(), Self::Error> {
        let mut blocks = self.0.lock().unwrap();
        blocks.retain(|h, _| !range.block_range().contains(&BlockHeight::from_u32(*h)));
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn amounts_round_trip_as_the_app_writes_them() {
        assert_eq!(zec(50_000_000), "0.5");
        assert_eq!(zec(100_000_000), "1");
        assert_eq!(zec(1), "0.00000001");
        assert_eq!(parse_zec("0.5").unwrap(), 50_000_000);
        assert_eq!(parse_zec("1").unwrap(), 100_000_000);
        assert!(parse_zec("0.000000001").is_err());
        assert!(parse_zec("1e3").is_err());
    }

    #[test]
    fn a_link_matches_the_app_format() {
        let seed = SecretVec::new(vec![7; 64]);
        let link = new_link(
            &Network::TestNetwork,
            "test",
            &seed,
            0,
            50_000_000,
            "Café, 1",
            42,
            1_700_000_000,
            "https://example.app/",
        )
        .unwrap();
        assert!(link.url.starts_with("https://example.app/claim#v=1&k="));
        assert!(link
            .url
            .ends_with("&a=0.5&s=42&n=test&t=1700000000&d=Caf%C3%A9%2C+1"));
        let memo = link.memo.as_slice();
        assert_eq!(&memo[..9], MEMO_HEADER);
        assert!(memo[73..].starts_with("Café, 1".as_bytes()));
    }
}
