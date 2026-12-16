/**
 * Content-script relay (ISOLATED world): receives `ProxyRequest`s posted by
 * the page provider (`window.zc`), forwards them to the background over the
 * typed `dapp/*` IPC channels, and posts the result back.
 *
 * The relay does NO origin gating itself — the background derives the origin
 * from the message sender and is the single source of truth for approval. The
 * relay holds no state and no storage.
 */
import type { BackgroundClient } from "../ipc/client";
import {
  ProxyMethod,
  ProxyRequest,
  ProxyRequestResponse,
  ProxyRequestTypes,
} from "./types";

/** The calls that open a Keychain window, or start seconds of proving. */
const NEEDS_USER: ReadonlySet<ProxyMethod> = new Set([
  "connect",
  "disconnect",
  "switchAccount",
  "sign",
  "openLinkKey",
  "openLinkKeys",
  "sendTransaction",
  "claimLink",
  "castVote",
  "revealVotes",
]);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null;

const relayMethod = async (
  client: BackgroundClient,
  method: ProxyMethod,
  args: unknown
): Promise<unknown> => {
  // A page the user has never clicked or typed in (a pop-under, a tab opened
  // behind) can't open windows. Sticky, not a fresh gesture: a site signs
  // after building the transaction, which can outlast one.
  if (NEEDS_USER.has(method) && !navigator.userActivation?.hasBeenActive) {
    throw new Error(
      `zc.${method} needs the user to interact with the page first`
    );
  }
  switch (method) {
    case "connect":
      return client.send("dapp/connect", {});
    case "disconnect":
      return client.send("dapp/disconnect", {});
    case "isConnected":
      return client.send("dapp/isConnected", {});
    case "isLocked":
      return client.send("dapp/isLocked", {});
    case "account":
      return client.send("dapp/account", {});
    case "switchAccount":
      return client.send("dapp/switchAccount", {});
    case "sign": {
      const { pczt, signer } = (args ?? {}) as {
        pczt?: unknown;
        signer?: unknown;
      };
      if (
        typeof pczt !== "string" ||
        (signer !== undefined && typeof signer !== "string")
      ) {
        throw new Error("zc.sign: invalid arguments");
      }
      return client.send("dapp/sign", { pczt, signer });
    }
    case "sealLinkKey": {
      if (typeof args !== "string") {
        throw new Error("zc.sealLinkKey: invalid arguments");
      }
      return client.send("dapp/sealLinkKey", { key: args });
    }
    case "openLinkKey": {
      const { sealed, nk } = (args ?? {}) as { sealed?: unknown; nk?: unknown };
      if (typeof sealed !== "string" || typeof nk !== "string") {
        throw new Error("zc.openLinkKey: invalid arguments");
      }
      return client.send("dapp/openLinkKey", { sealed, nk });
    }
    case "openLinkKeys": {
      if (!Array.isArray(args)) {
        throw new Error("zc.openLinkKeys: invalid arguments");
      }
      // The background checks each entry.
      return client.send("dapp/openLinkKeys", {
        links: args as { sealed: string; nk: string }[],
      });
    }
    // The background checks these payloads' shapes in full.
    case "decryptCompact":
    case "decryptFull":
    case "transparentAddresses":
    case "sendTransaction":
    case "claimLink":
    case "castVote":
    case "voteStatus":
    case "saveVoteDraft":
    case "revealVotes":
    case "unsentVotes":
    case "voteQueued": {
      if (!isObject(args)) {
        throw new Error(`zc.${method}: invalid arguments`);
      }
      return client.send(`dapp/${method}`, args as never);
    }
    case "accountInfo":
    case "freshAddress": {
      if (args !== undefined && typeof args !== "string") {
        throw new Error(`zc.${method}: invalid arguments`);
      }
      return client.send(`dapp/${method}`, { account: args });
    }
    default:
      // Unsupported methods reject in the page provider before reaching here;
      // this also covers a hand-crafted postMessage.
      throw new Error(`zc.${String(method)} is not supported yet`);
  }
};

export const startProxy = (client: BackgroundClient): void => {
  window.addEventListener(
    "message",
    (e: MessageEvent<ProxyRequest>): void => {
      const message = e.data;

      if (!message || message.type !== ProxyRequestTypes.Request) {
        return;
      }
      // Only same-page senders; drop anything cross-origin or from other windows.
      if (e.source !== window || e.origin !== window.location.origin) {
        return;
      }

      void (async () => {
        let response: ProxyRequestResponse;
        try {
          const result = await relayMethod(client, message.method, message.args);
          response = {
            type: ProxyRequestTypes.Response,
            id: message.id,
            result: { return: result },
          };
        } catch (err) {
          response = {
            type: ProxyRequestTypes.Response,
            id: message.id,
            result: { error: err instanceof Error ? err.message : String(err) },
          };
        }
        window.postMessage(response, window.location.origin);
      })();
    }
  );
};
