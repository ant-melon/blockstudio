<script setup lang="ts">
interface Props {
  style: 'solid' | 'dashed'
}
defineProps<Props>()
</script>

<template>
  <hr :class="style" />
</template>

<style scoped>
hr { border: none; border-top: 1px solid #475569; margin: 16px 0; }
hr.dashed { border-top-style: dashed; }
</style>
