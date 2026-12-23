import { describe, expect, it } from "vitest";
import {
  aliceChallengeCookie,
  makeHarness,
  makeReq,
  makeRes,
  type FakeRes,
  type Harness,
} from "../../../../../test/password-totp-harness.js";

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
    ...(options.body === undefined ? {} : { body: Buffer.from(options.body) }),
  });
  if (options.acceptLanguage !== undefined) {
    req.headers["accept-language"] = options.acceptLanguage;
  }
  await harness.handlerOf("exact", "/auth/login")(req, res.res);
  return res;
}

describe("GET /auth/login: language switch", () => {
  it("redirects a valid ?lang= to the canonical URL and persists the cookie", async () => {
    const harness = makeHarness();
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
      "dsh_auth_lang=zh; Max-Age=31536000; Path=/; HttpOnly; SameSite=Lax",
    );
    expect(res.body).toBe("");
  });

  it("adds Secure when cookieSecure is true and avoids the session cookie name", async () => {
    const secure = makeHarness();
    secure.deps.cookieSecure = true;
    const secureRes = await login(secure, { url: "/auth/login?lang=en" });
    expect(secureRes.headers["set-cookie"]).toContain("dsh_auth_lang=en;");
    expect(secureRes.headers["set-cookie"]).toContain("Secure");

    const collision = makeHarness();
    collision.deps.cookieName = "dsh_auth_lang";
    const collisionRes = await login(collision, { url: "/auth/login?lang=zh" });
    expect(collisionRes.headers["set-cookie"]?.startsWith("dsh_auth_lang_lang=zh;")).toBe(true);
    expect(collisionRes.headers["set-cookie"]).not.toMatch(/^dsh_auth_lang=zh/);
  });

  it("normalizes ?lang= case and ignores invalid values without writing a cookie", async () => {
    const upper = await login(makeHarness(), { url: "/auth/login?lang=ZH" });
    expect(upper.status).toBe(302);
    expect(upper.headers["set-cookie"]).toContain("dsh_auth_lang=zh;");

    const invalid = await login(makeHarness(), {
      url: "/auth/login?lang=fr",
      acceptLanguage: "zh-CN",
    });
    expect(invalid.status).toBe(200);
    expect(invalid.headers["set-cookie"]).toBeUndefined();
    expect(invalid.body).toContain('<html lang="zh-CN">');
    expect(invalid.body).not.toContain("lang=fr");
  });

  it("never reflects an unsafe next and drops non-whitelisted parameters", async () => {
    const res = await login(makeHarness(), {
      url: "/auth/login?next=//evil.com&redirect=/other&lang=zh",
    });
    expect(res.status).toBe(302);
    expect(res.headers["location"]).toBe("/auth/login?next=%2F");
    expect(res.headers["location"]).not.toContain("evil.com");
    expect(res.headers["location"]).not.toContain("redirect");
  });
});

describe("GET /auth/login: challenge, TOTP and notice", () => {
  it("does not clear the challenge cookie on the switch; the canonical GET does", async () => {
    const harness = makeHarness();
    const challenge = aliceChallengeCookie();
    const switched = await login(harness, {
      url: "/auth/login?next=%2Fdash&stage=password&lang=zh",
      cookie: challenge,
    });
    expect(switched.status).toBe(302);
    expect(switched.headers["set-cookie"]).toContain("dsh_auth_lang=zh");
    expect(switched.headers["set-cookie"]).not.toContain("dsh_auth_challenge");

    const canonical = await login(harness, {
      url: "/auth/login?next=%2Fdash&stage=password",
      cookie: `${challenge}; dsh_auth_lang=zh`,
    });
    expect(canonical.status).toBe(200);
    expect(canonical.headers["set-cookie"]).toContain("dsh_auth_challenge=");
    expect(canonical.body).toContain('<html lang="zh-CN">');
    expect(canonical.body).toContain("使用本实例所有者签发的凭据。");
  });

  it("keeps the TOTP challenge across a language switch and renders it in Chinese", async () => {
    const harness = makeHarness();
    const challenge = aliceChallengeCookie();
    const switched = await login(harness, {
      url: "/auth/login?next=%2F&lang=zh",
      cookie: challenge,
    });
    expect(switched.status).toBe(302);
    expect(switched.headers["set-cookie"]).not.toContain("dsh_auth_challenge");

    const totp = await login(harness, {
      url: "/auth/login?next=%2F",
      cookie: `${challenge}; dsh_auth_lang=zh`,
    });
    expect(totp.status).toBe(200);
    expect(totp.headers["set-cookie"]).toBeUndefined();
    expect(totp.body).toContain('<html lang="zh-CN">');
    expect(totp.body).toContain("两步验证 - dsh-auth-gate");
    expect(totp.body).toContain("输入身份验证器应用中的 6 位验证码。");
    expect(totp.body).toContain("正在登录：alice</p>");
    expect(totp.body).toContain(">换一个账号</a>");
    expect(totp.body).not.toContain("配对此设备");
  });

  it("localizes the password-changed notice and preserves it in the switch links", async () => {
    const res = await login(makeHarness(), {
      url: "/auth/login?next=%2F&notice=password-changed",
      acceptLanguage: "zh",
    });
    expect(res.status).toBe(200);
    expect(res.body).toContain("密码已修改，请使用新密码登录。");
    expect(res.body).not.toContain("Your password was changed.");
    expect(res.body).toContain(
      'href="/auth/login?next=%2F&amp;notice=password-changed&amp;lang=en"',
    );
  });
});

describe("GET /auth/login: language resolution order", () => {
  it("resolves cookie > Accept-Language > en and defaults to English", async () => {
    const cookieWins = await login(makeHarness(), {
      cookie: "dsh_auth_lang=zh",
      acceptLanguage: "en",
    });
    expect(cookieWins.body).toContain('<html lang="zh-CN">');
    const headerWins = await login(makeHarness(), {
      cookie: "dsh_auth_lang=fr",
      acceptLanguage: "zh-CN,en;q=0.8",
    });
    expect(headerWins.body).toContain('<html lang="zh-CN">');
    const fallback = await login(makeHarness());
    expect(fallback.body).toContain('<html lang="en">');
    expect(fallback.body).toContain("Sign in - dsh-auth-gate");
  });
});
