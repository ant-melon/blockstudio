<script setup lang="ts">
/**
 * 第 1 步：Schema 驱动的动态渲染
 * 核心知识点：内容数据模型 · 动态组件 · 编辑/运行时分离 · 向后兼容
 */
import { ref, computed } from 'vue'
import BlockRenderer from './components/BlockRenderer.vue'
import { BLOCK_LIBRARY, createBlock, migrateSchema, SCHEMA_VERSION } from './types/schema'
import type { BlockType, PageSchema } from './types/schema'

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
const schema = ref<PageSchema>(migrateSchema(initialData))

// 当前模式：edit 编辑器 / runtime 运行时
const mode = ref<'edit' | 'runtime'>('edit')
const selectedId = ref<string | null>(null)
const showData = ref(true)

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
        <button
          v-for="m in (['edit', 'runtime'] as const)"
          :key="m"
          role="tab"
          :aria-selected="mode === m"
          :class="{ active: mode === m }"
          @click="mode = m"
        >
          {{ m === 'edit' ? '编辑器' : '运行时' }}
        </button>
      </div>
    </header>

    <div class="workspace">
      <!-- 左栏：组件库 + 数据预览 -->
      <aside class="panel left-panel">
        <section>
          <h2>组件库</h2>
          <p class="hint">点击添加（第 2 步会改成拖拽）</p>
          <div class="library">
            <button
              v-for="item in BLOCK_LIBRARY"
              :key="item.type"
              class="lib-item"
              @click="addBlock(item.type)"
            >
              <span class="lib-icon">{{ item.icon }}</span>
              {{ item.label }}
            </button>
          </div>
        </section>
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
        <div class="canvas">
          <!-- 用template包起来，它本身不产生真实DOM节点 -->
          <template v-for="block in schema.blocks" :key="block.id">
            <div class="block-row">
              <!-- 接收子组件的emit，$event就是payload（块id） 模板里直接写赋值表达式，简洁-->
              <BlockRenderer
                :block="block"
                :mode="mode"
                :selected="selectedId === block.id"
                @select="selectedId = $event"
              />
              <button
                v-if="mode === 'edit'"
                class="remove-btn"
                @click="removeBlock(block.id)"
                :aria-label="`删除${block.type}块`"
                title="删除"
              >×</button>
            </div>
          </template>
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
.studio { min-height: 100vh; display: flex; flex-direction: column; }
.topbar {
  display: flex; align-items: center; justify-content: space-between;
  padding: 16px 24px; border-bottom: 1px solid #334155; background: #1e293b;
}
.brand { display: flex; align-items: center; gap: 12px; }
.logo {
  display: grid; place-items: center; width: 40px; height: 40px;
  border-radius: 10px; background: #6366f1; font-size: 22px; font-weight: 700;
}
.brand h1 { font-size: 18px; margin: 0; }
.brand p { font-size: 12px; color: #94a3b8; margin: 2px 0 0; }
.mode-switch { display: flex; background: #0f172a; border-radius: 8px; padding: 4px; }
.mode-switch button {
  padding: 8px 18px; border-radius: 6px; color: #94a3b8; font-size: 14px;
}
.mode-switch button.active { background: #6366f1; color: #fff; }
.workspace { flex: 1; display: grid; grid-template-columns: 260px 1fr 260px; gap: 0; }
.panel { padding: 20px; background: #1e293b; overflow-y: auto; max-height: calc(100vh - 73px); }
.left-panel { border-right: 1px solid #334155; }
.right-panel { border-left: 1px solid #334155; }
.panel h2 { font-size: 14px; margin: 0 0 8px; color: #e2e8f0; }
.hint { font-size: 12px; color: #64748b; margin: 0 0 14px; }
.library { display: grid; gap: 8px; margin-bottom: 24px; }
.lib-item {
  display: flex; align-items: center; gap: 10px; padding: 10px 12px;
  background: #0f172a; border: 1px solid #334155; border-radius: 8px;
  font-size: 14px; text-align: left; transition: border-color 0.15s;
}
.lib-item:hover { border-color: #6366f1; }
.lib-icon {
  display: grid; place-items: center; width: 24px; height: 24px;
  border-radius: 5px; background: #334155; font-size: 12px; color: #a5b4fc;
}
.section-toggle {
  display: flex; justify-content: space-between; width: 100%;
  font-size: 14px; color: #e2e8f0; margin-bottom: 10px;
}
.json-view {
  background: #0f172a; border: 1px solid #334155; border-radius: 8px;
  padding: 12px; font-size: 11px; line-height: 1.5; color: #86efac;
  overflow: auto; max-height: 320px; font-family: ui-monospace, monospace;
}
.canvas-area { padding: 20px 32px; overflow-y: auto; }
.canvas-header {
  display: flex; align-items: center; justify-content: space-between;
  font-size: 13px; color: #94a3b8; margin-bottom: 12px;
}
.version-badge {
  padding: 3px 10px; border-radius: 12px; background: #334155;
  font-size: 11px; color: #a5b4fc;
}
.canvas {
  min-height: 400px; background: #0f172a; border: 1px solid #334155;
  border-radius: 12px; padding: 24px;
}
.block-row { display: flex; align-items: flex-start; gap: 8px; }
.block-row > :first-child { flex: 1; min-width: 0; }
.remove-btn {
  width: 28px; height: 28px; border-radius: 6px; color: #64748b;
  font-size: 20px; line-height: 1; flex-shrink: 0;
}
.remove-btn:hover { background: #7f1d1d; color: #fecaca; }
.canvas-empty { text-align: center; color: #64748b; padding: 80px 0; }
.mode-note { font-size: 12px; color: #64748b; text-align: center; margin-top: 12px; }
.concept-list { list-style: none; display: grid; gap: 14px; }
.concept-list li { display: grid; gap: 2px; }
.concept-list b { font-size: 13px; color: #e2e8f0; }
.concept-list span { font-size: 12px; color: #64748b; }
.tip {
  margin-top: 24px; padding: 14px; border-radius: 10px;
  background: rgba(99, 102, 241, 0.1); border: 1px solid #4338ca;
}
.tip b { font-size: 13px; color: #a5b4fc; }
.tip p { font-size: 12px; color: #94a3b8; margin: 8px 0 0; line-height: 1.7; }
@media (max-width: 1000px) {
  .workspace { grid-template-columns: 1fr; }
  .panel { max-height: none; border: none !important; }
}
</style>
