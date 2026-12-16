import { describe, expect, it } from "vitest";
import {
  login,
  mountHost,
  RESTRICTED_PASSWORD,
  RESTRICTED_USER,
  type RealServer,
} from "./integration-host-auth-helpers.js";

interface RouteTraffic {
  connect: number;
  a2a: number;
  card: number;
  denied: number;
}

function mountAnonymousRoutes(server: RealServer, traffic: RouteTraffic): void {
  server.register({
    kind: "exact",
    path: "/connect",
    auth: "anonymous",
    handler: (_req, res) => {
      traffic.connect += 1;
      res.writeHead(200, { "content-type": "text/plain" });
      res.end("connect ok");
    },
  });
  server.register({
    kind: "prefix",
    path: "/a2a",
    auth: "anonymous",
    handler: (req, res) => {
      traffic.a2a += 1;
      if (req.headers.authorization === "Bearer a2a-secret") {
        res.writeHead(200, { "content-type": "text/plain" });
        res.end("a2a ok");
        return;
      }
      res.writeHead(401, { "content-type": "text/plain" });
      res.end("a2a unauthorized");
    },
  });
  server.register({
    kind: "exact",
    path: "/.well-known/agent-card.json",
    auth: "anonymous",
    handler: (_req, res) => {
      traffic.card += 1;
      res.writeHead(200, { "content-type": "application/json" });
      res.end('{"name":"agent"}');
    },
  });
  server.register({
    kind: "exact",
    path: "/denied",
    auth: "deny",
    handler: (_req, res) => {
      traffic.denied += 1;
      res.writeHead(200);
      res.end("denied");
    },
  });
}

const zeroTraffic = (): RouteTraffic => ({ connect: 0, a2a: 0, card: 0, denied: 0 });

describe("integration: respectAnonymousRoutes on", () => {
  it("hands anonymous routes to their owners", async () => {
    const traffic = zeroTraffic();
    const host = await mountHost({
      config: { respectAnonymousRoutes: true },
      extraRoutes: (server) => mountAnonymousRoutes(server, traffic),
    });
    try {
      const connect = await fetch(`${host.base}/connect`, { redirect: "manual" });
      expect(connect.status).toBe(200);
      expect(await connect.text()).toBe("connect ok");
      expect(traffic.connect).toBe(1);

      const a2a = await fetch(`${host.base}/a2a`, {
        headers: { authorization: "Bearer a2a-secret" },
        redirect: "manual",
      });
      expect(a2a.status).toBe(200);
      expect(await a2a.text()).toBe("a2a ok");
      const deniedA2a = await fetch(`${host.base}/a2a`, { redirect: "manual" });
      expect(deniedA2a.status).toBe(401);
      expect(await deniedA2a.text()).toBe("a2a unauthorized");
      expect(traffic.a2a).toBe(2);

      const card = await fetch(`${host.base}/.well-known/agent-card.json`, { redirect: "manual" });
      expect(card.status).toBe(200);
      expect(await card.text()).toContain("agent");
      expect(traffic.card).toBe(1);
    } finally {
      await host.dispose();
    }
  });

  it("keeps required, fallback and deny routes guarded", async () => {
    const traffic = zeroTraffic();
    const host = await mountHost({
      config: { respectAnonymousRoutes: true },
      extraRoutes: (server) => mountAnonymousRoutes(server, traffic),
    });
    try {
      const api = await fetch(`${host.base}/api/session.list`);
      expect(api.status).toBe(401);
      expect(host.traffic.api).toBe(0);
      const fallback = await fetch(`${host.base}/unknown-app-path`, {
        headers: { accept: "text/html", "sec-fetch-dest": "document" },
        redirect: "manual",
      });
      expect(fallback.status).toBe(302);
      expect(fallback.headers.get("location")).toBe("/auth/login?next=%2Funknown-app-path");
      expect(host.traffic.index).toBe(0);
      const denied = await fetch(`${host.base}/denied`);
      expect(denied.status).toBe(403);
      expect(traffic.denied).toBe(0);
    } finally {
      await host.dispose();
    }
  });
});

describe("integration: respectAnonymousRoutes on, late routes and own surface", () => {
  it("delegates an anonymous route registered after the plugin mounted", async () => {
    let handled = 0;
    const host = await mountHost({ config: { respectAnonymousRoutes: true } });
    try {
      const server = host.ctx.get("webServer") as unknown as RealServer;
      server.register({
        kind: "exact",
        path: "/late-anonymous",
        auth: "anonymous",
        handler: (_req, res) => {
          handled += 1;
          res.writeHead(200, { "content-type": "text/plain" });
          res.end("late ok");
        },
      });
      const late = await fetch(`${host.base}/late-anonymous`);
      expect(late.status).toBe(200);
      expect(await late.text()).toBe("late ok");
      expect(handled).toBe(1);
    } finally {
      await host.dispose();
    }
  });

  it("keeps the plugin's own /auth namespace on the gate for a restricted session", async () => {
    const host = await mountHost({
      config: { respectAnonymousRoutes: true },
      extraRoutes: (server) => mountAnonymousRoutes(server, zeroTraffic()),
    });
    try {
      const cookie = await login(host.base, RESTRICTED_USER, RESTRICTED_PASSWORD);
      const loginPage = await fetch(`${host.base}/auth/login`, {
        headers: { cookie },
        redirect: "manual",
      });
      expect(loginPage.status).toBe(302);
      expect(loginPage.headers.get("location")).toBe("/auth/password");
    } finally {
      await host.dispose();
    }
  });
});

describe("integration: respectAnonymousRoutes off by default", () => {
  it("keeps gating third-party anonymous routes", async () => {
    const traffic = zeroTraffic();
    const host = await mountHost({
      extraRoutes: (server) => mountAnonymousRoutes(server, traffic),
    });
    try {
      const connectApi = await fetch(`${host.base}/connect`);
      expect(connectApi.status).toBe(401);
      const connectNav = await fetch(`${host.base}/connect`, {
        headers: { "sec-fetch-dest": "document" },
        redirect: "manual",
      });
      expect(connectNav.status).toBe(302);
      expect(connectNav.headers.get("location")).toBe("/auth/login?next=%2Fconnect");
      const a2a = await fetch(`${host.base}/a2a`, {
        headers: { authorization: "Bearer a2a-secret" },
      });
      expect(a2a.status).toBe(401);
      expect(traffic.connect).toBe(0);
      expect(traffic.a2a).toBe(0);
      expect(traffic.card).toBe(0);
    } finally {
      await host.dispose();
    }
  });
});
