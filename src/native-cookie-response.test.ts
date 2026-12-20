import type { ServerResponse } from "node:http";
import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { secureNativeTokenCookies } from "./native-cookie-response.js";

function makeRes(initialCookie?: string | number | string[]) {
  const stored = new Map<string, unknown>();
  if (initialCookie !== undefined) stored.set("set-cookie", initialCookie);
  const calls: unknown[][] = [];
  const res = {
    writeHead: (...args: unknown[]) => {
      calls.push(args);
      return res;
    },
    getHeader: (name: string) => stored.get(name.toLowerCase()),
    setHeader: (name: string, value: unknown) => {
      stored.set(name.toLowerCase(), value);
      return res;
    },
    calls,
    stored,
  };
  return res;
}

describe("secureNativeTokenCookies", () => {
  it("adds Secure to an object header and preserves the other fields", () => {
    const res = makeRes();
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(303, { "Set-Cookie": "dsh=abc; Path=/", "x-other": "ok" });
    expect(res.calls[0]?.[1]).toEqual({ "Set-Cookie": "dsh=abc; Path=/; Secure", "x-other": "ok" });
  });

  it("does not duplicate an existing Secure attribute and patches arrays in place", () => {
    const res = makeRes();
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(303, { "set-cookie": ["a=1; Secure", "b=2; Path=/"] });
    expect(res.calls[0]?.[1]).toEqual({ "set-cookie": ["a=1; Secure", "b=2; Path=/; Secure"] });
    res.writeHead(303, { "set-cookie": "c=3; SECURE; Path=/" });
    expect(res.calls[1]?.[1]).toEqual({ "set-cookie": "c=3; SECURE; Path=/" });
  });

  it("patches raw header pairs and leaves other headers alone", () => {
    const res = makeRes();
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(200, ["Set-Cookie", "a=1", "X-Other", "ok", "set-cookie", "b=2"]);
    expect(res.calls[0]?.[1]).toEqual([
      "Set-Cookie",
      "a=1; Secure",
      "X-Other",
      "ok",
      "set-cookie",
      "b=2; Secure",
    ]);
  });
});

describe("secureNativeTokenCookies: preset header and real ServerResponse", () => {
  it("patches a header already stored through setHeader when writeHead has no headers", () => {
    const res = makeRes("dsh=abc; Path=/");
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(303);
    expect(res.stored.get("set-cookie")).toBe("dsh=abc; Path=/; Secure");
  });

  it("patches a preset cookie when writeHead also receives other headers", () => {
    const res = makeRes("preset=1; Path=/");
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(303, { location: "/" });
    expect(res.stored.get("set-cookie")).toBe("preset=1; Path=/; Secure");
  });

  it("adds Secure to a preset cookie merged by a real ServerResponse", async () => {
    const server = createServer((_request, response) => {
      response.setHeader("set-cookie", "preset=1; Path=/");
      secureNativeTokenCookies(response);
      response.writeHead(303, { location: "/" });
      response.end();
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    try {
      const address = server.address();
      if (address === null || typeof address === "string") throw new Error("no server address");
      const response = await fetch(`http://127.0.0.1:${address.port}/`, { redirect: "manual" });
      expect(response.headers.get("set-cookie")).toContain("preset=1; Path=/; Secure");
      await response.arrayBuffer();
    } finally {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error === undefined ? resolve() : reject(error)));
      });
    }
  });

  it("does not touch responses without Set-Cookie or with non-string values", () => {
    const res = makeRes();
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(200, { "content-type": "text/plain" });
    expect(res.calls[0]?.[1]).toEqual({ "content-type": "text/plain" });
    res.writeHead(200, 123);
    expect(res.calls[1]?.[1]).toBe(123);
    res.writeHead(200, { "set-cookie": 7 });
    expect(res.calls[2]?.[1]).toEqual({ "set-cookie": 7 });
  });

  it("handles a stored cookie header that is a number without changing it", () => {
    const res = makeRes(7);
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(200);
    expect(res.stored.get("set-cookie")).toBe(7);
  });

  it("preserves non-string entries inside a cookie array", () => {
    const res = makeRes();
    secureNativeTokenCookies(res as unknown as ServerResponse);
    res.writeHead(200, { "set-cookie": ["a=1", 5] });
    expect(res.calls[0]?.[1]).toEqual({ "set-cookie": ["a=1; Secure", 5] });
  });
});
