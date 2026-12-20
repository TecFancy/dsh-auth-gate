import type { ServerResponse } from "node:http";
/**
 * 给本次响应写出的所有 Set-Cookie 追加 `Secure`（已带的不重复加）。
 *
 * 宿主 Token 提供方的兑换只按监听器协议决定 cookie 的 Secure；在“HTTP 回环监听 + TLS 反代”
 * 部署里本进程看不到 TLS，因此由本插件在明确配置了 `cookieSecure: true` 时补齐属性。只改
 * 属性、不改 cookie 值，也不合并多行 Set-Cookie。
 */
export declare function secureNativeTokenCookies(res: ServerResponse): void;
