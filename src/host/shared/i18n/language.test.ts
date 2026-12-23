import type { ServerResponse } from "node:http";
import { describe, expect, it } from "vitest";
import {
  COPY,
  EN_COPY,
  LANGUAGE_COOKIE_MAX_AGE_SECONDS,
  ZH_COPY,
  buildLanguageCookie,
  copyFor,
  formatCopy,
  htmlLang,
  languageCookieName,
  languageFromCookieHeader,
  languageFromQueryValue,
  loginLanguageHref,
  loginLanguageSwitchLocation,
  parseAcceptLanguage,
  passwordLanguageHref,
  passwordLanguageSwitchLocation,
  requestLanguage,
  sendLanguageSwitch,
  setupLanguageHref,
  setupLanguageSwitchLocation,
} from "./index.js";

const compareText = (a: string, b: string): number => {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
};

describe("Accept-Language parsing", () => {
  it.each([
    ["undefined", undefined, "en"],
    ["empty", "", "en"],
    ["zh-CN then en", "zh-CN,zh;q=0.9,en;q=0.8", "zh"],
    ["en-US then zh", "en-US;q=0.9,zh;q=0.8", "en"],
    ["case-insensitive tags", "ZH-cn;q=0.7, EN;q=0.6", "zh"],
    ["wildcard ignored", "*;q=1, zh;q=0.5", "zh"],
    ["wildcard only", "*", "en"],
    ["unsupported only", "fr-FR, de;q=0.8", "en"],
    ["q=0 dropped", "zh;q=0, en;q=0.5", "en"],
    ["q=0.000 dropped", "zh;q=0.000, en;q=0.5", "en"],
    ["q=0.5 valid", "zh;q=0.5, en;q=0.2", "zh"],
    ["q=0.123 is honored (not default 1)", "zh;q=0.123, en;q=0.9", "en"],
    ["q=0.123 valid and wins", "zh;q=0.123, en;q=0.1", "zh"],
    ["q=1 valid", "zh;q=1, en;q=0.9", "zh"],
    ["q=1.00 valid", "zh;q=1.00, en;q=0.9", "zh"],
    ["q=1.000 valid", "zh;q=1.000, en;q=0.9", "zh"],
    ["invalid q dropped", "zh;q=bogus, en;q=0.5", "en"],
    ["hex q dropped", "zh;q=0x1, en;q=0.9", "en"],
    ["exponent q dropped", "zh;q=1e0, en;q=0.9", "en"],
    ["signed q dropped", "zh;q=+1, en;q=0.9", "en"],
    ["four-decimal q dropped (not default 1)", "zh;q=0.1234,en;q=0.1", "en"],
    ["duplicate q (valid then malformed) dropped", "zh;q=1;q=0x1, en;q=0.9", "en"],
    ["duplicate q (valid then bare) dropped", "zh;q=1;q, en;q=0.9", "en"],
    ["duplicate q (malformed then valid) dropped", "zh;q=0x1;q=1, en;q=0.9", "en"],
    ["duplicate valid q dropped", "zh;q=1;q=0.5, en;q=0.9", "en"],
    ["other parameter ignored next to q", "zh;foo=bar;q=0.9, en;q=0.5", "zh"],
    ["out-of-range q dropped", "zh;q=1.5, en;q=0.5", "en"],
    ["q above 1 with zero fraction dropped", "zh;q=1.1, en;q=0.9", "en"],
    ["negative q dropped", "zh;q=-1, en;q=0.5", "en"],
    ["empty q dropped", "zh;q=, en;q=0.5", "en"],
    ["bare q without equals dropped", "zh;q, en;q=0.9", "en"],
    ["bare q with another parameter dropped", "zh;q;x=1, en;q=0.9", "en"],
    ["default q is 1", "en;q=0.5, zh", "zh"],
    ["uppercase Q parameter", "zh;Q=0.9, en;q=0.8", "zh"],
    ["tie goes to earlier range (en first)", "en;q=0.5, zh;q=0.5", "en"],
    ["tie goes to earlier range (zh first)", "zh;q=0.5, en;q=0.5", "zh"],
    ["pick highest q", "en;q=0.4, zh;q=0.9, en-GB;q=0.8", "zh"],
    ["malformed input never throws", ";;;, , q=0.5, zh", "zh"],
  ])("parses %s -> %s", (_label, header, expected) => {
    expect(parseAcceptLanguage(header)).toBe(expected);
  });
});

