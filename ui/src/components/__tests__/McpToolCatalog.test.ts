import type { McpTool } from '@/api'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick, ref, type PropType } from 'vue'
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

const FilterDropdownStub = defineComponent({
  name: 'FilterDropdownStub',
  props: {
    modelValue: { type: [String, Number, Boolean], default: undefined },
    label: { type: String, default: '' },
    ariaLabel: { type: String, default: '' },
    options: {
      type: Array as PropType<{ label: string; value?: unknown }[]>,
      default: () => [],
    },
    showClearOption: { type: Boolean, default: false },
    clearLabel: { type: String, default: '' },
  },
  emits: ['update:modelValue'],
  setup(props) {
    const selectedLabel = computed(
      () => props.options.find((option) => option.value === props.modelValue)?.label ?? '',
    )
    return { selectedLabel }
  },
  template:
    '<div class="filter-dropdown-stub" :aria-label="ariaLabel" :data-value="modelValue">{{ label }}<span v-if="selectedLabel" data-filter-trigger-value> {{ selectedLabel }}</span></div>',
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
        VFilterDropdown: FilterDropdownStub,
        FilterDropdown: FilterDropdownStub,
        McpToolDetailDrawer: DetailsStub,
      },
    },
  })
}

function normalizedText(wrapper: ReturnType<typeof mountCatalog>) {
  return wrapper.text().replace(/\s+/g, ' ')
}

function navButton(wrapper: ReturnType<typeof mountCatalog>, label: string) {
  return wrapper.findAll('button').find((button) => button.text().startsWith(label))
}

function filterDropdown(wrapper: ReturnType<typeof mountCatalog>, ariaLabel: string) {
  const dropdown = wrapper
    .findAllComponents(FilterDropdownStub)
    .find((component) => component.props('ariaLabel') === ariaLabel)
  if (!dropdown) {
    throw new Error(`Filter dropdown not found: ${ariaLabel}`)
  }
  return dropdown
}

