<script setup lang="ts">
/**
 * 操作历史面板（第 4 步）
 * 展示 cursor 时间线，支持点击任意一步跳转。
 * 直接用 store，不通过 props —— 这是 Pinia 相比 props/emit 的优势。
 */
import { storeToRefs } from 'pinia'
import { useEditorStore } from '../stores/editor'

const store = useEditorStore()
const { history, cursor, canUndo, canRedo } = storeToRefs(store)
</script>

<template>
  <div class="history-panel">
    <div class="history-head">
      <h2>操作历史</h2>
      <span class="counter">{{ cursor + 1 }} / {{ history.length }}</span>
    </div>

    <div class="history-actions">
      <button :disabled="!canUndo" @click="store.undo()" title="撤销 (⌘Z / Ctrl+Z)">↶ 撤销</button>
      <button :disabled="!canRedo" @click="store.redo()" title="重做 (⌘⇧Z / Ctrl+Y)">↷ 重做</button>
    </div>

    <ol class="timeline">
      <li v-for="(entry, i) in history" :key="i">
        <button
          class="history-item"
          :class="{ current: i === cursor, future: i > cursor }"
          :aria-current="i === cursor ? 'step' : undefined"
          :title="`跳转到第 ${i} 步：${entry.label}`"
          @click="store.jumpTo(i)"
        >
          <span class="dot" aria-hidden="true"></span>
          <span class="label">{{ entry.label }}</span>
          <span class="idx">#{{ i }}</span>
        </button>
      </li>
    </ol>

    <p class="hint">点任意一步跳转；跳转后继续编辑，会丢弃后面的记录</p>
  </div>
</template>

<style scoped>
.history-panel { display: grid; gap: 10px; }
.history-head { display: flex; align-items: center; justify-content: space-between; }
.history-head h2 { font-size: 14px; margin: 0; color: #e2e8f0; }
.counter { font-size: 11px; color: #64748b; }
.history-actions { display: flex; gap: 6px; }
.history-actions button {
  flex: 1; padding: 8px; font-size: 12px; border-radius: 6px;
  background: #0f172a; color: #cbd5e1; border: 1px solid #334155;
}
.history-actions button:hover:not(:disabled) { border-color: #6366f1; color: #a5b4fc; }
.history-actions button:disabled { opacity: .35; cursor: not-allowed; }
.timeline { list-style: none; margin: 0; padding: 0; display: grid; gap: 3px; }
.history-item {
  display: flex; align-items: center; gap: 8px; width: 100%;
  padding: 7px 9px; font-size: 12px; text-align: left;
  background: transparent; border-radius: 6px; color: #94a3b8;
}
.history-item:hover { background: rgba(99, 102, 241, .1); }
.history-item.current { background: rgba(99, 102, 241, .18); color: #e0e7ff; }
.history-item.future { opacity: .4; }
.dot { width: 7px; height: 7px; border-radius: 50%; background: #475569; flex-shrink: 0; }
.history-item.current .dot { background: #818cf8; }
.label { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.idx { font-size: 10px; color: #475569; font-family: ui-monospace, monospace; }
.hint { font-size: 11px; color: #475569; margin: 4px 0 0; line-height: 1.6; }
</style>
