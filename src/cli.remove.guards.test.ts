import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { main, type CliIo } from "./cli.js";
import { loadUsersFile, writeUsersFile } from "./host/entities/user/index.js";
import type { PasskeyRecord, UserRecord } from "./host/entities/user/index.js";

const HANDLE = Buffer.alloc(32, 7).toString("base64url");
const CREDENTIAL_ID = Buffer.alloc(16, 1).toString("base64url");
const COSE_KEY = Buffer.alloc(77, 2).toString("base64url");

function makeIo(): { io: CliIo; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return {
    out,
    err,
    io: {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
      readLines: () => Promise.resolve([]),
    },
  };
}

function record(overrides: Partial<UserRecord> = {}): UserRecord {
  return { passwordHash: "h", disabled: false, ...overrides };
}

function passkey(overrides: Partial<PasskeyRecord> = {}): PasskeyRecord {
  return {
    credentialId: CREDENTIAL_ID,
    publicKeyCose: COSE_KEY,
    alg: -7,
    signCount: 3,
    aaguid: "d548826e-79b4-db40-a3d8-11116f7e8349",
    be: false,
    bs: false,
    uvInitialized: true,
    transports: ["internal"],
    label: "MacBook Touch ID",
    createdAt: 1_762_800_000_000,
    lastUsedAt: 0,
    ...overrides,
  };
}

interface GuardContext {
  dir: string;
  file: string;
  seed(users: Map<string, UserRecord>): Promise<void>;
}

function guardContext(prefix: string): GuardContext {
  const ctx: GuardContext = {
    dir: "",
    file: "",
    seed: (users) => writeUsersFile(ctx.file, { users }),
  };
  beforeEach(async () => {
    ctx.dir = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
    ctx.file = path.join(ctx.dir, "users.yaml");
  });
  afterEach(async () => {
    await fs.rm(ctx.dir, { recursive: true, force: true });
  });
  return ctx;
}

describe("dsh-auth user remove last-record guards", () => {
  const ctx = guardContext("dsh-auth-cli-remove-guards-");

  it("refuses to remove the last user, even when there is no active admin", async () => {
    await ctx.seed(new Map([["alice", record({ role: "user" })]]));
    const { io, err } = makeIo();
    expect(await main(["user", "remove", "alice", "--file", ctx.file], io)).toBe(1);
    expect(err).toEqual(["cannot remove the last user"]);
    expect((await loadUsersFile(ctx.file)).snapshot.users.has("alice")).toBe(true);
  });

  it("refuses to remove the last active admin (store invariant)", async () => {
    await ctx.seed(
      new Map([
        ["root", record({ role: "admin" })],
        ["bob", record()],
      ]),
    );
    const { io, err } = makeIo();
    expect(await main(["user", "remove", "root", "--file", ctx.file], io)).toBe(1);
    expect(err).toEqual(["cannot remove the last admin"]);
    expect((await loadUsersFile(ctx.file)).snapshot.users.has("root")).toBe(true);
  });

  it("refuses to remove the last enabled user when the rest are disabled", async () => {
    await ctx.seed(
      new Map([
        ["root", record({ role: "admin", disabled: true })],
        ["alice", record()],
      ]),
    );
    const { io, err } = makeIo();
    expect(await main(["user", "remove", "alice", "--file", ctx.file], io)).toBe(1);
    expect(err).toEqual(["cannot remove the last enabled user"]);
    expect((await loadUsersFile(ctx.file)).snapshot.users.has("alice")).toBe(true);
  });

  it("does not roll the .bak when the removal is refused", async () => {
    await ctx.seed(new Map([["alice", record()]]));
    const before = await fs.readFile(ctx.file, "utf8");
    const { io } = makeIo();
    expect(await main(["user", "remove", "alice", "--file", ctx.file], io)).toBe(1);
    expect(await fs.readFile(ctx.file, "utf8")).toBe(before);
    await expect(fs.stat(`${ctx.file}.bak`)).rejects.toMatchObject({ code: "ENOENT" });
  });
});

describe("dsh-auth user remove passkey and concurrency guards", () => {
  const ctx = guardContext("dsh-auth-cli-remove-guards2-");

  it("serializes concurrent removals of the last two admins and keeps one", async () => {
    await ctx.seed(
      new Map([
        ["root", record({ role: "admin" })],
        ["second", record({ role: "admin" })],
      ]),
    );
    const [first, second] = await Promise.all([
      main(["user", "remove", "root", "--file", ctx.file], makeIo().io),
      main(["user", "remove", "second", "--file", ctx.file], makeIo().io),
    ]);
    expect([first, second].sort((a, b) => a - b)).toEqual([0, 1]);
    const { snapshot } = await loadUsersFile(ctx.file);
    const activeAdmins = [...snapshot.users.values()].filter(
      (user) => user.role === "admin" && !user.disabled,
    );
    expect(activeAdmins.length).toBe(1);
  });

  it("refuses to remove the last enabled passkey holder", async () => {
    await ctx.seed(
      new Map<string, UserRecord>([
        ["root", record({ role: "admin", passkeyUserHandle: HANDLE, passkeys: [passkey()] })],
        ["bob", record()],
      ]),
    );
    const { io, err } = makeIo();
    expect(await main(["user", "remove", "root", "--file", ctx.file], io)).toBe(1);
    expect(err[0]).toContain("cannot remove the last passkey holder");
    expect((await loadUsersFile(ctx.file)).snapshot.users.has("root")).toBe(true);
  });

  it("allows removing a passkey holder when another enabled user still has a passkey", async () => {
    await ctx.seed(
      new Map<string, UserRecord>([
        ["root", record({ role: "admin", passkeyUserHandle: HANDLE, passkeys: [passkey()] })],
        [
          "bob",
          record({
            passkeyUserHandle: Buffer.alloc(32, 8).toString("base64url"),
            passkeys: [passkey({ credentialId: Buffer.alloc(16, 2).toString("base64url") })],
          }),
        ],
      ]),
    );
    const { io } = makeIo();
    expect(await main(["user", "remove", "bob", "--file", ctx.file], io)).toBe(0);
    const { snapshot } = await loadUsersFile(ctx.file);
    expect([...snapshot.users.keys()]).toEqual(["root"]);
  });
});
