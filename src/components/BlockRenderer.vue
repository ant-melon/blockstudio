<script setup lang="ts">
/**
 * 通用渲染器 —— 编辑器和运行时共用同一个组件
 *
 * 核心： <component :is="..." v-bind="..." />
 *   :is   → 决定渲染哪个 Vue 组件（来自注册表）
 *   v-bind → 把 props 对象展开传给组件
 *
 * 编辑/运行时分离的体现：
 *   - mode='runtime'：只渲染块本身（给最终用户看）
 *   - mode='edit'：外面套一层选中框（给编辑者看）
 * 两种模式读的是同一份 schema 数据，只是「外壳」不同。
 */
import { computed } from 'vue'
import { blockComponents } from '../blocks/registry'
import type { Block } from '../types/schema'

const props = defineProps<{
  block: Block // 要渲染的块数据
  mode?: 'edit' | 'runtime' // 编译态 or 运行时（可选），默认是运行时
  selected?: boolean // 是否被选中（可选），编辑态下才用
}>()

// 子组件调用emit事件，父组件监听事件 ,TS会检查类型参数对不对
const emit = defineEmits<{
  select: [id: string] // 选中事件，payload是块id，编辑态下才用，方括号表示payload参数类型
}>()

// 动态组件的全部魔法：props.block.type是字符串（如'heading'），去注册表里找对应的组件
// computed是计算属性，只有props.block.type变了，才会重新计算component，不浪费性能
const component = computed(() => blockComponents[props.block.type])
</script>

<template>
  <!-- 运行时：纯渲染，没有编辑外壳 -->
  <!-- Vue内置的动态组件标签，:is接收一个组件对象，Vue就渲染它。这是【数据决定渲染什么】的终极体现 -- 渲染器没有任何if(type === 'heading')的硬编码分支 -->
  <!-- v-bind="block.props" 把props对象展开传给组件。这就是【scheme的props直接对应组件的props】-->
    <component :is="component" v-bind="block.props" v-if="mode === 'runtime'" />

  <!-- 编辑态：套一层可点击、可选中的外壳 -->
   <!-- .stop阻止事件冒泡，防止点击冒泡到父元素。防止点子块时误触发父级的选中逻辑 -->
  <div
    v-else
    class="block-wrapper"
    :class="{ selected }"
    @click.stop="emit('select', block.id)"
    role="button"
    tabindex="0"
    :aria-label="`选中${block.type}块`"
    @keydown.enter="emit('select', block.id)"
  >
    <span class="block-tag">{{ block.type }}</span>
    <component :is="component" v-bind="block.props" />
  </div>
</template>

<!-- 样式只作用于当前组件的DOM。Vue会给元素加一个data-v-xxx属性做隔离 -->
<style scoped>
.block-wrapper {
  position: relative;
  padding: 12px;
  border: 1px dashed transparent;
  border-radius: 8px;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
}
.block-wrapper:hover { border-color: #475569; }
.block-wrapper.selected {
  border-color: #6366f1;
  border-style: solid;
  background: rgba(99, 102, 241, 0.08);
}
.block-wrapper:focus-visible { outline: 2px solid #818cf8; outline-offset: 2px; }
.block-tag {
  position: absolute;
  top: -9px;
  left: 10px;
  font-size: 10px;
  padding: 1px 6px;
  border-radius: 4px;
  background: #334155;
  color: #94a3b8;
  opacity: 0;
  transition: opacity 0.15s;
}
.block-wrapper:hover .block-tag,
.block-wrapper.selected .block-tag { opacity: 1; }
</style>
