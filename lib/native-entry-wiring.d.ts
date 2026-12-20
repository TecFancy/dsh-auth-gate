import type { Context } from "@deepseek-ai/cordis";
import type { ConfiguredProbe } from "./host/features/bootstrap/index.js";
import { type SessionStore } from "./host/entities/session/index.js";
import { type WrappableServer } from "./host/shared/guard/index.js";
import type { HostSessionVerifier } from "./host-session-gate.js";
export interface NativeEntryWiringInput {
    readonly ctx: Context;
    readonly server: WrappableServer;
    readonly hostSessionTrust: "off" | "owner";
    readonly nativeLoginRoutes: boolean;
    readonly probe: ConfiguredProbe;
    readonly sessions: () => SessionStore | undefined;
    readonly cookieName: string;
    readonly cookieSecure: boolean;
    readonly verifier: HostSessionVerifier;
    readonly log: {
        error(message: unknown): void;
        warn(message: unknown): void;
    };
}
/**
 * 在 DSH 的 Token / QR 兑换监听器之前加一道前置判定。
 *
 * 兑换发生在 `webserver/request` 瀑布里、早于路由守卫；只改门会漏掉“原生登录开关关闭时
 * 仍能换取宿主会话”的路径。这里校验精确形状、开关、配置完成、本地会话限制、宿主能力与
 * 来源围栏，之后才 `await next()`；Token 兑换成功时还负责按 `cookieSecure` 补齐 Secure。
 */
export declare function mountNativeEntryWiring(input: NativeEntryWiringInput): void;
