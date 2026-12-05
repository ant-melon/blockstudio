/**
 * UGC 安全工具（第 5 步）
 *
 * 威胁模型：schema 的 src/alt/text 都来自用户输入，或来自被篡改的 localStorage。
 * 两条防线：
 * 1. URL 白名单 —— 只放行 http/https 和 base64 图片，挡掉 javascript: 等伪协议
 * 2. 文本长度与控制字符清洗 —— 防止超长内容和不可见字符注入
 *
 * 注意：文本内容的 HTML 转义不需要在这里做。
 * Vue 的 {{ }} 插值内部走 textContent，天然免疫 XSS；
 * 真正的红线是「永远不要对用户内容用 v-html」。
 */

const FALLBACK_BASE = 'http://localhost/'
const ALLOWED_PROTOCOLS = new Set(['http:', 'https:', 'data:'])
// SVG 可以内嵌脚本，所以 data: 只放行位图格式
const SAFE_DATA_IMAGE = /^data:image\/(png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i
const MAX_TEXT_LENGTH = 2000

/**
 * 校验 URL，不安全时返回空串（让调用方显示占位/错误态）
 * @param raw 任意来源的值，非字符串直接拒绝
 * @param base 解析相对路径的基准；不传时浏览器用 location.href，测试环境用 fallback
 */
export function safeUrl(raw: unknown, base?: string): string {
  if (typeof raw !== 'string') return ''
  const value = raw.trim()
  if (!value) return ''

  try {
    const baseUrl = base ?? (typeof location !== 'undefined' ? location.href : FALLBACK_BASE)
    const url = new URL(value, baseUrl)
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return ''
    if (url.protocol === 'data:' && !SAFE_DATA_IMAGE.test(value)) return ''
    return url.href
  } catch {
    // new URL 对畸形输入会抛错，一律拒绝
    return ''
  }
}

/** 清洗纯文本：去掉控制字符 + 限制长度 */
export function safeText(raw: unknown, max = MAX_TEXT_LENGTH): string {
  if (typeof raw !== 'string') return ''
  // 保留 \n(0A) \t(09) \r(0D)，去掉其余 C0 控制符和 DEL
  const cleaned = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  return cleaned.slice(0, max)
}
