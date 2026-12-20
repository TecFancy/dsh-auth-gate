import { describe, expect, it } from "vitest";
import { isLiveOwnerPeer, localSessionKind } from "./host-session-gate.js";
import type { SessionStore } from "./host/entities/session/index.js";
import { ownerPeer, req } from "../test/host-session-gate-harness.js";

describe("host session helpers", () => {
  it("classifies local sessions as none, full, restricted, bootstrap or unavailable", () => {
    const sessions = {
      getByToken: (token: string) => {
        if (token === "full") return { kind: undefined };
        if (token === "restricted") return { kind: "password-change-only" };
        if (token === "bootstrap") return { kind: "bootstrap" };
        return undefined;
      },
    } as unknown as SessionStore;
    expect(localSessionKind(req("/", {}), "dsh_auth", sessions)).toBe("none");
    expect(localSessionKind(req("/", { cookie: "dsh_auth=full" }), "dsh_auth", sessions)).toBe(
      "full",
    );
    expect(
      localSessionKind(req("/", { cookie: "dsh_auth=restricted" }), "dsh_auth", sessions),
    ).toBe("restricted");
    expect(localSessionKind(req("/", { cookie: "dsh_auth=bootstrap" }), "dsh_auth", sessions)).toBe(
      "bootstrap",
    );
    expect(localSessionKind(req("/", { authorization: "Bearer full" }), "dsh_auth", sessions)).toBe(
      "full",
    );
    expect(localSessionKind(req("/", { cookie: "dsh_auth=full" }), "dsh_auth", undefined)).toBe(
      "unavailable",
    );
    expect(localSessionKind(req("/", {}), "dsh_auth", undefined)).toBe("none");
    expect(
      localSessionKind(req("/", { authorization: "Bearer full" }), "dsh_auth", undefined),
    ).toBe("unavailable");
  });

  it("accepts only live owner peers with a recognizable principal", () => {
    expect(isLiveOwnerPeer(ownerPeer())).toBe(true);
    expect(isLiveOwnerPeer({ principal: { kind: "owner" } })).toBe(false);
    expect(isLiveOwnerPeer({ principal: { kind: "owner" }, signal: { aborted: false } })).toBe(
      true,
    );
    expect(isLiveOwnerPeer(null)).toBe(false);
    expect(isLiveOwnerPeer("peer")).toBe(false);
    expect(isLiveOwnerPeer({ principal: null })).toBe(false);
    expect(isLiveOwnerPeer({ principal: { kind: "viewer" } })).toBe(false);
    expect(isLiveOwnerPeer({ principal: { kind: "owner" }, signal: { aborted: true } })).toBe(
      false,
    );
  });
});
