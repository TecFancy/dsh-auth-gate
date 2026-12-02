import type { PasskeyRecord, UsersSnapshot } from "../../../entities/user/index.js";
/** 同一凭据两次节流写盘尝试之间的间隔；内存里的最近使用时间不受它限制。 */
export declare const PASSKEY_USAGE_WRITE_INTERVAL_MS: number;
/** 使用记录写盘 seam；root 侧用 `mutateUsersFile(usersPath, ...)` 实现。 */
export type PasskeyUsageWriter = (credentialId: string, lastUsedAt: number) => Promise<void>;
/** 锁内 users 快照变更 seam，与 root 侧现有 `mutateUsers` 同一形状。 */
export type PasskeyUsageMutateUsers = (mutator: (snapshot: UsersSnapshot) => void | Promise<void>) => Promise<void>;
export interface PasskeyUsageStoreOptions {
    readonly write: PasskeyUsageWriter;
    readonly logger: {
        warn(message: unknown): void;
    };
    readonly now?: (() => number) | undefined;
}
/** 登录与列表共用的使用记录读面；测试可注入一个轻量实现。 */
export interface PasskeyUsage {
    noteUsed(credentialId: string): void;
    lastUsedAt(record: PasskeyRecord): number;
}
/**
 * 进程内最近使用记录 + 每凭据每小时最多一个在途写盘。
 *
 * `noteUsed` 先同步更新内存，再启动尽力而为的异步写。写盘期间的新登录只更新内存、不排队；
 * 失败后清除节流占位，下一次登录可以立即重试。读列表时叠加落盘快照与内存值，取较大者。
 */
export declare class PasskeyUsageStore implements PasskeyUsage {
    private readonly write;
    private readonly logger;
    private readonly now;
    private readonly recent;
    private readonly lastWriteAt;
    private readonly writing;
    constructor(options: PasskeyUsageStoreOptions);
    /** 设置页读取的有效时间：刚登录的内存值无需等待节流写盘即可生效。 */
    lastUsedAt(record: PasskeyRecord): number;
    /** 同步记使用并启动异步写盘；不向登录路径返回 promise，也不让写失败向上传播。 */
    noteUsed(credentialId: string): void;
    private writeDue;
    private persist;
}
/**
 * 构造唯一落盘通道：锁内重读的快照按 credentialId 定位记录，只前进 `lastUsedAt`。
 * 凭据在并发下已被删除时不改任何字段，也不抛错。
 */
export declare function makePasskeyUsageWriter(mutateUsers: PasskeyUsageMutateUsers): PasskeyUsageWriter;
