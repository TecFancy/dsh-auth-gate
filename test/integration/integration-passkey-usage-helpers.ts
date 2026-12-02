import { join } from "node:path";
import { expect } from "vitest";
import { loadUsersFile, type PasskeyRecord } from "../../src/host/entities/user/index.js";

async function readStoredPasskey(
  usersFile: string,
  credentialId: string,
): Promise<PasskeyRecord | undefined> {
  const users = (await loadUsersFile(usersFile)).snapshot.users;
  for (const user of users.values()) {
    const record = user.passkeys?.find((candidate) => candidate.credentialId === credentialId);
    if (record !== undefined) return record;
  }
  return undefined;
}

export async function waitForCondition(
  condition: () => boolean | Promise<boolean>,
  timeoutMs = 5_000,
): Promise<void> {
  const start = Date.now();
  while (!(await condition())) {
    if (Date.now() - start > timeoutMs) throw new Error("timed out waiting for condition");
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
}

/** 真实 root 接线落盘：最近使用时间前进，而认证器计数器仍只留在进程内。 */
export async function expectPasskeyUsagePersisted(
  root: string,
  credentialId: string,
): Promise<void> {
  const usersFile = join(root, "users.yaml");
  await waitForCondition(async () => {
    const record = await readStoredPasskey(usersFile, credentialId);
    return (record?.lastUsedAt ?? 0) > 0;
  });
  const record = await readStoredPasskey(usersFile, credentialId);
  expect(record).toMatchObject({ credentialId, signCount: 0 });
  expect(record?.lastUsedAt).toBeGreaterThan(0);
}
