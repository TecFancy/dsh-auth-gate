import type { IncomingMessage, ServerResponse } from "node:http";
import type {
  GateRouteContext,
  GuardLog,
  WrappableRoute,
  WrappableServer,
  WrappableUpgradeRoute,
} from "../src/host/shared/guard/index.js";

export const log: GuardLog = { error: () => undefined };
export const route: GateRouteContext = { kind: "exact", path: "/", anonymous: true };

export function makeReq(url = "/"): IncomingMessage {
  return {
    url,
    method: "GET",
    headers: {},
    socket: { destroyed: false },
  } as unknown as IncomingMessage;
}

export interface ResState {
  status?: number;
  headers?: Record<string, string> | undefined;
  body?: string | null;
}

export function makeRes(): { res: ServerResponse; state: ResState } {
  const state: ResState = {};
  const res = {
    headersSent: false,
    writeHead(status: number, headers?: Record<string, string>) {
      state.status = status;
      state.headers = headers;
      res.headersSent = true;
      return res;
    },
    end(body?: string) {
      state.body = body ?? null;
      return res;
    },
  };
  return { res: res as unknown as ServerResponse, state };
}

export function makeFakeServer(): WrappableServer {
  const exact = new Map<string, WrappableRoute>();
  const prefixes = new Map<string, WrappableRoute>();
  const upgrades = new Map<string, WrappableUpgradeRoute>();
  const server: WrappableServer = {
    exact,
    prefixes,
    upgrades,
    fallback: undefined,
    register(entry) {
      exact.set(entry.path, entry);
      return () => exact.delete(entry.path);
    },
    registerUpgrade(entry) {
      upgrades.set(entry.path, entry);
      return () => upgrades.delete(entry.path);
    },
    registerFallback() {
      return () => undefined;
    },
  };
  return server;
}
