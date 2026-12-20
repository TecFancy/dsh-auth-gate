import { type TotpReplayGuard } from "./host/features/totp/index.js";
import { type WrappableServer } from "./host/shared/guard/index.js";
import type { LoginRateLimiter } from "./host/shared/rate-limit/index.js";
import type { SessionStore } from "./host/entities/session/index.js";
/**
 * `/auth` 端点的 root 侧装配（与 `admin-wiring.ts`、`bootstrap-wiring.ts` 同性质，从 `src/index.ts`
 * 拆出，守住 250 行文件上限）：按 mode 二选一，把包装后的 `register`、限速桶、防重放单例、
 * 挑战 cookie 密钥与日志收拢成端点 deps，root 只保留接线语义（建谁、按什么顺序建）。
 *
 * 两个分支都往端点 deps 里放 `mode` 与 `version`：它们是**实例事实**而不是身份事实，
 * `/auth/status` 原样透传给客户端，设置页页脚据此渲染版本行与星标入口的受众。
 */
/** 只看端点注册需要的配置（结构兼容 `AuthConfig`，根文件传整个 config 即可）。 */
export interface EndpointsConfig {
    mode: "token" | "password";
    cookieName: string;
    cookieSecure: boolean;
    sessionTtl: number;
    publicHost: string;
    clientIpHeader: string;
    trustedProxyCidrs: string[];
    totp: "off" | "optional" | "required";
    logoutOrder: number;
    /** 共存模式下是否显示 DSH 原生设备配对入口。 */
    nativeLoginRoutes: boolean;
}
export interface EndpointsWiringInput {
    server: WrappableServer;
    config: EndpointsConfig;
    /** 会话层（异步就绪，每次现取）。 */
    auth: {
        sessions: SessionStore | undefined;
    };
    /** token 模式的共享 token 解析器；password 模式为 undefined。 */
    resolveToken: (() => Promise<string | undefined>) | undefined;
    /** launch-token 桥：两种模式共用同一个实例（登录成功后换 dsh 的 browser-session cookie）。 */
    launchTokenBridge: () => Promise<string | undefined>;
    /** users.yaml 路径（`""` 已由 root 解析成默认路径）。 */
    usersPath: string;
    /** 登录限速器（password 模式用；与改密桶、管理桶互不影响）。 */
    limiter: LoginRateLimiter;
    /** 登录与改密共用的防重放单例（D22）。 */
    replayGuard: TotpReplayGuard;
    /** 挑战 cookie 的进程级 HMAC 密钥（D10）。 */
    challengeMacKey: Uint8Array;
    /** passkey 功能是否启用（`wirePasskey` 的结果；透传给 `/auth/status`，token 模式恒 false）。 */
    passkeyEnabled: boolean;
    /**
     * 口令登录是否被策略关闭（`passkey: "required"`）。**与 `passkeyEnabled` 正交**：WebAuthn
     * 配置写坏时前者仍是 true，实例进入谁都进不来的 fail-closed 状态。
     */
    passwordLoginDisabled: boolean;
    /** `passwordLoginDisabled` 且 WebAuthn 不可用时的固定原因（诊断卡文案）。 */
    passkeyDisabledReason?: string | undefined;
    /** 登录页是否渲染 passkey 入口（未启用时 undefined）；条件 UI 由 `conditionalUi` 控制。 */
    /** 登录页 passkey 入口的读取器（每次渲染现取；条件 UI 开关可运行时改写）。 */
    passkeyLogin?: (() => {
        readonly enabled: boolean;
        readonly conditionalUi: boolean;
    }) | undefined;
    log: {
        error(message: unknown): void;
        info(message: unknown): void;
        warn(message: unknown): void;
    };
}
/**
 * 端点注册（按 mode 二选一，包装后的 register；P26）。**立即执行注册**并返回合并
 * disposer（作为 ctx.effect 的 callback 返回值；不得再包一层函数，否则会被 cordis
 * 当作 disposer 存起来，注册永不发生，实测 404）。
 */
export declare function makeEndpointsWiring(input: EndpointsWiringInput): () => void;
