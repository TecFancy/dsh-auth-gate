import z from "@deepseek-ai/schemastery";
import { type PasskeySettings } from "./host/features/passkey/index.js";
import type { SessionStore } from "./host/entities/session/index.js";
import { type WrappableServer } from "./host/shared/guard/index.js";
import type { VolatileField } from "./host/shared/lib/index.js";
/**
 * Passkey（通行密钥）配置片段与 root 侧装配。
 *
 * 本文件是这条功能的自包含配置边界（与 `telemetry-wiring.ts` 同性质）：`AuthConfig` 直接
 * extends `PasskeyFields`，`src/index.ts` 只留下 `...passkeyConfigFields`、一次 `wirePasskey`
 * 调用，以及把 `enabled` 透传给端点接线。
 *
 * 配置语义见 `docs/history/plans/passkey-login-plan_zh.md` §5.2：`publicHost` 是 RP ID/origin 的
 * 唯一锚点（绝不读请求头 `Host`）；功能配置不成立时 **fail-closed**（按 off 处理、error 日志），
 * 实例照常启动，口令 + TOTP 登录不受影响。
 */
export interface PasskeyFields {
    /**
     * 通行密钥登录开关：`"off"`（默认，出厂关闭）、`"optional"`（用户可自行注册/使用）或
     * `"required"`（passkey-only：口令与「口令 + TOTP」都不能建立新会话）。
     *
     * 仅 password 模式生效；token 模式配非 off 只记 error 并按 off 处理。
     *
     * `"required"` 是**实例级**策略，不是账号级：这道门保护的是整个实例，登录用户之间不做隔离
     * （见 `.agents/notes/implemented/architecture/2026-11-15-no-user-isolation.zh.md`），所以「某个账号单独
     * 禁用口令」在这个模型里没有意义。开启前必须已经注册并验证过至少一把通行密钥，否则实例会
     * 进入谁都进不来的状态；恢复办法是改回 `"optional"` 并重启。
     */
    passkey: "off" | "optional" | "required";
    /** 浏览器 passkey 弹窗里的 RP 展示名（不参与校验）。 */
    passkeyRpName: string;
    /** RP ID 覆盖值；`""` = 取 `publicHost` 的 hostname（无端口、无 scheme）。 */
    passkeyRpId: string;
    /** 允许的 origin 精确白名单；`[]` = `[origin(publicHost)]`。 */
    passkeyOrigins: string[];
    /** 计数器回退且凭证为设备绑定时是否拒绝；默认 false（只 warn，尽力检测）。 */
    passkeyEnforceCounter: boolean;
    /**
     * 登录页是否启用 passkey 自动填充（条件 UI）；默认 false，可由管理员在设置页打开。
     *
     * 必须是 `.volatile()` 的盒子：宿主 `dsh-settings` 只把 volatile 字段投影成设置页表单，
     * 也只允许写回这些字段。漏标的表现是管理员勾选后 `settings.update` 抛
     * `Config field "passkeyConditionalUi" is not volatile`，端点把异常吞成 200、界面显示
     * 「设置已保存」，而重启后回到配置文件的值。经 `get()` 读当前快照。
     */
    passkeyConditionalUi: VolatileField<boolean>;
}
/** 配置片段对应的 schema 节点（展开进 `src/index.ts` 的 `Config`）。 */
export declare const passkeyConfigFields: {
    passkey: z<"required" | "off" | "optional", "required" | "off" | "optional", "defined">;
    passkeyRpName: z<string, string, "defined">;
    passkeyRpId: z<string, string, "defined">;
    passkeyOrigins: z<string[], string[], "defined">;
    passkeyEnforceCounter: z<boolean, boolean, "defined">;
    passkeyConditionalUi: z<boolean, boolean, "volatile-defined">;
};
/** `wirePasskey` 需要的配置子集（结构兼容 `AuthConfig`；root 直接传整个 config 即可）。 */
export interface PasskeyWiringConfig extends PasskeyFields {
    mode: "token" | "password";
    publicHost: string;
    totp: "off" | "optional" | "required";
    log: {
        error(message: unknown): void;
        info(message: unknown): void;
    };
}
/** 装配结果：`enabled` 只表示「password 模式下功能可用」，`settings` 供后续端点使用。 */
export interface PasskeyWiringResult {
    readonly enabled: boolean;
    /**
     * 口令登录是否被策略关闭（`passkey: "required"`）。**与 `enabled` 正交**：WebAuthn 参数写坏时
     * `enabled: false` 而这里仍是 `true`，实例进入「谁都进不来」的 fail-closed 状态，绝不退回口令。
     */
    readonly passwordLoginDisabled: boolean;
    readonly settings: PasskeySettings;
    /** 登录页 passkey 入口的渲染参数；功能不可用时 undefined。 */
    readonly login: {
        readonly enabled: boolean;
        readonly conditionalUi: boolean;
    } | undefined;
}
/**
 * 解析并自检 passkey 配置：功能不成立时返回 `enabled: false` 并打 error 日志（fail-closed，
 * 实例照常启动）；`totp: "required"` 与 passkey 同开时打 info（passkey 满足 2FA，不降级）。
 *
 * `passkey: "required"` 且 WebAuthn 参数不成立时，error 日志额外说明「口令登录同样关闭」，
 * 因为这是运维最需要立刻看到的一句话：实例此刻谁都进不来。
 */
