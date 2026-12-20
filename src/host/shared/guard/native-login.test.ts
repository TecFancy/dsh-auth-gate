import { describe, expect, it } from "vitest";
import { isNativeLoginEntry, nativeExchangeTrigger } from "./native-login.js";
import type { GateRouteContext, GuardRequest } from "./gate.js";

function req(method: string | undefined, url: string): GuardRequest {
  return { url, method, headers: {} };
}

const rootRoute: GateRouteContext = { kind: "exact", path: "/", anonymous: true };
function route(path: string, anonymous = true): GateRouteContext {
  return { kind: "exact", path, anonymous };
}

describe("isNativeLoginEntry", () => {
  it("opens only exact literal-anonymous routes for the matching path", () => {
    expect(isNativeLoginEntry(req("GET", "/?login=qr"), "/", undefined)).toBe(false);
    expect(
      isNativeLoginEntry(req("GET", "/?login=qr"), "/", { ...rootRoute, kind: "prefix" }),
    ).toBe(false);
    expect(
      isNativeLoginEntry(req("GET", "/?login=qr"), "/", { ...rootRoute, anonymous: false }),
    ).toBe(false);
    expect(
      isNativeLoginEntry(req("GET", "/?login=qr"), "/", { ...rootRoute, path: "/other" }),
    ).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?login=qr"), "/", { ...rootRoute, path: "/x" })).toBe(
      false,
    );
  });

  it("accepts GET and HEAD only for the root login document markers", () => {
    for (const query of ["?login=qr", "?login=pairing"]) {
      expect(isNativeLoginEntry(req("GET", `/${query}`), "/", rootRoute)).toBe(true);
      expect(isNativeLoginEntry(req("HEAD", `/${query}`), "/", rootRoute)).toBe(true);
      expect(isNativeLoginEntry(req("POST", `/${query}`), "/", rootRoute)).toBe(false);
    }
  });

  it("rejects duplicate, mixed and unknown root query shapes", () => {
    expect(isNativeLoginEntry(req("GET", "/"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?login=qr&login=qr"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?login=qr&token=abc"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?login=other"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req(undefined, "/?login=qr"), "/", rootRoute)).toBe(false);
  });

  it("accepts only one non-empty token on GET without a login marker", () => {
    expect(isNativeLoginEntry(req("GET", "/?token=abc"), "/", rootRoute)).toBe(true);
    expect(isNativeLoginEntry(req("HEAD", "/?token=abc"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("POST", "/?token=abc"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?token="), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?token=a&token=b"), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/?token=abc&login=qr"), "/", rootRoute)).toBe(false);
  });

  it("matches the exact pairing operations and client script with their methods", () => {
    for (const path of ["/pairing/request", "/pairing/status", "/pairing/cancel"]) {
      expect(isNativeLoginEntry(req("POST", path), path, route(path))).toBe(true);
      expect(isNativeLoginEntry(req("GET", path), path, route(path))).toBe(false);
    }
    expect(
      isNativeLoginEntry(
        req("GET", "/pairing/client.js"),
        "/pairing/client.js",
        route("/pairing/client.js"),
      ),
    ).toBe(true);
    expect(
      isNativeLoginEntry(
        req("HEAD", "/pairing/client.js"),
        "/pairing/client.js",
        route("/pairing/client.js"),
      ),
    ).toBe(true);
    expect(
      isNativeLoginEntry(
        req("POST", "/pairing/client.js"),
        "/pairing/client.js",
        route("/pairing/client.js"),
      ),
    ).toBe(false);
    expect(
      isNativeLoginEntry(
        req("POST", "/pairing/unknown"),
        "/pairing/unknown",
        route("/pairing/unknown"),
      ),
    ).toBe(false);
  });

  it("fails closed on malformed or mismatched URLs", () => {
    expect(isNativeLoginEntry(req("GET", "http://["), "/", rootRoute)).toBe(false);
    expect(isNativeLoginEntry(req("GET", "/other?login=qr"), "/", rootRoute)).toBe(false);
  });
});

describe("nativeExchangeTrigger", () => {
  it("classifies root token and QR exchanges and validates the token shape", () => {
    expect(nativeExchangeTrigger(req("GET", "/?token=abc"))).toEqual({
      kind: "token",
      valid: true,
    });
    expect(nativeExchangeTrigger(req("POST", "/?token=abc"))).toEqual({
      kind: "token",
      valid: false,
    });
    expect(nativeExchangeTrigger(req("GET", "/?token="))).toEqual({ kind: "token", valid: false });
    expect(nativeExchangeTrigger(req("GET", "/?token=a&token=b"))).toEqual({
      kind: "token",
      valid: false,
    });
    expect(nativeExchangeTrigger(req("GET", "/?token=abc&login=qr"))).toEqual({
      kind: "token",
      valid: false,
    });
    expect(nativeExchangeTrigger(req("POST", "/?login=qr"))).toEqual({ kind: "qr", valid: true });
    expect(nativeExchangeTrigger(req("GET", "/?login=qr"))).toBeUndefined();
    expect(nativeExchangeTrigger(req("POST", "/?login=qr&login=qr"))).toBeUndefined();
    expect(nativeExchangeTrigger(req("POST", "/?login=qr&token=abc"))).toEqual({
      kind: "token",
      valid: false,
    });
  });

  it("ignores other paths and malformed URLs", () => {
    expect(nativeExchangeTrigger(req("GET", "/other?token=abc"))).toBeUndefined();
    expect(nativeExchangeTrigger(req("POST", "/other?login=qr"))).toBeUndefined();
    expect(nativeExchangeTrigger(req("GET", "http://["))).toBeUndefined();
  });

  it("classifies pairing operations and the pairing client script", () => {
    for (const path of ["/pairing/request", "/pairing/status", "/pairing/cancel"]) {
      expect(nativeExchangeTrigger(req("POST", path))).toEqual({ kind: "pairing", valid: true });
      expect(nativeExchangeTrigger(req("GET", path))).toBeUndefined();
    }
    for (const method of ["GET", "HEAD"]) {
      expect(nativeExchangeTrigger(req(method, "/pairing/client.js"))).toEqual({
        kind: "pairing",
        valid: true,
      });
    }
    expect(nativeExchangeTrigger(req("POST", "/pairing/client.js"))).toBeUndefined();
    expect(nativeExchangeTrigger(req("POST", "/pairing/unknown"))).toBeUndefined();
  });
});
