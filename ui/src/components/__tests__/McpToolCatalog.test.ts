import type { McpTool } from '@/api'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import McpToolCatalog from '../McpToolCatalog.vue'

const toolsRef = ref<McpTool[]>([])
const loadingRef = ref(false)
const errorRef = ref(false)
const fetchingRef = ref(false)
const refetchMock = vi.fn<() => void>()

vi.mock('@/composables/useTools', () => ({
  useTools: () => ({
    data: toolsRef,
    isLoading: loadingRef,
    isError: errorRef,
    isFetching: fetchingRef,
    refetch: refetchMock,
  }),
}))

const baseSource = {
  type: 'BUILT_IN' as const,
  pluginName: 'plugin-mcp-server',
  displayName: 'MCP Server',
}

const tools: McpTool[] = [
  {
    name: 'halo_list_posts',
    title: '查询文章',
    description: '分页查询文章。',
    category: 'POST',
    readOnly: true,
    destructive: false,
    available: true,
    inputSchema: {},
    source: baseSource,
  },
  {
    name: 'halo_create_post',
    title: '创建文章',
    description: '创建包含初始内容的草稿或已发布文章。',
    category: 'POST',
    readOnly: false,
    destructive: false,
    available: true,
    inputSchema: {},
    source: baseSource,
  },
  {
    name: 'halo_delete_post',
    title: '删除文章',
    description: '删除指定文章。',
    category: 'POST',
    readOnly: false,
    destructive: true,
    available: true,
    inputSchema: {},
    source: baseSource,
  },
  {
    name: 'halo_list_pages',
    title: '查询页面',
    description: '分页查询独立页面。',
    category: 'PAGE',
    readOnly: true,
    destructive: false,
    available: true,
    inputSchema: {},
    source: baseSource,
  },
  {
    name: 'PluginLinks__list_links',
    title: '查询友链',
    description: '查询全部友链。',
    category: '友链管理',
    readOnly: true,
    destructive: false,
    available: true,
    inputSchema: {},
    source: { type: 'PLUGIN', pluginName: 'PluginLinks', displayName: 'PluginLinks' },
  },
]

const CardStub = defineComponent({
  template: '<div class="v-card"><slot name="header" /><slot /></div>',
})

const ButtonStub = defineComponent({
  props: ['loading', 'disabled', 'size', 'color'],
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
})

const EmptyStub = defineComponent({
  props: ['title', 'message'],
  template:
    '<div class="v-empty"><div class="empty-title">{{ title }}</div><div>{{ message }}</div><slot name="actions" /></div>',
})

const DetailsStub = defineComponent({
  props: ['tool'],
  emits: ['close'],
  template:
    '<div data-testid="details">{{ tool.name }}<button type="button" @click="$emit(\'close\')">close-details</button></div>',
})

function mountCatalog() {
  return mount(McpToolCatalog, {
    global: {
      stubs: {
        VCard: CardStub,
        Card: CardStub,
        VButton: ButtonStub,
        Button: ButtonStub,
        VEmpty: EmptyStub,
        Empty: EmptyStub,
        VLoading: { template: '<div class="v-loading" />' },
        Loading: { template: '<div class="v-loading" />' },
        VTag: { template: '<span class="v-tag"><slot /></span>' },
        Tag: { template: '<span class="v-tag"><slot /></span>' },
        McpToolDetailDrawer: DetailsStub,
      },
    },
  })
}

function normalizedText(wrapper: ReturnType<typeof mountCatalog>) {
  return wrapper.text().replace(/\s+/g, ' ')
}

