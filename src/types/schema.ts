/**
 * 内容数据模型 / 模式设计（Content Schema）
 *
 * 设计要点：
 * 1. 版本号 version —— 为「向后兼容性」预留，旧数据可通过迁移函数升级
 * 2. 联合类型 Block —— 所有块类型共享 id/type，但 props 各不相同（判别联合）
 * 3. props 是「纯数据」——不含组件、函数、DOM，天然可序列化为 JSON
 */
import { safeText, safeUrl } from '../utils/sanitize'

// 字面量联合类型
export type BlockType = 'heading' | 'text' | 'button' | 'divider' | 'image'

// props纯JSON结构，props里只有字符串、数字、布尔值 -- 没有函数、没有组件引用、没有DOM节点
// 这样整份schema可以JSON.stringify存到local Storage或发给后端，这是【可序列化 = 可存储可传输的】前提
export interface HeadingBlock {
  id: string
  type: 'heading' // 判别字段，字面量常量
  props: { text: string; level: 1 | 2 | 3; color: string }// 可区分联合
}

export interface TextBlock {
  id: string
  type: 'text'
  props: { content: string; fontSize: number }
}

export interface ButtonBlock {
  id: string
  type: 'button'
  props: { label: string; variant: 'primary' | 'outline' }
}

export interface DividerBlock {
  id: string
  type: 'divider'
  props: { style: 'solid' | 'dashed' }
}

export interface ImageBlock {
  id: string
  type: 'image'
  props: { src: string; alt: string; width: number; loading: 'lazy' | 'eager' } // 加loading
}

// 判别联合类型：type 字段决定具体是哪种块，TS 会自动收窄类型（比如HeadingBlock，可以直接访问block.props.level）
export type Block = HeadingBlock | TextBlock | ButtonBlock | DividerBlock | ImageBlock

export interface PageSchema {
  version: number // 版本号，向后兼容的锚点
  meta: { title: string } // 页面元信息
  blocks: Block[] // 块的有序列表
}

export const SCHEMA_VERSION = 2 // 版本号，向后兼容的锚点:1 -> 2

// 组件库元数据：左侧面板据此渲染可拖拽的块
export interface BlockMeta {
  type: BlockType
  label: string // 界面显示名
  icon: string // 图标字符
  defaultProps: Record<string, unknown> // 新建块时的默认属性
}

// 这是【数据驱动UI】的典型手法：左侧组件库不写死5个按钮，而是v-for遍历这个数组，要加第6种块，改数据即可，模板不用动
// 可扩展性
export const BLOCK_LIBRARY: BlockMeta[] = [
  { type: 'heading', label: '标题', icon: 'H', defaultProps: { text: '新标题', level: 2, color: '#f1f5f9' } },
  { type: 'text', label: '文本', icon: 'T', defaultProps: { content: '一段描述文字', fontSize: 15 } },
  { type: 'button', label: '按钮', icon: '▭', defaultProps: { label: '点击我', variant: 'primary' } },
  { type: 'divider', label: '分割线', icon: '—', defaultProps: { style: 'solid' } },
  { type: 'image', label: '图片', icon: '□', defaultProps: { src: 'https://picsum.photos/400/200', alt: '示例图片', width: 320, loading: 'lazy'} }
]

// 工厂函数
let idCounter = 0
export function createBlock(type: BlockType): Block {
  const meta = BLOCK_LIBRARY.find((m) => m.type === type)! // ！是非空断言
  const id = `block-${Date.now()}-${idCounter++}` // 时间戳 + 自增保证唯一
  // JSON 序列化再反序列化，把 defaultProps 的引用「复制」一份，避免多个块共享同一对象
  // 深拷贝，避免共享引用。
  const props = JSON.parse(JSON.stringify(meta.defaultProps))
  // 类型断言：因为meta.defaultProps是宽泛的Record<string, unknown>，需要断言成对象，这里手动告诉TS【我保证没问题】
  return { id, type, props } as Block
}

/**
 * 向后兼容：schema 版本迁移函数
 * 旧版本数据进来时，逐级升级到当前版本
 * 第 5 步会扩展这里，加入更完整的校验和字段迁移
 * raw是用户导入的json字符串解析出来的对象、或者localStorage读取出来的数据
 */
/* export function migrateSchema(raw: unknown): PageSchema {
  // 临时类型断言方便读取字段
  const data = raw as Partial<PageSchema>
  // Partial代表所有字段都是可选的
  const version = data.version ?? 0 // 存在且不是null/undefined就用它，否则用0
  if (version === 0) {
    // v0 → v1：早期版本没有 meta 字段，补上
    return {
      version: 1,
      meta: { title: '未命名页面' },
      blocks: Array.isArray(data.blocks) ? data.blocks : []
    }
  }
  return data as PageSchema
} */


  /**
 * 向后兼容 + 结构校验（第 5 步重写）
 *
 * 迁移链设计：v0 → v1 → v2 逐级升级，每一级只做一件小事。
 * 为什么不用一堆 if 判断版本号？
 * - 逐级迁移可组合、可单测，未来加 v3 只需补一个函数 + 注册一行
 * - 任意旧版本进来都能一路走到最新，不会出现「跳级漏改字段」
 *
 * 校验设计：迁移完成后统一 sanitize，把所有外部数据规整成合法 PageSchema。
 * 这是 UGC 安全的第二道防线 —— 即使有人手改 localStorage 塞进恶意块，也不会渲染崩溃。
 */

