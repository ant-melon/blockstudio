<script setup lang="ts">
/**
 * App.vue 现在是「编排层」：状态全部交给 Pinia，这里只负责把组件拼起来。
 * 注意：模板里的变量名（schema/mode/selectedId…）保持原样，
 * storeToRefs 解构出来后模板照旧能用，所以模板基本不用改。
 */
import { storeToRefs } from 'pinia'
import { useEditorStore } from '../stores/editor'
import BlockRenderer from '../components/BlockRenderer.vue'
import LayerPanel from '../components/LayerPanel.vue'
import PropertyPanel from '../components/PropertyPanel.vue'
import { BLOCK_LIBRARY } from '../types/schema'
import type { BlockType } from '../types/schema'
import { computed, onMounted, onUnmounted, watch } from 'vue'
import HistoryPanel from '../components/HistoryPanel.vue'
import { useRoute, useRouter, RouterLink, onBeforeRouteLeave } from 'vue-router' // 新增：读：id、生成预览链接

const store = useEditorStore()

const route = useRoute()
const router = useRouter()
// :id现在只作为链接标识，数据仍来自同一份localStorage schema
const pageId = computed(() => String(route.params.id ?? 'demo'))

// 路由变化（含首次进入）时加载对应页面；id不存在就回列表页
watch(pageId, (id) => {
  if (!store.hasPage(id)) {
    router.replace({ name: 'pages' })
    return
  }
  store.loadPage(id)
}, { immediate: true }) // 组件刚挂载、watch初始化的时候，立刻跑一次回调，不用等pageId发生变化

// 首次进入时加载默认页面
onMounted(() => {
  if (!store.hasPage(pageId.value)) {
    router.replace({ name: 'pages' })
    return
  }
  store.loadPage(pageId.value)
})

// 退出时保存页面
/* onUnmounted(() => {
  store.savePage(
}) */

// 状态用 storeToRefs 解构（保持响应式）；action 可以直接解构
const {
  schema, mode, selectedId, showData, leftTab,
  dragSource, dropIndex, selectedBlock, schemaJson,
  history, cursor, canUndo, canRedo, announcement,
  isDirty
} = storeToRefs(store)

// aciton直接解构
const {
  selectBlock, setMode, addBlock, removeBlock,
  handleLibraryDragStart, handleBlockDragStart,
  handleCanvasDragOver, handleDragOver, handleDrop,
  handleCanvasDrop, resetDrag, isDragging,
  undo, redo, importSchema, renamePage,
  markClean
} = store

// 路由是模式的唯一真相来源：进入 /edit/:id就把store的模式同步为edit
// 必须放在解构之后（setMode还没定义时调用会TDZ报错），且同步执行，避免首帧闪成运行时样式
setMode('edit')

/**
 * 组件内守卫：离开编辑器时拦截
 * 关键判断：去/view预览不算离开（还要回来继续编辑），其他跳转才询问
 * 返回false取消导航：confirm通过后markClean，避免回来又被问一次
 * to：要跳转的目标路由对象
 */
onBeforeRouteLeave((to) => {
  if (!isDirty.value) return true
  if (to.name === 'view') return true
  // 弹出确认框
  const ok = window.confirm('本机改动只备份在本机浏览器，尚未导出JSON，确定要离开吗？')
  // ok = true点击确认离开：调用markClean()，把脏标记清掉
  if (ok) markClean()
  // 返回false取消导航
  return ok
})

// 保留一个类型引用，避免 TS 报未使用（模板里 v-for 的 item.type 会用到推断）
type _BlockType = BlockType

/** 导出当前 schema 为 JSON 文件 */
function exportSchema() {
  // 把页面schema转成格式化、带换行缩进的JSON字符串，方便查看
  // 把这个字符串包装成二进制对象，指定MIME类型为application/json
  const blob = new Blob([JSON.stringify(schema.value, null, 2)], { type: 'application/json' })
  // 浏览器在内存生成一个临时blob:链接，指向这个Blob
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  // href绑定临时blob地址
  a.href = url
  // 设置下载后的文件名
  a.download = 'blockstudio-page.json'
  // 模拟点击，触发浏览器下载
  a.click()
  // 用来释放由URL.createObjectURL创建的临时内存链接，避免内存泄漏
  URL.revokeObjectURL(url)
  // 导出成功 = 已有备份，清掉脏标记
  markClean()
}

/** 文件选择 → 读文本 → 交给 store 校验导入 */
async function onImportFile(e: Event) {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file) return
  importSchema(await file.text())
  input.value = ''   // 清空，允许重复导入同一文件
}

