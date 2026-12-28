import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { main, type CliIo } from "./cli.js";
import { loadUsersFile, writeUsersFile } from "./host/entities/user/index.js";
import type { UserRecord } from "./host/entities/user/index.js";

/** 满足口令策略（≥14 位 + 四类字符）的测试口令。 */
const CLI_PASSWORD = "Cli-Password-Ok!23";

function makeIo(lines: string[] = []): { io: CliIo; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  const queue = [...lines];
  return {
    out,
    err,
    io: {
      out: (line) => out.push(line),
      err: (line) => err.push(line),
      readLines: (count: number) => Promise.resolve(queue.splice(0, count)),
    },
  };
}

function record(overrides: Partial<UserRecord> = {}): UserRecord {
  return { passwordHash: "h", disabled: false, ...overrides };
}

describe("dsh-auth user remove basics", () => {
  let dir: string;
  let file: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "dsh-auth-cli-remove-"));
    file = path.join(dir, "users.yaml");
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  async function seed(users: Map<string, UserRecord>): Promise<void> {
    await writeUsersFile(file, { users });
  }

  it("removes an existing user, prints the sweep note, and keeps 0600", async () => {
    for (const name of ["alice", "bob"]) {
      const add = makeIo([CLI_PASSWORD]);
      await main(["user", "add", name, "--password-stdin", "--file", file], add.io);
    }
    const { io, out } = makeIo();
    const code = await main(["user", "remove", "alice", "--file", file], io);
    expect(code).toBe(0);
    expect(out[0]).toBe("user alice removed");
    expect(out.join("\n")).toContain("revokeSweepMs: 0");
    const { snapshot } = await loadUsersFile(file);
    expect(snapshot.users.has("alice")).toBe(false);
    expect(snapshot.users.has("bob")).toBe(true);
    if (process.platform !== "win32") {
      expect((await fs.stat(file)).mode & 0o777).toBe(0o600);
    }
  });

  it("rolls users.yaml.bak before the removal with the previous contents", async () => {
    await seed(
      new Map([
        ["alice", record()],
        ["bob", record()],
      ]),
    );
    const before = await fs.readFile(file, "utf8");
    const { io } = makeIo();
    expect(await main(["user", "remove", "alice", "--file", file], io)).toBe(0);
    expect(await fs.readFile(`${file}.bak`, "utf8")).toBe(before);
  });

  it("removes a disabled user with TOTP/passkeys without touching others", async () => {
    await seed(
      new Map<string, UserRecord>([
        ["root", record({ role: "admin", totpSecret: "SECRET" })],
        ["alice", record({ disabled: true, totpSecret: "T" })],
      ]),
    );
    const { io, out } = makeIo();
    expect(await main(["user", "remove", "alice", "--file", file], io)).toBe(0);
    expect(out[0]).toBe("user alice removed");
    const { snapshot } = await loadUsersFile(file);
    expect([...snapshot.users.keys()]).toEqual(["root"]);
    expect(snapshot.users.get("root")?.totpSecret).toBe("SECRET");
  });
});

describe("dsh-auth user remove argument handling", () => {
  let dir: string;
  let file: string;

  beforeEach(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "dsh-auth-cli-remove-args-"));
    file = path.join(dir, "users.yaml");
    await writeUsersFile(file, {
      users: new Map([
        ["alice", record()],
        ["bob", record()],
      ]),
    });
  });

  afterEach(async () => {
    await fs.rm(dir, { recursive: true, force: true });
  });

  it("is case-sensitive and fails for an unknown or missing user", async () => {
    const upper = makeIo();
    expect(await main(["user", "remove", "Alice", "--file", file], upper.io)).toBe(1);
    expect(upper.err).toEqual(["user Alice not found"]);
    const missing = makeIo();
    expect(await main(["user", "remove", "ghost", "--file", file], missing.io)).toBe(1);
    expect(missing.err).toEqual(["user ghost not found"]);
  });

  it("rejects a path that does not exist (missing file) with not found", async () => {
    const absent = path.join(dir, "nope", "users.yaml");
    const { io, err } = makeIo();
    expect(await main(["user", "remove", "alice", "--file", absent], io)).toBe(1);
    expect(err[0]).toBe("user alice not found");
  });

  it("rejects malformed arguments (unknown flag, extra positionals, duplicate --file)", async () => {
    for (const argv of [
      ["user", "remove", "alice", "--force", "--file", file],
      ["user", "remove", "alice", "bob", "--file", file],
      ["user", "remove", "--file", file],
      ["user", "remove", "alice", "--file", file, "--file", file],
      ["user", "remove", "bad name", "--file", file],
      ["user", "remove", "alice", "--file"],
    ]) {
      const { io, err } = makeIo();
      expect(await main(argv, io)).toBe(1);
      expect(err.join("\n")).toContain("Usage:");
    }
    const { snapshot } = await loadUsersFile(file);
    expect(snapshot.users.has("alice")).toBe(true);
  });

  it("documents the remove command in USAGE", async () => {
    const { io, err } = makeIo();
    expect(await main(["user", "explode"], io)).toBe(1);
    expect(err.join("\n")).toContain("user remove <name>");
  });
});
