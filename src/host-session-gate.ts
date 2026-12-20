/** 宿主持久会话与本插件门的组合：仅在显式开启时由根接线安装。 */
import {
  isBootstrapSession,
  sessionOfRequest,
  type SessionStore,
} from "./host/entities/session/index.js";
import { isRestrictedSession } from "./host/features/password/index.js";
import { parseCookieHeader } from "./host/shared/http/index.js";
import { isAuthPath } from "./host/shared/protocol/index.js";
import {
  isGateAllow,
  isNativeLoginEntry,
  type Gate,
  type GateDecision,
  type GateDeny,
  type GateRequestContext,
  type GuardKind,
  type GuardRequest,
} from "./host/shared/guard/index.js";

/** 本地会话（本插件的 `dsh_auth` 会话表）对一次请求的类别。 */
export type LocalSessionKind = "none" | "full" | "restricted" | "bootstrap" | "unavailable";

/** 宿主认证注册表的一次验证结果。 */
export type HostSessionCheck =
  | { readonly status: "authenticated"; readonly peer: unknown }
  | { readonly status: "missing" }
  | { readonly status: "forbidden" }
  | { readonly status: "unavailable" };

/** 传给宿主认证注册表的请求事实（`ConnectionTrustRequest` 的最小子集）。 */
export interface HostSessionCheckRequest {
  readonly headers: GuardRequest["headers"];
  readonly method?: string | undefined;
  readonly url?: string | undefined;
  readonly signal?: AbortSignal | undefined;
  readonly socket?: { readonly destroyed: boolean } | undefined;
}

/** 宿主 `connection.authentication` 的结构镜像：只在能力就绪时可验证。 */
export interface HostSessionVerifier {
  isAvailable(): boolean;
  check(request: HostSessionCheckRequest): HostSessionCheck;
}

/** 本插件自己的会话属于哪一类；bootstrap / 受限会话永远优先于宿主会话。 */
export function localSessionKind(
  req: GuardRequest,
  cookieName: string,
  sessions: SessionStore | undefined,
): LocalSessionKind {
  if (sessions === undefined) {
    const cookie = parseCookieHeader(req.headers.cookie, cookieName);
    const hasCookie = cookie !== undefined && cookie !== "";
    const hasBearer = /^Bearer\s+(.+)$/i.test(req.headers.authorization ?? "");
    return hasCookie || hasBearer ? "unavailable" : "none";
  }
  const session = sessionOfRequest(req, cookieName, sessions);
  if (session === undefined) return "none";
  if (isBootstrapSession(session)) return "bootstrap";
  if (isRestrictedSession(session)) return "restricted";
  return "full";
}

/** 只把有效且未被释放的 owner Peer 当作宿主已认证身份。 */
export function isLiveOwnerPeer(peer: unknown): boolean {
  if (typeof peer !== "object" || peer === null) return false;
  const candidate = peer as { principal?: unknown; signal?: unknown };
  if (typeof candidate.principal !== "object" || candidate.principal === null) return false;
  if ((candidate.principal as { kind?: unknown }).kind !== "owner") return false;
  if (typeof candidate.signal !== "object" || candidate.signal === null) return false;
  return (candidate.signal as { aborted?: unknown }).aborted === false;
}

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
export class HostSessionGate implements Gate {
  private readonly options: HostSessionGateOptions;

  constructor(options: HostSessionGateOptions) {
    this.options = options;
  }

  async decide(
    req: GuardRequest,
    kind: GuardKind,
    pathname: string,
    context: GateRequestContext = {},
  ): Promise<GateDecision> {
    const baseDecision = await this.options.base().decide(req, kind, pathname, context);
    if (isGateAllow(baseDecision)) return baseDecision;
    if (isAuthPath(pathname)) return baseDecision;
    const local = this.options.localSession(req);
    // 本地凭据存在但会话表不可读：不能把它当成「没有本地会话」而交给宿主身份回退。
    if (local === "unavailable") return { deny: { status: 503 } };
    if (local !== "none") return baseDecision;
    return this.afterLocalMiss(req, kind, pathname, context, baseDecision);
  }

  private afterLocalMiss(
    req: GuardRequest,
    kind: GuardKind,
    pathname: string,
    context: GateRequestContext,
    baseDecision: GateDeny,
  ): GateDecision {
    if (this.options.nativeLoginRoutes && this.nativeEntryAvailable(req, kind, pathname, context)) {
      return "allow";
    }
    if (!this.options.trustHostSessions) return baseDecision;
    return this.hostFallback(req, context, baseDecision);
  }

  private nativeEntryAvailable(
    req: GuardRequest,
    kind: GuardKind,
    pathname: string,
    context: GateRequestContext,
  ): boolean {
    if (kind === "upgrade" || !this.options.verifier.isAvailable()) return false;
    return isNativeLoginEntry(req, pathname, context.route);
  }

  private hostFallback(
    req: GuardRequest,
    context: GateRequestContext,
    baseDecision: GateDeny,
  ): GateDecision {
    if (context.admittedPeer !== undefined) {
      return isLiveOwnerPeer(context.admittedPeer)
        ? { allow: { peer: context.admittedPeer } }
        : baseDecision;
    }
    // API 凭据头不能退化成匿名导航的宿主回退；宿主认证已经接受它的路由会直接带 Peer 到达。
    if (req.headers.authorization !== undefined) return baseDecision;
    const checked = this.options.verifier.check({
      headers: req.headers,
      method: req.method,
      url: req.url,
      signal: context.signal,
      socket: context.socket,
    });
    if (checked.status === "authenticated") return { allow: { peer: checked.peer } };
    if (checked.status === "forbidden") return { deny: { status: 403 } };
    if (checked.status === "unavailable") return { deny: { status: 503 } };
    return baseDecision;
  }
}
