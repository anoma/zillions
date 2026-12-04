// Address formats per 1Click blockchain. These check shape only (prefix,
// alphabet, length); checksums aren't verified, so 1Click has the last word.

const BASE58 = "1-9A-HJ-NP-Za-km-z";
const BECH32 = "qpzry9x8gf2tvdw0s3jn54khce6mua7l";

/** Bech32 is all one case; checking the lowercase form covers both. */
function bech32(prefix: string, min: number, max: number) {
  const re = new RegExp(`^${prefix}1[${BECH32}]{${min},${max}}$`);
  return (address: string) =>
    (address === address.toLowerCase() || address === address.toUpperCase()) &&
    re.test(address.toLowerCase());
}

const pattern = (re: RegExp) => (address: string) => re.test(address);
const anyOf =
  (...checks: ((address: string) => boolean)[]) =>
  (address: string) =>
    checks.some((check) => check(address));

/** 0x and 40 hex digits. Mixed-case checksums aren't verified. */
export const isEvmAddress = pattern(/^0x[0-9a-fA-F]{40}$/);

/** 32 to 44 base58 characters: a 32-byte key. The bytes aren't decoded. */
export const isSolanaAddress = pattern(new RegExp(`^[${BASE58}]{32,44}$`));

/** Base58 with a leading version character, as UTXO chains use. */
const base58Check = (first: string, min = 25, max = 34) =>
  pattern(new RegExp(`^[${first}][${BASE58}]{${min - 1},${max - 1}}$`));

const isBitcoinAddress = anyOf(base58Check("13"), bech32("bc", 39, 59));

/**
 * Named accounts like "alice.near" (people hold sub-accounts of a top-level
 * name), or 64-hex implicit accounts.
 */
const isNearAddress = anyOf(
  pattern(/^(?=.{2,64}$)(([a-z\d]+[-_])*[a-z\d]+\.)+([a-z\d]+[-_])*[a-z\d]+$/),
  pattern(/^[0-9a-f]{64}$/),
);

/** Aptos-style: 0x and up to 64 hex digits. */
const isMoveAddress = pattern(/^0x[0-9a-fA-F]{1,64}$/);

const VALIDATORS: Record<string, (address: string) => boolean> = {
  abs: isEvmAddress,
  adi: isEvmAddress,
  aleo: bech32("aleo", 58, 58),
  aptos: isMoveAddress,
  arb: isEvmAddress,
  avax: isEvmAddress,
  base: isEvmAddress,
  bch: anyOf(
    base58Check("13"),
    pattern(/^(bitcoincash:)?[qp][02-9ac-hj-np-z]{41}$/),
  ),
  bera: isEvmAddress,
  bsc: isEvmAddress,
  btc: isBitcoinAddress,
  cardano: bech32("addr", 50, 110),
  dash: base58Check("X7", 34, 34),
  doge: base58Check("DA9", 34, 34),
  eth: isEvmAddress,
  fogo: isSolanaAddress,
  gnosis: isEvmAddress,
  hlevm: isEvmAddress,
  hood: isEvmAddress,
  hypercore: isEvmAddress,
  ltc: anyOf(base58Check("LM3"), bech32("ltc", 39, 59)),
  monad: isEvmAddress,
  movement: isMoveAddress,
  near: isNearAddress,
  op: isEvmAddress,
  plasma: isEvmAddress,
  pol: isEvmAddress,
  scroll: isEvmAddress,
  sol: isSolanaAddress,
  starknet: isMoveAddress,
  stellar: pattern(/^G[A-Z2-7]{55}$/),
  sui: pattern(/^0x[0-9a-fA-F]{64}$/),
  ton: pattern(/^(-1|0):[0-9a-fA-F]{64}$|^[A-Za-z0-9_-]{48}$/),
  tron: base58Check("T", 34, 34),
  xlayer: isEvmAddress,
  xrp: pattern(/^r[1-9A-HJ-NP-Za-km-z]{24,34}$/),
  zec: anyOf(base58Check("t", 35, 35), bech32("u", 100, 300)),
};

/**
 * Whether `address` has the shape of an address on `blockchain` (a 1Click
 * id). Blockchains without a known format accept anything.
 */
export function isAddressOn(blockchain: string, address: string) {
  return VALIDATORS[blockchain]?.(address) ?? true;
}
