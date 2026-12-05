<script setup lang="ts">
/**
 * 图片块（第 5 步：安全 + 性能）
 * 双重防线：
 * - 渲染前用 safeUrl 过滤 src，即使数据已经存进 localStorage 也不信任
 * - loading="lazy" + decoding="async" 让浏览器延迟加载、异步解码，长页面首屏更快
 */
import { computed } from 'vue';
import { safeUrl } from '../utils/sanitize';

interface Props {
  src: string
  alt: string
  width: number
  loading?: 'lazy' | 'eager'
}
const props = defineProps<Props>()

/** 任何来自schema的URL都必须过白名单；computed缓存结果 */
const safeSrc = computed(() => safeUrl(props.src))
</script>

<template>
  <img v-if="safeSrc" :src="safeSrc"  :alt="alt" :loading="loading ?? 'lazy'" decoding="async" :style="{ width: width + 'px', maxWidth: '100%' }" />
  <!-- 被拦截时给出可见反馈，而不是静默渲染一个坏图 -->
  <p v-else class="blocked">已拦截不安全的图片地址</p>
</template>

<style scoped>
img { display: block; border-radius: 10px; margin: 8px 0 16px; }
.blocked {
  padding: 12px; border: 1px dashed #7f1d1d; color: #fca5a5;
  font-size: 12px; border-radius: 8px; margin: 8px 0 16px;
}
</style>
