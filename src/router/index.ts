/**
 * 路由表（第 6 步：新增 /pages 列表页，根路径改指向它）
 */
import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  history: createWebHashHistory(), // 仍是 hash，避免 ServBay 无 try_files 的 404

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

    { path: '/:pathMatch(.*)*', redirect: '/pages' }
  ],

  scrollBehavior: () => ({ top: 0 })
})

export default router
