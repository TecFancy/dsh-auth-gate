/** auth-gate 登录页上的设备配对入口：DSH 把它当普通登录文档处理，标记只控制门的放行。 */
export const NATIVE_PAIRING_LOGIN_URL = "/?login=pairing";
const PAIRING_OPERATIONS = new Set([
    "/pairing/request",
    "/pairing/status",
    "/pairing/cancel",
]);
const PAIRING_CLIENT_PATH = "/pairing/client.js";
function requestUrl(req) {
    try {
        return new URL(req.url ?? "/", "http://x");
    }
    catch {
        return undefined;
    }
}
function methodOf(req) {
    return (req.method ?? "").toUpperCase();
}
function matchRootLogin(req, url) {
    const method = methodOf(req);
    if (method !== "GET" && method !== "HEAD")
        return false;
    const logins = url.searchParams.getAll("login");
    const tokens = url.searchParams.getAll("token");
    if (logins.length === 1 && tokens.length === 0)
        return logins[0] === "qr" || logins[0] === "pairing";
    return method === "GET" && logins.length === 0 && tokens.length === 1 && tokens[0] !== "";
}
function matchNativePath(req, pathname, url) {
    if (pathname === "/")
        return matchRootLogin(req, url);
    const method = methodOf(req);
    if (PAIRING_OPERATIONS.has(pathname))
        return method === "POST";
    return pathname === PAIRING_CLIENT_PATH && (method === "GET" || method === "HEAD");
}
/**
 * 本条命名路由上的请求是否属于需要原样交给 DSH 的匿名登录入口。
 *
 * 只接受原始注册声明为 `exact`、路径一致且字面量 `auth: "anonymous"` 的路由；fallback、
 * prefix 与动态 auth 规则一律不开放。参数形状故意严格：混合/重复的 `login`/`token` 不匹配，
 * 由基础门按未登录处理。
 */
export function isNativeLoginEntry(req, pathname, route) {
    if (route === undefined)
        return false;
    if (route.kind !== "exact" || !route.anonymous || route.path !== pathname)
        return false;
    const url = requestUrl(req);
    if (url === undefined)
        return false;
    if (url.pathname !== pathname)
        return false;
    return matchNativePath(req, pathname, url);
}
function matchTokenExchange(req, url) {
    const tokens = url.searchParams.getAll("token");
    const logins = url.searchParams.getAll("login");
    const valid = methodOf(req) === "GET" && tokens.length === 1 && tokens[0] !== "" && logins.length === 0;
    return { kind: "token", valid };
}
function matchQrExchange(req, url) {
    if (methodOf(req) !== "POST")
        return undefined;
    const logins = url.searchParams.getAll("login");
    return logins.length === 1 && logins[0] === "qr" ? { kind: "qr", valid: true } : undefined;
}
function matchPairingTrigger(req, url) {
    const method = methodOf(req);
    if (url.pathname === PAIRING_CLIENT_PATH) {
        return method === "GET" || method === "HEAD" ? { kind: "pairing", valid: true } : undefined;
    }
    return PAIRING_OPERATIONS.has(url.pathname) && method === "POST"
        ? { kind: "pairing", valid: true }
        : undefined;
}
/**
 * 识别会触发 DSH 原生 Token/QR 兑换或配对操作/脚本的请求（路由分发之前）。
 *
 * Token 监听器在根路径看到任何 `token` 查询就会接走请求，因此这里也按「有 token」识别并检验
 * 精确形状；QR 监听器只处理 `POST /` 且恰好一个 `login=qr` 的请求；三个配对操作与
 * `/pairing/client.js` 也在这里识别，让它们和 Token/QR 共享同一组就绪与来源检查。其余请求返回 undefined。
 */
export function nativeExchangeTrigger(req) {
    const url = requestUrl(req);
    if (url === undefined)
        return undefined;
    if (url.pathname === "/") {
        if (url.searchParams.has("token"))
            return matchTokenExchange(req, url);
        return matchQrExchange(req, url);
    }
    return matchPairingTrigger(req, url);
}
