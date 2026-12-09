/**
 * axios 实例封装 —— 全项目唯一的网络出口。
 *
 * 为什么要封装而不是到处 axios.get()：
 * 1. baseURL / timeout / headers 只写一次
 * 2. 响应拦截统一剥掉 AxiosResponse 外壳，调用方直接拿 data
 * 3. 错误统一归一化成 ApiError，UI 层只认 kind + 中文文案，不碰 AxiosError 的各种字段
 * 4. 取消请求（用户关弹窗、翻页太快）能正确区分「取消」和「真失败」，不弹错误提示
 */
import axios from 'axios'
import type { AxiosError, AxiosInstance, AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios'

/** 错误分类：UI 据此决定显示什么、要不要重试 */
export type ApiErrorKind = 'network' | 'timeout' | 'canceled' | 'http' | 'unknown'

export class ApiError extends Error {
  readonly kind: ApiErrorKind
  readonly status?: number

  constructor(kind: ApiErrorKind, message: string, status?: number) {
    super(message)
    this.name = 'ApiError'
    this.kind = kind
    this.status = status
  }
}

/**
 * 把 axios 抛出的各种错误收敛成 ApiError。
 * 关键点：取消必须单独识别，否则用户翻页/关窗时会被一堆「请求失败」打扰。
 */
function normalizeError(error: AxiosError): ApiError {
  // 主动取消（AbortController.abort()）
  if (axios.isCancel(error) || error.code === 'ERR_CANCELED') {
    return new ApiError('canceled', '请求已取消')
  }
  // 超时（axios 1.x 用 ECONNABORTED 表示 timeout，fetch adapter 可能报 ETIMEDOUT）
  if (error.code === 'ECONNABORTED' || error.code === 'ETIMEDOUT') {
    return new ApiError('timeout', '请求超时')
  }
  // 服务端有响应但状态码非 2xx
  if (error.response) {
    return new ApiError('http', `HTTP ${error.response.status}`, error.response.status)
  }
  // 压根没连上（断网、DNS、CORS 被拦）
  return new ApiError('network', '网络异常')
}

/** 给用户看的中文文案；取消返回空串，让调用方静默处理 */
export function friendlyMessage(error: unknown): string {
  if (!(error instanceof ApiError)) return '发生未知错误'
  switch (error.kind) {
    case 'canceled':
      return ''
    case 'timeout':
      return '请求超时，请检查网络后重试'
    case 'network':
      return '网络连接失败，请检查网络'
    case 'http':
      return `图库服务返回错误（${error.status}）`
    default:
      return '请求失败，请稍后重试'
  }
}

export const request: AxiosInstance = axios.create({
  // 直连 Picsum。若所在网络访问受限，改成 '/picsum' 并用 vite.config.ts 里的 proxy 转发
  baseURL: 'https://picsum.photos',
  timeout: 8000,
  headers: { Accept: 'application/json' }
})

// ===== 请求拦截器：统一加 header / 打日志 / 注入 token 的位置 =====
request.interceptors.request.use((config: InternalAxiosRequestConfig) => {
  // 本项目无需鉴权；真实项目里 token 就加在这里，避免每个调用点手写
  return config
})

// ===== 响应拦截器：剥壳 + 错误归一化 =====
request.interceptors.response.use(
  (response) => response.data, // 调用方拿到的直接是业务数据
  (error: AxiosError) => {
    // 这里必须 throw，否则会走 then 分支
    throw normalizeError(error)
  }
)

/**
 * 类型安全的 GET 包装。
 *
 * 为什么需要它：拦截器已经返回 response.data，但 axios 的默认类型仍以为返回 AxiosResponse。
 * 注意 axios 1.22 起 get 的返回类型改成了条件类型 AxiosResponseResult<T, R, D, P>，
 * 当 R 是未约束泛型时 TS 无法确认它是否满足 AxiosResponseDefault，直接写 get<T, T> 会报
 * "Type 'Promise<AxiosResponseResult<...>>' is not assignable to type 'Promise<T>'"。
 * 这里用 unknown 承接再断言成 T —— 断言的责任由「响应拦截器确实 return 了 data」这一事实承担。
 */
export async function get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
  const data = await request.get<unknown, unknown>(url, config)
  return data as T
}
