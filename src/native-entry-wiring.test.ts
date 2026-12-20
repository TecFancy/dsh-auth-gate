import { describe, expect, it } from "vitest";
import type { SessionStore } from "./host/entities/session/index.js";
import { makeHarness, makeReq, makeRes, run } from "../test/native-entry-wiring-harness.js";

describe("mountNativeEntryWiring: setup and request shapes", () => {
  it("does nothing when host session trust is off or the event surface is missing", () => {
    const off = makeHarness({ trust: "off" });
    expect(off.onCalls).toHaveLength(0);
    const missing = makeHarness({ hasOn: false });
    expect(missing.onCalls).toHaveLength(0);
    expect(missing.warns.join(" ")).toContain("no webserver/request event");
  });

  it("registers a prepended request listener", () => {
    const harness = makeHarness();
    expect(harness.onCalls).toHaveLength(1);
    expect(harness.onCalls[0]?.name).toBe("webserver/request");
    expect(harness.onCalls[0]?.options).toEqual({ prepend: true });
  });

  it("passes unrelated requests straight to next", async () => {
    const harness = makeHarness();
    const result = await run(harness, makeReq("/other"));
    expect(result.nextCalls).toBe(1);
    expect(result.writeHeads).toEqual([]);
    expect(harness.bailCalls).toEqual([]);
  });

  it("rejects token exchanges while native routes are disabled or malformed", async () => {
    const disabled = makeHarness({ native: false });
    const disabledRun = await run(disabled, makeReq("/?token=abc"));
    expect(disabledRun.writeHeads[0]?.status).toBe(403);
    expect(disabledRun.nextCalls).toBe(0);
    const malformed = makeHarness();
    const malformedRun = await run(malformed, makeReq("/?token=abc", "POST"));
    expect(malformedRun.writeHeads[0]?.status).toBe(401);
    expect(malformedRun.nextCalls).toBe(0);
  });
});

describe("mountNativeEntryWiring: readiness and source trust", () => {
  it("fails closed when the verifier, store, probe or source check is unavailable", async () => {
    const noVerifier = makeHarness({ available: false });
    expect((await run(noVerifier, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(503);
    const noStore = makeHarness({ sessions: () => undefined });
    expect((await run(noStore, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(503);
    const unconfigured = makeHarness({ probeState: "unconfigured" });
    expect((await run(unconfigured, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(403);
    const unknown = makeHarness({ probeState: "unknown" });
    expect((await run(unknown, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(503);
    const noBail = makeHarness({ bail: null });
    expect((await run(noBail, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(503);
    const undefinedBail = makeHarness({ bail: () => undefined });
    expect((await run(undefinedBail, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(503);
    const throwingBail = makeHarness({
      bail: () => {
        throw new Error("boom");
      },
    });
    expect((await run(throwingBail, makeReq("/?token=abc"))).writeHeads[0]?.status).toBe(503);
  });

  it("passes allowed exchanges to next and reports source-trust requests", async () => {
    const harness = makeHarness();
    const result = await run(harness, makeReq("/?token=abc"));
    expect(result.nextCalls).toBe(1);
    expect(result.writeHeads).toEqual([]);
    expect(harness.bailCalls).toHaveLength(1);
    expect(harness.bailCalls[0]?.name).toBe("webserver/authorize");
    expect(harness.bailCalls[0]?.policy).toBe("anonymous");
    expect(harness.state.lastBail?.transport).toBe("http");
  });

  it("surfaces a source-trust denial as 403", async () => {
    const harness = makeHarness({ bail: () => ({ kind: "deny", status: 403 }) });
    const result = await run(harness, makeReq("/?token=abc"));
    expect(result.writeHeads[0]?.status).toBe(403);
    expect(result.nextCalls).toBe(0);
  });

  it("applies readiness and source checks to pairing requests and the client script", async () => {
    const disabled = makeHarness({ native: false });
    expect((await run(disabled, makeReq("/pairing/request", "POST"))).writeHeads[0]?.status).toBe(
      403,
    );
    const noStore = makeHarness({ sessions: () => undefined });
    expect((await run(noStore, makeReq("/pairing/status", "POST"))).writeHeads[0]?.status).toBe(
      503,
    );
    const unconfigured = makeHarness({ probeState: "unconfigured" });
    expect((await run(unconfigured, makeReq("/pairing/client.js"))).writeHeads[0]?.status).toBe(
      403,
    );
    const allowed = makeHarness();
    const allowedRun = await run(allowed, makeReq("/pairing/request", "POST"));
    expect(allowedRun.nextCalls).toBe(1);
    expect(allowed.bailCalls).toHaveLength(1);
  });
});

describe("mountNativeEntryWiring: local sessions, cookies and errors", () => {
  it("rejects restricted and bootstrap local sessions before host checks", async () => {
    for (const kind of ["password-change-only", "bootstrap"]) {
      const store = {
        getByToken: (token: string) => (token === "session" ? { kind } : undefined),
      } as unknown as SessionStore;
      const harness = makeHarness({ sessions: () => store });
      const result = await run(
        harness,
        makeReq("/?token=abc", "GET", { cookie: "dsh_auth=session" }),
      );
      expect(result.writeHeads[0]?.status).toBe(403);
      expect(harness.bailCalls).toHaveLength(0);
    }
  });

  it("adds Secure only to allowed token exchanges when cookieSecure is true", async () => {
    for (const trigger of ["/?token=abc", "/?login=qr"]) {
      const method = trigger === "/?login=qr" ? "POST" : "GET";
      const harness = makeHarness({ cookieSecure: true });
      const listener = harness.onCalls[0]?.listener;
      if (listener === undefined) throw new Error("listener not registered");
      const response = makeRes();
      await listener(makeReq(trigger, method), response.res, () => {
        response.res.writeHead(303, { "set-cookie": "dsh=abc; Path=/" });
        response.res.end();
        return Promise.resolve();
      });
      const headers = response.writeHeads[0]?.headers as { "set-cookie": string };
      expect(headers["set-cookie"]).toBe(
        trigger === "/?token=abc" ? "dsh=abc; Path=/; Secure" : "dsh=abc; Path=/",
      );
    }
  });

  it("turns a throwing next into a 503 when headers are still unset", async () => {
    const harness = makeHarness();
    const result = await run(harness, makeReq("/?token=abc"), () =>
      Promise.reject(new Error("next failed")),
    );
    expect(result.writeHeads[0]?.status).toBe(503);
    expect(harness.errors.join(" ")).toContain("native login pre-check failed");
  });
});
