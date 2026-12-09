import { describe, expect, it } from 'vitest'
import { buildListParams, mapPhoto, PAGE_SIZE } from './gallery'
import { ApiError, friendlyMessage } from './request'

describe('gallery 纯函数', () => {
  it('翻页参数按约定构造', () => {
    expect(buildListParams(3)).toEqual({ page: 3, limit: PAGE_SIZE })
    expect(buildListParams(1, 5)).toEqual({ page: 1, limit: 5 })
  })

  it('映射远端字段，并按 4:3 生成缩略图地址', () => {
    const raw = {
      id: '42',
      author: 'Zhang San',
      width: 5000,
      height: 3333,
      download_url: 'https://picsum.photos/id/42/5000/3333',
      url: 'https://unsplash.com/photos/abc'
    }
    const photo = mapPhoto(raw, 320)
    expect(photo.id).toBe('42')
    expect(photo.author).toBe('Zhang San')
    // 缩略图不用原图地址，避免首屏拖慢
    expect(photo.thumbUrl).toBe('https://picsum.photos/id/42/320/240')
    expect(photo.fullUrl).toBe('https://picsum.photos/id/42/800/600')
  })

  it('缺字段时给出兜底，不抛错', () => {
    const photo = mapPhoto({ id: '7' } as never)
    expect(photo.author).toBe('未知作者')
    expect(photo.width).toBe(0)
  })
})

describe('错误归一化文案', () => {
  it('取消不产生提示', () => {
    expect(friendlyMessage(new ApiError('canceled', '请求已取消'))).toBe('')
  })

  it('超时/断网/HTTP 各有对应文案', () => {
    expect(friendlyMessage(new ApiError('timeout', ''))).toContain('超时')
    expect(friendlyMessage(new ApiError('network', ''))).toContain('网络')
    expect(friendlyMessage(new ApiError('http', '', 500))).toContain('500')
  })

  it('非 ApiError 兜底', () => {
    expect(friendlyMessage(new Error('boom'))).toBe('发生未知错误')
  })
})
