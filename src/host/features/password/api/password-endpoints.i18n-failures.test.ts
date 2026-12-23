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

const WRONG = "username=alice&password=wrong&next=%2Fdash";

describe("POST /auth/login: language resolution", () => {
  it("ignores ?lang= on POST and resolves from cookie then Accept-Language", async () => {
    const queryOnly = await login(makeHarness(), {
      method: "POST",
      url: "/auth/login?lang=zh",
      body: WRONG,
    });
    expect(queryOnly.status).toBe(401);
    expect(queryOnly.body).toContain('<html lang="en">');
    expect(queryOnly.body).toContain("Invalid username or password.");

    const headerZh = await login(makeHarness(), {
      method: "POST",
      url: "/auth/login?lang=en",
      acceptLanguage: "zh-CN",
      body: WRONG,
    });
    expect(headerZh.body).toContain('<html lang="zh-CN">');

    const cookieEn = await login(makeHarness(), {
      method: "POST",
      url: "/auth/login?lang=zh",
      cookie: "dsh_auth_lang=en",
      acceptLanguage: "zh-CN",
      body: WRONG,
    });
    expect(cookieEn.body).toContain('<html lang="en">');
  });

  it("renders the full Chinese 401 card with pairing entry and switch links", async () => {
    const harness = makeHarness();
    harness.deps.nativeLoginHref = "/?login=pairing";
    const res = await login(harness, {
      method: "POST",
      body: WRONG,
      acceptLanguage: "zh-CN",
    });
    expect(res.status).toBe(401);
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain("<title>错误：登录 - dsh-auth-gate</title>");
    expect(res.body).toContain('<h1 class="kicker">登录</h1>');
    expect(res.body).toContain("使用本实例所有者签发的凭据。");
    expect(res.body).toContain(">用户名</label>");
    expect(res.body).toContain(">密码</label>");
    expect(res.body).toContain('aria-label="显示密码"');
    expect(res.body).toContain(">继续</button>");
    expect(res.body).toContain("用户名或密码错误。");
    expect(res.body).toContain("配对此设备");
    expect(res.body).toContain("在下一页选择“申请配对”获取配对码，然后在已登录的设备上批准。");
    expect(res.body).toContain('aria-label="语言"');
    expect(res.body).toContain("由 dsh-auth-gate 保护");
    expect(res.body).toContain('href="/auth/login?next=%2Fdash&amp;lang=en"');
    expect(res.body).toContain("正在登录...");
    expect(res.body).not.toContain("Invalid username or password.");
    expect(res.body).not.toContain("Pair this device");
    expect(res.body).not.toContain("Secured by dsh-auth-gate");
  });
});

describe("POST /auth/login: Chinese lockout and TOTP cards", () => {
  it("renders the Chinese 429 lockout card", async () => {
    const harness = makeHarness();
    for (let i = 0; i < 5; i += 1) harness.deps.limiter.recordFailure("127.0.0.1", "alice");
    const res = await login(harness, {
      method: "POST",
      body: WRONG,
      acceptLanguage: "zh",
    });
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBe("30");
    expect(res.body).toMatch(
      /此网络的登录尝试次数过多。请在 30 秒后重试。本实例不提供密码重置，如无法登录请联系实例所有者。/,
    );
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).not.toContain("Too many sign-in attempts");
  });

  it("renders the Chinese TOTP rejection and lockout cards", async () => {
    const harness = makeHarness();
    const challenge = aliceChallengeCookie();
    const rejected = await login(harness, {
      method: "POST",
      cookie: challenge,
      body: "next=%2F&code=000000",
      acceptLanguage: "zh",
    });
    expect(rejected.status).toBe(401);
    expect(rejected.body).toContain("<title>错误：两步验证 - dsh-auth-gate</title>");
    expect(rejected.body).toContain("验证码无效或已过期。");
    expect(rejected.body).toContain(">验证</button>");
    expect(rejected.body).toContain("正在登录：alice</p>");

    const locked = makeHarness();
    for (let i = 0; i < 5; i += 1) locked.deps.limiter.recordFailure("127.0.0.1", "alice");
    const lockedRes = await login(locked, {
      method: "POST",
      cookie: aliceChallengeCookie(),
      body: "next=%2F&code=000000",
      acceptLanguage: "zh",
    });
    expect(lockedRes.status).toBe(429);
    expect(lockedRes.body).toContain("两步验证 - dsh-auth-gate");
    expect(lockedRes.body).toContain("此网络的登录尝试次数过多。请在 30 秒后重试。");
    expect(lockedRes.body).not.toContain("Too many sign-in attempts");
  });
});

