import type { IncomingMessage } from "node:http";

/** Guard 判定时报告的被包装入口类别。 */
export type GuardKind = "exact" | "prefix" | "upgrade" | "fallback";

/**
 * 门实际读取的请求契约：只要 `url`、`method` 和请求头。
 *
 * `IncomingMessage` 天然满足它（node:http 的 handler 入口原样传进来即可）；Fetch
 * `Request` 形态的 resource 入口由守卫复制这三项后传进来，不需要伪造完整
 * `IncomingMessage`，也不把 socket 这类 node 专属字段带进门的语义。
 */
export type GuardRequest = Pick<IncomingMessage, "url" | "method" | "headers">;

/** 302 拒绝：`location` 必须是站内相对路径（守卫渲染前还会再消毒一次）。 */
export interface GateRedirectDeny {
  deny: { redirect: string };
}

/** 状态码拒绝（API/JSON 面）：直接回 401/403/503，不做重定向。 */
export interface GateStatusDeny {
  deny: { status: 401 | 403 | 503 };
}

/** WS 升级拒绝：守卫在 ws 协商前拒握手，不进入原 handler，也不给 socket 挂监听器。 */
export interface GateUpgradeDeny {
  deny: { upgrade: true };
}

/**
 * 拒绝决策（P2 扩展；字符串分支向后兼容既有夹具）：
 * - `"deny"`：守卫默认语义 = 浏览器导航 302 登录页（带 `next`），其余 401；
 * - `{ deny: { redirect } }`：302 到 gate 给出的站内相对路径（受限会话 → `/auth/password`）；
 * - `{ deny: { status } }`：直接 401/403/503；
 * - `{ deny: { upgrade: true } }`：拒 WS 握手（误落到 HTTP 面时按 401 兜底）。
 */
export type GateDeny = "deny" | GateRedirectDeny | GateStatusDeny | GateUpgradeDeny;

/**
 * 带 Peer 的放行：宿主认证（或门自己的宿主会话回退）得到 owner Peer 时需要把它交给原
 * handler/resource；`peer` 缺省表示沿用宿主已经传入的 Peer。
 */
export interface GateAllowDecision {
  allow: { readonly peer?: unknown };
}

/** allow = 放行原 handler；拒绝分支由守卫执行 302/401/403/503/拒握手。 */
export type GateDecision = "allow" | GateAllowDecision | GateDeny;

/** 命名路由的原始注册声明，供需要按路由归属开放的原生登录入口判断。 */
export interface GateRouteContext {
  readonly kind: "exact" | "prefix";
  readonly path: string;
  readonly anonymous: boolean;
}

/**
 * 守卫一并交给门的请求事实（不进入 `GuardRequest` 的基础三项，避免改变旧门的输入）：
 * 宿主已放行的 Peer、路由声明、取消信号与断连状态。
 */
export interface GateRequestContext {
  readonly admittedPeer?: unknown;
  readonly route?: GateRouteContext | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly socket?: { readonly destroyed: boolean } | undefined;
}

/** 门：对一次被守卫的请求给出放行/拒绝决策。 */
export interface Gate {
  decide(
    req: GuardRequest,
    kind: GuardKind,
    pathname: string,
    context?: GateRequestContext,
  ): GateDecision | Promise<GateDecision>;
}

/** `allow` 与带 Peer 的放行统一判定；失败返回 false 时调用方可以收窄为 `GateDeny`。 */
export function isGateAllow(decision: GateDecision): decision is "allow" | GateAllowDecision {
  return (
    decision === "allow" ||
    (typeof decision === "object" && decision !== null && "allow" in decision)
  );
}

/** 放行决策要交给原 handler/resource 的 Peer：未携带时沿用宿主传入的 Peer。 */
export function gateAllowedPeer(
  decision: "allow" | GateAllowDecision,
  admittedPeer: unknown,
): unknown {
  return decision === "allow" ? admittedPeer : (decision.allow.peer ?? admittedPeer);
}

/**
 * 放行钩子：门返回 `allow` 之后、守卫执行原入口之前调用一次，回答的是「门放行了这次请求」。
 *
 * 它**不在门的判定路径上**：`decide()` 已经给出结论，钩子既不参与结论，也不在拒绝分支上出现。
 * 四类入口（exact / prefix / fallback / upgrade、handler 与 resource 两种形态）走同一条钩子。
 * 实现必须自己吞掉所有异常：守卫不 try/catch，钩子抛错会变成一次放行请求的失败；钩子也不得
 * 阻塞，异步工作交给它自己在后台完成。
 */
export type AdmitHook = () => void;

/** M1 惰性门：恒放行。M2 用 token/密码门整体替换。 */
export const noopGate: Gate = { decide: () => "allow" };
