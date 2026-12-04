<script setup lang="ts">
/**
 * 第 1 步：Schema 驱动的动态渲染
 * 核心知识点：内容数据模型 · 动态组件 · 编辑/运行时分离 · 向后兼容
 */
import { ref, computed } from 'vue'
import BlockRenderer from './components/BlockRenderer.vue'
import { BLOCK_LIBRARY, createBlock, migrateSchema, SCHEMA_VERSION } from './types/schema'
import type { BlockType, PageSchema } from './types/schema'
import { loadSchema, watchPersist } from './utils/storage'
import LayerPanel from './components/LayerPanel.vue'

// 一份初始 schema —— 这就是「内容的数据模型」，纯 JSON，可存储可传输
const initialData = {
  version: 0, // 故意用旧版本，演示迁移
  blocks: [
    { id: 'b1', type: 'heading', props: { text: '欢迎来到 BlockStudio', level: 1, color: '#f1f5f9' } },
    { id: 'b2', type: 'text', props: { content: '这个页面的每一个元素，都由左侧 JSON 数据定义。试着添加一个块，观察数据如何变成界面。', fontSize: 15 } },
    { id: 'b3', type: 'button', props: { label: '开始搭建', variant: 'primary' } }
  ]
}

// migrateSchema 把 v0 数据升级到当前版本（补上 meta 字段）
// shcema 是唯一数据源：整页内容都在这一个ref里。ref让它响应式 -- 改动它，所有用到它的模板自动更新
// migrateSchema(initialData) 启动时就跑一遍迁移，把v0数据升级成带meta的v1
// const schema = ref<PageSchema>(migrateSchema(initialData))
// 改成：优先用本地保存的数据，没有则用初始数据
const schema = ref<PageSchema>(migrateSchema(loadSchema() ?? initialData))
// 持久化监听
watchPersist(schema)

// 当前模式：edit 编辑器 / runtime 运行时
const mode = ref<'edit' | 'runtime'>('edit')
const selectedId = ref<string | null>(null)
const showData = ref(true)

// 左栏双身份：组件库 / 图层树（成熟搭建器的经典空间复用做法）
const leftTab = ref<'library' | 'layers'>('library')

// JSON 预览（响应式：schema 一变，这里自动更新）
// computed把schema序列化格式化JSON（JSON.stringify的第二个参数是repacer，第三个参数是缩进空格数）
const schemaJson = computed(() => JSON.stringify(schema.value, null, 2))

function addBlock(type: BlockType) {
  const block = createBlock(type) // 用工厂造块
  // push是可变写法，简单直观；但配合undo/redo快照，要在addBlock最开头执行saveSnapshot，在修改数据之前保存上一版，推荐不可变写法（filter/map/concat/解构赋值）更安全
  schema.value.blocks.push(block) // 放到schema里
  selectedId.value = block.id // 新块自动选中
}

function removeBlock(id: string) {
  // 在Vue响应式里，数组替换可以触发响应更新；如果用splice也能删，但filter这种写法更偏向不可变更新思路（适合配合快照、撤销重做，不容易踩引用坑）
  schema.value.blocks = schema.value.blocks.filter((b) => b.id !== id) // 替换数组
  if (selectedId.value === id) selectedId.value = null
}

/**
 * DgragSource 是拖拽源的类型，左侧组件库和画布上已有块都可以拖拽，是判别联合类型
 * | kind: 'library' // 从左侧组件库拖出来的新块，type记录块类型
 */
type DragSource = | { kind: 'library'; type: BlockType } // 从左侧组件库拖出来的
  | { kind: 'block'; index: number } // 画布上已有的块拖动

const dragSource = ref<DragSource | null>(null) // 当前拖拽源，null表示没有拖拽 
const dropIndex = ref<number | null>(null) // 当前拖拽目标的插入位置，null表示没有拖拽目标

/** 组件库的项开始被拖 */
function handleLibraryDragStart(type: BlockType, e: DragEvent) {
  dragSource.value = { kind: 'library', type }
  // dataTransfer是原生拖拽对象
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'copy' // 光标显示“复制”图标
    e.dataTransfer.setData('text/plain', type) // Firefox要求设置数据才能拖拽。这里存的是纯文本，后续drop事件里可以通过getData('text/plain')拿到
  }
}

