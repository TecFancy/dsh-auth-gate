/**
 * 锁定文案（429，D20）：口令段、TOTP 段与 token 段渲染的是同一张卡片上的同一句话。
 *
 * 按「这个网络」而非「你的账号」陈述，因为锁定桶按客户端 IP 计（#82），说「你的账号」会
 * 指控错人；不显示剩余次数，也不承诺自助重置（本产品没有）。文案只由 `retry-after` 整数
 * 生成，绝不读 query、绝不反射请求文本。
 *
 * 住在 `shared/` 而不是某个 feature 切片：三个调用点分属两个切片，features 之间不能互相
 * import（D30 / `slice:check`）。
 */
import { DEFAULT_LANGUAGE, copyFor, formatCopy, type Language } from "../i18n/index.js";

export function lockoutMessage(
  retryAfterSeconds: number,
  language: Language = DEFAULT_LANGUAGE,
): string {
  const copy = copyFor(language);
  const key = retryAfterSeconds === 1 ? "login.lockoutOne" : "login.lockoutOther";
  return formatCopy(copy[key], { seconds: retryAfterSeconds });
}
