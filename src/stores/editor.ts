/**
 * 编辑器状态仓库（第 3 步 + 第 4 步）
 *
 * 为什么用 Pinia？
 * - 之前所有状态散在 App.vue，父组件和 LayerPanel/BlockRenderer 靠 props/emit 层层传递
 * - 属性面板也要改 schema，如果还靠 emit 回传，链路会越来越长
 * - Pinia 让任意组件直接读写同一份状态，省掉中间人，全局共享状态
 *
 * App.vue 的作用：只负责布局渲染，数据和业务规则下沉到store，组件变成更纯粹的视图层
 * 更重要的铺垫：所有「改数据」的操作都收进 action，
 * 第 4 步加撤销/重做时，只要在每个 action 里统一保存快照即可。
 * 
 * 第 4 步新增：撤销/重做 + 操作历史
 * 设计：快照模式（snapshot） + 游标时间线
 * - history 数组保存每一份scheme的深拷贝，cursor指向当前状态
 * - undo/redo只是移动cursor并恢复对应快照
 * - 所有【改数据】的action在修改后统一调用commit，记录一条历史
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { createBlock, migrateSchema, BLOCK_LIBRARY } from '../types/schema'
import type { BlockType, Block, PageSchema } from '../types/schema'
import { loadSchema, watchPersist } from '../utils/storage'

// 初始数据从 App.vue 搬过来（它属于状态，不该放在视图组件里）
const initialData = {
  version: 0,
  blocks: [
    { id: 'b1', type: 'heading', props: { text: '欢迎来到 BlockStudio', level: 1, color: '#f1f5f9' } },
    { id: 'b2', type: 'text', props: { content: '这个页面的每一个元素，都由左侧 JSON 数据定义。试着添加一个块，观察数据如何变成界面。', fontSize: 15 } },
    { id: 'b3', type: 'button', props: { label: '开始搭建', variant: 'primary' } }
  ]
}

type DragSource =
  | { kind: 'library'; type: BlockType }
  | { kind: 'block'; index: number }

/** 一条历史记录：快照 + 人类可读的操作名 */
interface HistoryEntry {
  schema: PageSchema
  label: string
}

const HISTORY_LIMIT = 50 // 最多保留50步，防止长会话内存膨胀
const MERGE_WINDOW_MS = 800 // 连续输入合并窗口：800ms内的同字段修改算一次

/** 块类型 -> 中文名，用于历史记录标签 */
function labelOf(type: BlockType): string {
  return BLOCK_LIBRARY.find((m) => m.type === type)?.label ?? type
}

/**
 * setup store 写法：和 <script setup> 的思路一致，
 * 所有状态集中在useEditorStore里，组件里直接调用 const store = useEditorStore() 就能读调用action。
 * 定义 ref/computed/function 然后全部 return。
 * 'edit'是这个store的唯一id
 */
