<script setup lang="ts">
/**
 * 图库选图弹窗
 *
 * 覆盖的 axios 相关点：
 * - loading / error / empty 三态渲染
 * - AbortController 取消在途请求（关闭弹窗、连续翻页时避免竞态）
 * - 错误文案由 request.ts 统一给出，组件不解析 AxiosError
 *
 * 关于搜索：Picsum 只提供 /v2/list 翻页，没有搜索接口，
 * 所以这里的「筛选」是按作者名在前端过滤当前页，不做假的搜索框承诺。
 */
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { fetchPhotos, PAGE_SIZE, type GalleryPhoto } from '../api/gallery'
import { friendlyMessage } from '../api/request'

const props = defineProps<{
  open: boolean
  current: string // 当前图片地址，用于标出「使用中」
}>()

const emit = defineEmits<{
  'update:open': [value: boolean]
  select: [url: string]
}>()

const photos = ref<GalleryPhoto[]>([])
const page = ref(1)
const loading = ref(false)
const errorMsg = ref('')
const keyword = ref('')

// 保存当前在途请求的控制器，用于取消
let controller: AbortController | null = null

/** 前端按作者名过滤（仅当前页） */
const filtered = computed(() => {
  const k = keyword.value.trim().toLowerCase()
  if (!k) return photos.value
  return photos.value.filter((p) => p.author.toLowerCase().includes(k))
})

async function load(target: number) {
  // 关键：新请求前先取消旧的，避免「翻页快 → 后返回的旧数据覆盖新页」
  controller?.abort()
  const ctrl = new AbortController()
  controller = ctrl

  loading.value = true
  errorMsg.value = ''

  try {
    const list = await fetchPhotos(target, ctrl.signal)
    if (list.length === 0 && target > 1) {
      errorMsg.value = '没有更多图片了'
    } else {
      photos.value = list
      page.value = target
    }
  } catch (e) {
    const msg = friendlyMessage(e)
    // 用户主动取消时 msg 为空串，不显示任何错误
    if (msg) errorMsg.value = msg
  } finally {
    // 只有「当前请求」才允许关掉 loading，避免旧请求把新请求的 loading 关掉
    if (controller === ctrl) loading.value = false
  }
}

/** 打开时懒加载第一页；关闭时取消在途请求 */
watch(
  () => props.open,
  (open) => {
    if (open) {
      if (photos.value.length === 0) load(1)
    } else {
      controller?.abort()
      controller = null
      loading.value = false
    }
  },
  { immediate: true }
)

function close() {
  emit('update:open', false)
}

function pick(photo: GalleryPhoto) {
  emit('select', photo.fullUrl)
  close()
}

function go(delta: number) {
  const target = page.value + delta
  if (target < 1 || loading.value) return
  load(target)
}

/** ESC 关闭：弹窗内元素不一定有焦点，所以监听 window */
function onKeydown(e: KeyboardEvent) {
  if (e.key === 'Escape' && props.open) close()
}

onMounted(() => window.addEventListener('keydown', onKeydown))
onBeforeUnmount(() => {
  window.removeEventListener('keydown', onKeydown)
  controller?.abort() // 组件卸载时兜底，防止请求回来时组件已销毁
})
</script>

