import type { Context } from "@deepseek-ai/cordis";
import {
  isLiveOwnerPeer,
  type HostSessionCheck,
  type HostSessionCheckRequest,
  type HostSessionVerifier,
} from "./host-session-gate.js";

/** 宿主 `connection.authentication` 的结构镜像（不 import 宿主包）。 */
interface HostAuthenticationLike {
  authenticate?: (request: HostSessionCheckRequest) => unknown;
}

export interface HostSessionVerifierLog {
  error(message: unknown): void;
  info(message: unknown): void;
  warn?(message: unknown): void;
}

/**
 * 接入宿主认证注册表，供门在本地会话缺失时验证 DSH Token / Remote 会话。
 *
 * 注册表只在 `connection.authentication.authenticate` 确实存在时算可用；服务晚到或卸载
 * 都按不可用处理，门会拒绝而不是把请求当作匿名放行。结果必须是同步的 PeerAdmission：
 * thenable / 未知形状 / 非 owner / 已 abort 的 Peer 都按不可用或缺失处理。
 */
export function wireHostSessionVerifier(
  ctx: Context,
  log: HostSessionVerifierLog,
): HostSessionVerifier {
  let authenticate: ((request: HostSessionCheckRequest) => unknown) | undefined;
  let available = false;
  let owner: object | undefined;
  let reportedRuntimeFailure = false;
  if (typeof ctx.inject === "function") {
    ctx.inject(["connection", "connection.authentication"], (connectionCtx) => {
      try {
        const authentication = connectionCtx.get("connection.authentication") as unknown as
          HostAuthenticationLike | undefined;
        if (typeof authentication?.authenticate !== "function") {
          log.error(
            "host session trust unavailable: connection.authentication.authenticate is missing; host sessions stay rejected",
          );
          return;
        }
        const token = {};
        const bound = authentication.authenticate.bind(authentication);
        owner = token;
        authenticate = bound;
        available = true;
        log.info(
          "host session trust enabled: owner sessions from the host authentication registry are accepted",
        );
        connectionCtx.effect(
          () => () => {
            if (owner !== token) return;
            owner = undefined;
            authenticate = undefined;
            available = false;
          },
          "dsh-auth-gate: host session verifier",
        );
      } catch (error) {
        log.error(
          `host session trust wiring failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    });
  } else {
    log.warn?.(
      "host session trust unavailable: context has no inject; host sessions stay rejected",
    );
  }
  const check = (request: HostSessionCheckRequest): HostSessionCheck => {
    if (!available || authenticate === undefined) return { status: "unavailable" };
    let outcome: unknown;
    try {
      outcome = authenticate(request);
    } catch (error) {
      if (!reportedRuntimeFailure) {
        reportedRuntimeFailure = true;
        log.warn?.(
          `host session verification failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
      return { status: "unavailable" };
    }
    return interpretAdmission(outcome);
  };
  return {
    isAvailable: () => available,
    check,
  };
}

/** 把宿主的 PeerAdmission 收窄为门能用的结果；未知形状一律 fail-closed。 */
function interpretAdmission(outcome: unknown): HostSessionCheck {
  if (outcome === null || typeof outcome !== "object") return { status: "unavailable" };
  if (typeof (outcome as { then?: unknown }).then === "function") {
    void Promise.resolve(outcome).catch(() => undefined);
    return { status: "unavailable" };
  }
  if ("peer" in outcome) {
    const peer = (outcome as { peer?: unknown }).peer;
    if (peer !== undefined && isLiveOwnerPeer(peer)) return { status: "authenticated", peer };
    return { status: "missing" };
  }
  const rejection = (outcome as { rejection?: unknown }).rejection;
  if (rejection === 401) return { status: "missing" };
  if (rejection === 403) return { status: "forbidden" };
  return { status: "unavailable" };
}
