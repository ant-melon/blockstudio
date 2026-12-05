import { describe, it, expect } from 'vitest'
import { safeUrl, safeText } from './sanitize'

describe('safeUrl', () => {
  it('放行 http / https', () => {
    expect(safeUrl('https://example.com/a.png')).toBe('https://example.com/a.png')
  })
  it('拒绝危险协议', () => {
    expect(safeUrl('javascript:alert(1)')).toBe('')
    expect(safeUrl('vbscript:msgbox(1)')).toBe('')
    expect(safeUrl('file:///etc/passwd')).toBe('')
  })
  it('data: 只放行 base64 位图，拒绝 svg 和 html', () => {
    expect(safeUrl('data:image/png;base64,iVBORw0KGgo=')).toContain('data:image/png')
    expect(safeUrl('data:image/svg+xml,<svg onload=alert(1)>')).toBe('')
    expect(safeUrl('data:text/html,<script>alert(1)</script>')).toBe('')
  })
  it('相对路径基于 base 解析', () => {
    expect(safeUrl('/assets/a.png', 'https://example.com/'))
      .toBe('https://example.com/assets/a.png')
  })
  it('非字符串返回空串', () => {
    expect(safeUrl(null)).toBe('')
    expect(safeUrl(123)).toBe('')
  })
})

describe('safeText', () => {
  it('去掉控制字符并截断长度', () => {
    expect(safeText('ab\u0000cd')).toBe('abcd')
    expect(safeText('12345', 3)).toBe('123')
  })
})
