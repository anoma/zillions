import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { base64ToBytes, bytesToBase64 } from "@zillions/keychain-types";
import initZcore, { link_info, new_link_key } from "@zillions/zcore";
import { useEffect, useMemo, useState } from "react";
import { keychain } from "../lib/keychain/keychain";
import {
  CLAIM_FEE,
  linkMemo,
  linkUrl,
  type ClaimLink,
} from "../lib/paymentLink";
import { fetchTreeSizes } from "../lib/wallet/chain/indexer";
import { claimLink, linkStatus } from "../lib/wallet/claim";
import { NETWORK } from "../lib/wallet/config";
import { useAccount } from "./useAccount";
import type { useSend } from "./useSend";
import { useSubmitStage } from "./useSubmitStage";
import { useWallet } from "./useWallet";

type NewLink = { key: Uint8Array; address: string; nk: string };

/** Most links one round makes: payment-links.md, why 50. */
export const MAX_LINKS = 50;

/**
 * `count` new payment links' keys, made as the count grows and kept for the
 * mount, so toggling or editing the form keeps the same links. Held in
 * memory only; undefined until all `count` are made.
 */
export function useNewLinks(count: number) {
  const [links, setLinks] = useState<NewLink[]>([]);
  const missing = Math.max(0, count - links.length);

  useEffect(() => {
    if (missing === 0) return;
    let live = true;
    initZcore().then(() => {
      const made = Array.from({ length: missing }, () => {
        const key = new_link_key();
        const info = link_info(NETWORK, key) as { address: string; nk: string };
        return { key, ...info };
      });
      if (live) setLinks((links) => [...links, ...made]);
    });
    return () => {
      live = false;
    };
  }, [missing]);

  return links.length >= count ? links.slice(0, count) : undefined;
}

type LinkDraft = Omit<
  Parameters<typeof linkUrl>[0],
  "base" | "createdAt" | "key"
> & { keys: Uint8Array[] };

const appBase = () => `${window.location.origin}${import.meta.env.BASE_URL}`;

/**
 * Funds `links` through `send`, in one transaction: the Keychain seals each
 * key into its own output's memo, so the sender's seed alone can show it
 * again. `shared` holds the links to share, there as soon as the Keychain
 * approves the funding, while it's still proved and broadcast; the mutation
 * settles once the funding is broadcast.
 */
export function useCreateLink(send: ReturnType<typeof useSend>) {
  const [draft, setDraft] = useState<LinkDraft>();
  const mutation = useMutation({
    mutationFn: async ({
      links,
      from,
      amount,
      description,
    }: {
      links: NewLink[];
      from: "shielded" | "transparent";
      amount: bigint;
      description: string;
    }) => {
      const zc = keychain();
      if (typeof zc.sealLinkKey !== "function") {
        throw new Error("Update the Keychain to create payment links");
      }
      const payees = [];
      for (const link of links) {
        const sealed = base64ToBytes(
          await zc.sealLinkKey(bytesToBase64(link.key)),
        );
        payees.push({
          to: link.address,
          memoHex: linkMemo(link.nk, sealed, description),
        });
      }
      // Read before funding, so the notes land at or after it.
      const { ironwood } = await fetchTreeSizes();
      setDraft({
        keys: links.map((link) => link.key),
        amount,
        treeSize: ironwood,
        network: NETWORK,
        description,
      });
      const [first, ...also] = payees;
      return send.mutateAsync({
        from,
        ...first,
        also,
        amount: amount + CLAIM_FEE,
        shown: {
          tx_type: "Sent",
          value: -amount * BigInt(links.length),
          from: { pool: from },
          to: { address: first.to },
          memo: description || undefined,
          link: true,
          ...(links.length > 1 && { links: links.length }),
        },
      });
    },
  });

  // Any stage past the Keychain's approval means the user approved it.
  const approved = send.stages.find(
    ({ stage }) => stage !== "building" && stage !== "approval",
  );
  const shared = useMemo(() => {
    if (!draft || !approved) return undefined;
    const { keys, ...link } = draft;
    const urls = keys.map((key) =>
      linkUrl({
        ...link,
        key,
        base: appBase(),
        createdAt: Math.floor(approved.time / 1000),
      }),
    );
    return { urls, amount: draft.amount, description: draft.description };
  }, [draft, approved]);

  return { ...mutation, shared };
}

