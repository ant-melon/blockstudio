/**
 * 组件注册表（Component Registry）
 *
 * 动态组件管理的核心：把「字符串类型」映射到「Vue 组件」。
 * 新增一种块 = 写一个组件 + 在这里注册一行，渲染器完全不用改 —— 这就是可扩展性。
 */
import type { Component } from 'vue'
import HeadingBlock from './HeadingBlock.vue'
import TextBlock from './TextBlock.vue'
import ButtonBlock from './ButtonBlock.vue'
import DividerBlock from './DividerBlock.vue'
import ImageBlock from './ImageBlock.vue'
import type { BlockType } from '../types/schema'

// 组件注册表：把「块类型字符串」映射到「Vue 组件」
// Record是TS工具类型，表示【key是BlockType，value是Component】的对象类型
// 这带来编译期保障 -- 如果BlockType新增了类型，但这里忘记注册，TS会报错
// 开闭原则：对扩展开发，对修改封闭
export const blockComponents: Record<BlockType, Component> = {
  heading: HeadingBlock,
  text: TextBlock,
  button: ButtonBlock,
  divider: DividerBlock,
  image: ImageBlock
}
