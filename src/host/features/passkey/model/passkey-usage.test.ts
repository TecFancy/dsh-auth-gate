import { describe, expect, it } from "vitest";
import type { PasskeyRecord, UsersSnapshot } from "../../../entities/user/index.js";
import {
  makePasskeyUsageWriter,
  PASSKEY_USAGE_WRITE_INTERVAL_MS,
  PasskeyUsageStore,
  type PasskeyUsageMutateUsers,
  type PasskeyUsageWriter,
} from "./passkey-usage.js";

const CREDENTIAL = "credential-1";
const START = 1_700_000_000_000;

function makeRecord(overrides: Partial<PasskeyRecord> = {}): PasskeyRecord {
  return {
    credentialId: CREDENTIAL,
    publicKeyCose: "public-key",
    alg: -7,
    signCount: 3,
    aaguid: "aaguid",
    be: false,
    bs: false,
    uvInitialized: true,
    transports: ["internal"],
    label: "Key",
    createdAt: 10,
    lastUsedAt: 0,
    ...overrides,
  };
}

function setup(write: PasskeyUsageWriter) {
  let now = START;
  const warnings: string[] = [];
  const store = new PasskeyUsageStore({
    write,
    now: () => now,
    logger: { warn: (message) => warnings.push(String(message)) },
  });
  return {
    store,
    warnings,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

async function flush(): Promise<void> {
  for (let turn = 0; turn < 10; turn += 1) await Promise.resolve();
}

function deferred(): { promise: Promise<void>; resolve: () => void } {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

describe("PasskeyUsageStore", () => {
  it("writes the first use and reads the maximum of disk and memory", async () => {
    const writes: [string, number][] = [];
    const { store } = setup((credentialId, usedAt) => {
      writes.push([credentialId, usedAt]);
      return Promise.resolve();
    });
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(writes).toEqual([[CREDENTIAL, START]]);
    expect(store.lastUsedAt(makeRecord({ lastUsedAt: 20 }))).toBe(START);
    expect(store.lastUsedAt(makeRecord({ lastUsedAt: START + 1 }))).toBe(START + 1);
  });

  it("writes only once within an hour while keeping the newest time in memory", async () => {
    const writes: number[] = [];
    const { store, advance } = setup((_credentialId, usedAt) => {
      writes.push(usedAt);
      return Promise.resolve();
    });
    store.noteUsed(CREDENTIAL);
    await flush();
    advance(1_000);
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(writes).toEqual([START]);
    expect(store.lastUsedAt(makeRecord())).toBe(START + 1_000);
  });

  it("writes again after an hour using the injected clock", async () => {
    const writes: number[] = [];
    const { store, advance } = setup((_credentialId, usedAt) => {
      writes.push(usedAt);
      return Promise.resolve();
    });
    store.noteUsed(CREDENTIAL);
    await flush();
    advance(PASSKEY_USAGE_WRITE_INTERVAL_MS - 1);
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(writes).toHaveLength(1);
    advance(1);
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(writes).toEqual([START, START + PASSKEY_USAGE_WRITE_INTERVAL_MS]);
  });

  it("keeps memory after a failure and retries on the next use", async () => {
    let attempts = 0;
    const { store, warnings, advance } = setup(() => {
      attempts += 1;
      return attempts === 1 ? Promise.reject(new Error("disk full")) : Promise.resolve();
    });
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(store.lastUsedAt(makeRecord())).toBe(START);
    expect(warnings.join("\n")).toContain("disk full");
    advance(1);
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(attempts).toBe(2);
    expect(store.lastUsedAt(makeRecord())).toBe(START + 1);
  });

  it("does not queue another write while one is in flight", async () => {
    const first = deferred();
    const writes: number[] = [];
    const { store, advance } = setup((_credentialId, usedAt) => {
      writes.push(usedAt);
      return writes.length === 1 ? first.promise : Promise.resolve();
    });
    store.noteUsed(CREDENTIAL);
    advance(PASSKEY_USAGE_WRITE_INTERVAL_MS);
    store.noteUsed(CREDENTIAL);
    store.noteUsed(CREDENTIAL);
    expect(writes).toEqual([START]);
    first.resolve();
    await flush();
    expect(writes).toEqual([START]);
    store.noteUsed(CREDENTIAL);
    await flush();
    expect(writes).toEqual([START, START + PASSKEY_USAGE_WRITE_INTERVAL_MS]);
  });
});

describe("makePasskeyUsageWriter", () => {
  it("updates only a larger lastUsedAt and ignores a deleted credential", async () => {
    const target = makeRecord({ lastUsedAt: 100 });
    const other = makeRecord({ credentialId: "credential-2", label: "Other" });
    const original = { ...target, transports: [...target.transports] };
    const snapshot: UsersSnapshot = {
      users: new Map([
        ["alice", { passwordHash: "a", disabled: false, passkeys: [target] }],
        ["bob", { passwordHash: "b", disabled: false, passkeys: [other] }],
      ]),
    };
    const mutateUsers: PasskeyUsageMutateUsers = async (mutator) => mutator(snapshot);
    const write = makePasskeyUsageWriter(mutateUsers);
    await write(CREDENTIAL, 200);
    expect(target).toEqual({ ...original, lastUsedAt: 200 });
    await write(CREDENTIAL, 150);
    expect(target).toEqual({ ...original, lastUsedAt: 200 });
    await expect(write("deleted", 300)).resolves.toBeUndefined();
    expect(other).toEqual(makeRecord({ credentialId: "credential-2", label: "Other" }));
  });
});
