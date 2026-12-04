/**
 * 持久化工具：把 schema 存到 localStorage，实现"刷新不丢失"
 *
 * 为什么单独抽一个文件？
 * - 存储逻辑与 UI 逻辑分离，App.vue 不会被琐事淹没
 * - 后续第 5 步要加数据校验、字段迁移，只需改这里
 */
// type代表：这个导入仅仅是给TS类型检查用的，编译后不会出现在JS文件中
import { watch, type Ref } from 'vue'
import { migrateSchema, type PageSchema } from '../types/schema'

// localStorage的key，加项目前缀避免和其他应用冲突
const STORAGE_KEY = 'blockstudio:schema'

/**
 * 启动时读取：从localStorage读取schema，并设置到store
 * @returns 解析并迁移后的PageSchema对象，或者null（首次访问，或者读取失败）
 */
export function loadSchema(): PageSchema | null {
     // SSR环境（如Nuxt）没有localStorage
    if (typeof localStorage === 'undefined') return null

    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null //首次访问。没有保存过

    try {
        // JSON.parse可能抛异常，收据被手动改坏等
        const parsed = JSON.parse(raw)
        // 复用第1步的迁移函数，老版本的数据会自动迁移到最新版本
        return migrateSchema(parsed) // 迁移到最新版本
    } catch (error) {
        console.warn('【BlockStudio】读取本地数据失败，使用默认数据', error)
        return null // 安全降级，用初始数据
    }
}

export function watchPersist(schema: Ref<PageSchema>) {
    // 监听schema变化，并持久化到localStorage
    watch(schema, 
        (newSchema) => {
            try {
                localStorage.setItem(STORAGE_KEY, JSON.stringify(newSchema))
            } catch (error) {
                // localStorage满了（通常5M），或者用户禁用localStorage（隐私模式下会抛错）
                console.warn('【BlockStudio】保存本地数据失败', error)
            }
        },
        { deep: true } // 深度监听，schema.blocks数组里每个块的props变化也会触发
    )    // SSR环境（如Nuxt）没有localStorage
}