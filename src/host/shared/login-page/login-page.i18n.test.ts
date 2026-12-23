import { describe, expect, it } from "vitest";
import { loginPageHtml, passwordLoginPageHtml, totpChallengePageHtml } from "./login-page.js";
import {
  passkeyOnlyLoginPageHtml,
  passkeyOnlyUnavailablePageHtml,
} from "./passkey-only-login-page.js";
import { submitScript } from "./login-page-assets.js";

const ZH_PASSWORD_CHANGED = "密码已修改，请使用新密码登录。";

describe("login cards: English default and language switch markup", () => {
  it("stays English with no language input and marks English as current", () => {
    const html = loginPageHtml("/dashboard");
    expect(html).toContain('<html lang="en">');
    expect(html).toContain("<title>Sign in - dsh-auth-gate</title>");
    expect(html).toContain('<h1 class="kicker">Sign in</h1>');
    expect(html).toContain("Paste the access token issued by this instance&#39;s owner.");
    expect(html).toContain('aria-label="Language"');
    expect(html).toContain(
      '<a href="/auth/login?next=%2Fdashboard&amp;lang=en" lang="en" hreflang="en" aria-current="true">English</a>',
    );
    expect(html).toContain(
      '<a href="/auth/login?next=%2Fdashboard&amp;lang=zh" lang="zh" hreflang="zh">中文</a>',
    );
    expect(html).toContain("Secured by dsh-auth-gate");
    expect(html).toContain("Show password");
  });

  it("keeps the footer a div with the nav and brand link above the closing main tag", () => {
    const html = passwordLoginPageHtml("/");
    const metaStart = html.indexOf('<div class="meta">');
    expect(metaStart).toBeGreaterThan(-1);
    expect(metaStart).toBeGreaterThan(html.indexOf("</form>"));
    const navStart = html.indexOf("<nav", metaStart);
    const navEnd = html.indexOf("</nav>", navStart);
    const brand = html.indexOf("Secured by dsh-auth-gate", metaStart);
    expect(navStart).toBeGreaterThan(metaStart);
    expect(brand).toBeGreaterThan(navEnd);
    expect(html.indexOf("</div>", brand)).toBeLessThan(html.indexOf("</main>"));
    expect(html).not.toContain('<p class="meta"');
  });
});

describe("Chinese login cards: token and password", () => {
  it("renders the token card with Chinese copy, lang, switch and pairing entry", () => {
    const html = loginPageHtml("/dash", "访问令牌无效。", {
      language: "zh",
      host: "dsh.example.com",
      nativeLoginHref: "/?login=pairing",
    });
    expect(html).toContain('<html lang="zh-CN">');
    expect(html).toContain("<title>错误：登录 - dsh-auth-gate</title>");
    expect(html).toContain('<h1 class="kicker">登录</h1>');
    expect(html).toContain("粘贴本实例所有者签发的访问令牌。");
    expect(html).toContain(">访问令牌</label>");
    expect(html).toContain('placeholder="粘贴令牌"');
    expect(html).toContain('aria-label="显示密码"');
    expect(html).toContain(">继续</button>");
    expect(html).toContain('class="error" id="err" role="alert">访问令牌无效。</p>');
    expect(html).toContain("配对此设备");
    expect(html).toContain("在下一页选择“申请配对”获取配对码，然后在已登录的设备上批准。");
    expect(html).toContain('aria-label="语言"');
    expect(html).toContain("由 dsh-auth-gate 保护");
    expect(html).toContain(
      '<a href="/auth/login?next=%2Fdash&amp;lang=en" lang="en" hreflang="en">English</a>',
    );
    expect(html).toContain(
      '<a href="/auth/login?next=%2Fdash&amp;lang=zh" lang="zh" hreflang="zh" aria-current="true">中文</a>',
    );
    expect(html).not.toContain("Sign in - dsh-auth-gate");
    expect(html).not.toContain("Paste the access token");
    expect(html).not.toContain("Pair this device");
  });

  it("renders the password card and preserves next, stage and notice in switch links", () => {
    const html = passwordLoginPageHtml("/dash?a=1&b=2", "用户名或密码错误。", {
      language: "zh",
      username: "alice",
      notice: ZH_PASSWORD_CHANGED,
      stage: "password",
      nativeLoginHref: "/?login=pairing",
    });
    expect(html).toContain("使用本实例所有者签发的凭据。");
    expect(html).toContain(">用户名</label>");
    expect(html).toContain('placeholder="输入用户名"');
    expect(html).toContain(">密码</label>");
    expect(html).toContain('placeholder="输入密码"');
    expect(html).toContain(">继续</button>");
    expect(html).toContain('value="alice"');
    expect(html).toContain('role="status">密码已修改，请使用新密码登录。</p>');
    expect(html).toContain("配对此设备");
    expect(html).toContain(
      'href="/auth/login?next=%2Fdash%3Fa%3D1%26b%3D2&amp;stage=password&amp;notice=password-changed&amp;lang=en"',
    );
    expect(html).toContain(
      'href="/auth/login?next=%2Fdash%3Fa%3D1%26b%3D2&amp;stage=password&amp;notice=password-changed&amp;lang=zh"',
    );
    expect(html).toContain("正在登录...");
    expect(html).not.toContain("Invalid username or password.");
  });
});

