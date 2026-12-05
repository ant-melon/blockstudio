<script setup lang="ts">
/**
 * App.vue 退场成「路由壳」：只负责把匹配到的视图挂到页面上。
 * RouterView 由 app.use(router) 全局注册，模板直接写标签即可，不用 import。
 */
</script>

<template>
  <!-- Vue Router的内置组件。作用是根据当前URl匹配路由表，把对应的页面组件渲染在这里 -->
  <RouterView />
</template>
