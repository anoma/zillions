import { beforeEach, describe, expect, it, vi } from "vitest";

const popups = vi.hoisted(() => [] as { tabId: number }[]);

vi.mock("webextension-polyfill", () => {
  let nextId = 100;
  const browser = {
    windows: {
      create: async ({ url }: { url: string }) => {
        const tabId = ++nextId;
        popups.push({ tabId });
        return { id: tabId, tabs: [{ id: tabId, url }] };
      },
      update: async () => ({}),
      remove: async () => undefined,
    },
    tabs: { remove: async () => undefined },
    action: { setBadgeText: async () => undefined },
    runtime: {
      getURL: (path: string) => `ext://${path}`,
      getPlatformInfo: async () => ({}),
    },
  };
  return { default: browser, ...browser };
});

const compute = vi.hoisted(() => vi.fn());
vi.mock("../compute/host", () => ({ compute }));

const built = vi.hoisted(() => [] as unknown[][]);
vi.mock("../crypto/zillions", () => ({
  buildPcztSummary: vi.fn(),
  linkAddress: vi.fn(),
  transparentGapLimits: () => ({ 0: 10, 1: 5 }),
  buildPczt: vi.fn(async (...args: unknown[]) => {
    built.push(args);
    return "unsigned";
  }),
  buildClaimPczt: vi.fn(async () => "claim"),
  freshAddress: vi.fn(async (ufvk: string) => `fresh-of-${ufvk}`),
  shownTransparentIndex: vi.fn(async () => 3),
  transparentAddresses: vi.fn(),
  ufvkPools: vi.fn(async () => ["ironwood", "orchard"]),
}));
vi.mock("../keyring", () => ({ Keyring: class {} }));
vi.mock("../vault", () => ({ VaultService: class {} }));
vi.mock("../vault/accounts", () => ({ AccountRepository: class {} }));

import { LocalStorage } from "../../storage/LocalStorage";
import { buildPcztSummary } from "../crypto/zillions";
import { PendingResults } from "../results/pending";
import { VoteRecords } from "../vote/records";
import { ApprovalsService } from "./service";

const cast = vi.hoisted(() => vi.fn());
vi.mock("../vote/engine", () => ({ castVotes: cast }));

const SITE = "https://app.example";
const TAB = 7;

const account = (fields: { id: string; address: string } & Record<string, unknown>) => ({
  alias: "Main",
  path: { account: 0 },
  seedFingerprint: "ff",
  ...fields,
});
const records = [
  account({ id: "Main", address: "t-main", type: "mnemonic", owner: "t-main" }),
  account({
    id: "Main-z",
    parentId: "Main",
    address: "u-main",
    type: "shielded-keys",
    owner: "uview-main",
    path: { account: 4 },
  }),
  account({ id: "Other", address: "t-other", type: "mnemonic", owner: "t-other" }),
  account({
    id: "Other-z",
    parentId: "Other",
    address: "u-other",
    type: "shielded-keys",
    owner: "uview-other",
  }),
];

let svc: ApprovalsService;
let votes: VoteRecords;
let results: PendingResults;
let storage: LocalStorage;
let locked = false;
let activeId: string | undefined;
let device: { device: string; hdIndex: number; credentialId?: string } | undefined;
const withSeed = vi.fn();
const flush = (): Promise<void> => new Promise((resolve) => setTimeout(resolve));

