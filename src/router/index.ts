/**
 * 路由表（第 6 步：新增 /pages 列表页，根路径改指向它）
 */
import { createRouter, createWebHistory } from 'vue-router'

const router = createRouter({
    history: createWebHistory(), // 切history模式，URL更干净（需要服务端兜底配置）

    routes: [
        // 首页改为页面列表，第 1 步的 /edit/demo 退居为列表里的一张卡片
        { path: '/', redirect: '/pages' },

        {
            path: '/pages',
            name: 'pages',
            component: () => import('../views/PageList.vue')
        },
        {
            path: '/edit/:id',
            name: 'edit',
            component: () => import('../views/EditorView.vue')
        },
        {
            path: '/view/:id',
            name: 'view',
            component: () => import('../views/RuntimeView.vue')
        },
        {
            path: '/:pathMatch(.*)*',
            name: 'notFound',
            component: () => import('../views/NotFound.vue')
        }
    ],

    scrollBehavior: () => ({ top: 0 })
})

export default router
