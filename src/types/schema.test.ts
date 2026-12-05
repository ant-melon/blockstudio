import { describe, it, expect } from 'vitest'
import { migrateSchema, SCHEMA_VERSION } from './schema'

describe('migrateSchema', () => {
  it('v0 数据补齐 meta 并升到最新版本', () => {
    const r = migrateSchema({ version: 0, blocks: [] })
    expect(r.version).toBe(SCHEMA_VERSION)
    expect(r.meta.title).toBe('未命名页面')
  })

  it('v1 图片块补上 loading 字段', () => {
    const r = migrateSchema({
      version: 1, meta: { title: 'test' },
      blocks: [{ id: 'i1', type: 'image', props: { src: 'https://a.com/x.png', alt: 'x', width: 300 } }]
    })
    expect(r.blocks[0].props).toHaveProperty('loading', 'lazy')
  })

  it('过滤未知块类型和重复 id', () => {
    const r = migrateSchema({
      version: SCHEMA_VERSION, meta: { title: 't' },
      blocks: [
        { id: 'a', type: 'heading', props: { text: 'ok' } },
        { id: 'b', type: 'hack', props: {} },
        { id: 'a', type: 'text', props: { content: 'dup' } }
      ]
    })
    expect(r.blocks).toHaveLength(1)
    expect(r.blocks[0].id).toBe('a')
  })

  it('拦掉 javascript: 伪协议', () => {
    const r = migrateSchema({
      version: SCHEMA_VERSION, meta: { title: 't' },
      blocks: [{ id: 'i', type: 'image', props: { src: 'javascript:alert(1)', alt: '', width: 100 } }]
    })
    const block = r.blocks[0]
    expect(block.type).toBe('image') // 先断言运行时类型
    if (block.type !== 'image') throw new Error('期望是图片块')
    expect(block.props.src).toBe('')
  })

  it('坏数据降级为空页面而不是抛错', () => {
    expect(migrateSchema(null).blocks).toEqual([])
    expect(migrateSchema('oops').blocks).toEqual([])
    expect(migrateSchema({ version: 2, blocks: 'not-array' }).blocks).toEqual([])
  })

  it('已是最新版本的数据保持等价', () => {
    const data = { version: SCHEMA_VERSION, meta: { title: '保持' }, blocks: [] }
    expect(migrateSchema(data)).toEqual(data)
  })
})