describe("Chinese login cards: passkey, TOTP and diagnostics", () => {
  it("renders the passkey entry, TOTP challenge and passkey-only cards in Chinese", () => {
    const passkey = passwordLoginPageHtml("/", undefined, {
      language: "zh",
      passkey: { enabled: true, conditionalUi: false },
    });
    expect(passkey).toContain(">使用通行密钥登录</button>");
    expect(passkey).toContain("通行密钥登录失败。请使用密码登录或重试。");
    expect(passkey).not.toContain("Sign in with a passkey");

    const totp = totpChallengePageHtml("/next", "验证码无效或已过期。", {
      language: "zh",
      who: "alice",
      resetHref: "/auth/login?next=%2Fnext&stage=password",
      nativeLoginHref: "/?login=pairing",
    });
    expect(totp).toContain("<title>错误：两步验证 - dsh-auth-gate</title>");
    expect(totp).toContain('<h1 class="kicker">两步验证</h1>');
    expect(totp).toContain("输入身份验证器应用中的 6 位验证码。");
    expect(totp).toContain(">验证码</label>");
    expect(totp).toContain(">验证</button>");
    expect(totp).toContain("正在登录：alice</p>");
    expect(totp).toContain(">换一个账号</a>");
    expect(totp).not.toContain("Pair this device");
    expect(totp).not.toContain("配对此设备");
    expect(totp).toContain(
      '<a href="/auth/login?next=%2Fnext&amp;lang=zh" lang="zh" hreflang="zh" aria-current="true">中文</a>',
    );

    const only = passkeyOnlyLoginPageHtml("/", undefined, {
      language: "zh",
      nativeLoginHref: "/?login=pairing",
    });
    expect(only).toContain("本实例要求使用通行密钥。请使用设备的生物识别或安全密钥登录。");
    expect(only).toContain("通行密钥登录需要 JavaScript。");
    expect(only).toContain("通行密钥登录失败，请重试。");
    expect(only).toContain(">使用通行密钥登录</button>");
    expect(only).toContain("配对此设备");
    expect(only).not.toContain("Sign in with a passkey");
  });

  it("localizes the unusable-configuration diagnosis while keeping the reason verbatim", () => {
    const html = passkeyOnlyUnavailablePageHtml("origin-invalid", { language: "zh" }, "/dash");
    expect(html).toContain('<html lang="zh-CN">');
    expect(html).toContain("本实例要求使用通行密钥，但通行密钥登录当前不可用。");
    expect(html).toContain("origin-invalid");
    expect(html).toContain("通行密钥配置不可用（origin-invalid）");
    expect(html).toContain("或将 passkey 改回 &quot;optional&quot;");
    expect(html).not.toContain("Passkey configuration is unusable");
    expect(html).toContain('href="/auth/login?next=%2Fdash&amp;lang=en"');
    expect(html).toContain(
      '<a href="/auth/login?next=%2Fdash&amp;lang=zh" lang="zh" hreflang="zh" aria-current="true">中文</a>',
    );
    expect(html).not.toContain('href="/auth/login?next=%2F&amp;lang=en"');
    expect(passkeyOnlyUnavailablePageHtml("origin-invalid")).toContain(
      'href="/auth/login?next=%2F&amp;lang=zh"',
    );
  });

  it("escapes dynamic values on Chinese cards and never injects a hostile next", () => {
    const html = passwordLoginPageHtml('"><script>alert(1)</script>', "<b>bad</b>", {
      language: "zh",
      host: '"><script>host</script>',
      username: "<script>user</script>",
      notice: '<img src=x onerror="alert(1)">',
    });
    expect(html).not.toContain("<script>alert(1)</script>");
    expect(html).not.toContain("<script>host</script>");
    expect(html).not.toContain("<script>user</script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("&lt;b&gt;bad&lt;/b&gt;");
    expect(html).toContain("&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;");
  });
});

describe("submission script copy", () => {
  it("takes the pending label from the dictionary in both languages", () => {
    expect(submitScript("en")).toContain("Signing in...");
    expect(submitScript("zh")).toContain("正在登录...");
    expect(submitScript("zh")).not.toContain("Signing in...");
  });
});
