<script setup lang="ts">
/**
 * 页面列表 —— 多页面管理的入口
 * 只做三件事：列出页面、新建页面、删除页面。
 * 所有数据操作都走 store，组件里没有一行 localStorage。
 */
import { storeToRefs } from 'pinia'
import { useRouter, RouterLink } from 'vue-router'
import { useEditorStore } from '../stores/editor'

const store = useEditorStore()
const router = useRouter()
const { pageList, announcement } = storeToRefs(store)

/** 新建后直接跳进编辑器，少一次点击 */
function onCreate() {
    const id = store.createPage()
    router.push({ name: 'edit', params: { id } })
}

function onDelete(id: string, title: string) {
    if (!confirm(`确定删除页面「${title}」？此操作不可撤销。`)) return
    store.deletePage(id)
}
</script>

<template>
    <div class="list-page">
        <a href="#page-grid" class="skip-link">跳到页面列表</a>
        <div class="sr-only" role="status" aria-live="polite">{{ announcement }}</div>

        <header class="list-header">
            <div>
                <p class="eyebrow">BlockStudio</p>
                <h1>我的页面</h1>
                <p class="subtitle">共 {{ pageList.length }} 个页面 · 数据保存在本机浏览器</p>
            </div>
            <button class="create-btn" @click="onCreate">＋ 新建页面</button>
        </header>

        <main id="page-grid" class="grid">
            <article v-for="page in pageList" :key="page.id" class="card">
                <h2>{{ page.title || '未命名页面' }}</h2>
                <p class="meta">
                    {{ page.blockCount }} 个块 · <code>{{ page.id }}</code>
                </p>
                <div class="card-actions">
                    <RouterLink class="action primary" :to="{ name: 'edit', params: { id: page.id } }">
                        编辑
                    </RouterLink>
                    <RouterLink class="action" :to="{ name: 'view', params: { id: page.id } }">
                        预览
                    </RouterLink>
                    <button class="action danger" @click="onDelete(page.id, page.title)">删除</button>
                </div>
            </article>

            <p v-if="pageList.length === 0" class="empty">还没有页面，点右上角新建一个吧。</p>
        </main>
    </div>
</template>

<style scoped>
.list-page {
    min-height: 100vh;
    max-width: 980px;
    margin: 0 auto;
    padding: 40px 20px;
}

.list-header {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 24px;
    border-bottom: 1px solid var(--border);
}

.eyebrow {
    font-size: 12px;
    color: var(--primary);
    letter-spacing: .1em;
    margin: 0 0 6px;
}

.list-header h1 {
    font-size: 26px;
    margin: 0;
}

.subtitle {
    font-size: 12px;
    color: var(--text-muted);
    margin: 6px 0 0;
}

.create-btn {
    padding: 10px 18px;
    border-radius: 8px;
    background: var(--primary);
    color: #fff;
    font-size: 14px;
    white-space: nowrap;
}

.create-btn:hover {
    filter: brightness(1.1);
}

.grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
    gap: 16px;
    padding-top: 24px;
}

.card {
    padding: 18px;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    display: grid;
    gap: 12px;
}

.card:hover {
    border-color: var(--primary);
}

.card h2 {
    font-size: 15px;
    margin: 0;
}

.meta {
    font-size: 11px;
    color: var(--text-muted);
    margin: 0;
}

.meta code {
    color: #a5b4fc;
}

.card-actions {
    display: flex;
    gap: 8px;
}

.action {
    flex: 1;
    text-align: center;
    padding: 7px 10px;
    font-size: 12px;
    border: 1px solid var(--border);
    border-radius: 6px;
    color: var(--text-muted);
    text-decoration: none;
}

.action:hover {
    border-color: var(--primary);
    color: var(--text);
}

.action.primary {
    background: rgba(99, 102, 241, .15);
    color: #c7d2fe;
    border-color: #4338ca;
}

.action.danger:hover {
    border-color: #b91c1c;
    color: #fca5a5;
}

.empty {
    color: var(--text-muted);
    text-align: center;
    padding: 60px 0;
    grid-column: 1 / -1;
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
