/**
 * 属性面板的字段描述（Field Schema）
 *
 * 为什么单独定义一份配置？
 * - 属性面板组件不需要知道「标题有 text/level/color」这些业务细节
 * - 新增块类型或字段时，只改这张表，组件模板一行不动
 * - 和第 1 步的 BLOCK_LIBRARY 是同一种思路：数据描述 UI
 */
import type { BlockType } from './schema'

export interface SelectOption {
  label: string
  value: string | number
}

export interface FieldSchema {
  key: string                                   // 对应 block.props 里的键名
  label: string                                 // 界面显示的标签
  type: 'text' | 'textarea' | 'number' | 'color' | 'select' | 'image-picker'
  options?: SelectOption[]                      // select 类型的选项
}

/** 每种块类型需要哪些可编辑字段 */
export const BLOCK_FIELDS: Record<BlockType, FieldSchema[]> = {
  heading: [
    { key: 'text', label: '标题文字', type: 'text' },
    {
      key: 'level', label: '标题级别', type: 'select',
      options: [
        { label: 'H1 大标题', value: 1 },
        { label: 'H2 中标题', value: 2 },
        { label: 'H3 小标题', value: 3 }
      ]
    },
    { key: 'color', label: '文字颜色', type: 'color' }
  ],
  text: [
    { key: 'content', label: '正文内容', type: 'textarea' },
    { key: 'fontSize', label: '字号（px）', type: 'number' }
  ],
  button: [
    { key: 'label', label: '按钮文字', type: 'text' },
    {
      key: 'variant', label: '按钮样式', type: 'select',
      options: [
        { label: '实心', value: 'primary' },
        { label: '描边', value: 'outline' }
      ]
    }
  ],
  divider: [
    {
      key: 'style', label: '线条样式', type: 'select',
      options: [
        { label: '实线', value: 'solid' },
        { label: '虚线', value: 'dashed' }
      ]
    }
  ],
  image: [
    // image-picker：输入框 + 「图库」按钮 + 实时预览，见 PropertyPanel / ImagePicker
    { key: 'src', label: '图片地址', type: 'image-picker' },
    { key: 'alt', label: '替代文字', type: 'text' },
    { key: 'width', label: '宽度（px）', type: 'number' },
    { key: 'loading', label: '加载方式', type: 'select',
      options: [
        { label: '懒加载（推荐）', value: 'lazy' },
        { label: '立即加载', value: 'eager' }
      ]
    }
  ]
}
