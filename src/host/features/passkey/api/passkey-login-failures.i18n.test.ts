import { describe, expect, it } from "vitest";
import { PASSKEY_LOGIN_PATH, PASSKEY_OPTIONS_PATH } from "../../../shared/protocol/index.js";
import { makeReq, makeRes, type FakeRes } from "../../../../../test/token-endpoints-harness.js";
import {
  makePasskeyLoginHarness,
  routeHandler,
  type PasskeyLoginHarness,
} from "../../../../../test/passkey-authenticator-harness.js";
import { registerPasskeyLoginEndpoints } from "./passkey-login-endpoints.js";

interface FailedLoginOptions {
  acceptLanguage?: string;
  cookie?: string;
  url?: string;
}

async function failedLogin(
  harness: PasskeyLoginHarness,
  options: FailedLoginOptions = {},
): Promise<FakeRes> {
  const begin = makeRes();
  await routeHandler(harness.routes, PASSKEY_OPTIONS_PATH)(
    makeReq({ method: "POST", url: PASSKEY_OPTIONS_PATH }),
    begin.res,
  );
  const ceremonyCookie = begin.headers["set-cookie"]!.split(";")[0]!;
  const res = makeRes();
  const req = makeReq({
    method: "POST",
    url: options.url ?? PASSKEY_LOGIN_PATH,
    cookie: options.cookie === undefined ? ceremonyCookie : `${ceremonyCookie}; ${options.cookie}`,
    contentType: "application/x-www-form-urlencoded",
    body: Buffer.from("id=&client_data_json=&authenticator_data=&signature="),
  });
  if (options.acceptLanguage !== undefined) {
    req.headers["accept-language"] = options.acceptLanguage;
  }
  await routeHandler(harness.routes, PASSKEY_LOGIN_PATH)(req, res.res);
  return res;
}

function registered(harness: PasskeyLoginHarness): PasskeyLoginHarness {
  registerPasskeyLoginEndpoints(harness.deps);
  return harness;
}

describe("passkey failure cards: Chinese copy and language resolution", () => {
  it("renders the Chinese 401 password card with the passkey retry entry", async () => {
    const harness = registered(makePasskeyLoginHarness());
    const res = await failedLogin(harness, { acceptLanguage: "zh-CN" });
    expect(res.status).toBe(401);
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain("<title>错误：登录 - dsh-auth-gate</title>");
    expect(res.body).toContain("通行密钥登录失败。请重试或使用密码登录。");
    expect(res.body).toContain("使用通行密钥登录");
    expect(res.body).toContain('id="passkey-btn"');
    expect(res.body).toContain('name="password"');
    expect(res.body).toContain('aria-label="语言"');
    expect(res.body).toContain("由 dsh-auth-gate 保护");
    expect(res.body).toContain(
      '<a href="/auth/login?next=%2F&amp;lang=zh" lang="zh" hreflang="zh" aria-current="true">中文</a>',
    );
    expect(res.body).not.toContain("Passkey sign-in failed");
    expect(res.body).not.toContain("Sign in - dsh-auth-gate");
  });

  it("renders the Chinese 401 passkey-only card without a password form", async () => {
    const harness = registered(makePasskeyLoginHarness({ passwordLoginDisabled: true }));
    const res = await failedLogin(harness, { acceptLanguage: "zh" });
    expect(res.status).toBe(401);
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain("通行密钥登录失败，请重试。");
    expect(res.body).toContain("使用通行密钥登录");
    expect(res.body).not.toContain('name="password"');
    expect(res.body).not.toContain("Passkey sign-in failed");
  });

  it("renders the Chinese 429 lockout card", async () => {
    const harness = registered(makePasskeyLoginHarness());
    let res = await failedLogin(harness, { acceptLanguage: "zh" });
    for (let attempt = 0; attempt < 12 && res.status !== 429; attempt += 1) {
      res = await failedLogin(harness, { acceptLanguage: "zh" });
    }
    expect(res.status).toBe(429);
    expect(res.headers["retry-after"]).toBeDefined();
    expect(res.body).toContain('<html lang="zh-CN">');
    expect(res.body).toContain("此网络的登录尝试次数过多，请稍后重试。");
    expect(res.body).not.toContain("Too many sign-in attempts");
  });

  it("ignores ?lang= on POST and resolves cookie > Accept-Language > en", async () => {
    const queryOnly = registered(makePasskeyLoginHarness());
    const queryRes = await failedLogin(queryOnly, { url: `${PASSKEY_LOGIN_PATH}?lang=zh` });
    expect(queryRes.status).toBe(401);
    expect(queryRes.body).toContain('<html lang="en">');
    expect(queryRes.body).toContain("Passkey sign-in failed. Try again or use your password.");

    const headerZh = registered(makePasskeyLoginHarness());
    const zh = await failedLogin(headerZh, { acceptLanguage: "zh-CN" });
    expect(zh.body).toContain('<html lang="zh-CN">');

    const cookieEn = registered(makePasskeyLoginHarness());
    const en = await failedLogin(cookieEn, {
      cookie: "dsh_auth_lang=en",
      acceptLanguage: "zh-CN",
    });
    expect(en.body).toContain('<html lang="en">');
  });
});
