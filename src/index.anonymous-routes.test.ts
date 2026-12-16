import type { IncomingMessage, ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import { apply, Config } from "./index.js";
import { cfg, makeCtx, makeFakeServer } from "../test/plugin-shape-harness.js";

interface ResState {
  status: number | undefined;
}
type FakeRes = ServerResponse & { state: ResState };

function makeReq(url: string): IncomingMessage {
  return { url, method: "GET", headers: {} } as unknown as IncomingMessage;
}

function makeRes(): FakeRes {
  const state: ResState = { status: undefined };
  return {
    state,
    headersSent: false,
    setHeader: () => undefined,
    writeHead(status: number) {
      state.status = status;
    },
    end: () => undefined,
  } as unknown as FakeRes;
}

function parseConfig(input: unknown): { respectAnonymousRoutes: unknown } {
  return (Config as unknown as (value: unknown) => { respectAnonymousRoutes: unknown })(input);
}

describe("respectAnonymousRoutes config", () => {
  it("defaults to false and accepts only booleans", () => {
    expect(parseConfig({}).respectAnonymousRoutes).toBe(false);
    expect(parseConfig({ respectAnonymousRoutes: true }).respectAnonymousRoutes).toBe(true);
    // null 与缺省走 schema 默认值；字符串与数字不是布尔，直接拒绝。
    expect(parseConfig({ respectAnonymousRoutes: null }).respectAnonymousRoutes).toBe(false);
    for (const bad of ["true", 1]) {
      expect(() => parseConfig({ respectAnonymousRoutes: bad })).toThrow();
    }
  });
});

describe("apply: respectAnonymousRoutes wiring", () => {
  it("keeps gating an anonymous route when the option is off", async () => {
    let handled = 0;
    const server = makeFakeServer();
    server.exact.set("/connect", {
      kind: "exact",
      path: "/connect",
      auth: "anonymous",
      handler: (_req, res) => {
        handled += 1;
        res.writeHead(200);
        res.end("ok");
      },
    });
    const { ctx } = makeCtx(server, undefined);
    apply(ctx, cfg());
    const res = makeRes();
    await server.exact.get("/connect")!.handler!(makeReq("/connect"), res);
    expect(handled).toBe(0);
    expect(res.state.status).toBe(401);
  });

  it("hands an anonymously declared route to its owner while required routes stay gated", async () => {
    let handled = 0;
    let requiredHandled = 0;
    const server = makeFakeServer();
    server.exact.set("/connect", {
      kind: "exact",
      path: "/connect",
      auth: "anonymous",
      handler: (_req, res) => {
        handled += 1;
        res.writeHead(200);
        res.end("ok");
      },
    });
    server.exact.set("/required", {
      kind: "exact",
      path: "/required",
      handler: (_req, res) => {
        requiredHandled += 1;
        res.writeHead(200);
        res.end("ok");
      },
    });
    const { ctx } = makeCtx(server, undefined);
    apply(ctx, cfg({ respectAnonymousRoutes: true }));

    const res = makeRes();
    await server.exact.get("/connect")!.handler!(makeReq("/connect"), res);
    expect(handled).toBe(1);
    expect(res.state.status).toBe(200);

    const requiredRes = makeRes();
    await server.exact.get("/required")!.handler!(makeReq("/required"), requiredRes);
    expect(requiredHandled).toBe(0);
    expect(requiredRes.state.status).toBe(401);
  });
});
