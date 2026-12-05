<script setup lang="ts">
/**
 * 属性面板（第 3 步）
 * 成熟搭建器的「灵魂」：选中什么，就给什么的可编辑表单。
 *
 * 数据流：用户输入 → action → store 里的 schema → 画布实时更新
 * 注意它不 emit 任何事件，也不持有表单状态——
 * 表单值直接读 store 的 selectedBlock，改完立刻写回，没有「保存」按钮。
 */
import { computed } from 'vue'
import { storeToRefs } from 'pinia'
import { useEditorStore } from '../stores/editor'
import { BLOCK_FIELDS } from '../types/fields'
import type { FieldSchema } from '../types/fields'

const store = useEditorStore()
// storeToRefs 保持 ref 的响应式；直接解构 store 会丢失响应性
const { selectedBlock } = storeToRefs(store)

/** 当前块类型对应的字段配置 */
const fields = computed<FieldSchema[]>(() =>
  selectedBlock.value ? BLOCK_FIELDS[selectedBlock.value.type] : []
)

/**
 * 读取某个属性的当前值。
 * props 是判别联合类型，用动态 key 访问时 TS 无法证明键存在，
 * 所以断言成 Record<string, unknown>。
 */
function valueOf(key: string): string | number {
    // 类型断言：因为不同区块的props结构不一样，TS不允许直接用动态字符串key去取值，断言之后就可以用props?.[key]取值了
  const props = selectedBlock.value?.props as Record<string, unknown> | undefined
  const value = props?.[key]
  return typeof value === 'number' ? value : String(value ?? '')
}

/** 写回属性：根据原值类型决定要不要转成数字 */
function update(key: string, raw: string | number) {
  const block = selectedBlock.value
  if (!block) return

  // block.props 是判别联合类型，用动态 key 访问时 TS 无法证明键存在，直接写block.props[key]会报错
  // 所以断言成 Record<string, unknown>，这样[key]动态访问就合法了
  const original = (block.props as Record<string, unknown>)[key]
  const value = typeof original === 'number' ? Number(raw) : raw
  // 第 4 步：加第三个参数mergeKey -- 同一个块的同一个字段，800ms内连续输入合并为一步
  store.updateBlockProps(block.id, { [key]: value }, `props:${block.id}:${key}`)
}
</script>

<template>
  <div class="property-panel">
    <h2>属性面板</h2>

    <!-- 未选中：空状态引导 -->
    <div v-if="!selectedBlock" class="empty-state">
      <p>未选中任何块</p>
      <small>点击画布上的块，或从图层面板选择</small>
    </div>

    <!-- 选中：按字段配置动态渲染表单 -->
    <div v-else class="fields">
      <p class="current-block">
        当前块：<b>{{ selectedBlock.type }}</b>
        <code>{{ selectedBlock.id.slice(0, 18) }}…</code>
      </p>

      <div v-for="field in fields" :key="field.key" class="field">
        <label :for="`f-${field.key}`">{{ field.label }}</label>

        <!-- 多行文本 -->
        <textarea
          v-if="field.type === 'textarea'"
          :id="`f-${field.key}`"
          :value="valueOf(field.key)"
          rows="4"
          @input="update(field.key, ($event.target as HTMLTextAreaElement).value)"
        ></textarea>

        <!-- 下拉选择 -->
        <select
          v-else-if="field.type === 'select'"
          :id="`f-${field.key}`"
          :value="valueOf(field.key)"
          @change="update(field.key, ($event.target as HTMLSelectElement).value)"
        >
          <option v-for="opt in field.options" :key="String(opt.value)" :value="opt.value">
            {{ opt.label }}
          </option>
        </select>

        <!-- 数字 -->
        <input
          v-else-if="field.type === 'number'"
          :id="`f-${field.key}`"
          type="number"
          :value="valueOf(field.key)"
          @input="update(field.key, ($event.target as HTMLInputElement).value)"
        />

        <!-- 颜色 -->
        <input
          v-else-if="field.type === 'color'"
          :id="`f-${field.key}`"
          type="color"
          :value="valueOf(field.key)"
          @input="update(field.key, ($event.target as HTMLInputElement).value)"
        />

        <!-- 普通文本（兜底） -->
        <input
          v-else
          :id="`f-${field.key}`"
          type="text"
          :value="valueOf(field.key)"
          @input="update(field.key, ($event.target as HTMLInputElement).value)"
        />
      </div>

      <p class="hint-text">修改后画布实时更新，左侧 JSON 同步变化</p>
    </div>
  </div>
</template>

<style scoped>
.property-panel h2 { font-size: 14px; margin: 0 0 14px; color: #e2e8f0; }
.empty-state { padding: 20px 8px; text-align: center; color: #64748b; }
.empty-state p { margin: 0 0 6px; font-size: 13px; }
.empty-state small { font-size: 11px; color: #475569; }
.fields { display: grid; gap: 14px; }
.current-block { font-size: 12px; color: #94a3b8; margin: 0 0 4px; }
.current-block b { color: #a5b4fc; }
.current-block code { display: block; font-size: 10px; color: #475569; margin-top: 3px; }
.field { display: grid; gap: 6px; }
.field label { font-size: 12px; color: #cbd5e1; }
.field input, .field textarea, .field select {
  width: 100%; padding: 8px 10px; font-size: 13px;
  background: #0f172a; color: #e2e8f0;
  border: 1px solid #334155; border-radius: 6px;
  box-sizing: border-box;
}
.field input:focus, .field textarea:focus, .field select:focus {
  outline: none; border-color: #6366f1;
}
.field input[type="color"] { height: 36px; padding: 3px; cursor: pointer; }
.field textarea { resize: vertical; line-height: 1.5; }
.hint-text { font-size: 11px; color: #475569; margin: 4px 0 0; line-height: 1.6; }
</style>
