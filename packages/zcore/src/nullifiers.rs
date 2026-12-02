//! Which of the wallet's notes were spent, read from the indexer's
//! `/nullifiers` chunks: whole chunks, so the indexer never learns which
//! nullifiers are ours.

use serde::Deserialize;
use vers_vecs::EliasFanoVec;
use wasm_bindgen::prelude::*;

/// The bytes of each nullifier a `/nullifiers` chunk serves: the first 8 are
/// its Elias-Fano key, the last 2 its suffix.
const NF_PREFIX_LEN: usize = 10;
const NF_KEY_LEN: usize = 8;

#[derive(Deserialize)]
struct CompressedPayload {
    ef: EliasFanoVec,
    suffixes: Vec<[u8; NF_PREFIX_LEN - NF_KEY_LEN]>,
}

/// A `/nullifiers` chunk: sorted and compressed once full, raw in chain order
/// while it is the tail.
#[derive(Deserialize)]
enum NfChunkBody {
    Compressed(CompressedPayload),
    Raw(Vec<[u8; NF_PREFIX_LEN]>),
}

#[derive(serde::Serialize, Debug, PartialEq)]
struct Hit {
    /// Which of the nullifiers asked, by index.
    nf: u32,
    /// Its index in the chunk: sorted in a full chunk, chain order in the tail.
    index: u32,
}

#[derive(serde::Serialize, Debug, PartialEq)]
struct NullifierCheck {
    hits: Vec<Hit>,
    /// How many nullifiers the chunk holds.
    count: u32,
    /// Whether the chunk is full, so it never changes; the tail chunk is not.
    frozen: bool,
}

fn check(body: &[u8], nullifiers: &[u8]) -> Result<NullifierCheck, String> {
    if nullifiers.len() % 32 != 0 {
        return Err("nullifiers must be 32 bytes each".into());
    }
    let body: NfChunkBody = postcard::from_bytes(body).map_err(|e| e.to_string())?;
    let find = |nf: &[u8]| match &body {
        NfChunkBody::Compressed(p) => {
            let key = u64::from_be_bytes(nf[..NF_KEY_LEN].try_into().unwrap());
            // Keys repeat when only the suffix differs, so `key`'s run is
            // bounded by ranks. Not by `get`: vers-vecs 1.10's misreads on wasm32.
            let end = key
                .checked_add(1)
                .map_or(p.ef.len(), |next| p.ef.rank(next) as usize);
            (p.ef.rank(key) as usize..end).find(|&i| p.suffixes[i] == nf[NF_KEY_LEN..NF_PREFIX_LEN])
        }
        NfChunkBody::Raw(prefixes) => prefixes.iter().position(|p| p[..] == nf[..NF_PREFIX_LEN]),
    };
    let hits = nullifiers
        .chunks_exact(32)
        .enumerate()
        .filter_map(|(i, nf)| {
            find(nf).map(|index| Hit {
                nf: i as u32,
                index: index as u32,
            })
        })
        .collect();
    let (count, frozen) = match &body {
        NfChunkBody::Compressed(p) => (p.ef.len(), true),
        NfChunkBody::Raw(prefixes) => (prefixes.len(), false),
    };
    Ok(NullifierCheck {
        hits,
        count: count as u32,
        frozen,
    })
}

/// Which of `nullifiers` (each 32 bytes, concatenated) a `/nullifiers` chunk
/// holds, matched on the 10 bytes it serves. Returns `{ hits: [{ nf, index }],
/// count, frozen }`: `nf` indexes into `nullifiers`, `index` into the chunk; a
/// chunk that isn't `frozen` is the tail.
#[wasm_bindgen]
pub fn nullifiers_spent(body: &[u8], nullifiers: &[u8]) -> Result<JsValue, JsError> {
    let check = check(body, nullifiers).map_err(|e| JsError::new(&e))?;
    serde_wasm_bindgen::to_value(&check).map_err(|e| JsError::new(&e.to_string()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[derive(serde::Serialize)]
    struct EncodedPayload {
        ef: EliasFanoVec,
        suffixes: Vec<[u8; 2]>,
    }

    /// Encoded as the indexer encodes them; the variant index leads.
    fn compressed(mut prefixes: Vec<[u8; NF_PREFIX_LEN]>) -> Vec<u8> {
        prefixes.sort_unstable();
        let keys: Vec<u64> = prefixes
            .iter()
            .map(|p| u64::from_be_bytes(p[..8].try_into().unwrap()))
            .collect();
        let suffixes = prefixes.iter().map(|p| [p[8], p[9]]).collect();
        let payload = EncodedPayload {
            ef: EliasFanoVec::from_slice(&keys),
            suffixes,
        };
        [vec![0], postcard::to_allocvec(&payload).unwrap()].concat()
    }

    fn nf(prefix: [u8; NF_PREFIX_LEN], fill: u8) -> [u8; 32] {
        let mut nf = [fill; 32];
        nf[..NF_PREFIX_LEN].copy_from_slice(&prefix);
        nf
    }

    #[test]
    fn checks_compressed_and_raw_chunks() {
        let a = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
        // Same key as `a`, other suffix: the duplicate-key path.
        let b = [1, 2, 3, 4, 5, 6, 7, 8, 0, 1];
        let c = [200, 0, 0, 0, 0, 0, 0, 0, 0, 0];
        let missing = [1, 2, 3, 4, 5, 6, 7, 8, 9, 11];
        let asked = [nf(missing, 0), nf(a, 1), nf(c, 2)].concat();

        // Sorted: b, a, c.
        let full = check(&compressed(vec![c, a, b]), &asked).expect("compressed");
        let hits = vec![Hit { nf: 1, index: 1 }, Hit { nf: 2, index: 2 }];
        assert_eq!(
            full,
            NullifierCheck {
                hits,
                count: 3,
                frozen: true
            }
        );

        let mut raw = vec![1, 2];
        raw.extend(b);
        raw.extend(a);
        let tail = check(&raw, &asked).expect("raw");
        let hits = vec![Hit { nf: 1, index: 1 }];
        assert_eq!(
            tail,
            NullifierCheck {
                hits,
                count: 2,
                frozen: false
            }
        );

        assert!(check(&raw, &asked[..31]).is_err());
    }
}