/**
 * The payment links transaction `txid` funded, and `reveal`, which asks the
 * Keychain to open them all in one approval. The links stay in memory only:
 * gone once the user leaves the page.
 */
export function useShowLink(
  {
    txid,
    timestamp,
    status,
  }: { txid: string; timestamp?: number; status?: string },
  enabled: boolean,
) {
  const wallet = useWallet();
  const fundings = useQuery(
    queryOptions({
      // By status: sync only knows the links once their funding is mined.
      queryKey: ["linksOf", wallet.id, txid, status],
      queryFn: () => wallet.linksOf(txid),
      enabled,
      staleTime: Infinity,
      retry: false,
    }),
  ).data;

  const reveal = useMutation({
    mutationFn: async () => {
      if (!fundings?.length) throw new Error("Not a payment link");
      const links = fundings.map(({ link }) => link!);
      const zc = keychain();
      if (typeof zc.openLinkKey !== "function") {
        throw new Error("Update the Keychain to show payment links again");
      }
      // One link keeps the call every Keychain with links has.
      const keys =
        links.length === 1
          ? [await zc.openLinkKey(links[0])]
          : typeof zc.openLinkKeys === "function"
            ? await zc.openLinkKeys(links)
            : undefined;
      if (keys?.length !== links.length) {
        throw new Error("Update the Keychain to show these links again");
      }
      await initZcore();
      return fundings.map((funding, i) => {
        const key = base64ToBytes(keys[i]);
        const { address } = link_info(NETWORK, key) as { address: string };
        // A key that doesn't hold the funded note would be a link to nothing.
        if (address !== funding.recipient) {
          throw new Error("This link doesn't match the payment it came from");
        }
        return linkUrl({
          base: appBase(),
          key,
          amount: BigInt(funding.value) - CLAIM_FEE,
          treeSize: funding.position,
          network: NETWORK,
          description: funding.memo ?? "",
          createdAt: timestamp ?? Math.floor(Date.now() / 1000),
        });
      });
    },
  });

  return {
    isLink: Boolean(fundings?.length),
    links: fundings?.length ?? 0,
    amount: fundings?.length ? BigInt(fundings[0].value) - CLAIM_FEE : 0n,
    description: fundings?.[0]?.memo,
    reveal,
  };
}

const linkStatusOf = (link: ClaimLink) =>
  queryOptions({
    queryKey: ["linkStatus", bytesToBase64(link.key), link.treeSize],
    queryFn: () => linkStatus(link.key, link.treeSize),
    // Until it's mined, look again each block or so.
    refetchInterval: (query) =>
      query.state.data?.state === "funding" ? 15_000 : false,
    retry: false,
  });

/** Where `link`'s money stands: on its way, claimable or gone. Works signed out. */
export const useLinkStatus = (link: ClaimLink) => useQuery(linkStatusOf(link));

/** Claims `link` into the connected account; a failed claim looks the link up again. */
export function useClaimLink(link: ClaimLink) {
  const account = useAccount().shielded.id;
  const queryClient = useQueryClient();
  const { stages, track } = useSubmitStage();
  const mutation = useMutation({
    mutationFn: async () => {
      const status = queryClient.getQueryData(linkStatusOf(link).queryKey);
      if (status?.state !== "claimable") throw new Error("Nothing to claim");
      track("building");
      return claimLink({
        account,
        key: link.key,
        note: status.note,
        onStage: track,
      });
    },
    onSettled: (_, error) => {
      track(undefined, error);
      // Someone may have claimed it first.
      if (error) queryClient.invalidateQueries(linkStatusOf(link));
    },
  });
  return { ...mutation, stages };
}
