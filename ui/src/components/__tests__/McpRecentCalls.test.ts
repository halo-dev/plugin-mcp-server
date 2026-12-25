import type { McpRecentCallPage } from '@/api'
import { McpRecentCallOutcomeEnum, McpRecentCallSourceTypeEnum } from '@/api'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick, ref, type Ref } from 'vue'
import McpRecentCalls from '../McpRecentCalls.vue'

const { listMcpRecentCalls, refreshMock } = vi.hoisted(() => ({
  listMcpRecentCalls: vi.fn<() => unknown>(),
  refreshMock: vi.fn<() => void>(),
}))

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      dayjs: () => ({}),
      format: (value: string) => `formatted:${value}`,
      timeAgo: (value: string) => `timeAgo:${value}`,
    },
  },
}))

vi.mock('@/api', () => ({
  mcpConsoleApiClient: {
    listMcpRecentCalls,
  },
  McpRecentCallOutcomeEnum: {
    Success: 'SUCCESS',
    ToolError: 'TOOL_ERROR',
    ProtocolError: 'PROTOCOL_ERROR',
    InternalError: 'INTERNAL_ERROR',
    Cancelled: 'CANCELLED',
  },
  McpRecentCallSourceTypeEnum: {
    BuiltIn: 'BUILT_IN',
    Plugin: 'PLUGIN',
    Unknown: 'UNKNOWN',
  },
}))

vi.mock('@/composables/useAccessKeys', () => ({
  useAccessKeys: vi.fn<() => unknown>(() => ({
    data: ref([
      {
        name: 'key-1',
        displayName: '内容自动化',
        keyPrefix: 'hmcp_test',
        ownerName: 'admin',
        enabled: true,
        allowedIpRanges: [],
        allowedTools: [],
      },
    ]),
  })),
}))

vi.mock('@/composables/useTools', () => ({
  useTools: vi.fn<() => unknown>(() => ({
    data: ref([
      {
        name: 'halo_get_post',
        title: '获取文章',
        description: '',
        readOnly: true,
        destructive: false,
        category: 'POST',
        source: { type: 'BUILT_IN', pluginName: 'plugin-mcp-server', displayName: 'MCP Server' },
      },
      {
        name: 'halo_list_pages',
        title: '查询页面',
        description: '',
        readOnly: true,
        destructive: false,
        category: 'PAGE',
        source: { type: 'BUILT_IN', pluginName: 'plugin-mcp-server', displayName: 'MCP Server' },
      },
      {
        name: 'ai-page-builder__list_pages',
        title: '查询页面',
        description: '',
        readOnly: true,
        destructive: false,
        category: 'PAGE',
        source: {
          type: 'PLUGIN',
          pluginName: 'PluginAiPageBuilder',
          displayName: 'AI Page Builder',
        },
      },
      {
        name: 'custom_plugin_tool',
        description: '',
        readOnly: true,
        destructive: false,
        category: 'PLUGIN',
        source: { type: 'PLUGIN', pluginName: 'PluginCustom', displayName: 'Custom' },
      },
    ]),
  })),
}))

const dataRef = ref<McpRecentCallPage | undefined>(undefined)
const isLoadingRef = ref(false)
const isErrorRef = ref(false)
const errorRef = ref<Error | null>(null)
const isFetchingRef = ref(false)

interface RecentCallQuery {
  page: number
  size: number
  keyId?: string
  toolName?: string
  outcome?: string
}

vi.mock('@/composables/useRecentCalls', () => ({
  useRecentCalls: vi.fn<(query: Ref<RecentCallQuery>) => unknown>((query) => ({
    data: computed(() => {
      const page = dataRef.value
      if (!page || !query.value.toolName) {
        return page
      }
      const items = page.items.filter((call) => call.toolName === query.value.toolName)
      return { ...page, items, total: items.length }
    }),
    isLoading: isLoadingRef,
    isError: isErrorRef,
    error: errorRef,
    isFetching: isFetchingRef,
    refetch: refreshMock,
  })),
}))

