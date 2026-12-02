/**
 * passkey 认证面（M6）：ceremony 一次性存储、不透明 ceremony cookie、从既有扁平配置
 * 派生的 WebAuthn 参数（RP ID / origin 白名单 / 策略开关），以及 `dsh-auth passkey`
 * 运维子命令。model 段不直接持有 IO；使用记录器的写盘与日志由 root 侧注入。
 * 端点与启动自检由 root 侧装配使用这里的公共 API。新增导出必须在此登记。
 */
export { CeremonyStore } from "./model/ceremony-store.js";
export { buildCeremonyCookie, CEREMONY_COOKIE, CEREMONY_TTL_SECONDS, clearCeremonyCookie, readCeremonyId, } from "./model/ceremony-cookie.js";
export { handlePasskeyCli } from "./cli/cli.js";
export { resolvePasskeySettings } from "./model/passkey-config.js";
export { registerPasskeyLoginEndpoints } from "./api/passkey-login-endpoints.js";
export { registerPasskeyEndpoints } from "./api/passkey-endpoints.js";
export { buildPasskeyRecord, canAddPasskey, matchCredentialPrefix, normalizePasskeyLabel, parseTransports, PASSKEY_ID_PREFIX_MIN_LENGTH, PASSKEY_LABEL_MAX_LENGTH, PASSKEY_SUPPORTED_ALGORITHMS, PASSKEY_SUMMARY_PREFIX_LENGTH, sortPasskeysByCreatedAt, toPasskeySummary, } from "./model/passkey-management.js";
export { PASSKEY_LOGIN_FAILED_MESSAGE, PASSKEY_LOGIN_LOCKED_MESSAGE, } from "./api/passkey-login-failures.js";
export { PasskeyCounterStore, findPasskeyCredential, readPasskeyAssertion, selectVerificationCounter, } from "./model/passkey-login.js";
export { makePasskeyUsageWriter, PASSKEY_USAGE_WRITE_INTERVAL_MS, PasskeyUsageStore, } from "./model/passkey-usage.js";
export { PasskeyOptionsQuota } from "./model/options-quota.js";