describe("passkey-only cards in Chinese", () => {
  it("renders the Chinese 403 passkey-only card", async () => {
    const harness = makeHarness();
    harness.deps.passwordLoginDisabled = true;
    harness.deps.nativeLoginHref = "/?login=pairing";
    const res = await login(harness, {
      method: "POST",
      body: "username=alice&password=pw",
      acceptLanguage: "zh",
    });
    expect(res.status).toBe(403);
    expect(res.body).toContain("<title>错误：登录 - dsh-auth-gate</title>");
    expect(res.body).toContain("本实例要求使用通行密钥。请使用设备的生物识别或安全密钥登录。");
    expect(res.body).toContain("本实例要求使用通行密钥，密码登录已禁用。");
    expect(res.body).toContain("使用通行密钥登录");
    expect(res.body).toContain("配对此设备");
    expect(res.body).not.toContain('name="password"');
    expect(res.body).not.toContain("Invalid username or password.");
  });

  it("renders the Chinese passkey-only and unusable-configuration GET cards", async () => {
    const only = makeHarness();
    only.deps.passwordLoginDisabled = true;
    only.deps.passkey = () => ({ enabled: true, conditionalUi: false });
    only.deps.nativeLoginHref = "/?login=pairing";
    const onlyRes = await login(only, {
      url: "/auth/login?next=%2Fdash",
      acceptLanguage: "zh",
    });
    expect(onlyRes.status).toBe(200);
    expect(onlyRes.body).toContain('<html lang="zh-CN">');
    expect(onlyRes.body).toContain("使用通行密钥登录");
    expect(onlyRes.body).toContain("配对此设备");
    expect(onlyRes.body).toContain('href="/auth/login?next=%2Fdash&amp;lang=en"');

    const broken = makeHarness();
    broken.deps.passwordLoginDisabled = true;
    broken.deps.passkey = () => ({ enabled: false, conditionalUi: false });
    broken.deps.passkeyDisabledReason = "origin-invalid";
    const brokenRes = await login(broken, { acceptLanguage: "zh" });
    expect(brokenRes.status).toBe(200);
    expect(brokenRes.body).toContain("通行密钥配置不可用（origin-invalid）");
    expect(brokenRes.body).toContain("密码登录仍处于禁用状态");
    expect(brokenRes.body).not.toContain("Passkey configuration is unusable");
  });

  it("keeps a non-root next on the unusable-configuration diagnostic across the switch", async () => {
    const harness = makeHarness();
    harness.deps.passwordLoginDisabled = true;
    harness.deps.passkey = () => ({ enabled: false, conditionalUi: false });
    harness.deps.passkeyDisabledReason = "origin-invalid";
    const switched = await login(harness, {
      url: "/auth/login?next=%2Fdash&lang=en",
      acceptLanguage: "zh-CN",
    });
    expect(switched.status).toBe(302);
    expect(switched.headers["location"]).toBe("/auth/login?next=%2Fdash");
    expect(switched.headers["set-cookie"]).toContain("dsh_auth_lang=en;");
    const page = await login(harness, {
      url: "/auth/login?next=%2Fdash",
      cookie: "dsh_auth_lang=zh",
    });
    expect(page.status).toBe(200);
    expect(page.body).toContain("通行密钥配置不可用（origin-invalid）");
    expect(page.body).toContain('href="/auth/login?next=%2Fdash&amp;lang=en"');
    expect(page.body).toContain('href="/auth/login?next=%2Fdash&amp;lang=zh"');
    expect(page.body).not.toContain('href="/auth/login?next=%2F&amp;lang=en"');
  });
});