async function selectFilter(
  wrapper: ReturnType<typeof mountCatalog>,
  ariaLabel: string,
  value?: string,
) {
  filterDropdown(wrapper, ariaLabel).vm.$emit('update:modelValue', value)
  await nextTick()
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
    expect(navButton(wrapper, '全部工具')?.text()).toContain('5')
    expect(navButton(wrapper, '文章管理')?.text()).toContain('3')
    expect(navButton(wrapper, '页面管理')?.text()).toContain('1')
    expect(navButton(wrapper, '友链管理')?.text()).toContain('1')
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
    expect(navButton(wrapper, '全部工具')?.text()).toContain('5')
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

  it('offers source and behavior filter options', () => {
    const wrapper = mountCatalog()

    expect(filterDropdown(wrapper, '来源筛选').props('label')).toBe('来源')
    expect(filterDropdown(wrapper, '来源筛选').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '来源筛选').props('showClearOption')).toBe(true)
    expect(filterDropdown(wrapper, '来源筛选').props('clearLabel')).toBe('全部来源')
    expect(filterDropdown(wrapper, '来源筛选').props('options')).toEqual([
      { label: '内置工具', value: 'BUILT_IN' },
      { label: '插件工具', value: 'PLUGIN' },
    ])
    expect(filterDropdown(wrapper, '行为筛选').props('label')).toBe('行为')
    expect(filterDropdown(wrapper, '行为筛选').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '行为筛选').props('showClearOption')).toBe(true)
    expect(filterDropdown(wrapper, '行为筛选').props('clearLabel')).toBe('全部行为')
    expect(filterDropdown(wrapper, '行为筛选').props('options')).toEqual([
      { label: '只读', value: 'readOnly' },
      { label: '写入', value: 'write' },
      { label: '破坏性', value: 'destructive' },
    ])
    expect(filterDropdown(wrapper, '来源筛选').find('[data-filter-trigger-value]').exists()).toBe(
      false,
    )
    expect(filterDropdown(wrapper, '行为筛选').find('[data-filter-trigger-value]').exists()).toBe(
      false,
    )
    expect(wrapper.find('select').exists()).toBe(false)
  })

  it('combines source, behavior and category filters and clears them', async () => {
    const wrapper = mountCatalog()

    await selectFilter(wrapper, '来源筛选', 'PLUGIN')
    expect(wrapper.text()).toContain('查询友链')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')
    expect(filterDropdown(wrapper, '来源筛选').props('modelValue')).toBe('PLUGIN')
    expect(filterDropdown(wrapper, '来源筛选').find('[data-filter-trigger-value]').text()).toBe(
      '插件工具',
    )

    await selectFilter(wrapper, '来源筛选', undefined)
    expect(filterDropdown(wrapper, '来源筛选').find('[data-filter-trigger-value]').exists()).toBe(
      false,
    )
    await selectFilter(wrapper, '行为筛选', 'destructive')
    expect(wrapper.text()).toContain('删除文章')
    expect(wrapper.text()).not.toContain('查询文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')
    expect(filterDropdown(wrapper, '行为筛选').props('modelValue')).toBe('destructive')

    const postCategory = wrapper
      .findAll('button')
      .find((button) => button.text().includes('文章管理'))!
    await postCategory.trigger('click')
    await selectFilter(wrapper, '行为筛选', 'readOnly')
    expect(wrapper.text()).toContain('查询文章')
    expect(wrapper.text()).not.toContain('删除文章')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')

    const pageCategory = wrapper
      .findAll('button')
      .find((button) => button.text().includes('页面管理'))!
    await pageCategory.trigger('click')
    expect(wrapper.text()).toContain('查询页面')
    expect(wrapper.text()).not.toContain('查询文章')

    await selectFilter(wrapper, '行为筛选', 'destructive')
    expect(wrapper.text()).toContain('删除文章')
    expect(wrapper.text()).not.toContain('没有找到匹配的工具')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')
    expect(navButton(wrapper, '全部工具')?.attributes('aria-pressed')).toBe('true')
    expect(navButton(wrapper, '文章管理')?.text()).toContain('1')
    expect(navButton(wrapper, '页面管理')).toBeUndefined()

    await selectFilter(wrapper, '来源筛选', 'PLUGIN')
    expect(wrapper.text()).toContain('没有找到匹配的工具')
    expect(normalizedText(wrapper)).toContain('共 0 个工具')

    const clear = wrapper.findAll('button').find((button) => button.text() === '清除筛选')
    await clear!.trigger('click')
    expect(normalizedText(wrapper)).toContain('共 5 个工具')
    expect(filterDropdown(wrapper, '来源筛选').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '行为筛选').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '来源筛选').find('[data-filter-trigger-value]').exists()).toBe(
      false,
    )
    expect(filterDropdown(wrapper, '行为筛选').find('[data-filter-trigger-value]').exists()).toBe(
      false,
    )
  })

  it('recomputes left category counts and hides empty categories under filters', async () => {
    const wrapper = mountCatalog()

    await selectFilter(wrapper, '来源筛选', 'PLUGIN')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')
    expect(navButton(wrapper, '全部工具')?.text()).toContain('1')
    expect(navButton(wrapper, '友链管理')?.text()).toContain('1')
    expect(navButton(wrapper, '文章管理')).toBeUndefined()
    expect(navButton(wrapper, '页面管理')).toBeUndefined()
    expect(wrapper.text()).toContain('查询友链')

    await selectFilter(wrapper, '来源筛选', undefined)
    await selectFilter(wrapper, '行为筛选', 'destructive')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')
    expect(navButton(wrapper, '全部工具')?.text()).toContain('1')
    expect(navButton(wrapper, '文章管理')?.text()).toContain('1')
    expect(navButton(wrapper, '页面管理')).toBeUndefined()
    expect(navButton(wrapper, '友链管理')).toBeUndefined()
    expect(wrapper.text()).toContain('删除文章')

    await selectFilter(wrapper, '行为筛选', undefined)
    const search = wrapper.get('input[aria-label="搜索工具"]')
    await search.setValue('分页查询')
    expect(normalizedText(wrapper)).toContain('共 2 个工具')
    expect(navButton(wrapper, '全部工具')?.text()).toContain('2')
    expect(navButton(wrapper, '文章管理')?.text()).toContain('1')
    expect(navButton(wrapper, '页面管理')?.text()).toContain('1')
    expect(navButton(wrapper, '友链管理')).toBeUndefined()
  })

  it('resets a selected category to all tools when it disappears under new filters', async () => {
    const wrapper = mountCatalog()

    await navButton(wrapper, '文章管理')!.trigger('click')
    expect(normalizedText(wrapper)).toContain('共 3 个工具')
    expect(navButton(wrapper, '文章管理')?.attributes('aria-pressed')).toBe('true')

    await selectFilter(wrapper, '来源筛选', 'PLUGIN')
    expect(normalizedText(wrapper)).toContain('共 1 个工具')
    expect(wrapper.text()).toContain('查询友链')
    expect(navButton(wrapper, '全部工具')?.attributes('aria-pressed')).toBe('true')
    expect(navButton(wrapper, '文章管理')).toBeUndefined()

    await selectFilter(wrapper, '来源筛选', undefined)
    expect(normalizedText(wrapper)).toContain('共 5 个工具')
    expect(navButton(wrapper, '全部工具')?.attributes('aria-pressed')).toBe('true')
  })

  it('stretches the category rail and keeps navigation sticky inside it', () => {
    const wrapper = mountCatalog()
    const aside = wrapper.get('aside[aria-label="工具分类"]')
    const grid = aside.element.parentElement as HTMLElement

    expect(grid.className).toContain('grid')
    expect(grid.className).toContain('grid-cols-1')
    expect(grid.className).toContain('md:grid-cols-[196px_minmax(0,1fr)]')
    expect(grid.className).not.toContain('items-start')
    expect(aside.classes()).toContain('min-w-0')
    expect(aside.classes()).toContain('border-b')
    expect(aside.classes()).toContain('md:border-b-0')
    expect(aside.classes()).toContain('md:border-r')
    expect(aside.classes()).not.toContain('md:sticky')
    const nav = aside.element.firstElementChild as HTMLElement
    expect(nav.className).toContain('md:sticky')
    expect(nav.className).toContain('md:top-0')
    expect(nav.className).toContain('md:flex-col')
    expect(nav.className).toContain('overflow-x-auto')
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
