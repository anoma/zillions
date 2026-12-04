import walletPreview from "../../assets/onboarding/zillions-keychain-start.png";
import { ExternalLinkIcon } from "../../icons/ExternalLinkIcon";
import { extensionUrl } from "../../lib/urls";
import { ActionButton } from "../ui/ActionButton";
import { StepDots } from "./StepDots";

/** First visit, no Keychain installed. */
export function Welcome() {
  return (
    <div className="absolute inset-0 overflow-auto flex px-6 py-12">
      <div className="m-auto flex flex-col items-center text-center font-montserrat animate-fade-in">
        <StepDots step={1} total={2} />
        <h1 className="mt-5 font-montaga text-4xl lg:text-5xl">
          Your Zillions start here
        </h1>
        <p className="mt-5 max-w-md font-montaga text-sm leading-5">
          Zillions is a sleek, modern wallet designed from the ground up to
          provide the best possible experience for Zcash holders.
        </p>
        <img src={walletPreview} alt="" className="max-w-full w-[538px] mt-4" />
        <p className="mt-3 max-w-[452px] text-xs leading-5">
          Create a new Zcash wallet or import your OG account with Zillions
          Keychain, then connect to the Zillions web wallet to easily manage
          your ZEC, send and receive payments, and make private transactions.
        </p>
        <ActionButton
          href={extensionUrl}
          target="_blank"
          rel="noreferrer"
          size="sm"
          borderRadius="lg"
          icon={<ExternalLinkIcon className="size-3.5" />}
          iconPosition="right"
          className="mt-7 w-full max-w-[410px] pl-6 pr-10"
        >
          Download the keychain extension to get started
        </ActionButton>
        <p className="mt-5 max-w-[304px] text-[10px] leading-4">
          You may need to refresh this page once you have downloaded the
          keychain
        </p>
      </div>
    </div>
  );
}
