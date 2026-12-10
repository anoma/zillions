import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../crypto/zillions", () => ({
  initZillionsSdk: async () => undefined,
  spendingKeys: async () => ({ sapling: "secret-sapling", orchard: "secret-orchard" }),
}));
vi.mock("../crypto/mnemonic", () => ({
  mnemonicToSeed: async () => new Uint8Array(64),
}));
vi.mock("../../hardware/engines", () => ({ engines: {} }));
vi.mock("../vault", () => ({ AccountRepository: class {}, VaultService: class {} }));

import { Keyring } from "./keyring";

const records: Record<string, Record<string, unknown>> = {
  Main: { id: "Main", address: "t-main", type: "mnemonic", path: { account: 0 } },
  "Main-z": {
    id: "Main-z",
    address: "u-main",
    type: "shielded-keys",
    parentId: "Main",
    path: { account: 0 },
  },
  Pass: { id: "Pass", address: "t-pass", type: "viewing-key", device: "passkey-prf" },
  "Pass-z": {
    id: "Pass-z",
    address: "u-pass",
    type: "shielded-keys",
    parentId: "Pass",
    device: "passkey-prf",
    path: { account: 0 },
  },
};

let checked: string[];
let keyring: Keyring;

const failure = (p: Promise<unknown>) => p.then(() => "revealed", (e: Error) => e.message);

beforeEach(() => {
  checked = [];
  keyring = new Keyring(
    {
      assertIsUnlocked: async () => undefined,
      checkPassword: async (password: string) => {
        checked.push(password);
        return password === "right";
      },
      reveal: async () => ({ text: "seed words" }),
    } as never,
    {
      findById: async (id: string) => records[id],
      getSensitive: async () => ({}),
    } as never
  );
});

describe("revealing secrets", () => {
  it("reveals nothing without the right password", async () => {
    for (const password of ["wrong", "", undefined]) {
      expect(await failure(keyring.revealMnemonic("Main", password as never))).toBe(
        "Incorrect password"
      );
      expect(await failure(keyring.revealSpendingKey("Main-z", password as never))).toBe(
        "Incorrect password"
      );
    }
  });

  it("reveals with the right password", async () => {
    expect(await keyring.revealMnemonic("Main", "right")).toBe("seed words");
    expect(await keyring.revealSpendingKey("Main-z", "right")).toEqual({
      sapling: "secret-sapling",
      orchard: "secret-orchard",
    });
    expect(checked).toEqual(["right", "right"]);
  });

  it("still reveals nothing of a passkey account", async () => {
    expect(await failure(keyring.revealMnemonic("Pass", "right"))).toBe(
      "Account was not created from a mnemonic"
    );
    expect(await failure(keyring.revealSpendingKey("Pass-z", "right"))).toBe(
      "A device account's spending keys can't be revealed"
    );
  });
});
