/**
 * A vote request, in one of two kinds. "cast": the votes the site asks to
 * cast, each proposal with the option picked or left for later, with the
 * voting weight; a passkey account approves in the passkey dialog, as its
 * spending key signs the delegation. "reveal": the site asks to show how the
 * account voted, which takes the password every time: how someone voted is
 * theirs alone. Reject closes the window, which fails the request.
 */
import { useContext, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";

import { passkeyErrorMessage } from "../../hardware/passkey-core";
import { signCeremony } from "../../hardware/passkey-view-parts";
import type { PendingVote } from "../../ipc/contract";
import { siteHost } from "../../popup/ui/Avatar";
import { Notice } from "../../popup/ui/Notice";
import { PasswordField } from "../../popup/ui/PasswordField";
import { ScreenHeader } from "../../popup/ui/ScreenHeader";
import { ClientContext } from "../ApprovalsApp";
import { closeCurrentTab } from "../closeCurrentTab";
import { DecisionBar } from "../ui/DecisionBar";
import { RequestCard } from "../ui/RequestCard";
import { useWallets } from "../ui/useWallets";
import { walletFor } from "../utils/accounts";
import { formatZec } from "../utils/format";

export const ApproveVote = () => {
  const client = useContext(ClientContext);
  const [params] = useSearchParams();
  const msgId = params.get("msgId") ?? "";
  const origin = params.get("origin") ?? "";
  const { accounts } = useWallets();
  const [vote, setVote] = useState<PendingVote>();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string>();

  useEffect(() => {
    client
      ?.queryVote(msgId)
      .then(setVote)
      .catch((e: unknown) => setError(e instanceof Error ? e.message : String(e)));
  }, [client, msgId]);

  const reveal = vote?.kind === "reveal";

  const approve = async (): Promise<void> => {
    try {
      const deviceData =
        vote?.device && JSON.stringify(await signCeremony(vote.device));
      await client?.submitVote(msgId, reveal ? { password } : { deviceData });
    } catch (e) {
      // Falls back to the message for anything that isn't a passkey's.
      setError(passkeyErrorMessage(e));
      return;
    }
    await closeCurrentTab();
  };

  const voting = vote?.choices.filter((c) => c.option).length ?? 0;

  return (
    <>
      <ScreenHeader title={reveal ? "Show your votes" : "Vote"} />
      <RequestCard
        origin={origin}
        accountLabel={reveal ? "Votes of" : "Voting with"}
        account={vote && walletFor(accounts, vote.signer)}
      />
      {vote && (
        <section aria-label="Poll" className="mt-4 rounded-xl border border-line bg-card">
          <div className="px-3.5 py-3">
            <p className="m-0 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              Poll
            </p>
            <p className="m-0 mt-0.5 text-sm font-semibold">{vote.poll.title}</p>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-line px-3.5 py-2.5 text-[12.5px]">
            <span className="font-medium text-muted">Voting weight</span>
            <span className="font-semibold tabular-nums">{formatZec(vote.weight)}</span>
          </div>
          <p className="m-0 border-t border-line px-3.5 py-2.5 text-[11.5px] leading-relaxed text-muted">
            ZEC in Ironwood at block {vote.poll.snapshotHeight.toLocaleString()}. The
            poll, its options and this weight are as {siteHost(origin)} listed them.
            No funds move and there is no fee.
          </p>
        </section>
      )}
      {vote && !reveal && (
        <section aria-label="Your votes" className="mt-4 rounded-xl border border-line bg-card">
          <ol className="m-0 list-none p-0">
            {vote.choices.map((c) => (
              <li
                key={c.proposal}
                className="border-t border-line px-3.5 py-2.5 first:border-t-0"
              >
                <p className="m-0 text-[11.5px] text-muted">{c.title}</p>
                <p
                  className={
                    c.option
                      ? "m-0 mt-0.5 text-[13px] font-semibold"
                      : "m-0 mt-0.5 text-[13px] text-muted"
                  }
                >
                  {c.option ? c.option.label : "No vote yet"}
                </p>
              </li>
            ))}
          </ol>
        </section>
      )}
      {vote && (
        <Notice tone={reveal ? "neutral" : "gold"} className="mt-4">
          {reveal
            ? `${siteHost(origin)} will show how you voted on ${vote.earlier} ${
                vote.earlier === 1 ? "proposal" : "proposals"
              }. It doesn't keep it.`
            : `Votes can't be changed once cast.${
                vote.earlier
                  ? ` Your ${vote.earlier} earlier ${
                      vote.earlier === 1 ? "vote stays" : "votes stay"
                    } as cast.`
                  : ""
              } Proposals without a vote can be voted on until the poll ends.`}
        </Notice>
      )}
      {reveal ? (
        <div className="mt-4">
          <PasswordField
            label="Password"
            value={password}
            error={error}
            onChange={(e) => {
              setPassword(e.target.value);
              setError(undefined);
            }}
          />
        </div>
      ) : (
        error && (
          <Notice tone="danger" className="mt-4">
            {error}
          </Notice>
        )
      )}
      <DecisionBar
        approveLabel={
          reveal
            ? "Show votes"
            : `Vote on ${voting} ${voting === 1 ? "proposal" : "proposals"}`
        }
        approveDisabled={!vote || (reveal && !password)}
        onApprove={approve}
        onReject={closeCurrentTab}
      />
    </>
  );
};
