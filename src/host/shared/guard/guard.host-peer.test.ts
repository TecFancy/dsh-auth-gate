import type { Duplex } from "node:stream";
import { describe, expect, it } from "vitest";
import type { Gate, GateRequestContext } from "./gate.js";
import { guardHttp, guardUpgrade, wrapServer } from "./guard.js";
import { guardResource } from "./resource.js";
import {
  log,
  makeFakeServer,
  makeReq,
  makeRes,
  route,
} from "../../../../test/guard-host-peer-harness.js";

describe("guard HTTP peer forwarding", () => {
  it("passes route, peer and socket context and forwards a gate peer", async () => {
    let seen: GateRequestContext | undefined;
    const gate: Gate = {
      decide: (_req, _kind, _pathname, context) => {
        seen = context;
        return { allow: { peer: "gate-peer" } };
      },
    };
    const seenPeer: unknown[] = [];
    const req = makeReq();
    const { res } = makeRes();
    const guarded = guardHttp(
      () => gate,
      "exact",
      (_request, _response, peer) => {
        seenPeer.push(peer);
      },
      undefined,
      undefined,
      undefined,
      route,
    );
    await guarded(req, res, "host-peer");
    expect(seen?.admittedPeer).toBe("host-peer");
    expect(seen?.route).toBe(route);
    expect(seen?.socket).toBe(req.socket);
    expect(seenPeer).toEqual(["gate-peer"]);
  });

  it("keeps the host peer when an allow decision carries none", async () => {
    const seenPeer: unknown[] = [];
    const guarded = guardHttp(
      () => ({ decide: () => ({ allow: {} }) }),
      "exact",
      (_request, _response, peer) => {
        seenPeer.push(peer);
      },
    );
    await guarded(makeReq(), makeRes().res, "host-peer");
    expect(seenPeer).toEqual(["host-peer"]);
  });

  it("writes a 503 status denial without calling the handler", async () => {
    let called = 0;
    const req = makeReq();
    const { res, state } = makeRes();
    const guarded = guardHttp(
      () => ({ decide: () => ({ deny: { status: 503 } }) }),
      "exact",
      () => {
        called += 1;
      },
    );
    await guarded(req, res);
    expect(called).toBe(0);
    expect(state.status).toBe(503);
    expect(state.body).toBe("service unavailable");
  });
});

describe("guard resource peer forwarding", () => {
  it("passes signal, route and peer context and forwards a gate peer", async () => {
    let seen: GateRequestContext | undefined;
    const gate: Gate = {
      decide: (_req, _kind, _pathname, context) => {
        seen = context;
        return { allow: { peer: "gate-peer" } };
      },
    };
    const seenPeer: unknown[] = [];
    const guarded = guardResource(
      () => gate,
      "exact",
      (_request, peer) => {
        seenPeer.push(peer);
        return Promise.resolve(new Response("ok", { status: 200 }));
      },
      undefined,
      undefined,
      undefined,
      route,
    );
    const request = new Request("http://127.0.0.1:3080/", {
      headers: { host: "127.0.0.1:3080" },
    });
    const result = await guarded(request, "host-peer");
    expect(result.status).toBe(200);
    expect(seen?.admittedPeer).toBe("host-peer");
    expect(seen?.route).toBe(route);
    expect(seen?.signal).toBe(request.signal);
    expect(seenPeer).toEqual(["gate-peer"]);
  });

  it("keeps the host peer when an allow decision carries none and maps a 503 HEAD denial", async () => {
    const seenPeer: unknown[] = [];
    const guarded = guardResource(
      () => ({ decide: () => ({ allow: {} }) }),
      "exact",
      (_request, peer) => {
        seenPeer.push(peer);
        return Promise.resolve(new Response("ok", { status: 200 }));
      },
    );
    await guarded(
      new Request("http://127.0.0.1:3080/", { headers: { host: "127.0.0.1:3080" } }),
      "host-peer",
    );
    expect(seenPeer).toEqual(["host-peer"]);
    const denied = guardResource(
      () => ({ decide: () => ({ deny: { status: 503 } }) }),
      "exact",
      () => Promise.resolve(new Response("no")),
    );
    const response = await denied(
      new Request("http://127.0.0.1:3080/", {
        method: "HEAD",
        headers: { host: "127.0.0.1:3080" },
      }),
    );
    expect(response.status).toBe(503);
    expect(response.body).toBeNull();
  });
});

describe("guard upgrade peer forwarding", () => {
  it("forwards the gate peer and passes admitted peer context", async () => {
    let seen: GateRequestContext | undefined;
    const seenPeer: unknown[] = [];
    const state = { ended: undefined as string | undefined };
    const socket = {
      on() {
        return socket;
      },
      end(data?: string) {
        state.ended = data;
        return socket;
      },
    } as unknown as Duplex;
    const guarded = guardUpgrade(
      () => ({
        decide: (_req, _kind, _pathname, context) => {
          seen = context;
          return { allow: { peer: "gate-peer" } };
        },
      }),
      (_request, _socket, _head, peer) => {
        seenPeer.push(peer);
      },
    );
    const req = makeReq("/api/remote.mux");
    await guarded(req, socket, Buffer.alloc(0), "host-peer");
    expect(seen?.admittedPeer).toBe("host-peer");
    expect(seen?.socket).toBe(req.socket);
    expect(seenPeer).toEqual(["gate-peer"]);
    expect(state.ended).toBeUndefined();
  });

  it("reports a 503 status denial on the handshake", async () => {
    const state = { ended: undefined as string | undefined };
    const socket = {
      on() {
        return socket;
      },
      end(data?: string) {
        state.ended = data;
        return socket;
      },
    } as unknown as Duplex;
    const guarded = guardUpgrade(
      () => ({ decide: () => ({ deny: { status: 503 } }) }),
      () => undefined,
    );
    await guarded(makeReq("/api/remote.mux"), socket, Buffer.alloc(0));
    expect(state.ended).toContain("HTTP/1.1 503 Service Unavailable");
  });
});

describe("wrapServer route context", () => {
  it("hands the original exact route declaration to the gate", async () => {
    const server = makeFakeServer();
    server.register({
      kind: "exact",
      path: "/",
      auth: "anonymous",
      resource: () => Promise.resolve(new Response("route", { status: 200 })),
    });
    let seen: GateRequestContext | undefined;
    const gate: Gate = {
      decide: (_req, _kind, _pathname, context) => {
        seen = context;
        return "allow";
      },
    };
    wrapServer(server, () => gate, log);
    const wrapped = server.exact.get("/") as
      { resource?: (request: Request, peer?: unknown) => Promise<Response> } | undefined;
    if (wrapped?.resource === undefined) throw new Error("wrapped resource route missing");
    const result = await wrapped.resource(
      new Request("http://127.0.0.1:3080/", { headers: { host: "127.0.0.1:3080" } }),
      "host-peer",
    );
    expect(result.status).toBe(200);
    expect(seen?.route).toEqual({ kind: "exact", path: "/", anonymous: true });
    expect(seen?.admittedPeer).toBe("host-peer");
  });
});
