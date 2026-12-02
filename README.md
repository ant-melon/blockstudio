# BlockStudio

一个用 Vue 3 实现的、Schema 驱动的可视化页面搭建器。它同时也是一个**分步教学项目**——每一步聚焦一组 Vue 核心概念，代码即教程。

## 当前进度：第 1 步 · Schema 数据模型与动态渲染

已完成的能力：

- 带 `version` 的页面 Schema 数据模型（判别联合类型）
- 组件注册表 + `<component :is>` 动态渲染
- 编辑器 / 运行时双模式（同一份数据，两种外壳）
- 旧版本 schema 自动迁移（v0 → v1）
- 组件库点击添加、块选中、删除
- 实时 JSON 预览（直观展示「数据驱动视图」）

## 技术栈

- Vue 3.5（`<script setup lang="ts">`）
- Vite 6
- TypeScript 5.7

## 快速开始

```bash
npm install
npm run dev
```

浏览器打开 `http://localhost:5174/`。

生产构建：

```bash
npm run build
```

## 项目结构

```
src/
├── types/schema.ts        # 数据模型：Block 判别联合、PageSchema、组件库元数据、版本迁移
├── blocks/                # 5 个纯展示块组件（heading/text/button/divider/image）
├── blocks/registry.ts     # 组件注册表：BlockType → Vue 组件
├── components/
│   └── BlockRenderer.vue  # 动态渲染器：component :is + v-bind，编辑/运行时双模式
├── App.vue                # 三栏界面编排：组件库 / 画布 / 说明
└── main.ts                # 应用入口
```

## 核心设计

**一份 Schema 同时驱动编辑器和运行时。** 块数据里只有纯 JSON（没有函数、组件引用、DOM 节点），因此天然可序列化、可存储、可传输。编辑态给每个块套上选中框，运行时只做纯渲染——两种模式读的是同一份数据。

## 后续路线

1. ~~Schema 数据模型与动态组件渲染~~（已完成）
2. 画布拖放与图层管理
3. Pinia 复杂状态与属性面板
4. 撤销 / 重做与操作历史
5. 安全、可访问性、性能、测试与兼容性

## 说明

这是一个学习用途的项目，代码注释中标注了每个 Vue 概念的用途，适合对照学习。

## License

MIT
