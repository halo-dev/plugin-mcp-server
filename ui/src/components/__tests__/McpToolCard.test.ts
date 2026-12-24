import type { McpTool } from '@/api'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import McpToolCard from '../McpToolCard.vue'

const tool: McpTool = {
  available: true,
  category: 'POST',
  description: '分页查询文章。',
  destructive: false,
  inputSchema: { type: 'object' },
  name: 'halo_list_posts',
  outputSchema: { type: 'object' },
  readOnly: true,
  source: {
    type: 'BUILT_IN',
    pluginName: 'plugin-mcp-server',
    displayName: 'MCP Server',
  },
  title: '查询文章',
}

const TagStub = defineComponent({
  props: ['color'],
  template: '<span class="v-tag" :data-color="color"><slot /></span>',
})

function mountTool(overrides: Partial<McpTool> = {}) {
  return mount(McpToolCard, {
    props: { tool: { ...tool, ...overrides } },
    global: { stubs: { VTag: TagStub, Tag: TagStub } },
  })
}

describe('McpToolCard', () => {
  it('renders a compact row and emits activate on click', async () => {
    const wrapper = mountTool()

    expect(wrapper.get('button').attributes('aria-label')).toBe('查看 查询文章 的详情')
    expect(wrapper.text()).toContain('查询文章')
    expect(wrapper.text()).toContain('halo_list_posts')
    expect(wrapper.text()).toContain('分页查询文章。')
    expect(wrapper.find('[title="分页查询文章。"]').exists()).toBe(true)
    expect(wrapper.get('.v-tag').text()).toBe('只读')
    expect(wrapper.get('.v-tag').attributes('data-color')).toBe('neutral')

    await wrapper.get('button').trigger('click')

    expect(wrapper.emitted('activate')).toHaveLength(1)
  })

  it('shows behavior colors and an extra plugin tag for plugin tools', () => {
    const wrapper = mountTool({
      readOnly: false,
      destructive: true,
      title: '',
      source: {
        type: 'PLUGIN',
        pluginName: 'PluginDemo',
        displayName: 'Demo',
      },
    })

    expect(wrapper.get('button').attributes('aria-label')).toBe('查看 halo_list_posts 的详情')
    const tags = wrapper.findAll('.v-tag')
    expect(tags.map((tag) => tag.text())).toEqual(['插件', '破坏性'])
    expect(tags.map((tag) => tag.attributes('data-color'))).toEqual(['primary', 'danger'])
  })

  it('uses the info color for write tools', () => {
    const wrapper = mountTool({ readOnly: false, destructive: false })

    expect(wrapper.get('.v-tag').text()).toBe('写入')
    expect(wrapper.get('.v-tag').attributes('data-color')).toBe('info')
  })
})
