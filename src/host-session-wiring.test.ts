import type { Context } from "@deepseek-ai/cordis";
import { describe, expect, it } from "vitest";
import { wireHostSessionVerifier } from "./host-session-wiring.js";

function ownerPeer(signal = new AbortController().signal): unknown {
  return { principal: { kind: "owner" }, signal };
}

function makeLog() {
  const errors: unknown[] = [];
  const infos: unknown[] = [];
  const warns: unknown[] = [];
  return {
    errors,
    infos,
    warns,
    error: (message: unknown) => {
      errors.push(message);
    },
    info: (message: unknown) => {
      infos.push(message);
    },
    warn: (message: unknown) => {
      warns.push(message);
    },
  };
}

function injectContext() {
  const disposers: (() => void)[] = [];
  let authentication: unknown;
  const connectionCtx = {
    get: (key: string) => (key === "connection.authentication" ? authentication : undefined),
    effect: (callback: () => unknown) => {
      const cleanup = callback();
      if (typeof cleanup === "function") disposers.push(cleanup as () => void);
    },
  };
  const ctx = {
    inject: (_names: unknown, callback: (value: unknown) => void) => {
      callback(connectionCtx);
    },
  } as unknown as Context;
  return {
    ctx,
    disposers,
    setAuth: (value: unknown) => {
      authentication = value;
    },
  };
}

describe("wireHostSessionVerifier: availability", () => {
  it("reports missing authenticate as unavailable instead of throwing", () => {
    const helper = injectContext();
    helper.setAuth({});
    const log = makeLog();
    const verifier = wireHostSessionVerifier(helper.ctx, log);
    expect(verifier.isAvailable()).toBe(false);
    expect(verifier.check({ headers: {} })).toEqual({ status: "unavailable" });
    expect(log.errors.join(" ")).toContain("authenticate");
  });

  it("reports a wiring get failure and stays unavailable", () => {
    const log = makeLog();
    const ctx = {
      inject: (_names: unknown, callback: (value: unknown) => void) => {
        callback({
          get: () => {
            throw new Error("boom");
          },
          effect: () => undefined,
        });
      },
    } as unknown as Context;
    const verifier = wireHostSessionVerifier(ctx, log);
    expect(verifier.isAvailable()).toBe(false);
    expect(log.errors.join(" ")).toContain("wiring failed");
  });

  it("warns and stays unavailable when the context has no inject", () => {
    const log = makeLog();
    const verifier = wireHostSessionVerifier({} as unknown as Context, log);
    expect(verifier.isAvailable()).toBe(false);
    expect(log.warns.join(" ")).toContain("no inject");
  });
});

describe("wireHostSessionVerifier: admission mapping", () => {
  it("forwards request facts and maps successful or rejected admissions", () => {
    const helper = injectContext();
    const log = makeLog();
    const seen: unknown[] = [];
    const peer = ownerPeer();
    let outcome: unknown = { peer };
    helper.setAuth({
      authenticate: (request: unknown) => {
        seen.push(request);
        return outcome;
      },
    });
    const verifier = wireHostSessionVerifier(helper.ctx, log);
    const request = { headers: { cookie: "dsh=1" }, method: "GET", url: "/" };
    expect(verifier.isAvailable()).toBe(true);
    expect(verifier.check(request)).toEqual({ status: "authenticated", peer });
    expect(seen[0]).toBe(request);

    outcome = { peer: { principal: { kind: "viewer" } } };
    expect(verifier.check(request)).toEqual({ status: "missing" });
    outcome = { peer: ownerPeer(new AbortController().signal) };
    const aborted = new AbortController();
    aborted.abort();
    outcome = { peer: ownerPeer(aborted.signal) };
    expect(verifier.check(request)).toEqual({ status: "missing" });
    outcome = { rejection: 401 };
    expect(verifier.check(request)).toEqual({ status: "missing" });
    outcome = { rejection: 403 };
    expect(verifier.check(request)).toEqual({ status: "forbidden" });
    outcome = { rejection: 503 };
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    outcome = { rejection: 418 };
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    outcome = null;
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    outcome = "unexpected";
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    outcome = {};
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    outcome = Promise.resolve({ peer: ownerPeer() });
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    outcome = Promise.reject(new Error("rejected"));
    expect(verifier.check(request)).toEqual({ status: "unavailable" });
    expect(log.errors).toEqual([]);
  });

  it("logs a single warning when authenticate throws and keeps failing closed", () => {
    const helper = injectContext();
    const log = makeLog();
    helper.setAuth({
      authenticate: () => {
        throw new Error("provider failed");
      },
    });
    const verifier = wireHostSessionVerifier(helper.ctx, log);
    expect(verifier.check({ headers: {} })).toEqual({ status: "unavailable" });
    expect(verifier.check({ headers: {} })).toEqual({ status: "unavailable" });
    expect(log.warns).toHaveLength(1);
  });

  it("becomes unavailable after the injected scope disposes", () => {
    const helper = injectContext();
    const log = makeLog();
    helper.setAuth({ authenticate: () => ({ peer: ownerPeer() }) });
    const verifier = wireHostSessionVerifier(helper.ctx, log);
    expect(verifier.isAvailable()).toBe(true);
    for (const dispose of helper.disposers) dispose();
    expect(verifier.isAvailable()).toBe(false);
    expect(verifier.check({ headers: {} })).toEqual({ status: "unavailable" });
  });
});
