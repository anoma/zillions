import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { AbstractIcon } from "../../icons/AbstractIcon";
import { AdiIcon } from "../../icons/AdiIcon";
import { AleoIcon } from "../../icons/AleoIcon";
import { AptosIcon } from "../../icons/AptosIcon";
import { ArbitrumIcon } from "../../icons/ArbitrumIcon";
import { AvalancheIcon } from "../../icons/AvalancheIcon";
import { BaseIcon } from "../../icons/BaseIcon";
import { BerachainIcon } from "../../icons/BerachainIcon";
import { BitcoinCashIcon } from "../../icons/BitcoinCashIcon";
import { BitcoinIcon } from "../../icons/BitcoinIcon";
import { BnbIcon } from "../../icons/BnbIcon";
import { CardanoIcon } from "../../icons/CardanoIcon";
import { DashIcon } from "../../icons/DashIcon";
import { DogecoinIcon } from "../../icons/DogecoinIcon";
import { EthereumIcon } from "../../icons/EthereumIcon";
import { FogoIcon } from "../../icons/FogoIcon";
import { GnosisIcon } from "../../icons/GnosisIcon";
import { HyperliquidIcon } from "../../icons/HyperliquidIcon";
import { LitecoinIcon } from "../../icons/LitecoinIcon";
import { MidenIcon } from "../../icons/MidenIcon";
import { MonadIcon } from "../../icons/MonadIcon";
import { MovementIcon } from "../../icons/MovementIcon";
import { NearIcon } from "../../icons/NearIcon";
import { OkxIcon } from "../../icons/OkxIcon";
import { OptimismIcon } from "../../icons/OptimismIcon";
import { PearlIcon } from "../../icons/PearlIcon";
import { PlasmaIcon } from "../../icons/PlasmaIcon";
import { PolygonIcon } from "../../icons/PolygonIcon";
import { QuantusIcon } from "../../icons/QuantusIcon";
import { RobinhoodChainIcon } from "../../icons/RobinhoodChainIcon";
import { ScrollIcon } from "../../icons/ScrollIcon";
import { SolanaIcon } from "../../icons/SolanaIcon";
import { StarknetIcon } from "../../icons/StarknetIcon";
import { StellarIcon } from "../../icons/StellarIcon";
import { SuiIcon } from "../../icons/SuiIcon";
import { ToncoinIcon } from "../../icons/ToncoinIcon";
import { TronIcon } from "../../icons/TronIcon";
import { UnknownIcon } from "../../icons/UnknownIcon";
import { XrpIcon } from "../../icons/XrpIcon";
import { ZcashIcon } from "../../icons/ZcashIcon";

// The default blockchain logo displayed when proper logo is not found
const UNKNOWN_BLOCKCHAIN_LOGO: React.JSX.Element = <UnknownIcon />;

// Map blockchains to logo paths
const blockchainLogos = new Map<string, React.JSX.Element>([
  [TokenResponse.blockchain.ADI, <AdiIcon />],
  [TokenResponse.blockchain.ALEO, <AleoIcon />],
  [TokenResponse.blockchain.APTOS, <AptosIcon />],
  [TokenResponse.blockchain.ARB, <ArbitrumIcon />],
  [TokenResponse.blockchain.AVAX, <AvalancheIcon />],
  [TokenResponse.blockchain.BASE, <BaseIcon />],
  [TokenResponse.blockchain.BCH, <BitcoinCashIcon />],
  [TokenResponse.blockchain.BERA, <BerachainIcon />],
  [TokenResponse.blockchain.BSC, <BnbIcon />],
  [TokenResponse.blockchain.BTC, <BitcoinIcon />],
  [TokenResponse.blockchain.CARDANO, <CardanoIcon />],
  [TokenResponse.blockchain.DASH, <DashIcon />],
  [TokenResponse.blockchain.DOGE, <DogecoinIcon />],
  [TokenResponse.blockchain.ETH, <EthereumIcon />],
  [TokenResponse.blockchain.GNOSIS, <GnosisIcon />],
  [TokenResponse.blockchain.HYPERCORE, <HyperliquidIcon />],
  [TokenResponse.blockchain.LTC, <LitecoinIcon />],
  [TokenResponse.blockchain.MONAD, <MonadIcon />],
  [TokenResponse.blockchain.MOVEMENT, <MovementIcon />],
  [TokenResponse.blockchain.NEAR, <NearIcon />],
  [TokenResponse.blockchain.OP, <OptimismIcon />],
  [TokenResponse.blockchain.PLASMA, <PlasmaIcon />],
  [TokenResponse.blockchain.POL, <PolygonIcon />],
  [TokenResponse.blockchain.SCROLL, <ScrollIcon />],
  [TokenResponse.blockchain.SOL, <SolanaIcon />],
  [TokenResponse.blockchain.STARKNET, <StarknetIcon />],
  [TokenResponse.blockchain.STELLAR, <StellarIcon />],
  [TokenResponse.blockchain.SUI, <SuiIcon />],
  [TokenResponse.blockchain.TON, <ToncoinIcon />],
  [TokenResponse.blockchain.TRON, <TronIcon />],
  [TokenResponse.blockchain.XLAYER, <OkxIcon />],
  [TokenResponse.blockchain.XRP, <XrpIcon />],
  [TokenResponse.blockchain.ZEC, <ZcashIcon />],
  // Chains the SDK's TokenResponse.blockchain enum doesn't list yet.
  ["abs", <AbstractIcon />],
  ["fogo", <FogoIcon />],
  ["hood", <RobinhoodChainIcon />],
  ["miden", <MidenIcon />],
  ["prl", <PearlIcon />],
  ["qtc", <QuantusIcon />],
]);

/** The logo of a 1Click blockchain, by its id (`eth`, `arb`, …). */
export function ChainIcon({ blockchain }: { blockchain: string }) {
  return blockchainLogos.get(blockchain) ?? UNKNOWN_BLOCKCHAIN_LOGO;
}
