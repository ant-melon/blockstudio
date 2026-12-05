<script setup lang="ts">
/**
 * 运行时视图 —— 对应 /view/:id
 * 第 6 步：按 id 加载对应页面，id 不存在回列表页。
 */
import { computed, watch } from 'vue'
import { useRoute, useRouter, RouterLink } from 'vue-router'
import { storeToRefs } from 'pinia'
import { useEditorStore } from '../stores/editor'
import BlockRenderer from '../components/BlockRenderer.vue'

const store = useEditorStore()
const route = useRoute()
const router = useRouter()

const pageId = computed(() => String(route.params.id ?? 'demo'))

// 先加载页面，再切运行时模式，避免首帧渲染到别的页面
watch(pageId, (id) => {
    if (!store.hasPage(id)) {
        router.replace({ name: 'pages' })
        return
    }
    store.loadPage(id)
}, { immediate: true })

store.setMode('runtime')

const { schema, announcement } = storeToRefs(store)
</script>


<template>
    <div class="runtime">
        <a href="#runtime-content" class="skip-link">跳到正文</a>
        <div class="sr-only" role="status" aria-live="polite">{{ announcement }}</div>

        <header class="runtime-header">
            <RouterLink class="edit-link" :to="{ name: 'pages' }">页面列表</RouterLink>
            <div>
                <p class="eyebrow">BlockStudio · 运行时视图</p>
                <h1>{{ schema.meta.title }}</h1>
            </div>
            <RouterLink class="edit-link" :to="{ name: 'edit', params: { id: pageId } }">
                返回编辑
            </RouterLink>
        </header>

        <main id="runtime-content" class="runtime-canvas">
            <!-- 显式传 mode="runtime"，不依赖 store 状态， Structural 上更安全 -->
            <BlockRenderer v-for="block in schema.blocks" :key="block.id" :block="block" mode="runtime" />
            <p v-if="schema.blocks.length === 0" class="empty">这个页面还没有内容。</p>
        </main>

        <footer class="runtime-footer">
            当前页面：<code>#/view/{{ pageId }}</code> · schema v{{ schema.version }}
        </footer>
    </div>
</template>

<style scoped>
.runtime {
    min-height: 100vh;
    max-width: 760px;
    margin: 0 auto;
    padding: 32px 20px;
}

.runtime-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 20px;
    border-bottom: 1px solid var(--border);
}

.eyebrow {
    font-size: 12px;
    color: var(--primary);
    letter-spacing: .08em;
    margin: 0 0 6px;
}

.runtime-header h1 {
    font-size: 22px;
}

.edit-link {
    padding: 8px 14px;
    border: 1px solid var(--border);
    border-radius: 8px;
    color: var(--text-muted);
    font-size: 13px;
    text-decoration: none;
    white-space: nowrap;
}

.edit-link:hover {
    border-color: var(--primary);
    color: var(--text);
}

.runtime-canvas {
    padding: 32px 0;
}

.empty {
    color: var(--text-muted);
    text-align: center;
    padding: 60px 0;
}

.runtime-footer {
    border-top: 1px solid var(--border);
    padding-top: 16px;
    font-size: 12px;
    color: var(--text-muted);
}

.runtime-footer code {
    color: #a5b4fc;
}

.skip-link {
    position: absolute;
    left: -9999px;
    top: 0;
    z-index: 100;
    padding: 8px 16px;
    background: var(--primary);
    color: #fff;
    border-radius: 0 0 8px 0;
}

.skip-link:focus {
    left: 0;
}

.sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0, 0, 0, 0);
    white-space: nowrap;
    border: 0;
}
</style>