beforeEach(async () => {
  popups.length = 0;
  built.length = 0;
  compute.mockReset();
  cast.mockReset();
  cast.mockImplementation(async (_input: unknown, onStage: (s: string) => void) => {
    onStage("vote-proofs");
    return { submission: "c3Vi", shares: [] };
  });
  // Sealing is the vault's job; here it only has to round-trip.
  const sealedStore = () => {
    const sealed = new Map<string, unknown>();
    return {
      get: async (k: string) => sealed.get(k),
      set: async (k: string, v: unknown) => void sealed.set(k, v),
    } as never;
  };
  const vault = {
    encryptSensitiveData: async (data: unknown) => JSON.stringify(data),
    reveal: async (s?: string) => (s ? JSON.parse(s) : undefined),
  } as never;
  votes = new VoteRecords(sealedStore(), vault);
  results = new PendingResults(sealedStore(), vault);
  const kv = new Map<string, unknown>();
  locked = false;
  activeId = undefined;
  device = undefined;
  withSeed.mockReset();
  withSeed.mockImplementation(
    async (_signer: string, _challenge: string, _data: unknown, fn: (seed: Uint8Array, hd: number) => unknown) =>
      fn(new Uint8Array(64), 4)
  );
  storage = new LocalStorage({
    get: async (k: string) => kv.get(k),
    set: async (k: string, v: unknown) => void kv.set(k, v),
  } as never);
  await storage.setConnection(SITE, { accounts: ["Main"], current: "Main" });
  svc = new ApprovalsService(
    storage,
    {
      isLocked: async () => locked,
      requiresAuth: async () => false,
      checkPassword: async (password: string) => password === "right",
    } as never,
    {
      findAll: async () => records,
      findById: async (id: string) => records.find((r) => r.id === id),
      findByAddress: async (a: string) => records.find((r) => r.address === a),
      getActiveAccount: async () => (activeId ? { id: activeId } : undefined),
      setActiveAccount: async (id: string) => {
        activeId = id;
      },
    } as never,
    {
      viewingKey: async () => "uview-main",
      sign: async (pczt: string) => `signed-${pczt}`,
      signingDevice: async () => device,
      withSeed,
    } as never,
    { record: async () => undefined } as never,
    votes,
    results
  );
});

describe("the account's viewing key", () => {
  it("never reaches the site, which still gets its wallet's details", async () => {
    const account = await svc.dappAccount(SITE);
    expect(JSON.stringify(account)).not.toContain("uview");
    expect(account?.shielded).toMatchObject({ id: "Main-z", hdIndex: 4 });
  });

  it("decrypts the site's chunks with its own account's key", async () => {
    compute.mockResolvedValue({ hits: [] });
    await svc.decryptCompact(SITE, {
      pool: "orchard",
      chunk: 9,
      ciphertexts: "AA==",
      tried: { count: 5, digest: "ab" },
    });
    expect(compute).toHaveBeenCalledWith({
      op: "compact",
      ufvk: "uview-main",
      pool: "orchard",
      chunk: 9,
      body: "AA==",
      from: 5,
      tried: "ab",
    });
  });

  it("names the account by its id", async () => {
    expect(await svc.freshAddress(SITE, "Main-z")).toBe("fresh-of-uview-main");
    await expect(svc.freshAddress(SITE, "u-main")).rejects.toThrow(
      "No such shielded account"
    );
  });

  it("refuses another wallet's account, and a site not connected", async () => {
    const props = { account: "Other-z", pool: "orchard" as const, chunk: 0, ciphertexts: "" };
    await expect(svc.decryptCompact(SITE, props)).rejects.toThrow(
      "No such shielded account"
    );
    await expect(svc.freshAddress("https://evil.example")).rejects.toThrow(
      "has not been approved"
    );
    expect(compute).not.toHaveBeenCalled();
  });

  it("gives the site what it keeps its wallet with", async () => {
    expect(await svc.accountInfo(SITE)).toMatchObject({
      pools: ["ironwood", "orchard"],
      transparentIndex: 3,
    });
    expect(await svc.freshAddress(SITE)).toBe("fresh-of-uview-main");
  });
});

