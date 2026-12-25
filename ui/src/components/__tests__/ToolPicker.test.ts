import type { McpTool } from '@/api'
import { mount, type VueWrapper } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import ToolPicker from '../ToolPicker.vue'

function tool(
  name: string,
  category: string,
  title: string,
  overrides: Partial<McpTool> = {},
  pluginName = 'PluginMcpServer',
): McpTool {
  return {
    name,
    title,
    category,
    available: true,
    readOnly: true,
    destructive: false,
    inputSchema: {},
    source: {
      type: pluginName === 'PluginMcpServer' ? 'BUILT_IN' : 'PLUGIN',
      pluginName,
      displayName: pluginName === 'PluginMcpServer' ? 'MCP Server' : 'PluginLinks',
    },
    description: `${title}描述`,
    ...overrides,
  }
}

const tools: McpTool[] = [
  tool('halo_list_posts', 'POST', '查询文章'),
  tool('halo_create_post', 'POST', '创建文章', { readOnly: false }),
  tool('halo_delete_post', 'POST', '删除文章', { readOnly: false, destructive: true }),
  tool('halo_list_pages', 'PAGE', '查询页面'),
  tool('PluginLinks__list_links', '友链管理', '查询友链', {}, 'PluginLinks'),
  tool('PluginLinks__create_link', '友链管理', '创建友链', { readOnly: false }, 'PluginLinks'),
]

function mountPicker(modelValue: string[] = []) {
  return mount(ToolPicker, {
    props: { tools, modelValue },
  })
}

function lastEmitted(wrapper: VueWrapper, event: string) {
  const events = wrapper.emitted(event)
  return events?.[events.length - 1]?.[0]
}

function normalizedText(wrapper: VueWrapper) {
  return wrapper.text().replace(/\s+/g, ' ')
}

function presetButton(wrapper: VueWrapper, label: string) {
  return wrapper.findAll('button').find((button) => button.text() === label)!
}

describe('ToolPicker', () => {
  it('groups by source and category and renders selected count', () => {
    const wrapper = mountPicker(['halo_list_posts'])

    expect(normalizedText(wrapper)).toContain('MCP Server')
    expect(normalizedText(wrapper)).toContain('PluginLinks')
    expect(normalizedText(wrapper)).toContain('文章管理')
    expect(normalizedText(wrapper)).toContain('友链管理')
    expect(normalizedText(wrapper)).toContain('已选 1 / 6')
    expect(normalizedText(wrapper)).toContain('1/3')
    expect(normalizedText(wrapper)).toContain('0/2')
  })

  it('applies presets using the existing rules', async () => {
    const wrapper = mountPicker()

    await presetButton(wrapper, '只读').trigger('click')
    expect(lastEmitted(wrapper, 'update:modelValue')).toEqual([
      'halo_list_posts',
      'halo_list_pages',
      'PluginLinks__list_links',
    ])

    await presetButton(wrapper, '内容管理').trigger('click')
    expect(lastEmitted(wrapper, 'update:modelValue')).toEqual([
      'halo_list_posts',
      'halo_create_post',
      'halo_list_pages',
    ])

    await presetButton(wrapper, '全部').trigger('click')
    expect(lastEmitted(wrapper, 'update:modelValue')).toEqual(tools.map(({ name }) => name))

    await presetButton(wrapper, '清空').trigger('click')
    expect(lastEmitted(wrapper, 'update:modelValue')).toEqual([])
    expect(lastEmitted(wrapper, 'preset')).toBe('none')
  })

  it('supports tri-state category selection', async () => {
    const partial = mountPicker(['halo_list_posts'])
    const partialCheckbox = partial.get('input[aria-label="选择文章管理分组全部工具"]')
    expect((partialCheckbox.element as HTMLInputElement).checked).toBe(false)
    expect((partialCheckbox.element as HTMLInputElement).indeterminate).toBe(true)

    await partialCheckbox.setValue(true)
    expect(lastEmitted(partial, 'update:modelValue')).toEqual([
      'halo_list_posts',
      'halo_create_post',
      'halo_delete_post',
    ])

    const full = mountPicker(['halo_list_posts', 'halo_create_post', 'halo_delete_post'])
    const fullCheckbox = full.get('input[aria-label="选择文章管理分组全部工具"]')
    expect((fullCheckbox.element as HTMLInputElement).checked).toBe(true)
    expect((fullCheckbox.element as HTMLInputElement).indeterminate).toBe(false)

    await fullCheckbox.setValue(false)
    expect(lastEmitted(full, 'update:modelValue')).toEqual([])
  })

  it('toggles individual tools', async () => {
    const wrapper = mountPicker()
    const row = wrapper
      .findAll('label')
      .find(
        (label) =>
          label.text().includes('创建文章') && label.find('input[type="checkbox"]').exists(),
      )

    await row!.get('input[type="checkbox"]').setValue(true)

    expect(lastEmitted(wrapper, 'update:modelValue')).toEqual(['halo_create_post'])
  })

  it('filters by title, name and description', async () => {
    const wrapper = mountPicker()
    const search = wrapper.get('input[aria-label="搜索工具"]')

    await search.setValue('删除')
    expect(wrapper.text()).toContain('删除文章')
    expect(wrapper.text()).not.toContain('查询页面')
    expect(wrapper.text()).not.toContain('查询友链')

    await search.setValue('PluginLinks__create_link')
    expect(wrapper.text()).toContain('创建友链')
    expect(wrapper.text()).not.toContain('删除文章')

    await search.setValue('查询友链描述')
    expect(wrapper.text()).toContain('查询友链')
    expect(wrapper.text()).not.toContain('创建友链')

    await search.setValue('不存在的工具')
    expect(wrapper.text()).toContain('没有匹配的工具')
  })

  it('filters to only selected tools', async () => {
    const wrapper = mountPicker(['halo_list_pages'])
    const onlySelected = wrapper
      .findAll('label')
      .find((label) => label.text().includes('仅看已选'))!
      .get('input[type="checkbox"]')

    await onlySelected.setValue(true)

    expect(wrapper.text()).toContain('查询页面')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(wrapper.text()).not.toContain('查询友链')
    expect(normalizedText(wrapper)).toContain('已选 1 / 6')
  })
})
