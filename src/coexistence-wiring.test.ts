import type { Context } from "@deepseek-ai/cordis";
import { describe, expect, it } from "vitest";
import { assertCoexistenceConfig, wireCoexistence } from "./coexistence-wiring.js";
import type { ConfiguredProbe } from "./host/features/bootstrap/index.js";
import type { Gate, WrappableServer } from "./host/shared/guard/index.js";

const baseConfig = {
  hostSessionTrust: "off",
  nativeLoginRoutes: false,
  respectAnonymousRoutes: false,
  cookieName: "dsh_auth",
  cookieSecure: true,
} as const;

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

describe("assertCoexistenceConfig", () => {
  it("accepts the default and the full opt-in combination", () => {
    expect(() => assertCoexistenceConfig(baseConfig)).not.toThrow();
    expect(() =>
      assertCoexistenceConfig({
        hostSessionTrust: "owner",
        nativeLoginRoutes: true,
        respectAnonymousRoutes: false,
      }),
    ).not.toThrow();
  });

  it("rejects native routes without owner trust or alongside anonymous delegation", () => {
    expect(() =>
      assertCoexistenceConfig({
        hostSessionTrust: "off",
        nativeLoginRoutes: true,
        respectAnonymousRoutes: false,
      }),
    ).toThrow('requires hostSessionTrust: "owner"');
    expect(() =>
      assertCoexistenceConfig({
        hostSessionTrust: "owner",
        nativeLoginRoutes: true,
        respectAnonymousRoutes: true,
      }),
    ).toThrow("cannot be combined with respectAnonymousRoutes");
  });
});

describe("wireCoexistence", () => {
  it("is a no-op when host session trust is off", () => {
    const log = makeLog();
    const wiring = wireCoexistence({
      ctx: {} as Context,
      server: {} as WrappableServer,
      config: baseConfig,
      auth: { gate: { decide: () => "allow" }, sessions: undefined },
      log,
    });
    expect(wiring.gate).toBeUndefined();
    expect(() => wiring.mountNativeEntry({} as ConfiguredProbe)).not.toThrow();
    expect(log.errors).toEqual([]);
  });

  it("builds the gate and registers the pre-dispatch listener when enabled", () => {
    const log = makeLog();
    const events: { name: string; listener: unknown; options: unknown }[] = [];
    const connectionCtx = {
      get: () => ({ authenticate: () => ({ rejection: 401 }) }),
      effect: () => undefined,
    };
    const ctx = {
      inject: (_names: unknown, callback: (value: unknown) => void) => {
        callback(connectionCtx);
      },
      on: (name: string, listener: unknown, options: unknown) => {
        events.push({ name, listener, options });
        return () => undefined;
      },
    } as unknown as Context;
    const gate: Gate = { decide: () => "allow" };
    const wiring = wireCoexistence({
      ctx,
      server: {} as WrappableServer,
      config: { ...baseConfig, hostSessionTrust: "owner", nativeLoginRoutes: true },
      auth: { gate, sessions: undefined },
      log,
    });
    expect(wiring.gate).toBeDefined();
    expect(wiring.gate).not.toBe(gate);
    wiring.mountNativeEntry({} as ConfiguredProbe);
    expect(events).toHaveLength(1);
    expect(events[0]?.name).toBe("webserver/request");
    expect(events[0]?.options).toEqual({ prepend: true });
  });
});
