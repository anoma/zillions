import { TokenResponse } from "@defuse-protocol/one-click-sdk-typescript";
import { twMerge } from "tailwind-merge";
import { cn } from "tailwind-variants";
import { AaveIcon } from "../../icons/AaveIcon";
import { AdiIcon } from "../../icons/AdiIcon";
import { AleoIcon } from "../../icons/AleoIcon";
import { AptosIcon } from "../../icons/AptosIcon";
import { ArbitrumIcon } from "../../icons/ArbitrumIcon";
import { AsterIcon } from "../../icons/AsterIcon";
import { AuroraIcon } from "../../icons/AuroraIcon";
import { AvalancheIcon } from "../../icons/AvalancheIcon";
import { BerachainIcon } from "../../icons/BerachainIcon";
import { BitcoinCashIcon } from "../../icons/BitcoinCashIcon";
import { BitcoinIcon } from "../../icons/BitcoinIcon";
import { BnbIcon } from "../../icons/BnbIcon";
import { BookOfMemeIcon } from "../../icons/BookOfMemeIcon";
import { BrettIcon } from "../../icons/BrettIcon";
import { CardanoIcon } from "../../icons/CardanoIcon";
import { ChainlinkIcon } from "../../icons/ChainlinkIcon";
import { CocaIcon } from "../../icons/CocaIcon";
import { CoinbaseWrappedBitcoinIcon } from "../../icons/CoinbaseWrappedBitcoinIcon";
import { ConsumerFiIcon } from "../../icons/ConsumerFiIcon";
import { CowProtocolIcon } from "../../icons/CowProtocolIcon";
import { DaiIcon } from "../../icons/DaiIcon";
import { DashIcon } from "../../icons/DashIcon";
import { DogecoinIcon } from "../../icons/DogecoinIcon";
import { DogwifhatIcon } from "../../icons/DogwifhatIcon";
import { EthenaUSDeIcon } from "../../icons/EthenaUSDeIcon";
import { EthereumIcon } from "../../icons/EthereumIcon";
import { FalconUSDfIcon } from "../../icons/FalconUSDfIcon";
import { FmsIcon } from "../../icons/FmsIcon";
import { FogoIcon } from "../../icons/FogoIcon";
import { FraxIcon } from "../../icons/FraxIcon";
import { GauntletIcon } from "../../icons/GauntletIcon";
import { GlobalDollarIcon } from "../../icons/GlobalDollarIcon";
import { GmxIcon } from "../../icons/GmxIcon";
import { GnosisIcon } from "../../icons/GnosisIcon";
import { HapiIcon } from "../../icons/HapiIcon";
import { HemiBitcoinIcon } from "../../icons/HemiBitcoinIcon";
import { InfinexIcon } from "../../icons/InfinexIcon";
import { IntellexIcon } from "../../icons/IntellexIcon";
import { KaitoIcon } from "../../icons/KaitoIcon";
import { KyberNetworkIcon } from "../../icons/KyberNetworkIcon";
import { LitecoinIcon } from "../../icons/LitecoinIcon";
import { MelaniaIcon } from "../../icons/MelaniaIcon";
import { MetaPoolIcon } from "../../icons/MetaPoolIcon";
import { MogCoinIcon } from "../../icons/MogCoinIcon";
import { MonadIcon } from "../../icons/MonadIcon";
import { MoneriumEURIcon } from "../../icons/MoneriumEURIcon";
import { MoneriumGBPIcon } from "../../icons/MoneriumGBPIcon";
import { MoonwellIcon } from "../../icons/MoonwellIcon";
import { MovementIcon } from "../../icons/MovementIcon";
import { NearIcon } from "../../icons/NearIcon";
import { NproIcon } from "../../icons/NproIcon";
import { OfficialTrumpIcon } from "../../icons/OfficialTrumpIcon";
import { OkxIcon } from "../../icons/OkxIcon";
import { OptimismIcon } from "../../icons/OptimismIcon";
import { PearlIcon } from "../../icons/PearlIcon";
import { PepeIcon } from "../../icons/PepeIcon";
import { PlasmaIcon } from "../../icons/PlasmaIcon";
import { PolygonIcon } from "../../icons/PolygonIcon";
import { PonsIcon } from "../../icons/PonsIcon";
import { PublicAIIcon } from "../../icons/PublicAIIcon";
import { PudgyPenguinsIcon } from "../../icons/PudgyPenguinsIcon";
import { QuantusIcon } from "../../icons/QuantusIcon";
import { RheaIcon } from "../../icons/RheaIcon";
import { SafeIcon } from "../../icons/SafeIcon";
import { ShibaInuIcon } from "../../icons/ShibaInuIcon";
import { SolanaIcon } from "../../icons/SolanaIcon";
import { SparkIcon } from "../../icons/SparkIcon";
import { Spx6900Icon } from "../../icons/Spx6900Icon";
import { StakedNearIcon } from "../../icons/StakedNearIcon";
import { StarknetIcon } from "../../icons/StarknetIcon";
import { SteakhouseIcon } from "../../icons/SteakhouseIcon";
import { StellarIcon } from "../../icons/StellarIcon";
import { SuiIcon } from "../../icons/SuiIcon";
import { SweatIcon } from "../../icons/SweatIcon";
import { TakeTwoIcon } from "../../icons/TakeTwoIcon";
import { TetherGoldIcon } from "../../icons/TetherGoldIcon";
import { TetherIcon } from "../../icons/TetherIcon";
import { ThorWalletIcon } from "../../icons/ThorWalletIcon";
import { ToncoinIcon } from "../../icons/ToncoinIcon";
import { TronIcon } from "../../icons/TronIcon";
import { TurboIcon } from "../../icons/TurboIcon";
import { UniswapIcon } from "../../icons/UniswapIcon";
import { UnknownIcon } from "../../icons/UnknownIcon";
import { UsadIcon } from "../../icons/UsadIcon";
import { USDCoinIcon } from "../../icons/USDCoinIcon";
import { Usdt0Icon } from "../../icons/Usdt0Icon";
import { VeniceIcon } from "../../icons/VeniceIcon";
import { WorldLibertyUSDIcon } from "../../icons/WorldLibertyUSDIcon";
import { WrappedBitcoinIcon } from "../../icons/WrappedBitcoinIcon";
import { WrappedStakedEtherIcon } from "../../icons/WrappedStakedEtherIcon";
import { XBtcIcon } from "../../icons/XBtcIcon";
import { XDaiIcon } from "../../icons/XDaiIcon";
import { XrpIcon } from "../../icons/XrpIcon";
import { ZcashIcon } from "../../icons/ZcashIcon";
import { ZhipuIcon } from "../../icons/ZhipuIcon";
import { ChainIcon } from "./ChainIcon";

