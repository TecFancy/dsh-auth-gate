import type { Gate, GateRequestContext, GuardRequest } from "../src/host/shared/guard/index.js";
import type { HostSessionCheck, HostSessionVerifier } from "../src/host-session-gate.js";

export function ownerPeer(): unknown {
  return { principal: { kind: "owner" }, signal: new AbortController().signal };
}

export function req(url = "/", headers: GuardRequest["headers"] = {}): GuardRequest {
  return { url, method: "GET", headers };
}

export function makeBase(decide: Gate["decide"]): {
  gate: Gate;
  calls: () => number;
  lastContext: () => GateRequestContext | undefined;
} {
  let calls = 0;
  let lastContext: GateRequestContext | undefined;
  const gate: Gate = {
    decide: (request, kind, pathname, context) => {
      calls += 1;
      lastContext = context;
      return decide(request, kind, pathname, context);
    },
  };
  return { gate, calls: () => calls, lastContext: () => lastContext };
}

export function makeVerifier(
  result: HostSessionCheck | (() => HostSessionCheck),
  available = true,
  onCheck?: () => void,
): HostSessionVerifier {
  return {
    isAvailable: () => available,
    check: () => {
      onCheck?.();
      if (!available) return { status: "unavailable" };
      return typeof result === "function" ? result() : result;
    },
  };
}

export const ROOT_ROUTE = { kind: "exact", path: "/", anonymous: true } as const;
