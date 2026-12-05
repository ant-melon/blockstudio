/**
 * 持久化工具（第 6 步改造：单页 → 多页）
 *
 * 旧版只存一份 schema；现在存 Record<页面id, PageSchema>，
 * 并把旧 key 里的数据迁移到 demo 页，保证之前编辑的内容不丢。
 */
import { watch, type Ref } from 'vue'
import { migrateSchema, type PageSchema } from '../types/schema'

const PAGES_KEY = 'blockstudio:pages'
// 第 1~5 步用的单页 key，只用于一次性迁移
const LEGACY_KEY = 'blockstudio:schema'

/**
 * 启动时读取所有页面。
 * 每一页都单独过一遍 migrateSchema —— 外部数据（localStorage 可被手改）绝不信任。
 */
export function loadPages(): Record<string, PageSchema> {
    // SSR/非浏览器环境没有localStorage，直接返回空对象
    if (typeof localStorage === 'undefined') return {}

    try {
        const raw = localStorage.getItem(PAGES_KEY)
        if (raw) {
            // 标记成unknown：解析出来的内容是不可信的，不能直接当成规范结构
            const parsed: unknown = JSON.parse(raw)
            if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
                // Object.create(null)：创建一个没有原型的空对象，页面 id 来自 URL/localStorage，避免 '__proto__' 之类的 key 改到原型
                // 普通{}会继承Object.prototype，如果里面有 `__proto__`、`constructor` 这种 key，会有原型污染风险；这里用来安全存放页面 id 和页面数据。
                const out: Record<string, PageSchema> = Object.create(null)
                // Object.entries把对象变成[key, value]数组，循环遍历每一条页面
                for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
                    out[id] = migrateSchema(value)
                }
                return out
            }
        }

        // 旧数据兼容：把单页 schema 搬到 demo 下，然后删掉旧 key
        const legacy = localStorage.getItem(LEGACY_KEY)
        if (legacy) {
            const out: Record<string, PageSchema> = Object.create(null)
            out.demo = migrateSchema(JSON.parse(legacy))
            localStorage.setItem(PAGES_KEY, JSON.stringify(out))
            localStorage.removeItem(LEGACY_KEY)
            return out
        }
    } catch (error) {
        console.warn('[BlockStudio] 读取页面数据失败，使用默认数据', error)
    }
    return {}
}

/** 监听整个 pages 对象：任意页面的任意块变化都会落盘 */
/** pages是Vue的响应式ref，里面保存的是[所有页面的字典]：key是页面id，value是页面schema */
export function watchPersist(pages: Ref<Record<string, PageSchema>>) {
    watch(
        pages,
        (value) => {
            try {
                localStorage.setItem(PAGES_KEY, JSON.stringify(value))
            } catch (error) {
                // 容量满（约 5M）或隐私模式禁用存储时静默降级
                console.warn('[BlockStudio] 保存页面数据失败', error)
            }
        },
        { deep: true }
    )
}