const callPage = (overrides: Partial<McpRecentCallPage> = {}): McpRecentCallPage => ({
  items: [
    {
      id: 1,
      startedAt: '2026-08-22T08:00:00Z',
      durationMillis: 150,
      keyId: 'key-1',
      keyDisplayName: '内容自动化',
      keyPrefix: 'hmcp_test',
      ownerName: 'admin',
      toolName: 'halo_get_post',
      sourceType: McpRecentCallSourceTypeEnum.BuiltIn,
      outcome: McpRecentCallOutcomeEnum.Success,
    },
  ],
  page: 1,
  size: 20,
  total: 1,
  totalPages: 1,
  hasNext: false,
  ...overrides,
})

const CardStub = defineComponent({
  props: ['title'],
  template: `
    <div class="v-card">
      <div class="card-header"><slot name="header" /><slot name="title">{{ title }}</slot><slot name="actions" /></div>
      <div class="card-body"><slot /></div>
      <div class="card-footer"><slot name="footer" /></div>
    </div>
  `,
})

const ButtonStub = defineComponent({
  props: ['loading', 'disabled', 'size'],
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot name="icon" /><slot /></button>',
})

const EmptyStub = defineComponent({
  props: ['title', 'message'],
  template:
    '<div class="v-empty"><div class="empty-title">{{ title }}</div><div>{{ message }}</div><slot name="actions" /></div>',
})

const PaginationStub = defineComponent({
  props: ['page', 'size', 'total', 'sizeOptions'],
  emits: ['update:page'],
  template:
    '<div class="v-pagination"><button type="button" @click="$emit(\'update:page\', 2)">Next</button></div>',
})

const TagStub = defineComponent({
  props: ['color'],
  template: '<span class="v-tag" :data-color="color"><slot /></span>',
})

const FilterDropdownStub = defineComponent({
  props: ['modelValue', 'label', 'options'],
  emits: ['update:modelValue'],
  template:
    '<select :aria-label="label" :value="modelValue" @change="$emit(\'update:modelValue\', $event.target.value)"><option v-for="item in options" :key="item.value" :value="item.value">{{ item.label }}</option></select>',
})

function mountComponent() {
  return mount(McpRecentCalls, {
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
        VPagination: PaginationStub,
        Pagination: PaginationStub,
        VTag: TagStub,
        Tag: TagStub,
        VFilterDropdown: FilterDropdownStub,
        FilterDropdown: FilterDropdownStub,
      },
      directives: {
        tooltip: () => {},
      },
    },
  })
}