describe('McpToolCatalog', () => {
  beforeEach(() => {
    toolsRef.value = tools
    loadingRef.value = false
    errorRef.value = false
    fetchingRef.value = false
    refetchMock.mockReset()
  })

  it('renders catalog groups, category navigation and opens tool details', async () => {
    const wrapper = mountCatalog()
    const text = normalizedText(wrapper)

    expect(text).toContain('共 5 个工具')
    const navButton = (label: string) =>
      wrapper.findAll('button').find((button) => button.text().startsWith(label))
    expect(navButton('全部工具')?.text()).toContain('5')
    expect(navButton('文章管理')?.text()).toContain('3')
    expect(navButton('页面管理')?.text()).toContain('1')
    expect(navButton('友链管理')?.text()).toContain('1')
    expect(text).toContain('查询文章')
    expect(text).toContain('halo_list_posts')
    expect(text).toContain('分页查询文章。')
    expect(text).toContain('插件')
    expect(text).toContain('破坏性')

    expect(wrapper.find('[data-testid="details"]').exists()).toBe(false)
    await wrapper.get('button[aria-label="查看 查询文章 的详情"]').trigger('click')
    expect(wrapper.get('[data-testid="details"]').text()).toContain('halo_list_posts')

    await wrapper.get('[data-testid="details"] button').trigger('click')
    expect(wrapper.find('[data-testid="details"]').exists()).toBe(false)
  })

  it('filters by search across title, name and description and clears filters', async () => {
    const wrapper = mountCatalog()
    const search = wrapper.get('input[aria-label="搜索工具"]')

    await search.setValue('删除')
    expect(wrapper.text()).toContain('删除文章')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    await search.setValue('halo_list_pages')
    expect(wrapper.text()).toContain('查询页面')
    expect(wrapper.text()).not.toContain('删除文章')

    await search.setValue('分页查询独立页面')
    expect(wrapper.text()).toContain('查询页面')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    await search.setValue('没有这个工具')
    expect(wrapper.text()).toContain('没有找到匹配的工具')
    expect(normalizedText(wrapper)).toContain('共 0 个工具')

    const clear = wrapper.findAll('button').find((button) => button.text() === '清除筛选')
    await clear!.trigger('click')
    expect(normalizedText(wrapper)).toContain('共 5 个工具')
    expect((wrapper.get('input[aria-label="搜索工具"]').element as HTMLInputElement).value).toBe('')
  })

  it('filters by category navigation', async () => {
    const wrapper = mountCatalog()

    const pageCategory = wrapper
      .findAll('button')
      .find((button) => button.text().includes('页面管理'))!
    await pageCategory.trigger('click')
    expect(wrapper.text()).toContain('查询页面')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    const allCategory = wrapper
      .findAll('button')
      .find((button) => button.text().includes('全部工具'))!
    await allCategory.trigger('click')
    expect(normalizedText(wrapper)).toContain('共 5 个工具')
  })

  it('combines source, behavior and category filters and clears them', async () => {
    const wrapper = mountCatalog()

    await wrapper.get('select[aria-label="来源筛选"]').setValue('PLUGIN')
    expect(wrapper.text()).toContain('查询友链')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    await wrapper.get('select[aria-label="来源筛选"]').setValue('ALL')
    await wrapper.get('select[aria-label="行为筛选"]').setValue('destructive')
    expect(wrapper.text()).toContain('删除文章')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    const postCategory = wrapper
      .findAll('button')
      .find((button) => button.text().includes('文章管理'))!
    await postCategory.trigger('click')
    await wrapper.get('select[aria-label="行为筛选"]').setValue('readOnly')
    expect(wrapper.text()).toContain('查询文章')
    expect(wrapper.text()).not.toContain('删除文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    const pageCategory = wrapper
      .findAll('button')
      .find((button) => button.text().includes('页面管理'))!
    await pageCategory.trigger('click')
    expect(wrapper.text()).toContain('查询页面')
    expect(wrapper.text()).not.toContain('查询文章')

    await wrapper.get('select[aria-label="行为筛选"]').setValue('destructive')
    expect(wrapper.text()).toContain('没有找到匹配的工具')

    const clear = wrapper.findAll('button').find((button) => button.text() === '清除筛选')
    await clear!.trigger('click')
    expect(normalizedText(wrapper)).toContain('共 5 个工具')
    expect((wrapper.get('select[aria-label="来源筛选"]').element as HTMLSelectElement).value).toBe(
      'ALL',
    )
    expect((wrapper.get('select[aria-label="行为筛选"]').element as HTMLSelectElement).value).toBe(
      'ALL',
    )
  })

  it('shows loading and error states with retry', async () => {
    loadingRef.value = true
    const loading = mountCatalog()
    expect(loading.find('.v-loading').exists()).toBe(true)

    loadingRef.value = false
    errorRef.value = true
    const wrapper = mountCatalog()
    expect(wrapper.text()).toContain('工具目录加载失败')
    const retry = wrapper.findAll('button').find((button) => button.text() === '重试')
    await retry!.trigger('click')
    expect(refetchMock).toHaveBeenCalled()
  })
})
