import { describe, expect, it } from "vitest";
import { makeSetupHarness } from "../../../../../test/bootstrap-harness.js";
import { form, postSetupForm as post } from "../../../../../test/setup-i18n-harness.js";

const OK_FORM = form({
  username: "alice",
  password: "Sup3r-secret-pw",
  confirm: "Sup3r-secret-pw",
});

describe("POST /auth/setup: localized form errors and result page", () => {
  it("ignores ?lang= on POST and resolves Chinese form errors from the cookie", async () => {
    const mismatch = form({ username: "alice", password: "Sup3r-secret-pw", confirm: "other" });
    const harness = makeSetupHarness({ mode: "password" });
    const cookie = await harness.cookie();
    const queryOnly = await post(harness, {
      cookie,
      url: "/auth/setup?lang=zh",
      body: mismatch,
    });
    expect(queryOnly.status).toBe(400);
    expect(queryOnly.body).toContain('<html lang="en">');
    expect(queryOnly.body).toContain("The two passwords do not match.");
    expect(queryOnly.body).not.toContain("两次输入的密码不一致。");

    const zhHarness = makeSetupHarness({ mode: "password" });
    const zhCookie = await zhHarness.cookie();
    const zh = await post(zhHarness, {
      cookie: `${zhCookie}; dsh_auth_lang=zh`,
      url: "/auth/setup?lang=en",
      body: mismatch,
    });
    expect(zh.status).toBe(400);
    expect(zh.body).toContain('<html lang="zh-CN">');
    expect(zh.body).toContain("两次输入的密码不一致。");
    expect(zh.body).toContain("创建管理员");
  });
});

describe("POST /auth/setup: policy and conflict errors", () => {
  it("localizes the invalid-policy and conflict form errors in Chinese", async () => {
    const invalidHarness = makeSetupHarness({
      mode: "password",
      createAdmin: () => Promise.resolve("invalid"),
    });
    const invalid = await post(invalidHarness, {
      cookie: await invalidHarness.cookie(),
      acceptLanguage: "zh",
      body: OK_FORM,
    });
    expect(invalid.status).toBe(400);
    expect(invalid.body).toContain("请检查用户名和密码规则后重试。");
    expect(invalid.body).toContain("密码至少 14 个字符，需包含大写字母、小写字母、数字和符号。");

    const conflictHarness = makeSetupHarness({
      mode: "password",
      createAdmin: () => Promise.resolve("conflict"),
    });
    const conflict = await post(conflictHarness, {
      cookie: await conflictHarness.cookie(),
      acceptLanguage: "zh",
      body: OK_FORM,
    });
    expect(conflict.status).toBe(400);
    expect(conflict.body).toContain("该用户名已存在。");
  });
});

describe("POST /auth/setup: result page and plain-text errors", () => {
  it("localizes the one-time token result page but adds no language switch links", async () => {
    const harness = makeSetupHarness({ mode: "token" });
    const cookie = await harness.cookie();
    const res = await post(harness, {
      cookie: `${cookie}; dsh_auth_lang=zh`,
      acceptLanguage: "en",
    });
    expect(res.status).toBe(200);
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain("<title>访问令牌 - dsh-auth-gate</title>");
    expect(res.body).toContain("访问令牌");
    expect(res.body).toContain("已保存");
    expect(res.body).toContain("请立即复制此令牌。它只显示一次且无法找回");
    expect(res.body).toContain("继续前往 dsh");
    expect(res.body.split("new-token").length - 1).toBe(1);
    expect(res.body).not.toContain('class="lang"');
    expect(res.body).not.toContain("lang=en");
    expect(res.body).not.toContain("lang=zh");
    expect(res.body).not.toContain("Access token - dsh-auth-gate");
  });

  it("keeps plain-text 5xx/4xx protocol errors in English", async () => {
    const saveFail = makeSetupHarness({
      mode: "token",
      saveToken: () => Promise.resolve({ status: "failed" }),
    });
    const failed = await post(saveFail, {
      cookie: await saveFail.cookie(),
      acceptLanguage: "zh",
    });
    expect(failed.status).toBe(500);
    expect(failed.body).toContain("Could not store the access token.");
    expect(failed.body).not.toContain("无法保存访问令牌");

    const harness = makeSetupHarness({ mode: "token" });
    const untrusted = await post(harness, {
      cookie: await harness.cookie(),
      acceptLanguage: "zh",
      headers: {},
    });
    expect(untrusted.status).toBe(403);
    expect(untrusted.body).toBe("untrusted origin");
  });
});
