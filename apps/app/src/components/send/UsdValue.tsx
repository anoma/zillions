import { useZecUsdPrice } from "../../hooks/useZecUsdPrice";
import { scaledBigIntMul, scaledBigIntScale } from "../../lib/utils";

const usd = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
});

/** `zat` in US dollars, under the amount; the line keeps its height while the price loads. */
export function UsdValue({ zat }: { zat: bigint }) {
  const price = useZecUsdPrice();
  const cents =
    price && scaledBigIntScale(scaledBigIntMul([zat, 8], price), 2)[0];
  return (
    <p className="h-4 text-xs font-medium text-center text-gray-500">
      {cents !== undefined && usd.format(Number(cents) / 100)}
    </p>
  );
}
