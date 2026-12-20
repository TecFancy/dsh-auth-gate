/** 宿主持久会话与本插件门的组合：仅在显式开启时由根接线安装。 */
import { type SessionStore } from "./host/entities/session/index.js";
import { type Gate, type GateDecision, type GateRequestContext, type GuardKind, type GuardRequest } from "./host/shared/guard/index.js";
/** 本地会话（本插件的 `dsh_auth` 会话表）对一次请求的类别。 */
export type LocalSessionKind = "none" | "full" | "restricted" | "bootstrap" | "unavailable";
/** 宿主认证注册表的一次验证结果。 */
export type HostSessionCheck = {
    readonly status: "authenticated";
    readonly peer: unknown;
} | {
    readonly status: "missing";
} | {
    readonly status: "forbidden";
} | {
    readonly status: "unavailable";
};
/** 传给宿主认证注册表的请求事实（`ConnectionTrustRequest` 的最小子集）。 */
export interface HostSessionCheckRequest {
    readonly headers: GuardRequest["headers"];
    readonly method?: string | undefined;
    readonly url?: string | undefined;
    readonly signal?: AbortSignal | undefined;
    readonly socket?: {
        readonly destroyed: boolean;
    } | undefined;
}
/** 宿主 `connection.authentication` 的结构镜像：只在能力就绪时可验证。 */
export interface HostSessionVerifier {
    isAvailable(): boolean;
    check(request: HostSessionCheckRequest): HostSessionCheck;
}
/** 本插件自己的会话属于哪一类；bootstrap / 受限会话永远优先于宿主会话。 */
export declare function localSessionKind(req: GuardRequest, cookieName: string, sessions: SessionStore | undefined): LocalSessionKind;
/** 只把有效且未被释放的 owner Peer 当作宿主已认证身份。 */
export declare function isLiveOwnerPeer(peer: unknown): boolean;
export interface HostSessionGateOptions {
    /** 动态读取基础门（测试可替换 `auth.gate`）。 */
    readonly base: () => Gate;
    readonly verifier: HostSessionVerifier;
    readonly trustHostSessions: boolean;
    readonly nativeLoginRoutes: boolean;
    readonly localSession: (req: GuardRequest) => LocalSessionKind;
}
/**
 * 在基础门拒绝之后，只为「没有本地会话」的宿主路由尝试两件事：开放精确的原生登录入口，
 * 以及接受宿主认证注册表给出的 owner 会话。`/auth/*` 与本地受限/引导会话从不走这条回退；
 * 宿主已经传入的 Peer 直接复用，缺失时才询问注册表。
 */
export declare class HostSessionGate implements Gate {
    private readonly options;
    constructor(options: HostSessionGateOptions);
    decide(req: GuardRequest, kind: GuardKind, pathname: string, context?: GateRequestContext): Promise<GateDecision>;
    private afterLocalMiss;
    private nativeEntryAvailable;
    private hostFallback;
}
