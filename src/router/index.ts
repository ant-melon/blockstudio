/**
 * 路由表 —— 第 1 步只做最小验证：
 * 用路径区分「编辑态」和「运行时态」，让 URL 本身可被分享、可前进后退。
 */
import { createRouter, createWebHashHistory } from 'vue-router'

const router = createRouter({
  // 先用 hash 模式：URL 形如 /#/edit/demo。
  // 原因：之前 ServBay/nginx 的 vhost 没有 try_files，history 模式直接访问 /edit/demo 会 404；
  // hash 模式下服务端永远只收到 "/"，零配置。第 4 步再切 history + 伪静态。
  history: createWebHashHistory(),

  routes: [
    // 根路径给一个默认页面 id，保证刷新/首次进入有落点
    { path: '/', redirect: '/edit/demo' },

    // 编辑视图：习惯上叫 name，跳转时用 name 传参，比拼字符串稳
    {
      path: '/edit/:id',
      name: 'edit',
      component: () => import('../views/EditorView.vue') // 路由级懒加载
    },

    // 运行时视图：分享出去的就是这个地址
    {
      path: '/view/:id',
      name: 'view',
      component: () => import('../views/RuntimeView.vue')
    },

    // 兜底：第 1 步先简单重定向，第 3 步再换成真正的 404 页面
    { path: '/:pathMatch(.*)*', redirect: '/' }
  ],

  scrollBehavior: () => ({ top: 0 })
})

export default router