function handleKeyDown(e: KeyboardEvent) {
  const mod = e.metaKey || e.ctrlKey
  if (!mod) return
  const target = e.target as HTMLElement || null
  // 焦点在输入框里时交给浏览器原生撤销，否则会撤销掉整个操作
  if (target && /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName)) return

  const key = e.key.toLowerCase()
  if (key === 'z' && !e.shiftKey) {
    e.preventDefault()
    undo()
  } else if (key === 'y' || (key === 'z' && e.shiftKey)) {
    e.preventDefault()
    redo()
  }
}

onMounted(() => {
  window.addEventListener('keydown', handleKeyDown)
})
onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})

</script>

<template>
  <div class="studio">
    <a href="#main-canvas" class="skip-link">跳到主画布</a>
    <div class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announcement }}</div>

    <header class="topbar">
      <div class="brand">
        <span class="logo">B</span>
        <div>
          <h1>BlockStudio</h1>
          <p>Schema 驱动的可视化搭建器 · 第 1 步</p>
        </div>
      </div>
      <div class="header-actions">
        <!-- 第 4 步新增 -->
        <div class="history-buttons" role="group" aria-label="撤销重做">
          <button :disabled="!canUndo" @click="undo" title="撤销 (⌘Z / Ctrl+Z)">↶</button>
          <button :disabled="!canRedo" @click="redo" title="重做 (⌘⇧Z / Ctrl+Y)">↷</button>
        </div>
        <div class="mode-switch" role="group" aria-label="视图切换">
          <RouterLink class="back-link" :to="{ name: 'pages' }">
            ← 页面列表
          </RouterLink>
          <span class="mode-current">编辑器</span>
          <RouterLink class="mode-link" :to="{ name: 'view', params: { id: pageId }, query: selectedId ? { block: selectedId } : undefined }">
            运行时预览 ↗
          </RouterLink>
        </div>
        <!-- as const 让TS把数组识别为字面量元组，保证mode = m类型安全 -->
        <!-- <button v-for="m in (['edit', 'runtime'] as const)" :key="m" role="tab" :aria-selected="mode === m"
          :class="{ active: mode === m }" @click="setMode(m)">
          {{ m === 'edit' ? '编辑器' : '运行时' }}
        </button> -->
      </div>
    </header>

    <div class="workspace">
      <!-- 左栏：组件库 + 数据预览 -->
      <!-- 左栏：组件库 / 图层（双 Tab）+ 数据预览 -->
      <aside class="panel left-panel">
        <!-- Tab 头：as const 保证 leftTab = t 的类型安全 -->
        <div class="panel-tabs" role="tablist" aria-label="左侧面板">
          <button v-for="t in (['library', 'layers', 'history'] as const)" :key="t" role="tab"
            :aria-selected="leftTab === t" :class="{ active: leftTab === t }" @click="leftTab = t">
            {{ { library: '组件库', layers: '图层', history: '历史' }[t] }}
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
        <section v-else-if="leftTab === 'layers'">
          <LayerPanel :blocks="schema.blocks" :selected-id="selectedId" :drop-index="dropIndex"
            @select="selectBlock($event)" @remove="removeBlock" @dragstart="handleBlockDragStart" @dragend="resetDrag"
            @dragover="handleDragOver" @drop="handleDrop" />
        </section>

        <!-- Tab3: 操作历史 -->
        <section v-else>
          <HistoryPanel />
        </section>

        <!-- Schema 数据预览保持不变 -->
        <section class="data-section">
          <button class="section-toggle" @click="showData = !showData" :aria-expanded="showData">
            Schema 数据 <span>{{ showData ? '▾' : '▸' }}</span>
          </button>
          <div class="data-actions">
            <button @click="exportSchema">导出 JSON</button>
            <label class="import-btn">
              导入 JSON
              <input type="file" accept="application/json,.json" @change="onImportFile" />
            </label>
          </div>

          <pre v-if="showData" class="json-view"><code>{{ schemaJson }}</code></pre>
        </section>
      </aside>


      <!-- 中栏：画布 -->
      <main id="main-canvas" class="canvas-area">
        <div class="canvas-header">
          <input class="page-title-input" :value="schema.meta.title" aria-label="页面标题"
            @input="renamePage(($event.target as HTMLInputElement).value)" />
          <span class="version-badge">schema v{{ schema.version }}</span>
        </div>
        <div class="canvas" @dragover.prevent="handleCanvasDragOver" @drop="handleCanvasDrop">
          <!-- v-for 改成带 index，拖拽需要知道块的数组下标 -->
          <template v-for="(block, index) in schema.blocks" :key="block.id">
            <!-- 插入指示线：画在这一行前面 -->
            <div v-if="dropIndex === index" class="drop-line" aria-hidden="true"></div>

            <div class="block-row" v-memo="[block, mode, block.id === selectedId, isDragging(index)]"
              :draggable="mode === 'edit'" :class="{ dragging: isDragging(index) }"
              @dragstart="handleBlockDragStart(index, $event)" @dragend="resetDrag"
              @dragover.prevent="handleDragOver(index)" @drop="handleDrop(index, $event)">
              <BlockRenderer :block="block" :mode="mode" :selected="selectedId === block.id"
                @select="selectBlock($event)" />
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
      <!-- 右栏：属性面板（选中什么就改什么） -->
      <aside class="panel right-panel">
        <PropertyPanel />

        <!-- <div class="concept-box">
          <h2>本步覆盖的概念</h2>
          <ul class="concept-list">
            <li><b>UGC 安全</b><span>safeUrl 白名单 + 插值转义 + 导入校验</span></li>
            <li><b>可访问性</b><span>aria-live 播报 + skip link + 键盘导航</span></li>
            <li><b>性能优化</b><span>v-memo + 不可变更新 + 图片懒加载</span></li>
            <li><b>向后兼容</b><span>v0→v1→v2 逐级迁移 + 坏数据降级</span></li>
          </ul>
        </div> -->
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

