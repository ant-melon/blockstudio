/**
 * 内容数据模型 / 模式设计（Content Schema）
 *
 * 设计要点：
 * 1. 版本号 version —— 为「向后兼容性」预留，旧数据可通过迁移函数升级
 * 2. 联合类型 Block —— 所有块类型共享 id/type，但 props 各不相同（判别联合）
 * 3. props 是「纯数据」——不含组件、函数、DOM，天然可序列化为 JSON
 */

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
  props: { src: string; alt: string; width: number }
}

// 判别联合类型：type 字段决定具体是哪种块，TS 会自动收窄类型（比如HeadingBlock，可以直接访问block.props.level）
export type Block = HeadingBlock | TextBlock | ButtonBlock | DividerBlock | ImageBlock

export interface PageSchema {
  version: number // 版本号，向后兼容的锚点
  meta: { title: string } // 页面元信息
  blocks: Block[] // 块的有序列表
}

export const SCHEMA_VERSION = 1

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
  { type: 'image', label: '图片', icon: '□', defaultProps: { src: 'https://picsum.photos/400/200', alt: '示例图片', width: 320 } }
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
export function migrateSchema(raw: unknown): PageSchema {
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
}
