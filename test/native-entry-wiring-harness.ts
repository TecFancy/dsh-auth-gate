import type { Context } from "@deepseek-ai/cordis";
import type { IncomingMessage, ServerResponse } from "node:http";
import { mountNativeEntryWiring } from "../src/native-entry-wiring.js";
import type { ConfiguredProbe } from "../src/host/features/bootstrap/index.js";
import type { SessionStore } from "../src/host/entities/session/index.js";
import type { WrappableServer } from "../src/host/shared/guard/index.js";
import type { HostSessionVerifier } from "../src/host-session-gate.js";

type Listener = (
  req: IncomingMessage,
  res: ServerResponse,
  next: () => Promise<void>,
) => void | Promise<void>;
interface OnCall {
  readonly name: string;
  readonly listener: Listener;
  readonly options: unknown;
}
interface BailCall {
  readonly target: unknown;
  readonly name: string;
  readonly request: Record<string, unknown>;
  readonly policy: string;
}
interface FakeRes {
  readonly destroyed: boolean;
  readonly writableEnded: boolean;
  readonly headersSent: boolean;
  readonly writeHead: (status: number, headersArg?: unknown) => FakeRes;
  readonly end: (body?: string) => FakeRes;
  readonly setHeader: (name: string, value: unknown) => FakeRes;
  readonly getHeader: (name: string) => unknown;
}

export function makeRes() {
  const state = { destroyed: false, writableEnded: false, headersSent: false };
  const writeHeads: { status: number; headers: unknown }[] = [];
  const bodies: (string | null)[] = [];
  const headers = new Map<string, unknown>();
  const res: FakeRes = {
    get destroyed() {
      return state.destroyed;
    },
    get writableEnded() {
      return state.writableEnded;
    },
    get headersSent() {
      return state.headersSent;
    },
    writeHead(status: number, headersArg?: unknown) {
      state.headersSent = true;
      writeHeads.push({ status, headers: headersArg });
      if (headersArg !== null && typeof headersArg === "object" && !Array.isArray(headersArg)) {
        for (const [key, value] of Object.entries(headersArg as Record<string, unknown>)) {
          headers.set(key.toLowerCase(), value);
        }
      }
      return res;
    },
    end(body?: string) {
      state.writableEnded = true;
      bodies.push(body ?? null);
      return res;
    },
    setHeader(name: string, value: unknown) {
      headers.set(name.toLowerCase(), value);
      return res;
    },
    getHeader(name: string) {
      return headers.get(name.toLowerCase());
    },
  };
  return { res: res as unknown as ServerResponse, state, writeHeads, bodies, headers };
}

export function makeReq(url: string, method = "GET", headers: Record<string, string> = {}) {
  return { url, method, headers, socket: { destroyed: false } } as unknown as IncomingMessage;
}

export interface HarnessOptions {
  readonly trust?: "off" | "owner";
  readonly native?: boolean;
  readonly cookieSecure?: boolean;
  readonly available?: boolean;
  readonly probeState?: "configured" | "unconfigured" | "unknown";
  readonly sessions?: () => SessionStore | undefined;
  readonly bail?:
    ((target: unknown, name: string, request: unknown, policy: string) => unknown) | null;
  readonly hasOn?: boolean;
}

export function makeHarness(options: HarnessOptions = {}) {
  const onCalls: OnCall[] = [];
  const bailCalls: BailCall[] = [];
  const errors: unknown[] = [];
  const warns: unknown[] = [];
  const state = { probe: 0, lastBail: undefined as { transport?: unknown } | undefined };
  const events: Record<string, unknown> = {};
  if (options.hasOn !== false) {
    events["on"] = (_name: string, listener: Listener, opts?: unknown) => {
      onCalls.push({ name: String(_name), listener, options: opts });
      return () => undefined;
    };
  }
  if (options.bail !== null) {
    const impl = options.bail ?? (() => ({ kind: "allow" }));
    events["bail"] = (target: unknown, name: string, request: unknown, policy: string) => {
      const requestRecord = request as Record<string, unknown>;
      state.lastBail = request as { transport?: unknown };
      bailCalls.push({
        target,
        name: String(name),
        request: requestRecord,
        policy: String(policy),
      });
      return impl(target, String(name), request, String(policy));
    };
  }
  const probe = {
    state: () => {
      state.probe += 1;
      return Promise.resolve(options.probeState ?? "configured");
    },
    markConfigured: () => undefined,
  } as unknown as ConfiguredProbe;
  const emptyStore = { getByToken: () => undefined } as unknown as SessionStore;
  const verifier: HostSessionVerifier = {
    isAvailable: () => options.available !== false,
    check: () => ({ status: "missing" }),
  };
  mountNativeEntryWiring({
    ctx: events as unknown as Context,
    server: {} as WrappableServer,
    hostSessionTrust: options.trust ?? "owner",
    nativeLoginRoutes: options.native ?? true,
    probe,
    sessions: options.sessions ?? (() => emptyStore),
    cookieName: "dsh_auth",
    cookieSecure: options.cookieSecure ?? false,
    verifier,
    log: {
      error: (message: unknown) => {
        errors.push(message);
      },
      warn: (message: unknown) => {
        warns.push(message);
      },
    },
  });
  return { onCalls, bailCalls, errors, warns, state, events };
}

export async function run(
  harness: ReturnType<typeof makeHarness>,
  req: IncomingMessage,
  next?: () => Promise<void>,
) {
  const listener = harness.onCalls[0]?.listener;
  if (listener === undefined) throw new Error("listener not registered");
  const response = makeRes();
  let nextCalls = 0;
  const nextFn =
    next ??
    (() => {
      nextCalls += 1;
      return Promise.resolve();
    });
  await listener(req, response.res, nextFn);
  return { ...response, nextCalls };
}
