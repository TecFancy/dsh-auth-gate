import { describe, expect, it } from "vitest";
import { makeSetupHarness } from "../../../../../test/bootstrap-harness.js";
import { getSetupPage as get } from "../../../../../test/setup-i18n-harness.js";

describe("GET /auth/setup: language switch", () => {
  it("keeps the session gate first and redirects a valid ?lang= to /auth/setup", async () => {
    const harness = makeSetupHarness({ mode: "token" });
    const anonymous = await get(harness, { url: "/auth/setup?lang=zh" });
    expect(anonymous.status).toBe(302);
    expect(anonymous.headers["location"]).toBe("/auth/login?next=%2F");
    expect(anonymous.headers["set-cookie"]).toBeUndefined();

    const cookie = await harness.cookie();
    const switched = await get(harness, {
      cookie,
      url: "/auth/setup?lang=zh&next=%2Fignored&redirect=//evil.com",
    });
    expect(switched.status).toBe(302);
    expect(switched.headers["location"]).toBe("/auth/setup");
    expect(switched.headers["cache-control"]).toBe("no-store");
    expect(switched.headers["referrer-policy"]).toBe("no-referrer");
    expect(switched.headers["set-cookie"]).toBe(
      "dsh_auth_lang=zh; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax",
    );
    expect(switched.body).toBe("");
  });
});

describe("GET /auth/setup: token wizard in Chinese", () => {
  it("renders the token wizard in Chinese from the language cookie", async () => {
    const harness = makeSetupHarness({ mode: "token" });
    const cookie = await harness.cookie();
    const fromCookie = await get(harness, {
      cookie: `${cookie}; dsh_auth_lang=zh`,
      acceptLanguage: "en",
    });
    expect(fromCookie.status).toBe(200);
    expect(fromCookie.body).toContain('<html lang="zh-CN">');
    expect(fromCookie.body).toContain("<title>首次运行 - dsh-auth-gate</title>");
    expect(fromCookie.body).toContain('<h1 class="kicker">首次运行</h1>');
    expect(fromCookie.body).toContain("配置此实例");
    expect(fromCookie.body).toContain("为此实例创建一个访问令牌。它只会在保存后显示一次。");
    expect(fromCookie.body).toContain("生成访问令牌");
    expect(fromCookie.body).toContain("模式");
    expect(fromCookie.body).toContain("token（一个共享访问令牌）");
    expect(fromCookie.body).toContain("凭据引用");
    expect(fromCookie.body).toContain("DSH_AUTH_TOKEN");
    expect(fromCookie.body).toContain("Cookie Secure 标志");
    expect(fromCookie.body).toContain("关闭（纯 HTTP）");
    expect(fromCookie.body).toContain("会话有效期");
    expect(fromCookie.body).toContain("604800 秒");
    expect(fromCookie.body).toContain("这些是启动时设置。要更改它们，请编辑");
    expect(fromCookie.body).toContain("cordis.patch.yml");
    expect(fromCookie.body).toContain('aria-label="语言"');
    expect(fromCookie.body).toContain(
      '<a href="/auth/setup?lang=zh" lang="zh" hreflang="zh" aria-current="true">中文</a>',
    );
    expect(fromCookie.body).toContain(
      '<a href="/auth/setup?lang=en" lang="en" hreflang="en">English</a>',
    );
    expect(fromCookie.body).not.toContain("Generate access token");
  });

  it("resolves the token wizard language from Accept-Language and defaults to English", async () => {
    const harness = makeSetupHarness({ mode: "token" });
    const cookie = await harness.cookie();
    const fromHeader = await get(harness, { cookie, acceptLanguage: "zh-CN" });
    expect(fromHeader.body).toContain('<html lang="zh-CN">');
    const fallback = await get(harness, { cookie });
    expect(fallback.body).toContain('<html lang="en">');
    expect(fallback.body).toContain("Generate access token");
  });
});

describe("GET /auth/setup: password and configured pages", () => {
  it("renders the password wizard in Chinese", async () => {
    const harness = makeSetupHarness({ mode: "password" });
    const cookie = await harness.cookie();
    const wizard = await get(harness, { cookie, acceptLanguage: "zh" });
    expect(wizard.status).toBe(200);
    expect(wizard.body).toContain("<title>首次运行 - dsh-auth-gate</title>");
    expect(wizard.body).toContain("创建首个管理员账号。密码至少 14 个字符");
    expect(wizard.body).toContain(">用户名</label>");
    expect(wizard.body).toContain('placeholder="管理员名称"');
    expect(wizard.body).toContain(">密码</label>");
    expect(wizard.body).toContain('placeholder="至少 14 个字符"');
    expect(wizard.body).toContain(">确认密码</label>");
    expect(wizard.body).toContain('placeholder="再次输入密码"');
    expect(wizard.body).toContain("创建管理员");
    expect(wizard.body).toContain("用户文件");
    expect(wizard.body).toContain("users.yaml");
  });

  it("renders the configured page in Chinese", async () => {
    const harness = makeSetupHarness({ mode: "password" });
    const full = await harness.cookie("full");
    const configured = await get(harness, { cookie: full, acceptLanguage: "zh" });
    expect(configured.status).toBe(200);
    expect(configured.body).toContain('<html lang="zh-CN">');
    expect(configured.body).toContain("<title>已完成配置 - dsh-auth-gate</title>");
    expect(configured.body).toContain("已完成配置");
    expect(configured.body).toContain("无需操作");
    expect(configured.body).toContain("此实例已有凭据，首次配置向导已关闭。");
    expect(configured.body).toContain(">前往 dsh</a>");
    expect(configured.body).toContain(">登录</a>");
    expect(configured.body).toContain('aria-label="语言"');
    expect(configured.body).not.toContain("Already configured");
  });
});
