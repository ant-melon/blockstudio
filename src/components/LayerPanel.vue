<script setup lang="ts">
/**
 * 图层面板（2.3）
 * 定位：哑组件（Dumb Component）
 * - 只收 props、只通过 emit 向外抛出 事件，不持有状态、不直接改 schema
 * - 所有修改都交给父组件 App.vue，这样第 4 步加撤销/重做时，
 *   只需在父层统一记录快照，不用在每个组件里埋点
 */
import type { Block } from '../types/schema'
import { BLOCK_LIBRARY } from '../types/schema'

// 所有数据都由父组件传进来，图层自己不存副本
const props = defineProps<{
  blocks: Block[]            // 块列表，数组顺序 = 图层从下到上的顺序
  selectedId: string | null  // 当前选中的块 id
  dropIndex: number | null   // 插入指示线的位置，null 表示不显示
}>()

// 定义向外抛出的事件，图层所有交互都变成事件交给父组件
const emit = defineEmits<{
  select: [id: string]                      // 点行 → 选中
  remove: [id: string]                      // 点 × → 删除
  dragstart: [index: number, e: DragEvent]  // 开始拖某行，带上下标和原生事件
  dragend: []                               // 拖动结束（按 ESC 取消也会触发）
  dragover: [index: number]                 // 悬停在某行上方
  drop: [index: number, e: DragEvent]       // 在某行位置放下
}>()

/** 图标和名字从组件库元数据取，避免在这里维护第二份映射表 */
function iconOf(type: Block['type']): string {
  return BLOCK_LIBRARY.find((m) => m.type === type)?.icon ?? '?'
}
function labelOf(type: Block['type']): string {
  return BLOCK_LIBRARY.find((m) => m.type === type)?.label ?? type
}

/**
 * 生成每行的摘要文字。
 * 用 switch + block.type 做「判别联合收窄」：
 * TS 看到 case 'heading' 就知道 block 是 HeadingBlock，props.text 必然存在。
 */
function summarize(block: Block): string {
  switch (block.type) {
    case 'heading': return block.props.text
    case 'text': return block.props.content
    case 'button': return block.props.label
    case 'divider': return '—'
    case 'image': return block.props.alt
  }
}

/**
 * 注意：这里不用模板上的 @dragover.prevent。
 * 因为这是自定义组件，emit 出来的第一个参数是 index（数字），
 * .prevent 修饰符会对「第一个参数」调 preventDefault —— 对数字调用会失效。
 * 所以在函数内部显式对原生 DragEvent 调 preventDefault。
 * 不加这行，drop 事件永远不会触发（HTML5 拖放的硬性规定，dragouver必须preven Default，drop才会触发）。
 */
function onDragOver(index: number, e: DragEvent) {
  e.preventDefault()
  emit('dragover', index)
}
</script>

<template>
  <div class="layer-panel">
    <p class="hint">拖动行可排序 · 点行可选中</p>

    <div v-if="props.blocks.length === 0" class="layer-empty">
      还没有块，从组件库拖一个进来
    </div>

    <template v-for="(block, index) in props.blocks" :key="block.id">
      <!-- 插入指示线：dropIndex === index 表示「插到这一行前面」 -->
      <div v-if="props.dropIndex === index" class="drop-line" aria-hidden="true"></div>

      <div
        class="layer-row"
        :class="{ selected: block.id === props.selectedId }"
        draggable="true"
        role="button"
        tabindex="0"
        :aria-label="`选中${labelOf(block.type)}：${summarize(block)}`"
        @click="emit('select', block.id)"
        @keydown.enter="emit('select', block.id)"
        @dragstart="emit('dragstart', index, $event)"
        @dragend="emit('dragend')"
        @dragover="onDragOver(index, $event)"
        @drop="emit('drop', index, $event)"
      >
        <span class="drag-handle" aria-hidden="true">⠿</span>
        <span class="layer-icon" aria-hidden="true">{{ iconOf(block.type) }}</span>
        <span class="layer-name">
          {{ labelOf(block.type) }}
          <small>{{ summarize(block) }}</small>
        </span>
        <button
          class="layer-remove"
          :aria-label="`删除${labelOf(block.type)}`"
          title="删除"
          @click.stop="emit('remove', block.id)"
        >×</button>
      </div>
    </template>

    <!-- 末尾指示线：拖到列表最下方时显示 -->
    <div v-if="props.dropIndex === props.blocks.length" class="drop-line" aria-hidden="true"></div>
  </div>
</template>

<style scoped>
.layer-panel { display: grid; gap: 6px; }
.hint { font-size: 12px; color: #64748b; margin: 0 0 4px; }
.layer-empty { font-size: 12px; color: #475569; padding: 20px 8px; text-align: center; }
.layer-row {
  display: flex; align-items: center; gap: 8px; padding: 8px;
  background: #0f172a; border: 1px solid #334155; border-radius: 6px;
  font-size: 13px; cursor: grab; transition: border-color .15s, background .15s;
}
.layer-row:hover { border-color: #6366f1; }
.layer-row.selected { border-color: #818cf8; background: rgba(99,102,241,.15); }
.layer-row:focus-visible { outline: 2px solid #818cf8; outline-offset: 1px; }
.drag-handle { color: #475569; font-size: 14px; cursor: grab; }
.layer-icon {
  display: grid; place-items: center; width: 22px; height: 22px;
  border-radius: 4px; background: #334155; color: #a5b4fc; font-size: 11px;
}
.layer-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.layer-name small { display: block; color: #64748b; font-size: 11px; }
.layer-remove { color: #64748b; font-size: 16px; padding: 0 4px; }
.layer-remove:hover { color: #fca5a5; }
.drop-line {
  height: 2px; margin: 2px 0; border-radius: 2px;
  background: #6366f1; box-shadow: 0 0 8px rgba(99,102,241,.8);
}
</style>
