import { useEffect, useRef } from "react";
import keychainApproval from "../../assets/onboarding/keychain-approval.webp";
import { ActionButton } from "../ui/ActionButton";
import { StepDots } from "./StepDots";

/** Keychain installed, site not connected: with `askOnArrival`, asks right away, so the user only has to approve. */
export function ConnectKeychain({
  onConnect,
  askOnArrival,
}: {
  onConnect: () => Promise<void>;
  askOnArrival: boolean;
}) {
  // StrictMode reruns effects; a second request would open a second window.
  const asked = useRef(false);
  useEffect(() => {
    if (!askOnArrival || asked.current) return;
    asked.current = true;
    onConnect().catch(console.error);
  }, [onConnect, askOnArrival]);

  return (
    <div className="absolute inset-0 overflow-auto flex px-6 py-12">
      <div className="m-auto flex flex-col items-center text-center animate-fade-in">
        <StepDots step={2} total={2} />
        <h1 className="mt-10 font-montaga text-4xl lg:text-5xl">
          Connect Zillions Keychain
        </h1>
        <p className="mt-6 max-w-[275px] text-xs leading-5">
          Approve the connection in the Zillions Keychain extension window.
        </p>
        <img
          src={keychainApproval}
          alt="The Keychain window asking to approve app.zillions.money"
          className="mt-2 w-[238px]"
        />
        <p className="text-xs leading-5">
          Once you approve, Zillions will launch.
        </p>
        {askOnArrival ? (
          <button
            type="button"
            onClick={() => onConnect().catch(console.error)}
            className="mt-6 text-[10px] text-gray-500 underline underline-offset-2 hover:text-black cursor-pointer"
          >
            Didn't see the window? Open it again
          </button>
        ) : (
          <ActionButton
            type="button"
            size="sm"
            className="mt-6 w-56"
            backgroundColor="black"
            textColor="surface"
            onClick={() => onConnect().catch(console.error)}
          >
            Connect
          </ActionButton>
        )}
      </div>
    </div>
  );
}
