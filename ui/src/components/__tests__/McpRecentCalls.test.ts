import type { McpCallPage } from '@/api'
import { McpCallOutcomeEnum, McpCallSourceTypeEnum } from '@/api'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick, ref, type PropType, type Ref } from 'vue'
import McpRecentCalls from '../McpRecentCalls.vue'

const { listMcpCalls, refreshMock, clearCallsMock, dialogWarningMock } = vi.hoisted(() => ({
  listMcpCalls: vi.fn<() => unknown>(),
  refreshMock: vi.fn<() => void>(),
  clearCallsMock: vi.fn<() => Promise<void>>(),
  dialogWarningMock: vi.fn<(options: { onConfirm?: () => Promise<void> | void }) => void>(),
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

vi.mock('@halo-dev/components', async () => {
  const actual =
    await vi.importActual<typeof import('@halo-dev/components')>('@halo-dev/components')
  return {
    ...actual,
    Dialog: {
      warning: dialogWarningMock,
    },
    Toast: {
      success: vi.fn<() => void>(),
      error: vi.fn<() => void>(),
    },
  }
})

vi.mock('@/api', () => ({
  mcpConsoleApiClient: {
    listMcpCalls,
  },
  McpCallOutcomeEnum: {
    Success: 'SUCCESS',
    ToolError: 'TOOL_ERROR',
    ProtocolError: 'PROTOCOL_ERROR',
    InternalError: 'INTERNAL_ERROR',
    Cancelled: 'CANCELLED',
  },
  McpCallSourceTypeEnum: {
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
        source: { type: 'BUILT_IN', pluginName: 'mcp-server', displayName: 'MCP Server' },
      },
      {
        name: 'halo_list_pages',
        title: '查询页面',
        description: '',
        readOnly: true,
        destructive: false,
        category: 'PAGE',
        source: { type: 'BUILT_IN', pluginName: 'mcp-server', displayName: 'MCP Server' },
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

const dataRef = ref<McpCallPage | undefined>(undefined)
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
  keyword?: string
  timeRange?: string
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
  useClearCalls: () => ({
    mutateAsync: clearCallsMock,
    isLoading: ref(false),
  }),
}))

const callPage = (overrides: Partial<McpCallPage> = {}): McpCallPage => ({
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
      sourceType: McpCallSourceTypeEnum.BuiltIn,
      sourcePlugin: 'mcp-server',
      outcome: McpCallOutcomeEnum.Success,
      clientIp: '203.0.113.10',
      resultSummary: 'Loaded post hello',
      hasArguments: true,
      hasResponse: true,
    },
  ],
  page: 1,
  size: 20,
  total: 1,
  totalPages: 1,
  hasNext: false,
  retentionDays: 90,
  storageHealthy: true,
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
  template:
    '<button type="button" :disabled="disabled" @click="$emit(\'click\')"><slot name="icon" /><slot /></button>',
})

const AlertStub = defineComponent({
  props: ['title', 'description', 'color'],
  template: '<div class="v-alert"><span>{{ title }}</span><span>{{ description }}</span></div>',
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
  props: {
    modelValue: { type: [String, Number, Boolean], default: undefined },
    label: { type: String, default: '' },
    options: {
      type: Array as PropType<{ label: string; value?: unknown }[]>,
      default: () => [],
    },
    showClearOption: { type: Boolean, default: false },
    clearLabel: { type: String, default: '' },
  },
  emits: ['update:modelValue'],
  setup(props, { emit }) {
    const selectValue = computed(() => props.modelValue ?? '')
    function onChange(event: Event) {
      const value = (event.target as HTMLSelectElement).value
      emit('update:modelValue', value === '' ? undefined : value)
    }
    return { selectValue, onChange }
  },
  template: `<select :aria-label="label" :value="selectValue" @change="onChange">
    <option v-if="showClearOption" value="">{{ clearLabel }}</option>
    <option v-for="item in options" :key="item.value" :value="item.value">{{ item.label }}</option>
  </select>`,
})

const DetailDrawerStub = defineComponent({
  props: ['call'],
  emits: ['close'],
  template:
    '<div data-testid="call-detail-drawer" :data-call-id="call.id"><button type="button" @click="$emit(\'close\')">CloseDrawer</button></div>',
})

function mountComponent() {
  return mount(McpRecentCalls, {
    global: {
      stubs: {
        VAlert: AlertStub,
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
        McpCallDetailDrawer: DetailDrawerStub,
      },
      directives: {
        tooltip: () => {},
      },
    },
  })
}

function filterDropdown(wrapper: ReturnType<typeof mountComponent>, label: string) {
  const dropdown = wrapper
    .findAllComponents(FilterDropdownStub)
    .find((component) => component.props('label') === label)
  if (!dropdown) {
    throw new Error(`Filter dropdown not found: ${label}`)
  }
  return dropdown
}

describe('McpRecentCalls', () => {
  beforeEach(() => {
    dataRef.value = callPage()
    isLoadingRef.value = false
    isErrorRef.value = false
    errorRef.value = null
    isFetchingRef.value = false
    listMcpCalls.mockReset()
    refreshMock.mockReset()
    clearCallsMock.mockReset()
    dialogWarningMock.mockReset()
  })

  it('renders persisted call metadata, error hints, and opens detail drawer', async () => {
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
          sourceType: McpCallSourceTypeEnum.Plugin,
          sourcePlugin: 'plugin',
          outcome: McpCallOutcomeEnum.ToolError,
          errorCode: 'FORBIDDEN',
          errorMessage: 'Key cannot use plugin__tool',
          clientIp: '198.51.100.7',
          hasArguments: true,
          hasResponse: true,
        },
      ],
    })
    const wrapper = mountComponent()
    const text = wrapper.text()

    expect(text).toContain('调用记录')
    expect(text).toContain('每 5 秒自动刷新')
    expect(text).toContain('共 2 条匹配')
    expect(text).toContain('获取文章')
    expect(text).toContain('halo_get_post')
    expect(text).toContain('203.0.113.10')
    expect(text).toContain('Loaded post hello')
    expect(text).toContain('FORBIDDEN')
    expect(text).toContain('Key cannot use plugin__tool')

    await wrapper.findAll('tbody tr')[1]!.trigger('click')
    await nextTick()
    expect(wrapper.get('[data-testid="call-detail-drawer"]').attributes('data-call-id')).toBe('2')
  })

  it('renders tool first and time after the result summary', () => {
    const wrapper = mountComponent()
    const headers = wrapper.findAll('thead th').map((header) => header.text())
    const cells = wrapper.findAll('tbody tr')[0]!.findAll('td')

    expect(headers).toEqual(['工具', '密钥 / 来源 IP', '耗时', '结果 / 摘要', '时间', '操作'])
    expect(cells[0]?.text()).toContain('halo_get_post')
    expect(cells[4]?.text()).toContain('timeAgo:2026-08-22T08:00:00Z')
  })

  it('shows storage health alert when storage is degraded', () => {
    dataRef.value = callPage({
      items: [],
      total: 0,
      storageHealthy: false,
      storageError: 'Disk is read-only',
    })
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('调用记录异常')
    expect(wrapper.text()).toContain('Disk is read-only')
  })

  it('refreshes and supports clearing persisted records with confirmation', async () => {
    clearCallsMock.mockResolvedValue()
    const wrapper = mountComponent()
    const refreshButton = wrapper.findAll('button').find((b) => b.text().includes('刷新'))
    await refreshButton!.trigger('click')
    expect(refreshMock).toHaveBeenCalled()

    const clearButton = wrapper.findAll('button').find((b) => b.text().includes('清空记录'))
    await clearButton!.trigger('click')
    expect(dialogWarningMock).toHaveBeenCalledTimes(1)
    await dialogWarningMock.mock.calls[0]![0].onConfirm?.()
    expect(clearCallsMock).toHaveBeenCalledTimes(1)
  })

  it('resets page to 1 when filters change and supports clearing filters', async () => {
    const wrapper = mountComponent()
    const { useRecentCalls } = await import('@/composables/useRecentCalls')
    const mockedUseRecentCalls = vi.mocked(useRecentCalls)

    expect(filterDropdown(wrapper, '时间').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '时间').props('showClearOption')).toBe(true)
    expect(filterDropdown(wrapper, '时间').props('clearLabel')).toBe('全部时间')
    expect(filterDropdown(wrapper, '密钥').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '密钥').props('showClearOption')).toBe(true)
    expect(filterDropdown(wrapper, '密钥').props('clearLabel')).toBe('全部')
    expect(filterDropdown(wrapper, '工具').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '结果').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '结果').props('showClearOption')).toBe(true)
    expect(filterDropdown(wrapper, '结果').props('clearLabel')).toBe('全部')

    const nextButton = wrapper.findAll('button').find((b) => b.text().includes('Next'))
    await nextButton!.trigger('click')
    const lastQueryBeforeFilter =
      mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQueryBeforeFilter.value.page).toBe(2)

    await wrapper.get('select[aria-label="结果"]').setValue('SUCCESS')
    await nextTick()
    let lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.page).toBe(1)
    expect(lastQuery.value.outcome).toBe('SUCCESS')
    expect(filterDropdown(wrapper, '结果').props('modelValue')).toBe('SUCCESS')

    await wrapper.get('select[aria-label="密钥"]').setValue('key-1')
    await nextTick()
    lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.keyId).toBe('key-1')

    await wrapper.get('select[aria-label="时间"]').setValue('24h')
    await nextTick()
    lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.timeRange).toBe('24h')
    expect(filterDropdown(wrapper, '时间').props('modelValue')).toBe('24h')

    await wrapper.get('select[aria-label="时间"]').setValue('')
    await nextTick()
    lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.timeRange).toBe('')
    expect(filterDropdown(wrapper, '时间').props('modelValue')).toBeUndefined()

    const clear = wrapper.findAll('button').find((button) => button.text() === '清空筛选')
    await clear!.trigger('click')
    await nextTick()
    lastQuery = mockedUseRecentCalls.mock.calls[mockedUseRecentCalls.mock.calls.length - 1]![0]
    expect(lastQuery.value.page).toBe(1)
    expect(lastQuery.value.keyId).toBeUndefined()
    expect(lastQuery.value.outcome).toBeUndefined()
    expect(lastQuery.value.timeRange).toBe('')
    expect(filterDropdown(wrapper, '密钥').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '结果').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '时间').props('modelValue')).toBeUndefined()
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
          sourceType: McpCallSourceTypeEnum.Plugin,
          sourcePlugin: 'ai-page-builder',
          outcome: McpCallOutcomeEnum.Success,
          hasArguments: false,
          hasResponse: true,
        },
      ],
    })
    const wrapper = mountComponent()
    const toolSelect = wrapper.get('select[aria-label="工具"]')
    const labels = toolSelect.findAll('option').map((option) => option.text())

    expect(filterDropdown(wrapper, '工具').props('modelValue')).toBeUndefined()
    expect(filterDropdown(wrapper, '工具').props('showClearOption')).toBe(true)
    expect(filterDropdown(wrapper, '工具').props('clearLabel')).toBe('全部')
    expect(labels).toEqual([
      '全部',
      '获取文章 · halo_get_post',
      '查询页面 · halo_list_pages',
      '查询页面 · ai-page-builder__list_pages',
      'custom_plugin_tool',
    ])

    await toolSelect.setValue('ai-page-builder__list_pages')
    await nextTick()

    const rows = wrapper.findAll('tbody tr')
    expect(rows).toHaveLength(1)
    expect(rows[0]?.text()).toContain('ai-page-builder__list_pages')

    await toolSelect.setValue('')
    await nextTick()
    expect(wrapper.findAll('tbody tr')).toHaveLength(2)
    expect(filterDropdown(wrapper, '工具').props('modelValue')).toBeUndefined()
  })

  it('shows empty states and inline error handling', async () => {
    dataRef.value = callPage({ items: [], total: 0 })
    const wrapper = mountComponent()
    expect(wrapper.text()).toContain('暂无调用记录')

    await wrapper.get('select[aria-label="结果"]').setValue('SUCCESS')
    await nextTick()
    expect(wrapper.text()).toContain('没有匹配的调用记录')

    dataRef.value = callPage()
    isErrorRef.value = true
    errorRef.value = new Error('network down')
    await nextTick()
    expect(wrapper.text()).toContain('加载失败：network down')
  })
})
