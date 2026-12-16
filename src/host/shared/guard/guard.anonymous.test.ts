import type { IncomingMessage, ServerResponse } from "node:http";
import type { Duplex } from "node:stream";
import { describe, expect, it } from "vitest";
import type { Gate } from "./gate.js";
import {
  wrapServer,
  type GuardLog,
  type HttpHandler,
  type ResourceHandler,
  type WrappableRoute,
  type WrappableServer,
  type WrappableUpgradeRoute,
} from "./guard.js";

const log: GuardLog = { error: () => undefined };

interface ResState {
  status: number | undefined;
  body: string | undefined;
}
type FakeRes = ServerResponse & { state: ResState };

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

function makeReq(url: string, headers: Record<string, string> = {}): IncomingMessage {
  return { url, method: "GET", headers } as unknown as IncomingMessage;
}

function makeRes(): FakeRes {
  const state: ResState = { status: undefined, body: undefined };
  return {
    state,
    headersSent: false,
    setHeader: () => undefined,
    writeHead(status: number) {
      state.status = status;
    },
    end(body?: string) {
      state.body = body;
    },
  } as unknown as FakeRes;
}

function makeSocket(): Duplex {
  return {
    write: () => undefined,
    end: () => undefined,
    on: () => undefined,
    destroy: () => undefined,
  } as unknown as Duplex;
}

function denyGate(calls: { n: number }): Gate {
  return {
    decide: () => {
      calls.n += 1;
      return "deny";
    },
  };
}

describe("anonymous route delegation: default off", () => {
  it("gates anonymous handler, resource and upgrade routes when the option is absent", async () => {
    const calls = { n: 0 };
    const handled: string[] = [];
    const server = makeFakeServer();
    server.exact.set("/connect", {
      kind: "exact",
      path: "/connect",
      auth: "anonymous",
      handler: ((_req, res) => {
        handled.push("handler");
        res.writeHead(200);
        res.end("owner");
      }) satisfies HttpHandler,
    });
    server.prefixes.set("/a2a", {
      kind: "prefix",
      path: "/a2a",
      auth: "anonymous",
      resource: (() => {
        handled.push("resource");
        return Promise.resolve(new Response("owner"));
      }) satisfies ResourceHandler,
    });
    server.upgrades.set("/ws", {
      path: "/ws",
      auth: "anonymous",
      handler: () => {
        handled.push("upgrade");
      },
    });
    wrapServer(server, () => denyGate(calls), log);

    const res = makeRes();
    await server.exact.get("/connect")!.handler!(makeReq("/connect"), res);
    const resourceRes = await server.prefixes.get("/a2a")!.resource!(
      new Request("http://x/a2a/run", { headers: { host: "x" } }),
    );
    await server.upgrades.get("/ws")!.handler(makeReq("/ws"), makeSocket(), Buffer.alloc(0));

    expect(res.state.status).toBe(401);
    expect(resourceRes.status).toBe(401);
    expect(handled).toEqual([]);
    expect(calls.n).toBe(3);
  });
});

describe("anonymous route delegation: option on", () => {
  it("hands an anonymous handler route its owner, Peer and skips admit/rebridge", async () => {
    const calls = { n: 0 };
    let handled = 0;
    let seen: unknown;
    let admits = 0;
    let rebridgeChecks = 0;
    const server = makeFakeServer();
    server.exact.set("/connect", {
      kind: "exact",
      path: "/connect",
      auth: "anonymous",
      handler: ((_req, res, peer) => {
        handled += 1;
        seen = peer;
        res.writeHead(200);
        res.end("owner");
      }) satisfies HttpHandler,
    });
    wrapServer(
      server,
      () => denyGate(calls),
      log,
      () => {
        admits += 1;
      },
      () => {
        rebridgeChecks += 1;
        return { location: "/rebridge" };
      },
      undefined,
      { respectAnonymousRoutes: true },
    );

    const res = makeRes();
    const peer = { id: "peer-owner" };
    await server.exact.get("/connect")!.handler!(makeReq("/connect"), res, peer);

    expect(res.state.status).toBe(200);
    expect(res.state.body).toBe("owner");
    expect(handled).toBe(1);
    expect(seen).toBe(peer);
    expect(calls.n).toBe(0);
    expect(admits).toBe(0);
    expect(rebridgeChecks).toBe(0);
  });

  it("hands an anonymous resource route to its owner with the Peer", async () => {
    const calls = { n: 0 };
    let handled = 0;
    let seen: unknown;
    const server = makeFakeServer();
    server.prefixes.set("/a2a", {
      kind: "prefix",
      path: "/a2a",
      auth: "anonymous",
      resource: ((_request, peer) => {
        handled += 1;
        seen = peer;
        return Promise.resolve(new Response("owner"));
      }) satisfies ResourceHandler,
    });
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    const peer = { id: "peer-owner" };
    const resourceRes = await server.prefixes.get("/a2a")!.resource!(
      new Request("http://x/a2a/run", { headers: { host: "x" } }),
      peer,
    );

    expect(resourceRes.status).toBe(200);
    expect(handled).toBe(1);
    expect(seen).toBe(peer);
    expect(calls.n).toBe(0);
  });
});

describe("anonymous route delegation: option on upgrade and late routes", () => {
  it("hands an anonymous upgrade route to its owner with the Peer", async () => {
    const calls = { n: 0 };
    let handled = 0;
    let seen: unknown;
    const server = makeFakeServer();
    server.upgrades.set("/ws", {
      path: "/ws",
      auth: "anonymous",
      handler: (_req, _socket, _head, peer) => {
        handled += 1;
        seen = peer;
      },
    });
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    const peer = { id: "peer-owner" };
    await server.upgrades.get("/ws")!.handler(makeReq("/ws"), makeSocket(), Buffer.alloc(0), peer);

    expect(handled).toBe(1);
    expect(seen).toBe(peer);
    expect(calls.n).toBe(0);
  });

  it("delegates anonymous routes registered after the wrap", async () => {
    const calls = { n: 0 };
    let handled = 0;
    const server = makeFakeServer();
    wrapServer(server, () => denyGate(calls), log, undefined, undefined, undefined, {
      respectAnonymousRoutes: true,
    });

    server.register({
      kind: "exact",
      path: "/late",
      auth: "anonymous",
      handler: (_req, res) => {
        handled += 1;
        res.writeHead(200);
        res.end("late");
      },
    });
    server.register({ kind: "exact", path: "/late-required", handler: () => undefined });
    await server.exact.get("/late")!.handler!(makeReq("/late"), makeRes());
    await server.exact.get("/late-required")!.handler!(makeReq("/late-required"), makeRes());

    expect(handled).toBe(1);
    expect(calls.n).toBe(1);
  });
});
