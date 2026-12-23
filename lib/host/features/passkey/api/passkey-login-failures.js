import { resolvePublicHost, setPasskeyPermissionsPolicy, validateNext, } from "../../../shared/http/index.js";
import { passkeyOnlyLoginPageHtml, passwordLoginPageHtml, } from "../../../shared/login-page/index.js";
import { DEFAULT_LANGUAGE, copyFor } from "../../../shared/i18n/index.js";
/** 401 的唯一常量文案（英文默认；页面按请求语言取字典项）。 */
export const PASSKEY_LOGIN_FAILED_MESSAGE = copyFor(DEFAULT_LANGUAGE)["passkey.loginFailed"];
/** 429 固定文案（英文默认；不插值秒数）：只陈述「这个网络」被限速。 */
export const PASSKEY_LOGIN_LOCKED_MESSAGE = copyFor(DEFAULT_LANGUAGE)["passkey.loginLocked"];
/**
 * 失败卡片上的 passkey 重试入口：条件 UI 只属于登录页首屏（失败卡重试不需要 autofill），
 * 因此恒传 `conditionalUi: false`；没有它的话 401 卡片只剩口令表单，passkey 用户要多点一次。
 */
const RETRY_PASSKEY = { enabled: true, conditionalUi: false };
/** 失败卡：passkey-only 下换成无口令表单的卡片，否则沿用口令卡 + passkey 重试入口。 */
function failurePageHtml(context, message, passkeyOnlyMessage) {
    const language = context.language ?? DEFAULT_LANGUAGE;
    if (context.passwordLoginDisabled === true) {
        return passkeyOnlyLoginPageHtml(context.next, passkeyOnlyMessage, {
            host: context.host,
            nativeLoginHref: context.nativeLoginHref,
            language,
        });
    }
    return passwordLoginPageHtml(context.next, message, {
        host: context.host,
        nativeLoginHref: context.nativeLoginHref,
        passkey: RETRY_PASSKEY,
        language,
    });
}
/** 401：登录卡片（error slot）并清掉已消费的 ceremony cookie（无会话 cookie）。 */
export function sendPasskeyFailure(res, context, clearCeremonyCookie) {
    res.setHeader("cache-control", "no-store");
    setPasskeyPermissionsPolicy(res);
    res.setHeader("set-cookie", clearCeremonyCookie);
    res.writeHead(401, { "content-type": "text/html; charset=utf-8" });
    const copy = copyFor(context.language ?? DEFAULT_LANGUAGE);
    res.end(failurePageHtml(context, copy["passkey.loginFailed"], copy["passkey.onlyError"]));
}
/** 429：同一张卡片 + 固定锁定文案 + `retry-after`（不显示剩余次数）。 */
export function sendPasskeyLocked(res, context, retryAfterSeconds) {
    res.setHeader("cache-control", "no-store");
    setPasskeyPermissionsPolicy(res);
    res.setHeader("retry-after", String(retryAfterSeconds));
    res.writeHead(429, { "content-type": "text/html; charset=utf-8" });
    const message = copyFor(context.language ?? DEFAULT_LANGUAGE)["passkey.loginLocked"];
    res.end(failurePageHtml(context, message, message));
}
/** options 端点的 429（fetch 路径）：JSON 错误体 + `retry-after` 头，不下发 ceremony cookie。 */
export function sendOptionsLocked(res, retryAfterSeconds) {
    const body = { error: "locked", retryAfter: retryAfterSeconds };
    res.setHeader("cache-control", "no-store");
    setPasskeyPermissionsPolicy(res);
    res.setHeader("retry-after", String(retryAfterSeconds));
    res.writeHead(429, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
}
/** 503：会话存储未就绪（与口令登录同形：text/plain，不计失败、不消费 ceremony）。 */
export function sendPasskeyUnavailable(res) {
    res.setHeader("cache-control", "no-store");
    setPasskeyPermissionsPolicy(res);
    res.writeHead(503, { "content-type": "text/plain" });
    res.end("session store unavailable");
}
/**
 * 用户文件不可用 → 503（与口令登录同形）。**必须在 consume ceremony 之前调用**：瞬时读盘
 * 失败不该烧掉用户的在途仪式，原样重试应当还能成功。
 */
export async function loadUsersOr503(deps, res) {
    try {
        return await deps.loadUsers();
    }
    catch (error) {
        res.setHeader("cache-control", "no-store");
        setPasskeyPermissionsPolicy(res);
        res.writeHead(503, { "content-type": "text/plain" });
        res.end("user store unavailable");
        deps.logger.error(`user store unavailable: ${error instanceof Error ? error.message : String(error)}`);
        return undefined;
    }
}
/** 失败页上下文：反钓鱼 host 来自配置（回退请求头 Host）+ 消毒后的 next。 */
export function failureContext(publicHost, req, params, passwordLoginDisabled, language, nativeLoginHref) {
    return {
        host: resolvePublicHost(publicHost, req.headers.host),
        next: validateNext(params.get("next") ?? "/"),
        passwordLoginDisabled: passwordLoginDisabled === true,
        language,
        nativeLoginHref,
    };
}
/** ceremony 的 32 字节 challenge → 库要的 base64url（与 options 响应里的值逐字一致）。 */
export function challengeOf(ceremony) {
    return Buffer.from(ceremony.challenge).toString("base64url");
}
