/** 同一凭据两次节流写盘尝试之间的间隔；内存里的最近使用时间不受它限制。 */
export const PASSKEY_USAGE_WRITE_INTERVAL_MS = 60 * 60 * 1000;
/**
 * 进程内最近使用记录 + 每凭据每小时最多一个在途写盘。
 *
 * `noteUsed` 先同步更新内存，再启动尽力而为的异步写。写盘期间的新登录只更新内存、不排队；
 * 失败后清除节流占位，下一次登录可以立即重试。读列表时叠加落盘快照与内存值，取较大者。
 */
export class PasskeyUsageStore {
    write;
    logger;
    now;
    recent = new Map();
    lastWriteAt = new Map();
    writing = new Set();
    constructor(options) {
        this.write = options.write;
        this.logger = options.logger;
        this.now = options.now ?? Date.now;
    }
    /** 设置页读取的有效时间：刚登录的内存值无需等待节流写盘即可生效。 */
    lastUsedAt(record) {
        return Math.max(record.lastUsedAt, this.recent.get(record.credentialId) ?? 0);
    }
    /** 同步记使用并启动异步写盘；不向登录路径返回 promise，也不让写失败向上传播。 */
    noteUsed(credentialId) {
        const usedAt = Math.max(this.now(), this.recent.get(credentialId) ?? 0);
        this.recent.set(credentialId, usedAt);
        if (this.writing.has(credentialId) || !this.writeDue(credentialId, usedAt))
            return;
        this.lastWriteAt.set(credentialId, usedAt);
        this.writing.add(credentialId);
        void this.persist(credentialId, usedAt);
    }
    writeDue(credentialId, usedAt) {
        const previous = this.lastWriteAt.get(credentialId);
        return previous === undefined || usedAt - previous >= PASSKEY_USAGE_WRITE_INTERVAL_MS;
    }
    async persist(credentialId, usedAt) {
        try {
            await this.write(credentialId, usedAt);
        }
        catch (error) {
            if (this.lastWriteAt.get(credentialId) === usedAt)
                this.lastWriteAt.delete(credentialId);
            this.logger.warn(`passkey usage: write failed for credential ${credentialId.slice(0, 8)}: ${error instanceof Error ? error.message : String(error)}`);
        }
        finally {
            this.writing.delete(credentialId);
        }
    }
}
/**
 * 构造唯一落盘通道：锁内重读的快照按 credentialId 定位记录，只前进 `lastUsedAt`。
 * 凭据在并发下已被删除时不改任何字段，也不抛错。
 */
export function makePasskeyUsageWriter(mutateUsers) {
    return async (credentialId, lastUsedAt) => {
        await mutateUsers((snapshot) => {
            for (const user of snapshot.users.values()) {
                const record = user.passkeys?.find((candidate) => candidate.credentialId === credentialId);
                if (record === undefined)
                    continue;
                if (lastUsedAt > record.lastUsedAt)
                    record.lastUsedAt = lastUsedAt;
                return;
            }
        });
    };
}
