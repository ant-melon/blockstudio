/**
 * 图库 API —— Picsum 免费图库（https://picsum.photos）
 *
 * 只放「取数据 + 转成界面模型」的逻辑，不掺任何 UI 状态。
 * 远端字段用 snake_case（download_url），界面用 camelCase，
 * 转换放在 mapPhoto 里，组件永远只认 GalleryPhoto。
 */
import { get } from './request'

/** 界面用的图片模型 */
export interface GalleryPhoto {
  id: string
  author: string
  width: number   // 原图宽，用于展示「5000×3333」这类信息
  height: number
  thumbUrl: string // 列表缩略图（小，省流量）
  fullUrl: string  // 插入 schema 的地址（中等尺寸，够用又不拖慢页面）
}

/** 远端原始结构（字段名照抄 API，只声明用得到的） */
export interface RawPhoto {
  id: string
  author: string
  width: number
  height: number
  download_url?: string
  url?: string
}

export const PAGE_SIZE = 12

/** 纯函数：翻页参数。抽出来是为了能单测，不用真发请求 */
export function buildListParams(page: number, limit: number = PAGE_SIZE) {
  return { page, limit }
}

/**
 * 纯函数：远端 → 界面模型。
 * 注意这里不用 download_url —— 它是 5000×3333 的原图，直接插进页面会拖慢首屏。
 * 改用 /id/{id}/{w}/{h} 让服务端裁剪出所需尺寸。
 */
export function mapPhoto(raw: RawPhoto, thumbWidth = 320): GalleryPhoto {
  const id = String(raw?.id ?? '')
  const height = Number(raw?.height) || 0
  const width = Number(raw?.width) || 0
  // 缩略图按 4:3 裁切，避免列表里高矮不齐
  const thumbHeight = Math.round(thumbWidth * 0.75)
  return {
    id,
    author: String(raw?.author ?? '未知作者'),
    width,
    height,
    thumbUrl: `https://picsum.photos/id/${id}/${thumbWidth}/${thumbHeight}`,
    fullUrl: `https://picsum.photos/id/${id}/800/600`
  }
}

/**
 * 拉取一页图片。
 * @param page 从 1 开始
 * @param signal 用于取消；组件切换页/关闭时传入
 */
export async function fetchPhotos(page: number, signal?: AbortSignal): Promise<GalleryPhoto[]> {
  const data = await get<RawPhoto[]>('/v2/list', {
    params: buildListParams(page),
    signal // axios 1.x 直接支持 AbortSignal
  })
  // 远端数据不可信：非数组一律当空，缺 id 的条目丢弃
  if (!Array.isArray(data)) return []
  return data
    .filter((item) => item && typeof item.id === 'string' && item.id !== '')
    .map((item) => mapPhoto(item))
}
