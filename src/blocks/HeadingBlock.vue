<script setup lang="ts">
interface Props {
  text: string
  level: 1 | 2 | 3
  color: string
}
// 这几个blocks组件：只接收props，只渲染DOM。它们不emit事件、不读全局状态
// 这种【哑组件（Dump Component）】的设计让它们极易复用和测试 -- 编辑器外壳的逻辑全部交给渲染器处理

// 声明组件接收哪些 props，类型为 Props 接口
// 是<script setup>的编译宏（不是运行时函数，不需要import），在编译阶段会被转换为普通的 props 定义
// 模板里可以直接用text、level、color，不用写props.text、props.level、props.color
defineProps<Props>()
</script>

<template>
  <h1 v-if="level === 1" :style="{ color }">{{ text }}</h1>
  <h2 v-else-if="level === 2" :style="{ color }">{{ text }}</h2>
  <h3 v-else :style="{ color }">{{ text }}</h3>
</template>

<style scoped>
h1, h2, h3 { margin: 0 0 12px; line-height: 1.3; }
h1 { font-size: 34px; }
h2 { font-size: 26px; }
h3 { font-size: 20px; }
</style>