describe("while the Keychain is locked", () => {
  const chunk = { pool: "orchard" as const, chunk: 0, ciphertexts: "" };

  it("lets a connected site sync by default, and nothing else", async () => {
    compute.mockResolvedValue({ hits: [] });
    locked = true;
    await svc.decryptCompact(SITE, chunk);
    await svc.decryptFull(SITE, { ...chunk, memos: "", outgoing: "", hits: [] });
    expect(compute).toHaveBeenCalledTimes(2);
    for (const call of [
      svc.accountInfo(SITE),
      svc.freshAddress(SITE),
      svc.dappAccount(SITE),
    ]) {
      await expect(call).rejects.toThrow("Keychain is locked");
    }
  });

  it("refuses sync too once the user turns it off", async () => {
    await storage.setSyncWhileLocked(false);
    locked = true;
    await expect(svc.decryptCompact(SITE, chunk)).rejects.toThrow(
      "Keychain is locked"
    );
    locked = false;
    compute.mockResolvedValue({ hits: [] });
    await svc.decryptCompact(SITE, chunk);
    expect(compute).toHaveBeenCalledOnce();
  });

  it("never lets a site that wasn't connected sync", async () => {
    locked = true;
    await expect(svc.decryptCompact("https://evil.example", chunk)).rejects.toThrow(
      "has not been approved"
    );
  });
});

describe("a transaction the site asks for", () => {
  const props = {
    proposal: "cGxhbg==",
    signer: "t-main",
    wallet: { tip: 1, notes: [], utxos: [] },
    trees: {},
  };
  const pendingIds = () => [
    ...(svc as unknown as { pendingTxs: Map<string, unknown> }).pendingTxs.keys(),
  ];

  it("is built with the account's key, approved, signed, then proven", async () => {
    compute.mockImplementation(async (job: { op: string }) =>
      job.op === "prove" ? { txid: "tx", raw: "cmF3", expiry_height: 40 } : null
    );
    const stages: string[] = [];
    const result = svc.approveSend(SITE, props, (s) => stages.push(s), TAB);
    await flush();
    expect(built).toEqual([[props, "uview-main", "ff", 4]]);
    expect(popups).toHaveLength(1);
    expect(compute).not.toHaveBeenCalledWith(expect.objectContaining({ op: "prove" }), expect.anything());

    await svc.submitSignTx(popups[0].tabId, pendingIds()[0], "t-main");
    expect(await result).toEqual({
      txid: "tx",
      raw: "cmF3",
      expiryHeight: 40,
      resultId: expect.any(String),
    });
    expect(compute).toHaveBeenCalledWith(
      { op: "prove", pczt: "signed-unsigned" },
      expect.any(Function)
    );
  });

  it("is kept for the site before it's returned, until the site confirms it", async () => {
    compute.mockImplementation(async (job: { op: string }) =>
      job.op === "prove" ? { txid: "tx", raw: "cmF3", expiry_height: 40 } : null
    );
    const result = svc.approveSend(SITE, props, () => {}, TAB);
    await flush();
    await svc.submitSignTx(popups[0].tabId, pendingIds()[0], "t-main");
    const tx = await result;

    expect(await svc.pendingResults(SITE)).toEqual([
      { id: tx.resultId, account: "Main-z", at: expect.any(Number), kind: "tx", tx },
    ]);
    // Another site neither sees nor drops it.
    await expect(svc.pendingResults("https://evil.example")).rejects.toThrow(
      "has not been approved"
    );
    await storage.setConnection("https://other.example", { accounts: ["Main"], current: "Main" });
    await svc.confirmResult("https://other.example", tx.resultId!);
    expect(await svc.pendingResults("https://other.example")).toEqual([]);
    expect(await svc.pendingResults(SITE)).toHaveLength(1);

    await svc.confirmResult(SITE, tx.resultId!);
    expect(await svc.pendingResults(SITE)).toEqual([]);
  });

  it("keeps what it pays and returns, for the site to show if the page is gone", async () => {
    compute.mockImplementation(async (job: { op: string }) =>
      job.op === "prove" ? { txid: "tx", raw: "cmF3", expiry_height: 40 } : null
    );
    const io = (value: string, mine: boolean, address?: string) => ({ value, mine, address });
    vi.mocked(buildPcztSummary).mockResolvedValueOnce({
      transparentInputs: [],
      transparentOutputs: [io("300", true)],
      saplingInputs: [],
      saplingOutputs: [],
      orchardInputs: [],
      orchardOutputs: [],
      ironwoodInputs: [],
      ironwoodOutputs: [io("1000", false, "u-bob"), io("200", true)],
      fee: "10",
      raw: {},
    } as never);
    const result = svc.approveSend(SITE, props, () => {}, TAB);
    await flush();
    await svc.submitSignTx(popups[0].tabId, pendingIds()[0], "t-main");
    await result;
    const [kept] = await svc.pendingResults(SITE);
    expect(kept.kind === "tx" && kept.summary).toEqual({
      purpose: "send",
      amount: "1000",
      fee: "10",
      to: "u-bob",
      fromTransparent: false,
      change: { shielded: "200", transparent: "300" },
    });
    expect(buildPcztSummary).toHaveBeenCalledWith("unsigned", "uview-main");
  });

  it("keeps a claim too", async () => {
    compute.mockResolvedValue({ txid: "claim", raw: "cmF3", expiry_height: 50 });
    const tx = await svc.claimLink(
      SITE,
      { key: "a2V5", note: "n", position: 0, trees: {} as never, tip: 1 },
      () => {}
    );
    expect((await svc.pendingResults(SITE)).map((r) => r.id)).toEqual([tx.resultId]);
  });

  it("isn't handed out while the Keychain is locked", async () => {
    locked = true;
    await expect(svc.pendingResults(SITE)).rejects.toThrow("Keychain is locked");
    await expect(svc.confirmResult(SITE, "x")).rejects.toThrow("Keychain is locked");
  });

  it("is never proven once the user rejects it", async () => {
    compute.mockResolvedValue(null);
    const result = svc.approveSend(SITE, props, () => {}, TAB);
    await flush();
    await svc.rejectSignTx(popups[0].tabId, pendingIds()[0]);
    await expect(result).rejects.toThrow("rejected");
    expect(compute).not.toHaveBeenCalledWith(expect.objectContaining({ op: "prove" }), expect.anything());
  });
});

