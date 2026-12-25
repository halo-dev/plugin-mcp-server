import type { McpTool } from '@/api'
import { mount } from '@vue/test-utils'
import { describe, expect, it } from 'vitest'
import { defineComponent } from 'vue'
import McpToolDetailDrawer from '../McpToolDetailDrawer.vue'

const DrawerStub = defineComponent({
  props: ['title', 'ariaLabel', 'size', 'defaultVisible'],
  emits: ['close'],
  template:
    '<div class="v-drawer"><slot name="header" /><div class="drawer-body"><slot /></div><div class="drawer-footer"><slot name="footer" /></div></div>',
})

const TagStub = defineComponent({
  props: ['color', 'size'],
  template: '<span class="v-tag" :data-color="color"><slot /></span>',
})

const ButtonStub = defineComponent({
  props: ['color', 'variant', 'size'],
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
})

const CodeMirrorStub = defineComponent({
  props: ['modelValue', 'language'],
  template: '<pre class="schema-code">{{ modelValue }}</pre>',
})

const baseTool: McpTool = {
  available: true,
  category: 'POST',
  description: '分页查询文章。',
  destructive: false,
  inputSchema: { type: 'object', properties: { page: { type: 'integer' } } },
  name: 'halo_list_posts',
  outputSchema: { type: 'object', properties: { items: { type: 'array' } } },
  readOnly: true,
  source: {
    type: 'BUILT_IN',
    pluginName: 'plugin-mcp-server',
    displayName: 'MCP Server',
    version: '1.5.0',
  },
  title: '查询文章',
}

function mountDrawer(tool: McpTool = baseTool) {
  return mount(McpToolDetailDrawer, {
    props: { tool },
    global: {
      stubs: {
        VDrawer: DrawerStub,
        Drawer: DrawerStub,
        VTag: TagStub,
        Tag: TagStub,
        VButton: ButtonStub,
        Button: ButtonStub,
        VCodemirror: CodeMirrorStub,
        Codemirror: CodeMirrorStub,
      },
    },
  })
}

function metaValue(wrapper: ReturnType<typeof mountDrawer>, label: string) {
  const dt = wrapper.findAll('dt').find((item) => item.text() === label)
  return dt?.element.nextElementSibling?.textContent?.replace(/\s+/g, ' ').trim()
}

describe('McpToolDetailDrawer', () => {
  it('renders tool metadata, schemas with input open and output closed by default', () => {
    const wrapper = mountDrawer()
    const text = wrapper.text()

    expect(text).toContain('查询文章')
    expect(text).toContain('halo_list_posts')
    expect(text).toContain('分页查询文章。')
    expect(text).toContain('MCP Server')
    expect(text).toContain('内置')
    expect(text).toContain('v1.5.0')
    expect(text).toContain('Input Schema')
    expect(text).toContain('Output Schema')
    expect(text).toContain('"page":')
    expect(text).toContain('"items":')
    expect(metaValue(wrapper, '工具名称')).toBe('halo_list_posts')
    expect(metaValue(wrapper, '来源')).toContain('MCP Server · 内置 · v1.5.0')
    expect(metaValue(wrapper, '分类')).toBe('文章管理')
    expect(metaValue(wrapper, '行为')).toContain('只读')
    expect(metaValue(wrapper, '行为')).toContain('不修改')

    const details = wrapper.findAll('details')
    expect(details).toHaveLength(2)
    expect(details[0]?.attributes('open')).toBeDefined()
    expect(details[1]?.attributes('open')).toBeUndefined()

    const tags = wrapper.findAll('.v-tag')
    expect(tags.map((tag) => tag.text())).toEqual(['只读', '内置', '只读'])
    expect(tags.map((tag) => tag.attributes('data-color'))).toEqual([
      'neutral',
      'neutral',
      'neutral',
    ])
  })

  it('preserves a plugin category and shows plugin source metadata', () => {
    const wrapper = mountDrawer({
      ...baseTool,
      readOnly: false,
      destructive: true,
      source: { type: 'PLUGIN', pluginName: 'PluginDemo', displayName: 'Demo' },
    })

    expect(metaValue(wrapper, '分类')).toBe('POST')
    expect(metaValue(wrapper, '来源')).toContain('Demo · 插件')
    expect(metaValue(wrapper, '行为')).toContain('破坏性')
    expect(metaValue(wrapper, '行为')).toContain('删除')
    const tags = wrapper.findAll('.v-tag')
    expect(tags.map((tag) => tag.text())).toEqual(['破坏性', '插件', '破坏性'])
    expect(tags[0]?.attributes('data-color')).toBe('danger')
  })

  it('renders a header close button that emits close', async () => {
    const wrapper = mountDrawer()
    const closeButton = wrapper.get('button[aria-label="关闭"]')

    expect(closeButton.attributes('aria-label')).toBe('关闭')

    await closeButton.trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('renders the empty output schema message and emits close from the footer', async () => {
    const wrapper = mountDrawer({
      ...baseTool,
      outputSchema: undefined,
    })

    expect(wrapper.text()).toContain('该工具未声明输出 Schema')

    const close = wrapper.findAll('button').find((button) => button.text() === '关闭')
    await close!.trigger('click')
    expect(wrapper.emitted('close')).toHaveLength(1)

    wrapper.findComponent(DrawerStub).vm.$emit('close')
    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})
