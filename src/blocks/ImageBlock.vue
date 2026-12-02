<script setup lang="ts">
interface Props {
  src: string
  alt: string
  width: number
}
defineProps<Props>()
</script>

<template>
  <img :src="src" :alt="alt" :style="{ width: width + 'px', maxWidth: '100%' }" />
</template>

<style scoped>
img { display: block; border-radius: 10px; margin: 8px 0 16px; }
</style>