describe("the site's account", () => {
  it("is only the one it is connected with", async () => {
    const account = await svc.dappAccount(SITE);
    expect(account).toMatchObject({
      transparent: { id: "Main" },
      shielded: { id: "Main-z" },
    });
    expect(JSON.stringify(account)).not.toContain("Other");
  });

  it("moves to the wallet the user picks in the Keychain, shared from then on", async () => {
    const result = svc.approveSwitchAccount(SITE, TAB);
    await flush();
    expect(popups).toHaveLength(1);
    await svc.submitSwitchAccount(popups[0].tabId, "Other");
    await result;
    expect(await svc.dappAccount(SITE)).toMatchObject({
      transparent: { id: "Other" },
      shielded: { id: "Other-z" },
    });
    expect((await storage.getConnections())[SITE].accounts).toEqual(["Main", "Other"]);
  });

  it("can't be switched to a shielded child", async () => {
    const result = svc.approveSwitchAccount(SITE, TAB);
    await flush();
    await svc.submitSwitchAccount(popups[0].tabId, "Other-z");
    await expect(result).rejects.toThrow("Choose an account");
    expect((await svc.dappAccount(SITE))?.transparent.id).toBe("Main");
  });

  it("isn't offered to a site that wasn't connected", async () => {
    await expect(svc.approveSwitchAccount("https://evil.example", TAB)).rejects.toThrow(
      "has not been approved"
    );
    expect(popups).toHaveLength(0);
  });
});

describe("using an account from the popup", () => {
  const use = async (id: string) => {
    activeId = id;
    return svc.followActiveAccount();
  };

  it("leaves a connected site where it was when it wasn't given the account", async () => {
    expect(await use("Other")).toEqual([]);
    expect((await svc.dappAccount(SITE))?.transparent.id).toBe("Main");
  });

  it("moves the site once the user shares the account with it", async () => {
    await svc.shareWallet(SITE, "Other");
    expect(await use("Other")).toEqual([SITE]);
    expect((await svc.dappAccount(SITE))?.transparent.id).toBe("Other");
    expect(await svc.connectedSites()).toEqual([
      { origin: SITE, accountId: "Other", shared: ["Main", "Other"] },
    ]);
  });

  it("shares only whole accounts, and only with a connected site", async () => {
    await expect(svc.shareWallet(SITE, "Other-z")).rejects.toThrow("Choose an account");
    await expect(svc.shareWallet("https://evil.example", "Other")).rejects.toThrow(
      "Choose an account"
    );
    expect((await storage.getConnections())[SITE].accounts).toEqual(["Main"]);
  });
});