// The default symbol logo displayed when proper logo is not found
const UNKNOWN_SYMBOL_LOGO: React.JSX.Element = <UnknownIcon />;

// Map cryptocurrency symbols to logo paths. Wrapped and bridged tokens share
// the logo of the asset they represent; vault shares show their curator's
// logo, and tokenised stocks their company's.
const symbolLogos = new Map<string, React.JSX.Element>([
  ["$WIF", <DogwifhatIcon />],
  ["AAVE", <AaveIcon />],
  ["ADA", <CardanoIcon />],
  ["ADI", <AdiIcon />],
  ["ALEO", <AleoIcon />],
  ["APT", <AptosIcon />],
  ["ARB", <ArbitrumIcon />],
  ["ASTER", <AsterIcon />],
  ["AURORA", <AuroraIcon />],
  ["AVAX", <AvalancheIcon />],
  ["BCH", <BitcoinCashIcon />],
  ["BERA", <BerachainIcon />],
  ["BNB", <BnbIcon />],
  ["BOME", <BookOfMemeIcon />],
  ["BRETT", <BrettIcon />],
  ["BTC", <BitcoinIcon />],
  ["cbBTC", <CoinbaseWrappedBitcoinIcon />],
  ["CFI", <ConsumerFiIcon />],
  ["COCA", <CocaIcon />],
  ["COW", <CowProtocolIcon />],
  ["DAI", <DaiIcon />],
  ["DASH", <DashIcon />],
  ["DOGE", <DogecoinIcon />],
  ["ETH", <EthereumIcon />],
  ["EURe", <MoneriumEURIcon />],
  ["FMS", <FmsIcon />],
  ["FOGO", <FogoIcon />],
  ["FRAX", <FraxIcon />],
  ["GBPe", <MoneriumGBPIcon />],
  ["GMX", <GmxIcon />],
  ["GNO", <GnosisIcon />],
  ["GRAM", <ToncoinIcon />],
  ["gtUSDCp", <GauntletIcon />],
  ["HAPI", <HapiIcon />],
  ["hemiBTC", <HemiBitcoinIcon />],
  ["INX", <InfinexIcon />],
  ["ITLX", <IntellexIcon />],
  ["KAITO", <KaitoIcon />],
  ["KNC", <KyberNetworkIcon />],
  ["LINK", <ChainlinkIcon />],
  ["LTC", <LitecoinIcon />],
  ["MELANIA", <MelaniaIcon />],
  ["MOG", <MogCoinIcon />],
  ["MON", <MonadIcon />],
  ["MOVE", <MovementIcon />],
  ["mpDAO", <MetaPoolIcon />],
  ["mwUSDC", <MoonwellIcon />],
  ["NEAR", <NearIcon />],
  ["NPRO", <NproIcon />],
  // Rhea's lent USDT, which 1Click prices as USDT.
  ["nrUsdt", <TetherIcon />],
  ["nTTWO", <TakeTwoIcon />],
  ["nZHIPU", <ZhipuIcon />],
  ["OKB", <OkxIcon />],
  ["OP", <OptimismIcon />],
  ["PENGU", <PudgyPenguinsIcon />],
  ["PEPE", <PepeIcon />],
  ["POL", <PolygonIcon />],
  ["PONS", <PonsIcon />],
  ["PRL", <PearlIcon />],
  ["PUBLIC", <PublicAIIcon />],
  ["QTC", <QuantusIcon />],
  ["RHEA", <RheaIcon />],
  ["SAFE", <SafeIcon />],
  ["SHIB", <ShibaInuIcon />],
  ["SOL", <SolanaIcon />],
  ["sparkUSDC", <SparkIcon />],
  ["SPX", <Spx6900Icon />],
  ["steakUSDC", <SteakhouseIcon />],
  ["stNEAR", <StakedNearIcon />],
  ["STRK", <StarknetIcon />],
  ["SUI", <SuiIcon />],
  ["SWEAT", <SweatIcon />],
  ["TITN", <ThorWalletIcon />],
  ["TRUMP", <OfficialTrumpIcon />],
  ["TRX", <TronIcon />],
  ["TURBO", <TurboIcon />],
  ["UNI", <UniswapIcon />],
  ["USAD", <UsadIcon />],
  ["USD1", <WorldLibertyUSDIcon />],
  ["USDC", <USDCoinIcon width={64} height={64} />],
  // Circle's USDCx (on Aleo, Movement and Miden) and sUSDC, which 1Click
  // prices as USDC.
  ["USDCx", <USDCoinIcon width={64} height={64} />],
  ["USDCX", <USDCoinIcon width={64} height={64} />],
  ["sUSDC", <USDCoinIcon width={64} height={64} />],
  ["USDe", <EthenaUSDeIcon />],
  ["USDf", <FalconUSDfIcon />],
  ["USDG", <GlobalDollarIcon />],
  ["USDT", <TetherIcon />],
  ["USDT0", <Usdt0Icon />],
  ["VVV", <VeniceIcon />],
  ["wBTC", <WrappedBitcoinIcon />],
  ["WBTC", <WrappedBitcoinIcon />],
  ["WETH", <EthereumIcon />],
  ["wNEAR", <NearIcon />],
  ["wstETH", <WrappedStakedEtherIcon />],
  ["XAUT", <TetherGoldIcon />],
  ["xBTC", <XBtcIcon />],
  ["xDAI", <XDaiIcon />],
  ["XLM", <StellarIcon />],
  ["XPL", <PlasmaIcon />],
  ["XRP", <XrpIcon />],
  ["ZEC", <ZcashIcon />],
]);

