/**
 * shared/guard 段公共面：跨段 import 的唯一入口。
 * 守卫核心机制：Gate 决策词汇 + webServer 包装（handler 与 0.2.2 resource 两种
 * 路由形态）+ 启动自检。
 * 2026-09-13：由 `export *` 改为显式清单；新增导出必须在此登记。
 */
export {
  crossSiteBounceResponse,
  isCrossSiteDocumentNavigation,
  serveCrossSiteBounce,
} from "./cross-site-bounce.js";
export { gateAllowedPeer, isGateAllow, noopGate } from "./gate.js";
export type {
  AdmitHook,
  Gate,
  GateAllowDecision,
  GateDecision,
  GateDeny,
  GateRequestContext,
  GateRedirectDeny,
  GateRouteContext,
  GateStatusDeny,
  GateUpgradeDeny,
  GuardKind,
  GuardRequest,
} from "./gate.js";
export {
  denyForbidden,
  denyHttp,
  denyUpgrade,
  GUARDED,
  guardHttp,
  guardUpgrade,
  isGuarded,
  isNavigationRequest,
  isProxyDeniedRequest,
  isPublicStaticPath,
  isSafeLocation,
  PROXY_MARKER_HEADER,
  PUBLIC_STATIC_PATHS,
  wrapServer,
} from "./guard.js";
export type {
  FallbackAuthAdapter,
  HostAuthPolicy,
  HostAuthRequest,
  HostAuthRule,
} from "./host-auth.js";
export type {
  GuardLog,
  GuardOptions,
  HttpHandler,
  UpgradeHandler,
  WrappableFallback,
  WrappableHttpRoute,
  WrappableResourceRoute,
  WrappableRoute,
  WrappableServer,
  WrappableUpgradeRoute,
} from "./guard.js";
export {
  denyBootstrap,
  denyReply,
  guardReplyToResponse,
  rebridgeReply,
  writeGuardReply,
} from "./http.js";
export type { GuardReply } from "./http.js";
export {
  isNativeLoginEntry,
  NATIVE_PAIRING_LOGIN_URL,
  nativeExchangeTrigger,
} from "./native-login.js";
export type { NativeExchangeTrigger } from "./native-login.js";
export { rebridgeDecision } from "./rebridge.js";
export type { AdmitRebridge, RebridgeDecision } from "./rebridge.js";
export { guardResource, toGuardRequest } from "./resource.js";
export type { ResourceHandler } from "./resource.js";
export { assertGuarded } from "./self-check.js";
