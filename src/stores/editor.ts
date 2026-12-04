/**
 * 编辑器状态仓库（第 3 步）
 *
 * 为什么用 Pinia？
 * - 之前所有状态散在 App.vue，父组件和 LayerPanel/BlockRenderer 靠 props/emit 层层传递
 * - 属性面板也要改 schema，如果还靠 emit 回传，链路会越来越长
 * - Pinia 让任意组件直接读写同一份状态，省掉中间人，全局共享状态
 *
 * App.vue 的作用：只负责布局渲染，数据和业务规则下沉到store，组件变成更纯粹的视图层
 * 更重要的铺垫：所有「改数据」的操作都收进 action，
 * 第 4 步加撤销/重做时，只要在每个 action 里统一保存快照即可。
 */
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { createBlock, migrateSchema } from '../types/schema'
import type { BlockType, PageSchema } from '../types/schema'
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
  const leftTab = ref<'library' | 'layers'>('library')

  const dragSource = ref<DragSource | null>(null)
  const dropIndex = ref<number | null>(null)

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
  }

  function removeBlock(id: string) {
    schema.value.blocks = schema.value.blocks.filter((b) => b.id !== id)
    if (selectedId.value === id) selectedId.value = null
  }

  /**
   * 属性面板写回数据（第 3 步新增的核心 action）
   * 传入id和要更新的字段，原地合并更新props
   * @param patch 要更新的属性，如 { text: '新标题' }
   *
   * 为什么用 Object.assign 而不是整体替换 block？
   * Object.assign 会触发响应式更新，而整体替换不会
   * - block 是响应式代理对象，原地改属性就能触发视图更新
   * 
   * - props 是判别联合，动态 key 写回时需要断言成宽泛记录
   * 类型断言是为了绕过TS对不同区块props字段不一样的限制
   */
  function updateBlockProps(id: string, patch: Record<string, unknown>) {
    const block = schema.value.blocks.find((b) => b.id === id)
    if (!block) return
    Object.assign(block.props as Record<string, unknown>, patch)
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
  function handleDragOver(index: number) {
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

  return {
    schema, mode, selectedId, showData, leftTab, dragSource, dropIndex,
    selectedBlock, schemaJson,
    selectBlock, setMode, addBlock, removeBlock, updateBlockProps,
    handleLibraryDragStart, handleBlockDragStart, handleCanvasDragOver,
    handleDragOver, handleDrop, handleCanvasDrop, isDragging, resetDrag
  }
})