type RawRecord = Record<string, unknown>

// 类型守卫：判断是不是普通对象，排除null、数组。发回true之后TS收窄类型，把它当成RawRecord
function isRecord(v: unknown): v is RawRecord {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

/** v0 → v1：早期版本没有 meta 字段 */
function migrateV0ToV1(data: RawRecord): RawRecord {
  return {
    ...data,
    version: 1,
    meta: isRecord(data.meta) ? data.meta : { title: '未命名页面' }
  }
}

/** v1 → v2：给图片块补 loading 字段（配合性能优化的懒加载） */
function migrateV1ToV2(data: RawRecord): RawRecord {
  const blocks = Array.isArray(data.blocks) ? data.blocks : []
  return {
    ...data,
    version: 2,
    blocks: blocks.map((b) => {
      if (!isRecord(b) || b.type !== 'image' || !isRecord(b.props)) return b
      return { ...b, props: { loading: 'lazy', ...b.props } }
    })
  }
}

// 注册表：key 是「来源版本」，value 是升到下一级的函数，接收RawRecord，返回RawRecord
const MIGRATIONS: Record<number, (d: RawRecord) => RawRecord> = {
  0: migrateV0ToV1, // 这里只写函数名，代表把函数本身作为值存进去，不是调用
  1: migrateV1ToV2
}

/** 数字字段钳制到合法区间 */
function clampNumber(raw: unknown, min: number, max: number, fallback: number): number {
  const n = Number(raw)
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback
}

/**
 * 按块类型修正 props：类型不对就回退到默认值。
 * 判别联合在这里派上用场 —— switch 后 TS 知道具体类型，但我们面对的是 unknown 数据，
 * 所以逐字段校验后再组装。
 */
function sanitizeProps(type: BlockType, props: RawRecord): RawRecord {
  const defaults = BLOCK_LIBRARY.find((m) => m.type === type)?.defaultProps ?? {}
  const out: RawRecord = { ...defaults, ...props }

  switch (type) {
    case 'heading':
      out.text = safeText(out.text)
      out.level = [1, 2, 3].includes(out.level as number) ? out.level : 2
      out.color = /^#[0-9a-f]{6}$/i.test(String(out.color)) ? out.color : '#f1f5f9'
      break
    case 'text':
      out.content = safeText(out.content)
      out.fontSize = clampNumber(out.fontSize, 12, 72, 15)
      break
    case 'button':
      out.label = safeText(out.label, 100)
      out.variant = out.variant === 'outline' ? 'outline' : 'primary'
      break
    case 'divider':
      out.style = out.style === 'dashed' ? 'dashed' : 'solid'
      break
    case 'image':
      out.src = safeUrl(out.src)   // ← 危险 URL 在这里被拦成空串
      out.alt = safeText(out.alt, 200)
      out.width = clampNumber(out.width, 40, 1200, 320)
      out.loading = out.loading === 'eager' ? 'eager' : 'lazy'
      break
  }
  return out
}

/** 结构校验：任何外部数据 → 合法 PageSchema */
function sanitizeSchema(data: RawRecord): PageSchema {
  const meta = isRecord(data.meta) ? data.meta : {}
  const rawBlocks = Array.isArray(data.blocks) ? data.blocks : []
  const seenIds = new Set<string>()
  const blocks: Block[] = []

  // 限制 200 块：防止超大 JSON 把主线程卡死
  for (const item of rawBlocks.slice(0, 200)) {
    if (!isRecord(item)) continue
    const type = item.type
    if (typeof type !== 'string' || !BLOCK_LIBRARY.some((m) => m.type === type)) continue

    const id = typeof item.id === 'string' && item.id ? item.id : `restored-${blocks.length}-${Date.now()}`
    if (seenIds.has(id)) continue   // id 去重，避免 :key 冲突
    seenIds.add(id)

    const props = isRecord(item.props) ? item.props : {}
    blocks.push({ id, type, props: sanitizeProps(type as BlockType, props) } as Block)
  }

  return {
    version: SCHEMA_VERSION,
    meta: { title: safeText(meta.title, 100) || '未命名页面' },
    blocks
  }
}

/** 入口：逐级迁移 + 最终校验 */
export function migrateSchema(raw: unknown): PageSchema {
  let data: RawRecord = isRecord(raw) ? { ...raw } : {}
  let version = typeof data.version === 'number' ? data.version : 0

  while (version < SCHEMA_VERSION) {
    const migrate = MIGRATIONS[version]
    if (!migrate) break                       // 缺某级迁移器，停下交给 sanitize 兜底
    data = migrate(data)
    const next = typeof data.version === 'number' ? data.version : version + 1
    if (next <= version) break                // 防御：迁移器忘改 version 会死循环
    version = next
  }
  return sanitizeSchema(data)
}

