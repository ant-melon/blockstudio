/**
 * 编辑器状态仓库（第 3~6 步）
 *
 * 第 6 步改造重点：单页 → 多页
 * - pages: Record<id, PageSchema> 取代原来的单份 schema
 * - currentId 决定当前操作哪一页；schema 是 computed，对外接口不变
 * - histories/cursors 也按 id 分开，切页不会串历史
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { createBlock, migrateSchema, BLOCK_LIBRARY, SCHEMA_VERSION } from '../types/schema'
import type { BlockType, Block, PageSchema } from '../types/schema'
import { loadPages, watchPersist } from '../utils/storage'
import { safeText } from '../utils/sanitize'

// 种子数据：首次访问时生成 demo 页（旧版它叫 initialData）
const seedData = {
  version: 0,
  blocks: [
    { id: 'b1', type: 'heading', props: { text: '欢迎来到 BlockStudio', level: 1, color: '#f1f5f9' } },
    { id: 'b2', type: 'text', props: { content: '这个页面的每一个元素，都由左侧 JSON 数据定义。试着添加一个块，观察数据如何变成界面。', fontSize: 15 } },
    { id: 'b3', type: 'button', props: { label: '开始搭建', variant: 'primary' } }
  ]
}

// 页面不存在时的兜底，防止模板里 schema.blocks 报错
const EMPTY_PAGE: PageSchema = {
  version: SCHEMA_VERSION,
  meta: { title: '未找到页面' },
  blocks: []
}

type DragSource =
  | { kind: 'library'; type: BlockType }
  | { kind: 'block'; index: number }

interface HistoryEntry {
  schema: PageSchema
  label: string
}

const HISTORY_LIMIT = 50
const MERGE_WINDOW_MS = 800

function labelOf(type: BlockType): string {
  return BLOCK_LIBRARY.find((m) => m.type === type)?.label ?? type
}

function clone(page: PageSchema): PageSchema {
  return JSON.parse(JSON.stringify(page))
}

/** 生成短一点、URL 友好的页面 id */
function newPageId(): string {
  return `page-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`
}

