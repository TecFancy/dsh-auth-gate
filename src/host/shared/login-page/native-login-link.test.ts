import { describe, expect, it } from "vitest";
import { loginPageHtml, passwordLoginPageHtml, totpChallengePageHtml } from "./login-page.js";
import {
  passkeyOnlyLoginPageHtml,
  passkeyOnlyUnavailablePageHtml,
} from "./passkey-only-login-page.js";

const HREF = "/?login=pairing";
const LINK = `<a class="back" href="${HREF}">Pair this device</a>`;
const HINT = 'select "Request to pair"';

describe("native device-pairing link on login pages", () => {
  it("renders the link and next-step hint on token and password cards when configured", () => {
    for (const html of [
      loginPageHtml("/", undefined, { nativeLoginHref: HREF }),
      passwordLoginPageHtml("/", undefined, { nativeLoginHref: HREF }),
    ]) {
      expect(html).toContain(LINK);
      expect(html).toContain(HINT);
    }
  });

  it("omits the link and hint when no native entry is configured", () => {
    for (const html of [loginPageHtml("/"), passwordLoginPageHtml("/")]) {
      expect(html).not.toContain("Pair this device");
      expect(html).not.toContain("Request to pair");
    }
  });

  it("escapes the href and stays off the TOTP challenge page", () => {
    const escaped = loginPageHtml("/", undefined, {
      nativeLoginHref: '/?x="><script>',
    });
    expect(escaped).toContain('href="/?x=&quot;&gt;&lt;script&gt;"');
    expect(escaped).not.toContain('<script>"><script>');
    const totp = totpChallengePageHtml("/", undefined, { nativeLoginHref: HREF });
    expect(totp).not.toContain("Pair this device");
    expect(totp).not.toContain("Request to pair");
  });

  it("keeps the passkey entry alongside the native link", () => {
    const html = passwordLoginPageHtml("/", undefined, {
      passkey: { enabled: true, conditionalUi: false },
      nativeLoginHref: HREF,
    });
    expect(html).toContain('id="passkey-btn"');
    expect(html).toContain(LINK);
  });

  it("renders the link on passkey-only login and unavailable cards", () => {
    for (const html of [
      passkeyOnlyLoginPageHtml("/", undefined, { nativeLoginHref: HREF }),
      passkeyOnlyLoginPageHtml("/", "Passkey sign-in failed. Try again.", {
        nativeLoginHref: HREF,
      }),
      passkeyOnlyUnavailablePageHtml("origin-invalid", { nativeLoginHref: HREF }),
    ]) {
      expect(html).toContain(LINK);
      expect(html).toContain(HINT);
    }
    expect(passkeyOnlyLoginPageHtml("/")).not.toContain("Pair this device");
    expect(passkeyOnlyUnavailablePageHtml("origin-invalid")).not.toContain("Pair this device");
  });

  it("renders the pairing entry in Chinese and keeps it off the Chinese TOTP card", () => {
    const zhLink = '<a class="back" href="/?login=pairing">配对此设备</a>';
    const zhHint = "在下一页选择“申请配对”获取配对码，然后在已登录的设备上批准。";
    for (const html of [
      loginPageHtml("/", undefined, { nativeLoginHref: HREF, language: "zh" }),
      passwordLoginPageHtml("/", undefined, { nativeLoginHref: HREF, language: "zh" }),
      passkeyOnlyLoginPageHtml("/", undefined, { nativeLoginHref: HREF, language: "zh" }),
      passkeyOnlyUnavailablePageHtml("origin-invalid", { nativeLoginHref: HREF, language: "zh" }),
    ]) {
      expect(html).toContain(zhLink);
      expect(html).toContain(zhHint);
      expect(html).not.toContain("Pair this device");
    }
    const totp = totpChallengePageHtml("/", undefined, {
      nativeLoginHref: HREF,
      who: "alice",
      language: "zh",
    });
    expect(totp).not.toContain("配对此设备");
    expect(totp).not.toContain("Pair this device");
  });
});