export declare function wirePasskey(config: PasskeyWiringConfig): PasskeyWiringResult;
/** `makePasskeyWiring` 需要的 root 侧输入（只含端点注册与登录页渲染用到的事实）。 */
export interface PasskeyRouteWiringInput {
    readonly server: WrappableServer;
    readonly config: {
        readonly cookieName: string;
        readonly cookieSecure: boolean;
        readonly sessionTtl: number;
        readonly publicHost: string;
        readonly clientIpHeader: string;
        readonly trustedProxyCidrs: string[];
        readonly totp: "off" | "optional" | "required";
        /** 共存模式下是否在登录/失败卡上提供 DSH 原生设备配对入口（与口令/Token 卡一致）。 */
        readonly nativeLoginRoutes?: boolean | undefined;
    };
    readonly auth: {
        readonly sessions: SessionStore | undefined;
    };
    /** 登录成功后把浏览器送回 dsh 的 launch-token 桥（与口令登录共用）。 */
    readonly launchTokenBridge: () => Promise<string | undefined>;
    readonly usersPath: string;
    readonly settings: PasskeySettings;
    /** 条件 UI 的当前值（可由 admin 在设置页改写；`wirePasskey` 的初始值来自配置）。 */
    readonly conditionalUi: () => boolean;
    /**
     * 写回条件 UI 开关（宿主 settings 服务）。
     *
     * 内存值**先**改、再写回：写回失败只记日志，本次进程内仍然生效（开关是偏好，不是安全边界），
     * 重启后回到配置文件的值。调用方 `src/auth-routes.ts` 的 `persistConditionalUi` 就是这个顺序。
     */
    readonly persistConditionalUi: (enabled: boolean) => Promise<void>;
    /** 与口令登录共用的 TOTP 防重放单例（注册/删除的再认证用）。 */
    readonly replayCheck: (username: string, counter: number, code: string) => boolean;
    readonly log: {
        error(message: unknown): void;
        warn(message: unknown): void;
        info(message: unknown): void;
    };
}
/**
 * 注册 passkey 登录的两个端点（begin + finish）。`settings.enabled === false` 时什么都不注册，
 * 返回空 disposer：端点只在功能可用时存在，`/auth/passkey/*` 未启用时落到 `/auth` 的 404 兜底。
 *
 * 限速与口令登录**分开**：passkey 失败不会把口令登录的锁定桶打满，反之亦然。
 */
export declare function makePasskeyWiring(input: PasskeyRouteWiringInput): () => void;
