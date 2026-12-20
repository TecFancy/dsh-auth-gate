/** DSH 原生登录入口的精确形状（不 import 宿主包；只按本插件需要开放的公开 URL 判断）。 */
import type { GateRouteContext, GuardRequest } from "./gate.js";
/** auth-gate 登录页上的设备配对入口：DSH 把它当普通登录文档处理，标记只控制门的放行。 */
export declare const NATIVE_PAIRING_LOGIN_URL = "/?login=pairing";
/**
 * 本条命名路由上的请求是否属于需要原样交给 DSH 的匿名登录入口。
 *
 * 只接受原始注册声明为 `exact`、路径一致且字面量 `auth: "anonymous"` 的路由；fallback、
 * prefix 与动态 auth 规则一律不开放。参数形状故意严格：混合/重复的 `login`/`token` 不匹配，
 * 由基础门按未登录处理。
 */
export declare function isNativeLoginEntry(req: GuardRequest, pathname: string, route: GateRouteContext | undefined): boolean;
/** 在请求事件通道里需要前置检查的 DSH 原生登录请求形状。 */
export interface NativeExchangeTrigger {
    readonly kind: "qr" | "token" | "pairing";
    /** 是否为本插件允许放行的精确形状；false 时监听器必须拒绝而不是交给后续监听器。 */
    readonly valid: boolean;
}
/**
 * 识别会触发 DSH 原生 Token/QR 兑换或配对操作/脚本的请求（路由分发之前）。
 *
 * Token 监听器在根路径看到任何 `token` 查询就会接走请求，因此这里也按「有 token」识别并检验
 * 精确形状；QR 监听器只处理 `POST /` 且恰好一个 `login=qr` 的请求；三个配对操作与
 * `/pairing/client.js` 也在这里识别，让它们和 Token/QR 共享同一组就绪与来源检查。其余请求返回 undefined。
 */
export declare function nativeExchangeTrigger(req: GuardRequest): NativeExchangeTrigger | undefined;
