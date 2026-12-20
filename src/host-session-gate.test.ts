import { describe, expect, it } from "vitest";
import { HostSessionGate } from "./host-session-gate.js";
import type { GateRequestContext } from "./host/shared/guard/index.js";
import {
  makeBase,
  makeVerifier,
  ownerPeer,
  req,
  ROOT_ROUTE,
} from "../test/host-session-gate-harness.js";

describe("HostSessionGate: base and local sessions", () => {
  it("passes the context to the base gate and keeps its allow", async () => {
    const base = makeBase(() => "allow");
    let checked = 0;
    const gate = new HostSessionGate({
      base: () => base.gate,
      verifier: makeVerifier({ status: "authenticated", peer: ownerPeer() }, true, () => {
        checked += 1;
      }),
      trustHostSessions: true,
      nativeLoginRoutes: true,
      localSession: () => "none",
    });
    const context: GateRequestContext = { admittedPeer: ownerPeer(), route: ROOT_ROUTE };
    await expect(gate.decide(req(), "fallback", "/", context)).resolves.toBe("allow");
    expect(base.calls()).toBe(1);
    expect(base.lastContext()).toBe(context);
    expect(checked).toBe(0);
  });

  it("never consults the host for /auth paths or any local session", async () => {
    for (const [pathname, local] of [
      ["/auth/users", "none"],
      ["/", "full"],
      ["/", "restricted"],
      ["/", "bootstrap"],
    ] as const) {
      let checked = 0;
      const gate = new HostSessionGate({
        base: () => makeBase(() => "deny").gate,
        verifier: makeVerifier({ status: "authenticated", peer: ownerPeer() }, true, () => {
          checked += 1;
        }),
        trustHostSessions: true,
        nativeLoginRoutes: true,
        localSession: () => local,
      });
      await expect(gate.decide(req("/"), "exact", pathname, { route: ROOT_ROUTE })).resolves.toBe(
        "deny",
      );
      expect(checked).toBe(0);
    }
  });

  it("fails closed when a local credential exists but the session store is unavailable", async () => {
    let checked = 0;
    const gate = new HostSessionGate({
      base: () => makeBase(() => "deny").gate,
      verifier: makeVerifier({ status: "authenticated", peer: ownerPeer() }, true, () => {
        checked += 1;
      }),
      trustHostSessions: true,
      nativeLoginRoutes: true,
      localSession: () => "unavailable",
    });
    await expect(
      gate.decide(req("/"), "exact", "/", { admittedPeer: ownerPeer(), route: ROOT_ROUTE }),
    ).resolves.toEqual({ deny: { status: 503 } });
    expect(checked).toBe(0);
  });
});

describe("HostSessionGate: native entries and host trust", () => {
  it("opens a matching native entry only when the feature and verifier are available", async () => {
    const make = (nativeLoginRoutes: boolean, available: boolean) =>
      new HostSessionGate({
        base: () => makeBase(() => "deny").gate,
        verifier: makeVerifier({ status: "missing" }, available),
        trustHostSessions: true,
        nativeLoginRoutes,
        localSession: () => "none",
      });
    await expect(
      make(true, true).decide(req("/?login=qr"), "exact", "/", { route: ROOT_ROUTE }),
    ).resolves.toBe("allow");
    await expect(
      make(false, true).decide(req("/?login=qr"), "exact", "/", { route: ROOT_ROUTE }),
    ).resolves.toBe("deny");
    await expect(
      make(true, false).decide(req("/?login=qr"), "exact", "/", { route: ROOT_ROUTE }),
    ).resolves.toEqual({ deny: { status: 503 } });
    await expect(make(true, true).decide(req("/?login=qr"), "upgrade", "/")).resolves.toBe("deny");
  });

  it("falls back only when host session trust is on", async () => {
    let checked = 0;
    const gate = new HostSessionGate({
      base: () => makeBase(() => "deny").gate,
      verifier: makeVerifier({ status: "authenticated", peer: ownerPeer() }, true, () => {
        checked += 1;
      }),
      trustHostSessions: false,
      nativeLoginRoutes: false,
      localSession: () => "none",
    });
    await expect(gate.decide(req(), "exact", "/")).resolves.toBe("deny");
    expect(checked).toBe(0);
  });
});

describe("HostSessionGate: host-admitted peers", () => {
  it("reuses a live owner peer already admitted by the host", async () => {
    let checked = 0;
    const gate = new HostSessionGate({
      base: () => makeBase(() => "deny").gate,
      verifier: makeVerifier({ status: "unavailable" }, true, () => {
        checked += 1;
      }),
      trustHostSessions: true,
      nativeLoginRoutes: false,
      localSession: () => "none",
    });
    const peer = ownerPeer();
    await expect(gate.decide(req(), "exact", "/", { admittedPeer: peer })).resolves.toEqual({
      allow: { peer },
    });
    expect(checked).toBe(0);
  });

  it("rejects an invalid admitted peer without consulting the verifier", async () => {
    let checked = 0;
    const gate = new HostSessionGate({
      base: () => makeBase(() => "deny").gate,
      verifier: makeVerifier({ status: "authenticated", peer: ownerPeer() }, true, () => {
        checked += 1;
      }),
      trustHostSessions: true,
      nativeLoginRoutes: false,
      localSession: () => "none",
    });
    await expect(
      gate.decide(req(), "exact", "/", { admittedPeer: { principal: { kind: "viewer" } } }),
    ).resolves.toBe("deny");
    expect(checked).toBe(0);
  });

  it("does not turn an Authorization header into an anonymous host fallback", async () => {
    let checked = 0;
    const gate = new HostSessionGate({
      base: () => makeBase(() => "deny").gate,
      verifier: makeVerifier({ status: "authenticated", peer: ownerPeer() }, true, () => {
        checked += 1;
      }),
      trustHostSessions: true,
      nativeLoginRoutes: false,
      localSession: () => "none",
    });
    await expect(gate.decide(req("/", { authorization: "Bearer x" }), "exact", "/")).resolves.toBe(
      "deny",
    );
    expect(checked).toBe(0);
  });
});

describe("HostSessionGate: verifier outcome mapping", () => {
  it("maps every verifier outcome and forwards the request facts", async () => {
    const signal = new AbortController().signal;
    const socket = { destroyed: false };
    const seen: unknown[] = [];
    const run = (result: Parameters<typeof makeVerifier>[0]) => {
      const gate = new HostSessionGate({
        base: () => makeBase(() => "deny").gate,
        verifier: {
          isAvailable: () => true,
          check: (request) => {
            seen.push(request);
            return typeof result === "function" ? result() : result;
          },
        },
        trustHostSessions: true,
        nativeLoginRoutes: false,
        localSession: () => "none",
      });
      return gate.decide(req("/a", { host: "x" }), "prefix", "/a", { signal, socket });
    };
    const peer = ownerPeer();
    await expect(run({ status: "authenticated", peer })).resolves.toEqual({ allow: { peer } });
    await expect(run({ status: "missing" })).resolves.toBe("deny");
    await expect(run({ status: "forbidden" })).resolves.toEqual({ deny: { status: 403 } });
    await expect(run({ status: "unavailable" })).resolves.toEqual({ deny: { status: 503 } });
    expect(seen).toContainEqual({
      headers: { host: "x" },
      method: "GET",
      url: "/a",
      signal,
      socket,
    });
  });
});

// Keep the harness import shape used by the helper tests.
