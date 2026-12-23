import { describe, expect, it } from "vitest";
import { lockoutMessage } from "./login-page-copy.js";

describe("lockout copy (D20, shared by the password, TOTP and token stages)", () => {
  it("scopes the lockout to the network and never blames an account", () => {
    const text = lockoutMessage(30);
    expect(text).toContain("Too many sign-in attempts from this network.");
    expect(text).toContain("Try again in 30 seconds.");
    expect(text).not.toMatch(/your account|locked out|remaining attempts/i);
  });

  it("uses the singular unit for one second", () => {
    expect(lockoutMessage(1)).toContain("Try again in 1 second.");
    expect(lockoutMessage(1)).not.toContain("1 seconds");
  });

  it("renders the retry-after integer without touching request text", () => {
    expect(lockoutMessage(900)).toContain("Try again in 900 seconds.");
  });

  it("renders the Chinese lockout sentence and keeps the same 1-second wording", () => {
    const many = lockoutMessage(30, "zh");
    expect(many).toBe(
      "此网络的登录尝试次数过多。请在 30 秒后重试。本实例不提供密码重置，如无法登录请联系实例所有者。",
    );
    const one = lockoutMessage(1, "zh");
    expect(one).toBe(
      "此网络的登录尝试次数过多。请在 1 秒后重试。本实例不提供密码重置，如无法登录请联系实例所有者。",
    );
    expect(many).not.toContain("Too many sign-in attempts");
  });
});
