/**
 * Server-rendered page copy, English (the default). Every visible string on the plugin's
 * own SSR pages lives here; the Chinese dictionary in `copy-zh.ts` must carry the exact
 * same key set (enforced by its type). Placeholders are `{name}` and are filled by
 * `formatCopy`; never put request text into a template.
 */
export const EN_COPY = {
  "common.languageLabel": "Language",
  "login.title": "Sign in - dsh-auth-gate",
  "login.kicker": "Sign in",
  "login.tokenHint": "Paste the access token issued by this instance's owner.",
  "login.tokenLabel": "Access token",
  "login.tokenPlaceholder": "Paste your token",
  "login.passwordHint": "Use the credentials issued by this instance's owner.",
  "login.usernameLabel": "Username",
  "login.usernamePlaceholder": "Enter your username",
  "login.passwordLabel": "Password",
  "login.passwordPlaceholder": "Enter your password",
  "login.continue": "Continue",
  "login.verify": "Verify",
  "login.showPassword": "Show password",
  "login.whoPrefix": "Signing in as ",
  "login.resetLink": "Use a different account",
  "login.errorPrefix": "Error: ",
  "login.meta": "Secured by dsh-auth-gate",
  "login.nativePairLink": "Pair this device",
  "login.nativePairHint":
    'On the next page, select "Request to pair" to get a pairing code; approve it on a signed-in device.',
  "login.signingIn": "Signing in...",
  "login.totpTitle": "Two-factor - dsh-auth-gate",
  "login.totpKicker": "Two-factor",
  "login.totpHint": "Enter the 6-digit code from your authenticator app.",
  "login.codeLabel": "Verification code",
  "login.codePlaceholder": "000000",
  "login.invalidCredentials": "Invalid username or password.",
  "login.invalidTotp": "Invalid or expired code.",
  "login.passwordLoginDisabled": "This instance requires a passkey. Password sign-in is disabled.",
  "login.passwordChangedNotice": "Your password was changed. Sign in with your new password.",
  "login.invalidToken": "Invalid access token.",
  "login.lockoutOne":
    "Too many sign-in attempts from this network. Try again in {seconds} second. There is no password reset, so ask the instance owner if you are stuck.",
  "login.lockoutOther":
    "Too many sign-in attempts from this network. Try again in {seconds} seconds. There is no password reset, so ask the instance owner if you are stuck.",
  "passkey.button": "Sign in with a passkey",
  "passkey.error": "Passkey sign-in failed. Use your password or try again.",
  "passkey.loginFailed": "Passkey sign-in failed. Try again or use your password.",
  "passkey.loginLocked": "Too many sign-in attempts from this network. Try again later.",
  "passkey.onlyHint":
    "This instance requires a passkey. Use your device's biometrics or security key to sign in.",
  "passkey.onlyNoscript":
    "Passkey sign-in needs JavaScript. Enable it in this browser, or ask the instance owner to restore password sign-in.",
  "passkey.onlyError": "Passkey sign-in failed. Try again.",
  "passkey.onlyUnsupported":
    "This browser does not support passkeys. Try a current version of Chrome, Safari, Edge or Firefox.",
  "passkey.unavailableHint":
    "This instance requires a passkey, but passkey sign-in is not available right now.",
  "passkey.unavailableError":
    'Passkey configuration is unusable ({reason}). Password sign-in stays disabled. Ask the instance owner to fix the WebAuthn configuration or set passkey back to "optional".',
  "setup.title": "First run - dsh-auth-gate",
  "setup.kicker": "First run",
  "setup.host": "Set up this instance",
  "setup.rowMode": "Mode",
  "setup.modeToken": "token (one shared access token)",
  "setup.modePassword": "password (per-user accounts)",
  "setup.rowCredentialRef": "Credential reference",
  "setup.rowUsersFile": "Users file",
  "setup.rowCookieSecure": "Cookie Secure flag",
  "setup.cookieSecureOn": "on (HTTPS only)",
  "setup.cookieSecureOff": "off (plain HTTP)",
  "setup.rowSessionLifetime": "Session lifetime",
  "setup.sessionLifetime": "{seconds} seconds",
  "setup.settingsNote": "These are startup settings. To change them, edit {file} and restart dsh.",
  "setup.tokenHint":
    "Create one access token for this instance. It is shown once, right after it is saved.",
  "setup.generateToken": "Generate access token",
  "setup.passwordHint":
    "Create the first administrator account. Passwords need at least 14 characters with upper case, lower case, a digit and a symbol.",
  "setup.usernameLabel": "Username",
  "setup.usernamePlaceholder": "Administrator name",
  "setup.passwordLabel": "Password",
  "setup.passwordPlaceholder": "At least 14 characters",
  "setup.confirmLabel": "Confirm password",
  "setup.confirmPlaceholder": "Repeat the password",
  "setup.createAdministrator": "Create administrator",
  "setup.mismatch": "The two passwords do not match.",
  "setup.invalid":
    "Check the username and password rules and retry. Passwords need at least 14 characters with upper case, lower case, a digit and a symbol.",
  "setup.conflict": "That username already exists.",
  "setup.resultTitle": "Access token - dsh-auth-gate",
  "setup.resultKicker": "Access token",
  "setup.resultHost": "Saved",
  "setup.resultHint":
    "Copy this token now. It is shown once and cannot be recovered; if you lose it, overwrite or delete that entry in $DSH_HOME/.credentials.yaml (stored credentials take precedence over the environment) and restart dsh.",
  "setup.resultUnreadable":
    "This process could not read the token back. Restart dsh so it becomes the only credential, and keep the token safe until then.",
  "setup.resultContinue": "Continue to dsh",
  "setup.configuredTitle": "Already configured - dsh-auth-gate",
  "setup.configuredKicker": "Already configured",
  "setup.configuredHost": "Nothing to do",
  "setup.configuredHint":
    "This instance already has credentials, so the first-run wizard is closed.",
  "setup.goHome": "Go to dsh",
  "setup.signIn": "Sign in",
  "password.title": "Change password",
  "password.kicker": "Authentication gate",
  "password.heading": "Change password",
  "password.hint":
    "Set a new password to continue. This device is signed in with a temporary session.",
  "password.currentLabel": "Current password",
  "password.newLabel": "New password",
  "password.confirmLabel": "Confirm new password",
  "password.codeLabel": "Verification code",
  "password.codePlaceholder": "Only if two-factor is enabled",
  "password.policy":
    "At least 14 characters, including an uppercase letter, a lowercase letter, a digit and a special character.",
  "password.submit": "Change password",
} as const;

export type CopyKey = keyof typeof EN_COPY;
