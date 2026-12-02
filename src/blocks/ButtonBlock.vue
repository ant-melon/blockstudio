<script setup lang="ts">
interface Props {
  label: string
  variant: 'primary' | 'outline'
}
defineProps<Props>()
</script>

<template>
  <button :class="['block-btn', variant]">{{ label }}</button>
</template>

<style scoped>
.block-btn {
  padding: 10px 24px;
  border-radius: 8px;
  font-weight: 600;
  margin: 4px 0 12px;
}
.primary { background: #6366f1; color: #fff; }
.outline { border: 1px solid #6366f1; color: #a5b4fc; }
</style>
