import { describe, expect, it } from "vitest";
import {
  handlerOf,
  makeHarness,
  makeReq,
  makeRes,
  type FakeRes,
  type Harness,
} from "../../../../../test/token-endpoints-harness.js";
import { registerAuthEndpoints } from "./auth-endpoints.js";

interface RequestOptions {
  method?: "GET" | "POST";
  url?: string;
  cookie?: string;
  acceptLanguage?: string;
  body?: string;
}

async function login(harness: Harness, options: RequestOptions = {}): Promise<FakeRes> {
  const res = makeRes();
  const req = makeReq({
    method: options.method ?? "GET",
    url: options.url ?? "/auth/login",
    ...(options.cookie === undefined ? {} : { cookie: options.cookie }),
    ...(options.body === undefined
      ? {}
      : { contentType: "application/x-www-form-urlencoded", body: Buffer.from(options.body) }),
  });
  if (options.acceptLanguage !== undefined) {
    req.headers["accept-language"] = options.acceptLanguage;
  }
  await handlerOf(harness, "exact", "/auth/login")(req, res.res);
  return res;
}

describe("GET /auth/login (token mode): language switch and resolution", () => {
  it("redirects a valid ?lang= and writes the Secure language cookie", async () => {
    const harness = makeHarness();
    registerAuthEndpoints(harness.deps);
    const res = await login(harness, {
      url: "/auth/login?next=%2Fdash&stage=password&notice=password-changed&lang=zh&redirect=//evil.com",
    });
    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe(
      "/auth/login?next=%2Fdash&stage=password&notice=password-changed",
    );
    expect(res.headers["cache-control"]).toBe("no-store");
    expect(res.headers["referrer-policy"]).toBe("no-referrer");
    expect(res.headers["set-cookie"]).toBe(
      "dsh_auth_lang=zh; Max-Age=31536000; Path=/; HttpOnly; Secure; SameSite=Lax",
    );
    expect(res.body).toBe("");
  });

  it("omits Secure when cookieSecure is false and rejects unsafe next values", async () => {
    const harness = makeHarness({ cookieSecure: false });
    registerAuthEndpoints(harness.deps);
    const res = await login(harness, {
      url: "/auth/login?next=//evil.com&lang=zh",
    });
    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe("/auth/login?next=%2F");
    expect(res.headers["set-cookie"]).toBe(
      "dsh_auth_lang=zh; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax",
    );
  });

  it("ignores an invalid lang and renders in the resolved language", async () => {
    const harness = makeHarness();
    registerAuthEndpoints(harness.deps);
    const invalid = await login(harness, {
      url: "/auth/login?lang=fr",
      acceptLanguage: "zh-CN",
    });
    expect(invalid.status).toBe(200);
    expect(invalid.headers["set-cookie"]).toBeUndefined();
    expect(invalid.body).toContain('<html lang="zh-CN">');
    expect(invalid.body).not.toContain("lang=fr");
  });

  it("resolves cookie > Accept-Language > en and localizes the token card", async () => {
    const harness = makeHarness();
    registerAuthEndpoints(harness.deps);
    const cookieWins = await login(harness, {
      cookie: "dsh_auth_lang=zh",
      acceptLanguage: "en",
    });
    expect(cookieWins.body).toContain('<html lang="zh-CN">');
    expect(cookieWins.body).toContain("<title>登录 - dsh-auth-gate</title>");
    expect(cookieWins.body).toContain("粘贴本实例所有者签发的访问令牌。");
    expect(cookieWins.body).toContain(">访问令牌</label>");
    expect(cookieWins.body).toContain('placeholder="粘贴令牌"');
    expect(cookieWins.body).toContain(">继续</button>");
    expect(cookieWins.body).toContain('aria-label="显示密码"');
    expect(cookieWins.body).toContain('aria-label="语言"');
    expect(cookieWins.body).toContain("由 dsh-auth-gate 保护");
    expect(cookieWins.body).toContain(
      '<a href="/auth/login?next=%2F&amp;lang=zh" lang="zh" hreflang="zh" aria-current="true">中文</a>',
    );
    expect(cookieWins.body).not.toContain("Sign in - dsh-auth-gate");
    expect(cookieWins.body).not.toContain("Paste the access token");

    const headerWins = await login(harness, {
      cookie: "dsh_auth_lang=fr",
      acceptLanguage: "zh-CN,en;q=0.8",
    });
    expect(headerWins.body).toContain('<html lang="zh-CN">');
    const fallback = await login(harness);
    expect(fallback.body).toContain('<html lang="en">');
    expect(fallback.body).toContain("Sign in - dsh-auth-gate");
  });
});

describe("POST /auth/login (token mode): Chinese failure and lockout cards", () => {
  it("ignores ?lang= on POST and resolves from cookie then header", async () => {
    const queryOnly = makeHarness();
    registerAuthEndpoints(queryOnly.deps);
    const res = await login(queryOnly, {
      method: "POST",
      url: "/auth/login?lang=zh",
      body: "token=wrong&next=%2Fdash",
    });
    expect(res.status).toBe(401);
    expect(res.body).toContain('<html lang="en">');
    expect(res.body).toContain("Invalid access token.");

    const headerZh = makeHarness();
    registerAuthEndpoints(headerZh.deps);
    const zh = await login(headerZh, {
      method: "POST",
      url: "/auth/login?lang=en",
      acceptLanguage: "zh-CN",
      body: "token=wrong&next=%2Fdash",
    });
    expect(zh.body).toContain('<html lang="zh-CN">');

    const cookieEn = makeHarness();
    registerAuthEndpoints(cookieEn.deps);
    const en = await login(cookieEn, {
      method: "POST",
      url: "/auth/login?lang=zh",
      cookie: "dsh_auth_lang=en",
      acceptLanguage: "zh-CN",
      body: "token=wrong&next=%2Fdash",
    });
    expect(en.body).toContain('<html lang="en">');
  });

  it("renders the full Chinese 401 card with pairing entry and switch links", async () => {
    const harness = makeHarness();
    harness.deps.nativeLoginHref = "/?login=pairing";
    registerAuthEndpoints(harness.deps);
    const res = await login(harness, {
      method: "POST",
      acceptLanguage: "zh",
      body: "token=wrong&next=%2Fdash",
    });
    expect(res.status).toBe(401);
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain("<title>错误：登录 - dsh-auth-gate</title>");
    expect(res.body).toContain("访问令牌无效。");
    expect(res.body).toContain("粘贴本实例所有者签发的访问令牌。");
    expect(res.body).toContain("配对此设备");
    expect(res.body).toContain("在下一页选择“申请配对”获取配对码，然后在已登录的设备上批准。");
    expect(res.body).toContain('href="/auth/login?next=%2Fdash&amp;lang=en"');
    expect(res.body).not.toContain("Invalid access token.");
    expect(res.body).not.toContain("Pair this device");
  });

  it("renders the Chinese 429 lockout card", async () => {
    const harness = makeHarness();
    registerAuthEndpoints(harness.deps);
    for (let i = 0; i < 5; i += 1) {
      await login(harness, { method: "POST", body: "token=wrong&next=%2Fdash" });
    }
    const res = await login(harness, {
      method: "POST",
      acceptLanguage: "zh-CN",
      body: "token=wrong&next=%2Fdash",
    });
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBe("30");
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain(
      "此网络的登录尝试次数过多。请在 30 秒后重试。本实例不提供密码重置，如无法登录请联系实例所有者。",
    );
    expect(res.body).not.toContain("Too many sign-in attempts");
  });
});