export const useEditorStore = defineStore('editor', () => {
  // ===== 多页面状态 =====
  const pages = ref<Record<string, PageSchema>>(loadPages())
  // 完全没有数据时（首次访问）建一个 demo 页
  if (Object.keys(pages.value).length === 0) {
    pages.value.demo = migrateSchema(seedData)
  }
  const currentId = ref<string>(Object.keys(pages.value)[0] ?? 'demo')

  watchPersist(pages) // 持久化要监听 pages，而不是单个 schema

  /**
   * 对外仍叫 schema，所有老组件不用改。
   * 它是 computed（只读语义），内部写操作统一走 current()。适合多页面
   */
  const schema = computed<PageSchema>(() => pages.value[currentId.value] ?? EMPTY_PAGE)

  /** 当前页的可写引用；所有 mutation 通过它进行 */
  function current(): PageSchema {
    return pages.value[currentId.value] ?? EMPTY_PAGE
  }

  const mode = ref<'edit' | 'runtime'>('edit')

  // 本次编辑会话是否有【未导出】的改动（用于确认离开）
  // 注意它不是【未保存】 -- 数据已自动存进localStorage了
  const isDirty = ref(false)
  const selectedId = ref<string | null>(null)
  const showData = ref(true)
  const leftTab = ref<'library' | 'layers' | 'history'>('library')
  const dragSource = ref<DragSource | null>(null)
  const dropIndex = ref<number | null>(null)

  const announcement = ref('')
  function announce(message: string) {
    announcement.value = ''
    requestAnimationFrame(() => { announcement.value = message })
  }

  // ===== 历史栈：每页独立 =====
  const histories = ref<Record<string, HistoryEntry[]>>(Object.create(null))
  const cursors = ref<Record<string, number>>(Object.create(null))

  /** 给某页建立初始快照（幂等） */
  function ensureHistory(id: string) {
    if (histories.value[id]) return
    histories.value[id] = [{ schema: clone(pages.value[id] ?? EMPTY_PAGE), label: '初始状态' }]
    cursors.value[id] = 0
  }
  Object.keys(pages.value).forEach(ensureHistory)

  // 对外仍暴露同名 ref/computed，HistoryPanel 完全不用改
  const history = computed<HistoryEntry[]>(() => histories.value[currentId.value] ?? [])
  const cursor = computed(() => cursors.value[currentId.value] ?? 0)
  const canUndo = computed(() => cursor.value > 0)
  const canRedo = computed(() => cursor.value < history.value.length - 1)

  let lastMergeKey: string | null = null
  let lastCommitAt = 0

  /** 在「当前页」的时间线上提交一条快照 */
  function commit(label: string, mergeKey?: string) {
    const h = histories.value[currentId.value]
    if (!h) return
    // 任何一次改动都会让会话变脏
    isDirty.value = true
    const now = Date.now()
    const c = cursors.value[currentId.value] ?? 0
    const atTip = c === h.length - 1

    // 同字段、时间线末端、800ms 内 → 合并，不新增步骤
    if (mergeKey && mergeKey === lastMergeKey && atTip && now - lastCommitAt < MERGE_WINDOW_MS) {
      h[c] = { schema: clone(current()), label }
      lastCommitAt = now
      return
    }

    if (!atTip) h.splice(c + 1) // 撤销后又改动 → 丢弃 redo 分支
    h.push({ schema: clone(current()), label })
    cursors.value[currentId.value] = h.length - 1

    if (h.length > HISTORY_LIMIT) {
      h.shift()
      cursors.value[currentId.value] = (cursors.value[currentId.value] ?? 1) - 1
    }

    lastMergeKey = mergeKey ?? null
    lastCommitAt = now
    announce(label)
  }

  function applySnapshot(index: number) {
    const h = histories.value[currentId.value]
    if (!h || index < 0 || index >= h.length) return
    cursors.value[currentId.value] = index
    pages.value[currentId.value] = clone(h[index].schema)

    if (selectedId.value && !schema.value.blocks.find((b) => b.id === selectedId.value)) {
      selectedId.value = null
    }
    resetDrag()
    lastMergeKey = null
  }

  function undo() {
    if (!canUndo.value) return
    applySnapshot(cursor.value - 1)
    announce('已撤销')
  }
  function redo() {
    if (!canRedo.value) return
    applySnapshot(cursor.value + 1)
    announce('已重做')
  }
  function jumpTo(index: number) { applySnapshot(index) }

  const selectedBlock = computed(() =>
    schema.value.blocks.find((b) => b.id === selectedId.value) ?? null
  )
  const schemaJson = computed(() => JSON.stringify(schema.value, null, 2))

  /** 页面列表：供 /pages 渲染，Object.entries 保持创建顺序 */
  const pageList = computed(() =>
    Object.entries(pages.value).map(([id, page]) => ({
      id,
      title: page.meta.title,
      blockCount: page.blocks.length
    }))
  )

  // ===== 页面级操作（第 6 步新增）=====
  /** id 来自 URL，必须排除原型链上的属性 */
  function hasPage(id: string): boolean {
    return Object.prototype.hasOwnProperty.call(pages.value, id)
  }

  /** 由视图在路由变化时调用；返回 false 表示 id 不存在 */
  function loadPage(id: string): boolean {
    if (!hasPage(id)) return false
    // 切换到别的页面 = 结束上一次编辑会话，脏标记重置
    if (currentId.value !== id) {
      isDirty.value = false
    }
    currentId.value = id
    selectedId.value = null
    resetDrag()
    ensureHistory(id)
    lastMergeKey = null       // 切页后打断合并窗口，避免跨页输入被算成一步
    lastCommitAt = 0
    return true
  }

  /** 导出完成后 / 用户确认离开后调用，清掉脏标记 */
  function markClean() {
    isDirty.value = false
  }

  function createPage(title = '未命名页面'): string {
    const id = newPageId()
    pages.value[id] = { version: SCHEMA_VERSION, meta: { title }, blocks: [] }
    ensureHistory(id)
    announce('页面已创建')
    return id
  }

  function deletePage(id: string): boolean {
    if (!hasPage(id)) return false
    if (Object.keys(pages.value).length <= 1) {
      announce('至少保留一个页面')
      return false
    }
    delete pages.value[id]
    delete histories.value[id]
    delete cursors.value[id]
    if (currentId.value === id) currentId.value = Object.keys(pages.value)[0] ?? ''
    announce('页面已删除')
    return true
  }

  function renamePage(title: string) {
    if (!pages.value[currentId.value]) return
    pages.value[currentId.value].meta.title = safeText(title, 100)
    commit('修改页面标题', 'page-title')
  }

  // ===== 块级操作（与第 3~5 步一致，只是把 schema.value 换成 current()）=====
  function selectBlock(id: string) { selectedId.value = id }
  function setMode(m: 'edit' | 'runtime') { mode.value = m }

  function addBlock(type: BlockType) {
    const block = createBlock(type)
    current().blocks.push(block)
    selectedId.value = block.id
    commit(`添加${labelOf(type)}块`)
  }

  function removeBlock(id: string) {
    const target = current().blocks.find((b) => b.id === id)
    current().blocks = current().blocks.filter((b) => b.id !== id)
    if (selectedId.value === id) selectedId.value = null
    if (target) commit(`删除${labelOf(target.type)}块`)
  }

  function updateBlockProps(id: string, patch: Record<string, unknown>, mergeKey?: string) {
    const blocks = current().blocks
    const idx = blocks.findIndex((b) => b.id === id)
    if (idx < 0) return
    blocks[idx] = {
      ...blocks[idx],
      props: { ...(blocks[idx].props as Record<string, unknown>), ...patch }
    } as Block
    commit(`修改${labelOf(blocks[idx].type)}属性`, mergeKey)
  }

  function handleLibraryDragStart(type: BlockType, e: DragEvent) {
    dragSource.value = { kind: 'library', type }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'copy'
      e.dataTransfer.setData('text/plain', type)
    }
  }

  function handleBlockDragStart(index: number, e: DragEvent) {
    dragSource.value = { kind: 'block', index }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move'
      e.dataTransfer.setData('text/plain', String(index))
    }
  }

  function handleCanvasDragOver(e: DragEvent) {
    if (e.target === e.currentTarget) dropIndex.value = current().blocks.length
  }

  function handleDragOver(index: number) {
    if (dropIndex.value === index) return
    dropIndex.value = index
  }

  function handleDrop(index: number, e?: DragEvent) {
    e?.stopPropagation()
    e?.preventDefault()
    const src = dragSource.value
    if (!src) { resetDrag(); return }

    const blocks = current().blocks
    if (src.kind === 'library') {
      const block = createBlock(src.type)
      blocks.splice(index, 0, block)
      selectedId.value = block.id
      commit(`拖入${labelOf(src.type)}块`)
    } else {
      const from = src.index
      if (from === index || from + 1 === index) { resetDrag(); return }
      const [moved] = blocks.splice(from, 1)
      const target = from < index ? index - 1 : index
      blocks.splice(target, 0, moved)
      selectedId.value = moved.id
      commit(`移动${labelOf(moved.type)}块`)
    }
    resetDrag()
  }

  function handleCanvasDrop(e: DragEvent) {
    handleDrop(current().blocks.length, e)
  }

  function isDragging(index: number): boolean {
    return dragSource.value?.kind === 'block' && dragSource.value.index === index
  }

  function resetDrag() {
    dragSource.value = null
    dropIndex.value = null
  }

  /** 导入只影响当前页，并重置该页历史 */
  function importSchema(json: string): boolean {
    try {
      pages.value[currentId.value] = migrateSchema(JSON.parse(json))
      selectedId.value = null
      histories.value[currentId.value] = [{ schema: clone(current()), label: '导入页面' }]
      cursors.value[currentId.value] = 0
      lastMergeKey = null
      announce('页面已导入')
      return true
    } catch (error) {
      console.warn('[BlockStudio] 导入失败', error)
      announce('导入失败，JSON 格式不正确')
      return false
    }
  }

  return {
    // 多页面
    pages, currentId, pageList, hasPage, loadPage, createPage, deletePage, renamePage,
    // 保持旧接口
    schema, mode, selectedId, showData, leftTab, dragSource, dropIndex,
    selectedBlock, schemaJson,
    history, cursor, canUndo, canRedo, undo, redo, jumpTo,
    selectBlock, setMode, addBlock, removeBlock, updateBlockProps,
    handleLibraryDragStart, handleBlockDragStart, handleCanvasDragOver,
    handleDragOver, handleDrop, handleCanvasDrop, isDragging, resetDrag,
    announcement, importSchema, isDirty, markClean
  }
})