// 1Click marks some tokens with a parenthesised suffix, as in "BNB(DEPRECATED)",
// "XPL_(DEPRECATED)" or "BTC(OMNI)". They take the logo of the bare symbol.
function symbolLogo(symbol: string) {
  return (
    symbolLogos.get(symbol) ??
    symbolLogos.get(symbol.replace(/_?\(\w+\)$/, "")) ??
    UNKNOWN_SYMBOL_LOGO
  );
}

/** The logo of a cryptocurrency, by its 1Click symbol (`ETH`, `USDC`, …). */
export function SymbolIcon({ symbol }: { symbol: string }) {
  return symbolLogo(symbol);
}

// Construct an icon for the given token. Visually it contains two images:
// a small logo representing the blockchain on which the token resides, and
// a bigger logo representing the cryptocurrency. When a logo cannot be found
// a default logo is displayed.
export function TokenIcon({
  token,
  className,
}: {
  token: TokenResponse;
  className?: string;
}) {
  return (
    <div
      className={twMerge(
        "relative inline-flex size-16 [&_svg]:size-full",
        className,
      )}
    >
      {/* Main cryptocurrency logo */}
      {symbolLogo(token.symbol)}
      {/* Blockchain logo overlaid on bottom right */}
      <div
        className={cn(
          "absolute -bottom-1 -right-1 flex items-center justify-center w-[40%]",
          "aspect-square bg-white rounded-full overflow-hidden",
        )}
      >
        <ChainIcon blockchain={token.blockchain} />
      </div>
    </div>
  );
}