describe('McpRecentCalls', () => {
  beforeEach(() => {
    dataRef.value = callPage()
    isLoadingRef.value = false
    isErrorRef.value = false
    errorRef.value = null
    isFetchingRef.value = false
    listMcpRecentCalls.mockReset()
    refreshMock.mockReset()
  })

  it('renders Chinese labels, table cells and semantic tag colors', () => {
    dataRef.value = callPage({
      total: 2,
      items: [
        ...callPage().items,
        {
          id: 2,
          startedAt: '2026-08-22T07:50:00Z',
          durationMillis: 1500,
          keyId: 'key-2',
          keyDisplayName: '临时调试',
          keyPrefix: 'hmcp_plugin',
          ownerName: 'editor',
          toolName: 'plugin__tool',
          sourceType: McpRecentCallSourceTypeEnum.Plugin,
          outcome: McpRecentCallOutcomeEnum.ToolError,
        },
      ],
    })
    const wrapper = mountComponent()
    const text = wrapper.text()

    expect(text).toContain('调用记录')
    expect(text).toContain('每 5 秒自动刷新')
    expect(text).toContain('共 2 条匹配')
    expect(text).toContain('timeAgo:2026-08-22T08:00:00Z')
    expect(text).toContain('获取文章')
    expect(text).toContain('halo_get_post')
    expect(text).toContain('内容自动化')
    expect(text).toContain('hmcp_test… · admin')
    expect(text).toContain('150 ms')
    expect(text).toContain('1.50 s')
    expect(text).toContain('内置')
    expect(text).toContain('插件')
    expect(text).toContain('成功')
    expect(text).toContain('工具错误')
    expect(text).toContain('仅保留当前实例最近 500 条记录，重启或重载后清空')

    const tags = wrapper.findAll('.v-tag')
    expect(tags.find((tag) => tag.text() === '内置')?.attributes('data-color')).toBe('neutral')
    expect(tags.find((tag) => tag.text() === '插件')?.attributes('data-color')).toBe('primary')
    expect(tags.find((tag) => tag.text() === '成功')?.attributes('data-color')).toBe('success')
    expect(tags.find((tag) => tag.text() === '工具错误')?.attributes('data-color')).toBe('danger')
  })

  it('refreshes when clicking the refresh button', async () => {
    const wrapper = mountComponent()
    const refreshButton = wrapper.findAll('button').find((b) => b.text().includes('刷新'))
    expect(refreshButton).toBeDefined()

    await refreshButton!.trigger('click')

    expect(refreshMock).toHaveBeenCalled()
  })

  it('resets page to 1 when a filter changes and supports clearing filters', async () => {
    const wrapper = mountComponent()
    const { useRecentCalls } = await import('@/composables/useRecentCalls')
    const mockedUseRecentCalls = vi.mocked(useRecentCalls)

    const nextButton = wrapper.findAll('button').find((b) => b.text().includes('Next'))
    await nextButton!.trigger('click')
    const calls = mockedUseRecentCalls.mock.calls
    const lastQueryBeforeFilter = calls[calls.length - 1]![0]
    expect(lastQueryBeforeFilter.value.page).toBe(2)

    const outcomeSelect = wrapper.get('select[aria-label="结果"]')
    await outcomeSelect.setValue('SUCCESS')
    await nextTick()
    let lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.page).toBe(1)
    expect(lastQuery.value.outcome).toBe('SUCCESS')

    const keySelect = wrapper.get('select[aria-label="密钥"]')
    await keySelect.setValue('key-1')
    await nextTick()

    const clear = wrapper.findAll('button').find((button) => button.text() === '清空筛选')
    await clear!.trigger('click')
    await nextTick()
    lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.page).toBe(1)
    expect(lastQuery.value.keyId).toBeUndefined()
    expect(lastQuery.value.outcome).toBeUndefined()
  })

  it('shows unique tool filter labels and filters by the selected plugin tool', async () => {
    dataRef.value = callPage({
      total: 2,
      items: [
        ...callPage().items,
        {
          id: 2,
          startedAt: '2026-08-22T07:50:00Z',
          durationMillis: 30,
          keyId: 'key-1',
          keyDisplayName: '内容自动化',
          keyPrefix: 'hmcp_test',
          ownerName: 'admin',
          toolName: 'ai-page-builder__list_pages',
          sourceType: McpRecentCallSourceTypeEnum.Plugin,
          outcome: McpRecentCallOutcomeEnum.Success,
        },
      ],
    })
    const wrapper = mountComponent()
    const toolSelect = wrapper.get('select[aria-label="工具"]')
    const labels = toolSelect.findAll('option').map((option) => option.text())

    expect(labels).toEqual([
      '全部',
      '获取文章 · halo_get_post',
      '查询页面 · halo_list_pages',
      '查询页面 · ai-page-builder__list_pages',
      'custom_plugin_tool',
    ])
    expect(new Set(labels).size).toBe(labels.length)

    await toolSelect.setValue('ai-page-builder__list_pages')
    await nextTick()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(1)
    expect(rows[0]?.text()).toContain('ai-page-builder__list_pages')
    expect(rows[0]?.text()).not.toContain('halo_get_post')
    const { useRecentCalls } = await import('@/composables/useRecentCalls')
    const calls = vi.mocked(useRecentCalls).mock.calls
    const lastQuery = calls[calls.length - 1]![0]
    expect(lastQuery.value.toolName).toBe('ai-page-builder__list_pages')
    expect(lastQuery.value.page).toBe(1)
  })

  it('shows empty states for no calls and filtered-out calls', async () => {
    dataRef.value = callPage({ items: [], total: 0 })
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('暂无调用记录')

    await wrapper.get('select[aria-label="结果"]').setValue('SUCCESS')
    await nextTick()
    expect(wrapper.text()).toContain('没有匹配的调用记录')
  })

  it('keeps previous rows and shows an inline error when refresh fails', () => {
    isErrorRef.value = true
    errorRef.value = new Error('network down')
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('获取文章')
    expect(wrapper.text()).toContain('加载失败：network down')
  })

  it('shows an error with retry when initial load fails', async () => {
    dataRef.value = undefined
    isErrorRef.value = true
    errorRef.value = new Error('network down')
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('加载失败：network down')
    const retry = wrapper.findAll('button').find((button) => button.text() === '重试')
    await retry!.trigger('click')
    expect(refreshMock).toHaveBeenCalled()
  })
})
