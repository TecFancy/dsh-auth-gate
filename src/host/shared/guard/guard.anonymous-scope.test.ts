import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import type { Gate } from "./gate.js";
import {
  isGuarded,
  wrapServer,
  type GuardLog,
  type HttpHandler,
  type WrappableRoute,
  type WrappableServer,
  type WrappableUpgradeRoute,
} from "./guard.js";

const log: GuardLog = { error: () => undefined };

function makeFakeServer(): WrappableServer {
  const exact = new Map<string, WrappableRoute>();
  const prefixes = new Map<string, WrappableRoute>();
  const upgrades = new Map<string, WrappableUpgradeRoute>();
  const server: WrappableServer = {
    exact,
    prefixes,
    upgrades,
    fallback: undefined,
    register(route) {
      exact.set(route.path, route);
      return () => exact.delete(route.path);
    },
    registerUpgrade(route) {
      upgrades.set(route.path, route);
      return () => upgrades.delete(route.path);
    },
    registerFallback(fallback) {
      server.fallback = fallback;
      return () => {
        server.fallback = undefined;
      };
    },
  };
  return server;
}

function makeReq(url: string): IncomingMessage {
  return { url, method: "GET", headers: {} } as unknown as IncomingMessage;
}

function makeRes(): ServerResponse {
  return {
    headersSent: false,
    setHeader: () => undefined,
    writeHead: () => undefined,
    end: () => undefined,
  } as unknown as ServerResponse;
}

function denyGate(calls: { n: number }): Gate {
  return {
    decide: () => {
      calls.n += 1;
      return "deny";
    },
  };
}

describe("anonymous route delegation: scope", () => {
  it("keeps an anonymous fallback on the gate", async () => {
    const calls = { n: 0 };
    let handled = 0;
    const server = makeFakeServer();
    server.fallback = {
      auth: "anonymous",
      handler: () => {
        handled += 1;
      },
    };
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    const fallback = server.fallback;
    if (fallback === undefined || typeof fallback === "function") throw new Error("missing");
    await fallback.handler(makeReq("/x"), makeRes());

    expect(handled).toBe(0);
    expect(calls.n).toBe(1);
  });

  it("never evaluates or delegates function-form auth rules", async () => {
    const calls = { n: 0 };
    let handled = 0;
    let ruleCalls = 0;
    const server = makeFakeServer();
    server.exact.set("/dynamic", {
      kind: "exact",
      path: "/dynamic",
      auth: () => {
        ruleCalls += 1;
        return "anonymous";
      },
      handler: () => {
        handled += 1;
      },
    });
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    await server.exact.get("/dynamic")!.handler!(makeReq("/dynamic"), makeRes());

    expect(ruleCalls).toBe(0);
    expect(handled).toBe(0);
    expect(calls.n).toBe(1);
  });

  it("keeps the /auth namespace on the gate", async () => {
    const calls = { n: 0 };
    let handled = 0;
    const server = makeFakeServer();
    server.exact.set("/auth/login", {
      kind: "exact",
      path: "/auth/login",
      auth: "anonymous",
      handler: () => {
        handled += 1;
      },
    });
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    await server.exact.get("/auth/login")!.handler!(makeReq("/auth/login"), makeRes());

    expect(handled).toBe(0);
    expect(calls.n).toBe(1);
  });
});

describe("anonymous route delegation: transport and isolation", () => {
  it("keeps the proxy fence and skips bounce for a delegated resource", async () => {
    const calls = { n: 0 };
    let handled = 0;
    const server = makeFakeServer();
    server.prefixes.set("/api", {
      kind: "prefix",
      path: "/api",
      auth: "anonymous",
      resource: () => {
        handled += 1;
        return Promise.resolve(new Response("ok"));
      },
    });
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });
    const resource = server.prefixes.get("/api")!.resource!;

    const fenced = await resource(
      new Request("http://x/api/host.openPath", {
        headers: { host: "x", "x-dsh-proxy": "1" },
      }),
    );
    expect(fenced.status).toBe(403);
    expect(handled).toBe(0);

    const crossSite = await resource(
      new Request("http://x/api/session.list", {
        headers: {
          host: "x",
          "sec-fetch-site": "cross-site",
          "sec-fetch-dest": "document",
        },
      }),
    );
    expect(crossSite.status).toBe(200);
    expect(handled).toBe(1);
    expect(calls.n).toBe(0);
  });

  it("does not leak delegation from an anonymous route to a required one", async () => {
    const calls = { n: 0 };
    let handled = 0;
    const handler: HttpHandler = (_req, res) => {
      handled += 1;
      res.writeHead(200);
      res.end("ok");
    };
    const server = makeFakeServer();
    server.exact.set("/a", { kind: "exact", path: "/a", auth: "anonymous", handler });
    server.exact.set("/r", { kind: "exact", path: "/r", auth: "required", handler });
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    await server.exact.get("/a")!.handler!(makeReq("/a"), makeRes());
    await server.exact.get("/r")!.handler!(makeReq("/r"), makeRes());

    expect(handled).toBe(1);
    expect(calls.n).toBe(1);
  });
});

describe("anonymous route delegation: rollback", () => {
  it("restores the original handler when a delegated route is unwrapped", () => {
    const calls = { n: 0 };
    const handler: HttpHandler = () => undefined;
    const server = makeFakeServer();
    server.exact.set("/connect", {
      kind: "exact",
      path: "/connect",
      auth: "anonymous",
      handler,
    });
    const unwrap = wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });
    expect(isGuarded(server.exact.get("/connect")!.handler)).toBe(true);

    unwrap();

    expect(server.exact.get("/connect")!.handler).toBe(handler);
  });
});