/** 画布上的块 / 图层的行开始被拖 */
function handleBlockDragStart(index: number, e: DragEvent) {
  dragSource.value = { kind: 'block', index }
  if (e.dataTransfer) {
    e.dataTransfer.effectAllowed = 'move' // 光标显示“移动”图标
    e.dataTransfer.setData('text/plain', String(index)) // 存的是纯文本，后续drop事件里可以通过getData('text/plain')拿到
  }
}

/** 画布空白处：插入位置 = 数组末尾 */
function handleCanvasDragOver(e: DragEvent) {
  // 只在事件目标是canvas本身时处理，避免覆盖块内部设置的dropIndex
  if (e.currentTarget === e.target) {
    dropIndex.value = schema.value.blocks.length // 插入位置 = 数组末尾
  }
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
  if (!src) {
    resetDrag()
    return
  }
  if (src.kind === 'library') {
    // 场景A：从组件库拖入 -> 在index位置插入新块
    const block = createBlock(src.type)
    schema.value.blocks.splice(index, 0, block) // 插入到第几个位置
    selectedId.value = block.id // 新块自动选中
  } else if (src.kind === 'block') {
    // 场景B：移动已有块 -> 删除原位置，插入到index位置
    // 这个写法频繁更新，性能一般？
    /* const block = schema.value.blocks[src.index]
    schema.value.blocks.splice(src.index, 1) // 删除原位置
    schema.value.blocks.splice(index, 0, block) // 插入到第几个位置 */

    // 这个写法不会每次都更新，性能更好
    const blocks = schema.value.blocks
    const from = src.index

    // 拖到自己身上，或拖到紧邻的下一格（位置其实没变），跳过
    if (from === index || from + 1 === index) {
      resetDrag()
      return
    }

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

/** 悬停在某个插入缝隙上：必须preventDefault，否则drop不触发 */
function handleDragOver(index: number) {
  dropIndex.value = index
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

</script>

<template>
  <div class="studio">
    <header class="topbar">
      <div class="brand">
        <span class="logo">B</span>
        <div>
          <h1>BlockStudio</h1>
          <p>Schema 驱动的可视化搭建器 · 第 1 步</p>
        </div>
      </div>
      <div class="mode-switch" role="tablist" aria-label="模式切换">
        <!-- as const 让TS把数组识别为字面量元组，保证mode = m类型安全 -->
        <button v-for="m in (['edit', 'runtime'] as const)" :key="m" role="tab" :aria-selected="mode === m"
          :class="{ active: mode === m }" @click="mode = m">
          {{ m === 'edit' ? '编辑器' : '运行时' }}
        </button>
      </div>
    </header>

    <div class="workspace">
      <!-- 左栏：组件库 + 数据预览 -->
      <!-- 左栏：组件库 / 图层（双 Tab）+ 数据预览 -->
      <aside class="panel left-panel">
        <!-- Tab 头：as const 保证 leftTab = t 的类型安全 -->
        <div class="panel-tabs" role="tablist" aria-label="左侧面板">
          <button v-for="t in (['library', 'layers'] as const)" :key="t" role="tab" :aria-selected="leftTab === t"
            :class="{ active: leftTab === t }" @click="leftTab = t">
            {{ t === 'library' ? '组件库' : '图层' }}
          </button>
        </div>

        <!-- Tab 1：组件库（保留点击，新增拖拽） -->
        <section v-if="leftTab === 'library'">
          <p class="hint">点击添加，或拖动到画布</p>
          <div class="library">
            <button v-for="item in BLOCK_LIBRARY" :key="item.type" class="lib-item" :draggable="mode === 'edit'"
              @dragstart="handleLibraryDragStart(item.type, $event)" @dragend="resetDrag" @click="addBlock(item.type)">
              <span class="lib-icon">{{ item.icon }}</span>
              {{ item.label }}
            </button>
          </div>
        </section>

        <!-- Tab 2：图层面板（哑组件，事件全部交回父组件处理） -->
        <section v-else>
          <LayerPanel :blocks="schema.blocks" :selected-id="selectedId" :drop-index="dropIndex"
            @select="selectedId = $event" @remove="removeBlock" @dragstart="handleBlockDragStart" @dragend="resetDrag"
            @dragover="handleDragOver" @drop="handleDrop" />
        </section>

        <!-- Schema 数据预览保持不变 -->
        <section class="data-section">
          <button class="section-toggle" @click="showData = !showData" :aria-expanded="showData">
            Schema 数据 <span>{{ showData ? '▾' : '▸' }}</span>
          </button>
          <pre v-if="showData" class="json-view"><code>{{ schemaJson }}</code></pre>
        </section>
      </aside>


      <!-- 中栏：画布 -->
      <main class="canvas-area">
        <div class="canvas-header">
          <span>{{ schema.meta.title }}</span>
          <span class="version-badge">schema v{{ schema.version }}</span>
        </div>
        <div class="canvas" @dragover.prevent="handleCanvasDragOver" @drop="handleCanvasDrop">
          <!-- v-for 改成带 index，拖拽需要知道块的数组下标 -->
          <template v-for="(block, index) in schema.blocks" :key="block.id">
            <!-- 插入指示线：画在这一行前面 -->
            <div v-if="dropIndex === index" class="drop-line" aria-hidden="true"></div>

            <div class="block-row" :draggable="mode === 'edit'" :class="{ dragging: isDragging(index) }"
              @dragstart="handleBlockDragStart(index, $event)" @dragend="resetDrag"
              @dragover.prevent="handleDragOver(index)" @drop="handleDrop(index, $event)">
              <BlockRenderer :block="block" :mode="mode" :selected="selectedId === block.id"
                @select="selectedId = $event" />
              <button v-if="mode === 'edit'" class="remove-btn" @click="removeBlock(block.id)"
                :aria-label="`删除${block.type}块`" title="删除">×</button>
            </div>
          </template>

          <!-- 拖到最末尾时的指示线 -->
          <div v-if="dropIndex === schema.blocks.length" class="drop-line" aria-hidden="true"></div>

          <div v-if="schema.blocks.length === 0" class="canvas-empty">
            画布为空，从左侧组件库添加一个块吧
          </div>
        </div>

        <p class="mode-note">
          {{ mode === 'edit'
            ? '编辑态：每个块有选中框，可点击选中 / 删除'
            : '运行时：只渲染纯内容，是最终用户看到的样子' }}
        </p>
      </main>

      <!-- 右栏：说明 -->
      <aside class="panel right-panel">
        <h2>本步覆盖的概念</h2>
        <ul class="concept-list">
          <li><b>内容数据模型</b><span>Block 判别联合类型 + PageSchema</span></li>
          <li><b>模式设计</b><span>version 字段 + 迁移函数</span></li>
          <li><b>动态组件</b><span>注册表 + component :is</span></li>
          <li><b>编辑/运行时分离</b><span>同一 schema，两种渲染外壳</span></li>
          <li><b>向后兼容</b><span>v0 数据自动升级到 v1</span></li>
        </ul>
        <div class="tip">
          <b>试试看</b>
          <p>① 点左侧组件添加块 → 观察 JSON 变化<br />② 切换「运行时」→ 编辑外壳消失<br />③ 刷新页面 → 数据回到初始状态（第 2 步用 localStorage 持久化）</p>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.studio {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.topbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 16px 24px;
  border-bottom: 1px solid #334155;
  background: #1e293b;
}

.brand {
  display: flex;
  align-items: center;
  gap: 12px;
}

.logo {
  display: grid;
  place-items: center;
  width: 40px;
  height: 40px;
  border-radius: 10px;
  background: #6366f1;
  font-size: 22px;
  font-weight: 700;
}

.brand h1 {
  font-size: 18px;
  margin: 0;
}

.brand p {
  font-size: 12px;
  color: #94a3b8;
  margin: 2px 0 0;
}

.mode-switch {
  display: flex;
  background: #0f172a;
  border-radius: 8px;
  padding: 4px;
}

.mode-switch button {
  padding: 8px 18px;
  border-radius: 6px;
  color: #94a3b8;
  font-size: 14px;
}

.mode-switch button.active {
  background: #6366f1;
  color: #fff;
}

.workspace {
  flex: 1;
  display: grid;
  grid-template-columns: 260px 1fr 260px;
  gap: 0;
}

.panel {
  padding: 20px;
  background: #1e293b;
  overflow-y: auto;
  max-height: calc(100vh - 73px);
}

.left-panel {
  border-right: 1px solid #334155;
}

.right-panel {
  border-left: 1px solid #334155;
}

.panel h2 {
  font-size: 14px;
  margin: 0 0 8px;
  color: #e2e8f0;
}

.hint {
  font-size: 12px;
  color: #64748b;
  margin: 0 0 14px;
}

.library {
  display: grid;
  gap: 8px;
  margin-bottom: 24px;
}

.lib-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 10px 12px;
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 8px;
  font-size: 14px;
  text-align: left;
  transition: border-color 0.15s;
}

.lib-item:hover {
  border-color: #6366f1;
}

.lib-icon {
  display: grid;
  place-items: center;
  width: 24px;
  height: 24px;
  border-radius: 5px;
  background: #334155;
  font-size: 12px;
  color: #a5b4fc;
}

.section-toggle {
  display: flex;
  justify-content: space-between;
  width: 100%;
  font-size: 14px;
  color: #e2e8f0;
  margin-bottom: 10px;
}

.json-view {
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 8px;
  padding: 12px;
  font-size: 11px;
  line-height: 1.5;
  color: #86efac;
  overflow: auto;
  max-height: 320px;
  font-family: ui-monospace, monospace;
}

.canvas-area {
  padding: 20px 32px;
  overflow-y: auto;
}

.canvas-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: 13px;
  color: #94a3b8;
  margin-bottom: 12px;
}

.version-badge {
  padding: 3px 10px;
  border-radius: 12px;
  background: #334155;
  font-size: 11px;
  color: #a5b4fc;
}

.canvas {
  min-height: 400px;
  background: #0f172a;
  border: 1px solid #334155;
  border-radius: 12px;
  padding: 24px;
}

.block-row {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.block-row> :first-child {
  flex: 1;
  min-width: 0;
}

.remove-btn {
  width: 28px;
  height: 28px;
  border-radius: 6px;
  color: #64748b;
  font-size: 20px;
  line-height: 1;
  flex-shrink: 0;
}

.remove-btn:hover {
  background: #7f1d1d;
  color: #fecaca;
}

.canvas-empty {
  text-align: center;
  color: #64748b;
  padding: 80px 0;
}

.mode-note {
  font-size: 12px;
  color: #64748b;
  text-align: center;
  margin-top: 12px;
}

.concept-list {
  list-style: none;
  display: grid;
  gap: 14px;
}

.concept-list li {
  display: grid;
  gap: 2px;
}

.concept-list b {
  font-size: 13px;
  color: #e2e8f0;
}

.concept-list span {
  font-size: 12px;
  color: #64748b;
}

.tip {
  margin-top: 24px;
  padding: 14px;
  border-radius: 10px;
  background: rgba(99, 102, 241, 0.1);
  border: 1px solid #4338ca;
}

.tip b {
  font-size: 13px;
  color: #a5b4fc;
}

.tip p {
  font-size: 12px;
  color: #94a3b8;
  margin: 8px 0 0;
  line-height: 1.7;
}

@media (max-width: 1000px) {
  .workspace {
    grid-template-columns: 1fr;
  }

  .panel {
    max-height: none;
    border: none !important;
  }
}

/* 左栏 Tab */
.panel-tabs {
  display: flex; gap: 4px; margin-bottom: 16px;
  border-bottom: 1px solid #334155;
}
.panel-tabs button {
  flex: 1; padding: 8px; font-size: 13px; color: #94a3b8;
  border-bottom: 2px solid transparent;
}
.panel-tabs button.active { color: #a5b4fc; border-bottom-color: #6366f1; }

/* 拖放插入指示线 + 拖拽反馈 */
.drop-line {
  height: 2px; margin: 3px 0; border-radius: 2px;
  background: #6366f1; box-shadow: 0 0 8px rgba(99,102,241,.8);
}
.block-row.dragging { opacity: .4; }

</style>
