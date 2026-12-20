/**
 * 给本次响应写出的所有 Set-Cookie 追加 `Secure`（已带的不重复加）。
 *
 * 宿主 Token 提供方的兑换只按监听器协议决定 cookie 的 Secure；在“HTTP 回环监听 + TLS 反代”
 * 部署里本进程看不到 TLS，因此由本插件在明确配置了 `cookieSecure: true` 时补齐属性。只改
 * 属性、不改 cookie 值，也不合并多行 Set-Cookie。
 */
export function secureNativeTokenCookies(res) {
    const target = res;
    const original = target.writeHead;
    target.writeHead = function patchedWriteHead(...args) {
        // Node 会把 setHeader 预置的响应头与 writeHead 的 headers 参数合并，因此两处都要修补。
        const current = res.getHeader("set-cookie");
        if (current !== undefined) {
            const patched = secureHeaderValue(current);
            if (patched !== undefined)
                res.setHeader("set-cookie", patched);
        }
        const last = args[args.length - 1];
        if (typeof last === "object" && last !== null) {
            args[args.length - 1] = patchHeaders(last);
        }
        return original.apply(this, args);
    };
}
function patchHeaders(headers) {
    if (Array.isArray(headers))
        return patchRawHeaders(headers);
    if (typeof headers !== "object" || headers === null)
        return headers;
    const next = { ...headers };
    for (const key of Object.keys(next)) {
        if (key.toLowerCase() !== "set-cookie")
            continue;
        next[key] = secureHeaderValue(next[key]);
    }
    return next;
}
function patchRawHeaders(headers) {
    const next = [...headers];
    for (let index = 0; index + 1 < next.length; index += 2) {
        const key = next[index];
        if (typeof key !== "string" || key.toLowerCase() !== "set-cookie")
            continue;
        next[index + 1] = secureHeaderValue(next[index + 1]);
    }
    return next;
}
function secureHeaderValue(value) {
    if (typeof value === "string")
        return secureCookie(value);
    if (Array.isArray(value)) {
        const items = value;
        return items.map((item) => (typeof item === "string" ? secureCookie(item) : item));
    }
    return value;
}
/** 只处理 cookie 属性段：已经带有 Secure 属性的值原样返回。 */
function secureCookie(value) {
    return /(?:^|;)\s*secure(?=\s*(?:;|$))/i.test(value) ? value : `${value}; Secure`;
}
