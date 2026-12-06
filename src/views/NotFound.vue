<script setup lang="ts">
/**
 * 404 页面 —— 路由兜底。
 * 用 useRoute 拿到实际输入的路径，方便用户确认自己敲错了哪里。
 */
import { computed } from 'vue'
import { useRoute, RouterLink } from 'vue-router'

const route = useRoute()
const attemptedPath = computed(() => route.fullPath)
</script>

<template>
    <div class="not-found">
        <p class="code">404</p>
        <h1>这个页面不存在</h1>
        <p class="detail">
            没有找到 <code>{{ attemptedPath }}</code><br />
            可能是链接复制不完整，或者页面已被删除。
        </p>
        <RouterLink class="home-link" :to="{ name: 'pages' }">← 返回页面列表</RouterLink>
    </div>
</template>

<style scoped>
.not-found {
    min-height: 100vh;
    display: grid;
    place-content: center;
    justify-items: center;
    text-align: center;
    gap: 12px;
    padding: 24px;
}

.code {
    font-size: 88px;
    font-weight: 800;
    line-height: 1;
    margin: 0;
    color: var(--primary);
    opacity: .85;
}

h1 {
    font-size: 22px;
    margin: 0;
}

.detail {
    font-size: 13px;
    color: var(--text-muted);
    line-height: 1.8;
    margin: 0 0 8px;
}

.detail code {
    color: #a5b4fc;
    word-break: break-all;
}

.home-link {
    padding: 10px 20px;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text);
    text-decoration: none;
    font-size: 14px;
}

.home-link:hover {
    border-color: var(--primary);
    color: #a5b4fc;
}
</style>