<template>
  <!-- Teleport 到 body：避免被属性面板的 overflow 裁掉，也省掉 z-index 打架 -->
  <Teleport to="body">
    <div v-if="open" class="overlay" @click.self="close">
      <div class="dialog" role="dialog" aria-modal="true" aria-label="从图库选择图片">
        <header class="dialog-head">
          <h2>图片库</h2>
          <button class="close-btn" aria-label="关闭" @click="close">×</button>
        </header>

        <div class="toolbar">
          <input v-model="keyword" type="search" placeholder="按作者筛选当前页…" aria-label="按作者筛选" />
          <span class="counter">第 {{ page }} 页 · {{ photos.length }} 张</span>
        </div>

        <!-- loading 态：骨架屏，比转圈更少布局抖动 -->
        <div v-if="loading" class="grid" aria-busy="true">
          <div v-for="i in PAGE_SIZE" :key="i" class="skeleton"></div>
        </div>

        <!-- 错误态：给出可重试入口，而不是空白 -->
        <div v-else-if="errorMsg" class="state">
          <p>{{ errorMsg }}</p>
          <button class="retry-btn" @click="load(page)">重试</button>
        </div>

        <!-- 正常/空态 -->
        <div v-else class="grid">
          <button
            v-for="photo in filtered"
            :key="photo.id"
            class="photo"
            :class="{ active: current === photo.fullUrl }"
            :title="`${photo.author} · ${photo.width}×${photo.height}`"
            @click="pick(photo)"
          >
            <img :src="photo.thumbUrl" :alt="`${photo.author} 的作品`" loading="lazy" decoding="async" />
            <span class="author">{{ photo.author }}</span>
          </button>
          <p v-if="filtered.length === 0" class="state empty">
            {{ keyword ? '当前页没有匹配的作者' : '这一页没有图片' }}
          </p>
        </div>

        <footer class="dialog-foot">
          <button class="page-btn" :disabled="page <= 1 || loading" @click="go(-1)">← 上一页</button>
          <button class="page-btn" :disabled="loading" @click="go(1)">下一页 →</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.overlay {
  position: fixed; inset: 0; z-index: 1000;
  display: grid; place-items: center; padding: 24px;
  background: rgba(2, 6, 23, .72); backdrop-filter: blur(4px);
}
.dialog {
  width: min(760px, 100%); max-height: 84vh;
  display: flex; flex-direction: column;
  background: #1e293b; border: 1px solid #334155; border-radius: 14px;
  overflow: hidden; box-shadow: 0 24px 60px rgba(0, 0, 0, .5);
}
.dialog-head {
  display: flex; align-items: center; justify-content: space-between;
  padding: 16px 20px; border-bottom: 1px solid #334155;
}
.dialog-head h2 { font-size: 15px; margin: 0; }
.close-btn { width: 30px; height: 30px; border-radius: 6px; font-size: 20px; line-height: 1; color: #94a3b8; }
.close-btn:hover { background: #334155; color: #f1f5f9; }

.toolbar { display: flex; align-items: center; gap: 12px; padding: 12px 20px; }
.toolbar input {
  flex: 1; padding: 8px 10px; font-size: 13px; border-radius: 6px;
  background: #0f172a; color: #e2e8f0; border: 1px solid #334155;
}
.toolbar input:focus { outline: none; border-color: #6366f1; }
.counter { font-size: 11px; color: #64748b; white-space: nowrap; }

.grid {
  flex: 1; overflow-y: auto; padding: 0 20px 16px;
  display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr));
  gap: 10px; align-content: start; min-height: 200px;
}
.photo {
  position: relative; padding: 0; border-radius: 8px; overflow: hidden;
  border: 2px solid transparent; background: #0f172a; line-height: 0;
}
.photo:hover { border-color: #6366f1; }
.photo.active { border-color: #818cf8; box-shadow: 0 0 0 2px rgba(129, 140, 248, .35); }
.photo img { width: 100%; aspect-ratio: 4 / 3; object-fit: cover; display: block; }
.author {
  display: block; padding: 5px 7px; font-size: 10px; line-height: 1.4;
  color: #94a3b8; text-align: left; overflow: hidden;
  text-overflow: ellipsis; white-space: nowrap;
}
.photo.active .author { color: #c7d2fe; }

.skeleton {
  aspect-ratio: 4 / 3; border-radius: 8px;
  background: linear-gradient(90deg, #1e293b, #334155, #1e293b);
  background-size: 200% 100%; animation: shimmer 1.2s infinite;
}
@keyframes shimmer { to { background-position: -200% 0; } }

.state { grid-column: 1 / -1; text-align: center; padding: 40px 0; color: #94a3b8; font-size: 13px; }
.state.empty { color: #64748b; }
.retry-btn {
  margin-top: 12px; padding: 7px 16px; font-size: 12px; border-radius: 6px;
  border: 1px solid #334155; color: #cbd5e1;
}
.retry-btn:hover { border-color: #6366f1; color: #a5b4fc; }

.dialog-foot {
  display: flex; justify-content: space-between; gap: 10px;
  padding: 12px 20px; border-top: 1px solid #334155;
}
.page-btn { padding: 8px 16px; font-size: 12px; border-radius: 6px; border: 1px solid #334155; color: #cbd5e1; }
.page-btn:hover:not(:disabled) { border-color: #6366f1; color: #a5b4fc; }
.page-btn:disabled { opacity: .35; cursor: not-allowed; }
</style>
