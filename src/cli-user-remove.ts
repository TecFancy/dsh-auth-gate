import {
  errorMessage,
  mutateUsersFile,
  USERNAME_RE,
  UsersFileError,
  type UserRecord,
  type UsersSnapshot,
} from "./host/entities/user/index.js";

export interface UserRemoveIo {
  out(line: string): void;
  err(line: string): void;
}

/**
 * 删除账号后的会话吊销说明：CLI 是独立进程，够不到运行中插件的会话表，旧会话由插件
 * 扫描器在下一轮扫描（默认 `revokeSweepMs` = 5000 ms）吊销；插件停机时在下次启动后的
 * 首轮扫描生效。`revokeSweepMs: 0` 关闭扫描，旧会话持续到过期。
 */
const REMOVE_REVOKE_NOTE =
  "note: old sessions are revoked on the plugin's next sweep (revokeSweepMs, default 5000 ms; also on next start). " +
  "With revokeSweepMs: 0 the sweep is off: remove the account while the plugin is running and revoke its sessions from the web account page if you need immediate revocation.";

/** 启用（未 disabled）且已登记至少一把 passkey 的账号。 */
function hasPasskey(record: UserRecord): boolean {
  return (record.passkeys?.length ?? 0) > 0;
}

function isEnabled(record: UserRecord): boolean {
  return !record.disabled;
}

/** 锁内校验：删除后不能出现空表、只剩 disabled 用户，或丢掉最后一位 passkey 持有者。 */
function checkRemoveGuards(users: ReadonlyMap<string, UserRecord>, target: string): void {
  const remaining = [...users.entries()]
    .filter(([name]) => name !== target)
    .map(([, user]) => user);
  if (remaining.length === 0) throw new UsersFileError("cannot remove the last user");
  if (remaining.every((user) => !isEnabled(user))) {
    throw new UsersFileError("cannot remove the last enabled user");
  }
  const targetRecord = users.get(target);
  if (targetRecord !== undefined && isEnabled(targetRecord) && hasPasskey(targetRecord)) {
    if (!remaining.some((user) => isEnabled(user) && hasPasskey(user))) {
      throw new UsersFileError(
        "cannot remove the last passkey holder; enroll a passkey for another user first",
      );
    }
  }
}

/**
 * 严格参数校验：只接受 `user remove <name>` 与恰好一个 `--file <path>`。
 * 现有 `positionals()` 会静默忽略未知 flag，删除是不可逆操作，必须在这里拒绝。
 */
function parseRemoveArgs(argv: string[]): { name: string; file: string | undefined } | undefined {
  const positional: string[] = [];
  let file: string | undefined;
  let seenFile = false;
  for (let index = 2; index < argv.length; index += 1) {
    const token = argv[index] ?? "";
    if (token === "--file") {
      if (seenFile) return undefined;
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) return undefined;
      seenFile = true;
      file = value;
      index += 1;
      continue;
    }
    if (token.startsWith("--")) return undefined;
    positional.push(token);
  }
  if (positional.length !== 1) return undefined;
  const name = positional[0] ?? "";
  if (!USERNAME_RE.test(name)) return undefined;
  return { name, file };
}

/** `user remove <name> [--file <path>]`；校验在 `Positionals` 之后、写盘之前。 */
export async function removeUser(
  argv: string[],
  defaultFile: string,
  io: UserRemoveIo,
): Promise<number> {
  const parsed = parseRemoveArgs(argv);
  if (parsed === undefined) return -1;
  const file = parsed.file ?? defaultFile;
  return runRemove(file, parsed.name, io);
}

async function runRemove(file: string, name: string, io: UserRemoveIo): Promise<number> {
  let removed = false;
  try {
    await mutateUsersFile(file, (snapshot: UsersSnapshot) => {
      if (!snapshot.users.has(name)) throw new UsersFileError(`user ${name} not found`);
      checkRemoveGuards(snapshot.users, name);
      snapshot.users.delete(name);
      removed = true;
    });
  } catch (error) {
    io.err(errorMessage(error));
    return 1;
  }
  if (!removed) return 1;
  io.out(`user ${name} removed`);
  io.out(REMOVE_REVOKE_NOTE);
  return 0;
}