.mode-current {
  padding: 8px 18px;
  border-radius: 6px;
  background: #6366f1;
  color: #fff;
  font-size: 14px;
}

.mode-link {
  padding: 8px 18px;
  border-radius: 6px;
  color: #94a3b8;
  font-size: 14px;
  text-decoration: none;
}

.mode-link:hover {
  background: #334155;
  color: #a5b4fc;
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
  display: flex;
  gap: 4px;
  margin-bottom: 16px;
  border-bottom: 1px solid #334155;
}

.panel-tabs button {
  flex: 1;
  padding: 8px;
  font-size: 13px;
  color: #94a3b8;
  border-bottom: 2px solid transparent;
}

.panel-tabs button.active {
  color: #a5b4fc;
  border-bottom-color: #6366f1;
}

/* 拖放插入指示线 + 拖拽反馈 */
.drop-line {
  height: 2px;
  margin: 3px 0;
  border-radius: 2px;
  background: #6366f1;
  box-shadow: 0 0 8px rgba(99, 102, 241, .8);
}

.block-row.dragging {
  opacity: .4;
}

.concept-box {
  margin-top: 28px;
  padding-top: 20px;
  border-top: 1px solid #334155;
}

/* 顶栏历史按钮 */
.header-actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.history-buttons {
  display: flex;
  gap: 2px;
  background: #0f172a;
  border-radius: 8px;
  padding: 4px;
}

.history-buttons button {
  width: 34px;
  height: 30px;
  border-radius: 6px;
  color: #94a3b8;
  font-size: 18px;
  line-height: 1;
}

.history-buttons button:hover:not(:disabled) {
  background: #334155;
  color: #a5b4fc;
}

.history-buttons button:disabled {
  opacity: .3;
  cursor: not-allowed;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
}

.skip-link {
  position: absolute;
  left: -9999px;
  top: 0;
  z-index: 100;
  padding: 8px 16px;
  background: var(--primary);
  color: #fff;
  border-radius: 0 0 8px 0;
}

.skip-link:focus {
  left: 0;
}

.data-actions {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}

.data-actions button,
.import-btn {
  flex: 1;
  text-align: center;
  padding: 6px 8px;
  font-size: 12px;
  border: 1px solid var(--border);
  border-radius: 6px;
  color: var(--text-muted);
  cursor: pointer;
}

.import-btn input {
  display: none;
}

.back-link {
  padding: 8px 18px;
  border-radius: 6px;
  color: #3589ff;
  font-size: 13px;
  color: var(--text-muted);
  text-decoration: none;
}

.back-link:hover {
  background: #164e9b;
  color: #a5b4fc;
}

.page-title-input {
  font: inherit;
  font-size: 13px;
  color: var(--text);
  background: transparent;
  border: 1px solid transparent;
  border-radius: 4px;
  padding: 2px 6px;
  min-width: 240px;
}

.page-title-input:hover,
.page-title-input:focus {
  border-color: var(--border);
  outline: none;
}
</style>