describe("a vote the site asks for", () => {
  const poll = { id: "aa", title: "NU7", snapshotHeight: 100, endTime: 2_000_000_000 };
  const choices = [
    { proposal: 1, title: "One", option: { index: 0, label: "Support" } },
    { proposal: 2, title: "Two" },
  ];
  const notes = [
    { nullifier: "n1", value: "100000000", position: 1 },
    { nullifier: "n2", value: "50000000", position: 2 },
  ];
  const pendingIds = () => [
    ...(svc as unknown as { pendingVotes: Map<string, unknown> }).pendingVotes.keys(),
  ];
  const approve = async (proof: { password?: string; deviceData?: string } = {}) => {
    await flush();
    await svc.submitVote(popups.at(-1)!.tabId, pendingIds()[0], proof);
  };

  it("is cast once approved, with the votes and weight it showed, and no password", async () => {
    const stages: string[] = [];
    const result = svc.approveVote(SITE, { poll, choices, notes }, (s) => stages.push(s), TAB);
    await flush();
    expect(svc.queryVote(pendingIds()[0])).toMatchObject({
      kind: "cast",
      signer: "u-main",
      weight: "150000000",
      earlier: 0,
    });
    expect(svc.queryVote(pendingIds()[0]).device).toBeUndefined();
    expect(cast).not.toHaveBeenCalled();

    await approve();
    expect(await result).toMatchObject({ voted: [1], weight: "150000000", submission: "c3Vi" });
    expect(cast.mock.calls[0][0]).toMatchObject({
      hdIndex: 4,
      delegate: true,
      votes: [{ proposal: 1, option: 0 }],
    });
    expect(stages).toEqual(["vote-proofs"]);
  });

  it("is approved by a passkey account's ceremony over this request alone", async () => {
    device = { device: "passkey-prf", hdIndex: 4, credentialId: "cred" };
    const result = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await flush();
    const pending = svc.queryVote(pendingIds()[0]);
    expect(pending.device).toMatchObject({ device: "passkey-prf", credentialId: "cred" });
    expect(pending.device?.pczt).toHaveLength(44);
    expect(
      await svc.submitVote(popups[0].tabId, pendingIds()[0], {}).catch((e: Error) => e.message)
    ).toBe("Approve with your passkey");

    await approve({ deviceData: "assertion" });
    await result;
    expect(withSeed.mock.calls[0].slice(0, 3)).toEqual([
      "u-main",
      pending.device?.pczt,
      "assertion",
    ]);
  });

  it("casts one vote per poll at a time, so none is cast twice", async () => {
    const first = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await flush();
    expect(
      await svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB).catch((e: Error) => e.message)
    ).toBe("A vote on this poll is already in progress");
    await approve();
    await first;
    expect(cast).toHaveBeenCalledTimes(1);
  });

  it("refuses a hardware wallet, whose keys never leave it", async () => {
    device = { device: "ledger", hdIndex: 4 };
    const result = await svc
      .approveVote(SITE, { poll, choices, notes }, () => {}, TAB)
      .catch((e: Error) => e.message);
    expect(result).toBe("Voting isn't available on hardware wallets yet");
    expect(popups).toHaveLength(0);
  });

  it("tells the site which proposals have a vote in, never how", async () => {
    const result = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await approve();
    await result;
    const status = await svc.voteStatus(SITE, { poll: "aa" });
    expect(status).toMatchObject({ voted: [1], draft: {}, weight: "150000000" });
    expect(JSON.stringify(status)).not.toContain("option");
  });

  it("is kept before it's returned, and pending until the site confirms it sent it", async () => {
    const result = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await approve();
    const vote = await result;

    expect(await svc.pendingResults(SITE)).toEqual([
      { id: vote.resultId, account: "Main-z", at: expect.any(Number), kind: "vote", poll, vote },
    ]);
    expect(await svc.voteStatus(SITE, { poll: "aa" })).toMatchObject({ voted: [1], pending: [1] });

    await svc.confirmResult(SITE, vote.resultId!);
    expect(await svc.voteStatus(SITE, { poll: "aa" })).toMatchObject({ voted: [1], pending: [] });
  });

  it("locks a proposal whose vote is kept but not recorded yet", async () => {
    await results.add(SITE, {
      id: "r1",
      account: "Main-z",
      at: 0,
      kind: "vote",
      poll,
      vote: { voted: [1], weight: "1", submission: "", shares: [], resultId: "r1" },
    });
    expect(await svc.voteStatus(SITE, { poll: "aa" })).toMatchObject({ voted: [1], pending: [1] });
    const result = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    expect(await result.catch((e: Error) => e.message)).toBe("No new votes to cast");
  });

  it("keeps the poll's voting key and weight for the proposals left, and never re-votes", async () => {
    const first = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await approve();
    await first;
    const hotkey = (await votes.get("Main-z", "aa"))?.hotkey;

    const again = await svc
      .approveVote(SITE, { poll, choices, notes }, () => {}, TAB)
      .catch((e: Error) => e.message);
    expect(again).toBe("No new votes to cast");

    const rest = [{ proposal: 2, title: "Two", option: { index: 1, label: "Oppose" } }];
    // Notes the site reports later don't change the weight delegated at the first cast.
    const second = svc.approveVote(SITE, { poll, choices: rest, notes: [] }, () => {}, TAB);
    await flush();
    expect(svc.queryVote(pendingIds()[0])).toMatchObject({ earlier: 1, weight: "150000000" });
    await approve();
    await second;

    expect(cast.mock.calls[1][0]).toMatchObject({ hotkey, delegate: false });
    expect((await votes.get("Main-z", "aa"))?.votes.map((v) => [v.proposal, v.option])).toEqual([
      [1, 0],
      [2, 1],
    ]);
  });

  it("shows how the account voted only after the password", async () => {
    const result = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await approve();
    await result;

    const shown = svc.revealVotes(SITE, { poll: "aa" }, TAB);
    await flush();
    expect(svc.queryVote(pendingIds()[0])).toMatchObject({ kind: "reveal", earlier: 1 });
    for (const password of [undefined, "wrong"]) {
      expect(
        await svc
          .submitVote(popups.at(-1)!.tabId, pendingIds()[0], { password })
          .catch((e: Error) => e.message)
      ).toBe("Incorrect password");
    }
    await approve({ password: "right" });
    expect((await shown).map((v) => [v.proposal, v.option])).toEqual([[1, 0]]);
  });

  it("keeps the picks not cast yet, and drops those already voted", async () => {
    await svc.saveVoteDraft(SITE, { poll: "aa", draft: { 1: 2, 2: 0 } });
    expect((await svc.voteStatus(SITE, { poll: "aa" })).draft).toEqual({ 1: 2, 2: 0 });

    const result = svc.approveVote(SITE, { poll, choices, notes }, () => {}, TAB);
    await approve();
    await result;
    expect((await svc.voteStatus(SITE, { poll: "aa" })).draft).toEqual({ 2: 0 });
    await svc.saveVoteDraft(SITE, { poll: "aa", draft: { 1: 1, 2: 1 } });
    expect((await svc.voteStatus(SITE, { poll: "aa" })).draft).toEqual({ 2: 1 });
  });

  it("refuses an account with no Ironwood ZEC at the snapshot", async () => {
    const result = await svc
      .approveVote(SITE, { poll, choices, notes: [] }, () => {}, TAB)
      .catch((e: Error) => e.message);
    expect(result).toBe("No ZEC in Ironwood at the poll's snapshot");
    expect(popups).toHaveLength(0);
  });
});