export const useEditorStore = defineStore('editor', () => {
  // ===== 状态（state，ref）=====
  const schema = ref<PageSchema>(migrateSchema(loadSchema() ?? initialData))
  watchPersist(schema) // 持久化监听从 App.vue 搬进来，逻辑不变

  const mode = ref<'edit' | 'runtime'>('edit')
  const selectedId = ref<string | null>(null)
  const showData = ref(true)
  const leftTab = ref<'library' | 'layers' | 'history'>('library') // 第 4 步加了history

  const dragSource = ref<DragSource | null>(null)
  const dropIndex = ref<number | null>(null)

  // 第 5 步可访问性，屏幕阅读器播报文本
  const announcement = ref('')
  function announce(message: string) {
    // 先情况再赋值，确保连续两次相同操作也能触发播报
    announcement.value = ''
    requestAnimationFrame(() => {
      announcement.value = message
    })
  }

  /** 第 4 步新增：历史状态 */
  /** 深拷贝函数：schema是纯JSON，可以安全序列化克隆 */
  function clone(schema: PageSchema): PageSchema {
    return JSON.parse(JSON.stringify(schema))
  }
  // 初始快照作为时间线第 0 步
  const history = ref<HistoryEntry[]>([
    { schema: clone(schema.value), label: '初始状态' }
  ])
  const cursor = ref(0) // 当前处于时间线第几步
  let lastMergeKey: string | null = null // 上一次连续输入的标识，比如一直在改同一个文本框
  let lastCommitAt = 0 // 上一次提交的时间，用户合并窗口判断

  // 给按钮禁用判断
  // 不是第一步才可以撤销
  const canUndo = computed(() => cursor.value > 0)
  // 还没走到最后一条快照，才可以重做
  const canRedo = computed(() => cursor.value < history.value.length - 1)

  /**
   * 提交一条历史（在所有mutation之后调用）
   * @param label 操作名称，显示在里面面板
   * @param mergeKey 连续输入合并键，如‘prop:b1:text’；同键且窗口内合并为一步
   * @returns 
   */
  function commit(label: string, mergeKey?: string) {
    const now = Date.now()
    // 当前游标已经在时间线最末尾，后面没有可redo的分支
    const atTip = cursor.value === history.value.length - 1

    // 合并判定：同一个字段、在时间线末端、窗口内 -> 替换末端快照，不新增步骤
    // 关键：必须要求atTip。否则撤销后打字会错误地覆盖redo分支
    // 合并分支不加播报
    if (mergeKey && mergeKey === lastMergeKey && atTip && now - lastCommitAt < MERGE_WINDOW_MS) {
      history.value[cursor.value] = { schema: clone(schema.value), label }
      lastCommitAt = now
      return
    }

    // 新操作：先截断cursor之后的redo分支（这是“分叉”语义）
    // 如果不在末尾，说明你已经撤销过，有未提交的redo分支，需要截断
    // 一旦做了新修改，旧的redo分支直接砍掉，这是编辑器标准行为：撤销之后再改动，原来的重做链作废
    if (!atTip) {
      history.value.splice(cursor.value + 1)
    }
    history.value.push({ schema: clone(schema.value), label })
    cursor.value = history.value.length - 1

    // 超出上限丢弃最早的一条，cursor同步左移
    if (history.value.length > HISTORY_LIMIT) {
      history.value.shift()
      cursor.value--
    }

    lastMergeKey = mergeKey ?? null
    lastCommitAt = now
    announce(label) // 第 5 步新增播报
  }

  /** 把游标移到指定步骤并恢复快照（undo/redo/jumpTo共用） */
  function applySnapshot(index: number) {
    if (index < 0 || index >= history.value.length) return
    cursor.value = index
    schema.value = clone(history.value[index].schema)

    // 撤销可能让当前选中的块消失（比如撤销了“添加块”），要清理选中状态
    if (selectedId.value && !schema.value.blocks.find((b) => b.id === selectedId.value)) {
      selectedId.value = null
    }
    resetDrag()
    lastMergeKey = null // 打断合并：撤销后立刻打字应记为新的一步
    // 注意：schema变化会触发watchPersist，撤销后的状态也会写入local Storage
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
  function jumpTo(index: number) {
    applySnapshot(index)
  }

  // ===== 派生状态（getters，computed）=====
  /** 当前选中的块对象（属性面板要用） */
  const selectedBlock = computed(() =>
    schema.value.blocks.find((b) => b.id === selectedId.value) ?? null
  )
  const schemaJson = computed(() => JSON.stringify(schema.value, null, 2))

  // ===== 操作（actions）=====
  // 这些是修改状态的唯一入口
  function selectBlock(id: string) {
    selectedId.value = id
  }

  function setMode(m: 'edit' | 'runtime') {
    mode.value = m
  }

  function addBlock(type: BlockType) {
    const block = createBlock(type)
    schema.value.blocks.push(block)
    selectedId.value = block.id
    // 第 4 步新增
    commit(`添加${labelOf(type)}块`)
  }

  function removeBlock(id: string) {
    const target = schema.value.blocks.find((b) => b.id === id) // 先找
    schema.value.blocks = schema.value.blocks.filter((b) => b.id !== id) // 再删
    if (selectedId.value === id) selectedId.value = null
    // 第 4 步新增（删前先取type）
    if (target) commit(`删除${labelOf(target.type)}块`)
  }

  /**
 * 属性面板写回数据
 * 第 5 步改为「不可变更新」：替换整个 block 对象，而不是原地 Object.assign。
 * 原因：v-memo 靠引用比较决定是否跳过渲染；原地改 props 时引用不变，
 * v-memo 会误判为「没变化」导致画布不更新。这是使用 v-memo 最常见的坑。
 */
  function updateBlockProps(id: string, patch: Record<string, unknown>, mergeKey?: string) {
    const idx = schema.value.blocks.findIndex((b) => b.id === id)
    if (idx < 0) return
    const block = schema.value.blocks[idx]
    schema.value.blocks[idx] = {
      ...block,
      props: { ...(block.props as Record<string, unknown>), ...patch }
    } as Block
    commit(`修改${labelOf(block.type)}属性`, mergeKey)
  }

  /** 组件库的项开始被拖 */
  function handleLibraryDragStart(type: BlockType, e: DragEvent) {
    dragSource.value = { kind: 'library', type }
    // dataTransfer是原生拖拽对象
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'copy' // 光标显示“复制”图标
      e.dataTransfer.setData('text/plain', type)   // Firefox 必须设置
    }
  }

  /** 画布上的块 / 图层的行开始被拖 */
  function handleBlockDragStart(index: number, e: DragEvent) {
    dragSource.value = { kind: 'block', index }
    if (e.dataTransfer) {
      e.dataTransfer.effectAllowed = 'move' // 光标显示“移动”图标
      e.dataTransfer.setData('text/plain', String(index))
    }
  }

  /** 画布空白处：插入位置 = 数组末尾 */
  function handleCanvasDragOver(e: DragEvent) {
    // 只在事件目标是canvas本身时处理，避免覆盖块内部设置的dropIndex
    if (e.target === e.currentTarget) {
      dropIndex.value = schema.value.blocks.length
    }
  }

  /** 悬停在某个插入缝隙上：必须preventDefault，否则drop不触发 */
  /** 高频dragover去重：同位置不写ref，避免无意义的响应式更新（性能优化） */
  function handleDragOver(index: number) {
    if (dropIndex.value === index) return
    dropIndex.value = index
  }

  /**
   * 放下：根据来源执行“新建”或“重排”
   * @param index 插入到第几个位置
   * @param e 
   */
  function handleDrop(index: number, e?: DragEvent) {
    e?.stopPropagation() // 阻止事件冒泡，避免触发canvas的drop，避免同一个操作被处理两次
    e?.preventDefault() // 阻止浏览器默认行为（如打开链接、图片），避免页面跳转等
    const src = dragSource.value
    if (!src) { resetDrag(); return }

    if (src.kind === 'library') {
      // 场景A：从组件库拖入 -> 在index位置插入新块
      const block = createBlock(src.type)
      schema.value.blocks.splice(index, 0, block) // 插入到第几个位置
      selectedId.value = block.id // 新块自动选中
      // 第 4 步新增
      commit(`拖入${labelOf(src.type)}块`)
    } else {
      // 场景B：移动已有块 -> 删除原位置，插入到index位置
      const blocks = schema.value.blocks
      const from = src.index
      // 拖到自己身上，或拖到紧邻的下一格（位置其实没变），跳过
      if (from === index || from + 1 === index) { resetDrag(); return }
      const [moved] = blocks.splice(from, 1) // splice被删元素的数组
      // 关键：从前往后拖时，取出后目标位置向左收缩一格，要减1
      const target = from < index ? index - 1 : index
      blocks.splice(target, 0, moved) // 插入到第几个位置
      selectedId.value = moved.id // 新块自动选中
      // 第 4 步新增
      commit(`移动${labelOf(moved.type)}块`)
    }
    resetDrag()
  }

  /** 画布空白处放下 -> 插到末尾 */
  function handleCanvasDrop(e: DragEvent) {
    handleDrop(schema.value.blocks.length, e)
  }

  /** 判断某块是否正在被拖（用于半透明反馈） */
  function isDragging(index: number): boolean {
    return dragSource.value?.kind === 'block' && dragSource.value.index === index
  }

  /** 清理拖拽状态（dragend在拖拽取消时也会触发，必须清理） */
  function resetDrag() {
    dragSource.value = null
    dropIndex.value = null
  }

  /**
 * 导入外部 JSON —— UGC 安全的统一入口。
 * 任何外部数据都必须经过 migrateSchema 的逐级迁移 + 结构校验，
 * 绝不直接 schema.value = parsed。
 */
  function importSchema(json: string): boolean {
    try {
      schema.value = migrateSchema(JSON.parse(json))
      selectedId.value = null
      cursor.value = 0
      history.value = [{ schema: clone(schema.value), label: '导入页面' }]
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
    schema, mode, selectedId, showData, leftTab, dragSource, dropIndex,
    selectedBlock, schemaJson,
    // 第 4 步新增导出
    history, cursor, canUndo, canRedo, undo, redo, jumpTo,
    // 原有actions
    selectBlock, setMode, addBlock, removeBlock, updateBlockProps,
    handleLibraryDragStart, handleBlockDragStart, handleCanvasDragOver,
    handleDragOver, handleDrop, handleCanvasDrop, isDragging, resetDrag,
    announcement, importSchema
  }
})
