import { describe, expect, it } from "vitest";
import { loginPageHtml, passwordLoginPageHtml, totpChallengePageHtml } from "./login-page.js";

describe("native device-pairing link on login pages", () => {
  it("renders the link on token and password cards when configured", () => {
    for (const html of [
      loginPageHtml("/", undefined, { nativeLoginHref: "/?login=pairing" }),
      passwordLoginPageHtml("/", undefined, { nativeLoginHref: "/?login=pairing" }),
    ]) {
      expect(html).toContain('class="back" href="/?login=pairing"');
      expect(html).toContain("Use device pairing");
    }
  });

  it("omits the link when no native entry is configured", () => {
    for (const html of [loginPageHtml("/"), passwordLoginPageHtml("/")]) {
      expect(html).not.toContain("Use device pairing");
    }
  });

  it("escapes the href and stays off the TOTP challenge page", () => {
    const escaped = loginPageHtml("/", undefined, {
      nativeLoginHref: '/?x="><script>',
    });
    expect(escaped).toContain('href="/?x=&quot;&gt;&lt;script&gt;"');
    expect(escaped).not.toContain('<script>"><script>');
    const totp = totpChallengePageHtml("/", undefined, { nativeLoginHref: "/?login=pairing" });
    expect(totp).not.toContain("Use device pairing");
  });

  it("keeps the passkey entry alongside the native link", () => {
    const html = passwordLoginPageHtml("/", undefined, {
      passkey: { enabled: true, conditionalUi: false },
      nativeLoginHref: "/?login=pairing",
    });
    expect(html).toContain('id="passkey-btn"');
    expect(html).toContain("Use device pairing");
  });
});
