<script setup lang="ts">
interface Props {
  content: string
  fontSize: number
}
defineProps<Props>()
</script>

<template>
  <p :style="{ fontSize: fontSize + 'px' }">{{ content }}</p>
</template>

<style scoped>
p { margin: 0 0 12px; color: #cbd5e1; line-height: 1.7; }
</style>