describe("language whitelist and cookie helpers", () => {
  it("normalizes query language case and rejects everything else", () => {
    expect(languageFromQueryValue("zh")).toBe("zh");
    expect(languageFromQueryValue("EN")).toBe("en");
    expect(languageFromQueryValue("ZH")).toBe("zh");
    expect(languageFromQueryValue("zh-CN")).toBeUndefined();
    expect(languageFromQueryValue("fr")).toBeUndefined();
    expect(languageFromQueryValue(" zh ")).toBeUndefined();
    expect(languageFromQueryValue("")).toBeUndefined();
    expect(languageFromQueryValue(null)).toBeUndefined();
    expect(languageFromQueryValue(undefined)).toBeUndefined();
  });

  it("derives a language cookie name that can never collide with the session cookie", () => {
    expect(languageCookieName("dsh_auth")).toBe("dsh_auth_lang");
    expect(languageCookieName("custom")).toBe("custom_lang");
    expect(languageCookieName("dsh_auth_lang")).toBe("dsh_auth_lang_lang");
    for (const session of ["dsh_auth", "dsh_auth_lang", "x"]) {
      expect(languageCookieName(session)).not.toBe(session);
    }
  });

  it("reads only exact zh/en from the preference cookie", () => {
    expect(languageFromCookieHeader("dsh_auth_lang=zh", "dsh_auth")).toBe("zh");
    expect(languageFromCookieHeader("a=1; dsh_auth_lang=en", "dsh_auth")).toBe("en");
    expect(languageFromCookieHeader("dsh_auth_lang=ZH", "dsh_auth")).toBeUndefined();
    expect(languageFromCookieHeader("dsh_auth_lang=fr", "dsh_auth")).toBeUndefined();
    expect(languageFromCookieHeader(undefined, "dsh_auth")).toBeUndefined();
    expect(languageFromCookieHeader("lang=zh", "dsh_auth")).toBeUndefined();
  });

  it("builds the preference cookie through shared/http buildCookie", () => {
    expect(buildLanguageCookie("zh", "dsh_auth", true)).toBe(
      `dsh_auth_lang=zh; Max-Age=${LANGUAGE_COOKIE_MAX_AGE_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`,
    );
    const insecure = buildLanguageCookie("en", "dsh_auth", false);
    expect(insecure).toBe(
      `dsh_auth_lang=en; Max-Age=${LANGUAGE_COOKIE_MAX_AGE_SECONDS}; Path=/; HttpOnly; SameSite=Lax`,
    );
    expect(insecure).not.toContain("Secure");
    expect(insecure).not.toContain("Domain=");
  });

  it("resolves cookie > Accept-Language > en and ignores query-like inputs", () => {
    const cookieWins = requestLanguage(
      { headers: { cookie: "dsh_auth_lang=zh", "accept-language": "en" } },
      "dsh_auth",
    );
    expect(cookieWins).toBe("zh");
    const headerWins = requestLanguage(
      { headers: { cookie: "dsh_auth_lang=fr", "accept-language": "zh-CN" } },
      "dsh_auth",
    );
    expect(headerWins).toBe("zh");
    expect(requestLanguage({ headers: {} }, "dsh_auth")).toBe("en");
    expect(
      requestLanguage({ headers: { "accept-language": ["zh", "en;q=0.2"] } }, "dsh_auth"),
    ).toBe("zh");
  });

  it("uses the configured session cookie name for the custom language cookie", () => {
    expect(
      requestLanguage({ headers: { cookie: "auth_lang=zh", "accept-language": "en" } }, "auth"),
    ).toBe("zh");
    expect(
      requestLanguage({ headers: { cookie: "dsh_auth_lang=zh", "accept-language": "en" } }, "auth"),
    ).toBe("en");
  });

  it("maps html lang attributes to the client locale codes", () => {
    expect(htmlLang("en")).toBe("en");
    expect(htmlLang("zh")).toBe("zh-CN");
  });
});

describe("language-switch locations and links", () => {
  it("builds canonical login locations from validated whitelist parameters only", () => {
    const query = new URLSearchParams(
      "next=%2Fdash%3Fa%3D1&stage=password&notice=password-changed&lang=zh&redirect=%2F%2Fevil.com&x=1",
    );
    expect(loginLanguageSwitchLocation(query)).toBe(
      "/auth/login?next=%2Fdash%3Fa%3D1&stage=password&notice=password-changed",
    );
    expect(loginLanguageSwitchLocation(new URLSearchParams("lang=zh"))).toBe("/auth/login");
    expect(loginLanguageSwitchLocation(new URLSearchParams("next=//evil.com&lang=zh"))).toBe(
      "/auth/login?next=%2F",
    );
    expect(loginLanguageSwitchLocation(new URLSearchParams("stage=other&notice=other"))).toBe(
      "/auth/login",
    );
  });

  it("builds login switch links from the validated next and optional stage/notice", () => {
    expect(loginLanguageHref("/dash?a=1&b=2", "zh", { stage: "password", notice: true })).toBe(
      "/auth/login?next=%2Fdash%3Fa%3D1%26b%3D2&stage=password&notice=password-changed&lang=zh",
    );
    expect(loginLanguageHref("/", "en")).toBe("/auth/login?next=%2F&lang=en");
  });

  it("builds canonical password and setup locations", () => {
    expect(
      passwordLanguageSwitchLocation(new URLSearchParams("notice=password-changed&next=%2F&x=1")),
    ).toBe("/auth/password?notice=password-changed");
    expect(passwordLanguageSwitchLocation(new URLSearchParams("notice=other"))).toBe(
      "/auth/password",
    );
    expect(passwordLanguageHref("en", { notice: true })).toBe(
      "/auth/password?notice=password-changed&lang=en",
    );
    expect(passwordLanguageHref("zh")).toBe("/auth/password?lang=zh");
    expect(setupLanguageSwitchLocation()).toBe("/auth/setup");
    expect(setupLanguageHref("en")).toBe("/auth/setup?lang=en");
  });
});

describe("sendLanguageSwitch response", () => {
  it("sets headers before writeHead, writes the cookie and redirects", () => {
    const events: string[] = [];
    const headers: Record<string, string> = {};
    const res = {
      setHeader: (name: string, value: string): void => {
        headers[name.toLowerCase()] = value;
        events.push(`set:${name.toLowerCase()}`);
      },
      writeHead: (status: number, extra?: Record<string, string>): void => {
        events.push(`head:${status}`);
        for (const [name, value] of Object.entries(extra ?? {})) headers[name] = value;
      },
      end: (): void => {
        events.push("end");
      },
    } as unknown as ServerResponse;
    sendLanguageSwitch(res, {
      sessionCookieName: "dsh_auth",
      cookieSecure: true,
      language: "zh",
      location: "/auth/login?next=%2F",
    });
    expect(events.indexOf("set:set-cookie")).toBeLessThan(events.indexOf("head:302"));
    expect(headers["cache-control"]).toBe("no-store");
    expect(headers["referrer-policy"]).toBe("no-referrer");
    expect(headers["set-cookie"]).toContain("dsh_auth_lang=zh;");
    expect(headers["set-cookie"]).toContain("Secure");
    expect(headers["location"]).toBe("/auth/login?next=%2F");
    expect(events.at(-1)).toBe("end");
  });
});

describe("server-rendered copy dictionaries", () => {
  it("keeps identical key sets and non-empty values in both languages", () => {
    const enKeys = Object.keys(EN_COPY).sort(compareText);
    const zhKeys = Object.keys(ZH_COPY).sort(compareText);
    expect(zhKeys).toEqual(enKeys);
    for (const key of enKeys) {
      const en = EN_COPY[key as keyof typeof EN_COPY];
      expect(en.trim()).not.toBe("");
      const zh = ZH_COPY[key as keyof typeof ZH_COPY];
      expect(zh.trim()).not.toBe("");
    }
  });

  it("never embeds a closing script tag and exposes the language dictionary", () => {
    for (const dictionary of [EN_COPY, ZH_COPY]) {
      for (const value of Object.values(dictionary)) {
        expect(value.toLowerCase()).not.toContain("</script");
      }
    }
    expect(copyFor("en")).toBe(EN_COPY);
    expect(copyFor("zh")).toBe(ZH_COPY);
    expect(COPY.zh).toBe(ZH_COPY);
  });

  it("formats fixed placeholders and leaves unknown ones literal", () => {
    expect(formatCopy("at {seconds} seconds", { seconds: 30 })).toBe("at 30 seconds");
    expect(formatCopy("a {missing} b", {})).toBe("a {missing} b");
  });

  it("renders the lockout sentence in Chinese", () => {
    expect(copyFor("zh")["login.lockoutOne"]).toContain("请在 {seconds} 秒后重试");
    expect(copyFor("zh")["login.invalidCredentials"]).toBe("用户名或密码错误。");
  });
});
