import type { McpCallDetail, McpCallPage } from '@/api'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, ref, type Ref } from 'vue'
import {
  QK_CALL_DETAIL,
  QK_RECENT_CALLS,
  useCallDetail,
  useClearCalls,
  useRecentCalls,
  type RecentCallQuery,
} from '../useRecentCalls'

const {
  listMcpCalls,
  getMcpCall,
  clearMcpCalls,
  useQueryMock,
  useMutationMock,
  invalidateQueries,
  visibility,
} = vi.hoisted(() => ({
  listMcpCalls: vi.fn<() => Promise<{ data: McpCallPage }>>(),
  getMcpCall: vi.fn<() => Promise<{ data: McpCallDetail }>>(),
  clearMcpCalls: vi.fn<() => Promise<void>>(),
  useQueryMock: vi.fn<(options: Record<string, unknown>) => { data: Ref<null> }>(),
  useMutationMock: vi.fn<(options: Record<string, unknown>) => Record<string, unknown>>(),
  invalidateQueries: vi.fn<() => Promise<void>>(),
  visibility: vi.fn<() => Ref<'visible' | 'hidden'>>(),
}))

vi.mock('@tanstack/vue-query', async () => {
  const actual = await vi.importActual<typeof import('@tanstack/vue-query')>('@tanstack/vue-query')
  return {
    ...actual,
    useQuery: useQueryMock,
    useMutation: useMutationMock,
    useQueryClient: () => ({ invalidateQueries }),
  }
})

vi.mock('@vueuse/core', () => ({
  useDocumentVisibility: visibility,
}))

vi.mock('@/api', () => ({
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
  mcpConsoleApiClient: {
    listMcpCalls,
    getMcpCall,
    clearMcpCalls,
  },
}))

async function mount(component: ReturnType<typeof defineComponent>) {
  const { mount: mountImpl } = await import('@vue/test-utils')
  return mountImpl(component)
}

function mountComposable(query: RecentCallQuery) {
  const queryRef = ref(query)

  const TestComponent = defineComponent({
    setup() {
      const result = useRecentCalls(queryRef)
      return { result, query: queryRef }
    },
    template: '<div />',
  })

  return mount(TestComponent)
}

describe('useRecentCalls', () => {
  it('calls the API with the provided query and resolves time range at fetch time', async () => {
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-08-22T08:00:00.000Z'))
      visibility.mockReturnValue(ref('visible'))
      const page: McpCallPage = {
        items: [],
        page: 2,
        size: 20,
        total: 0,
        totalPages: 0,
        hasNext: false,
        retentionDays: 90,
        storageHealthy: true,
      }
      listMcpCalls.mockResolvedValue({ data: page })

      await mountComposable({
        page: 2,
        size: 20,
        keyId: 'key-1',
        toolName: 'halo_get_post',
        outcome: 'SUCCESS',
        keyword: 'hello',
        timeRange: '24h',
      })

      const calls = useQueryMock.mock.calls
      const options = calls[calls.length - 1]![0]
      expect((options.queryKey as Ref<unknown>).value).toEqual([
        QK_RECENT_CALLS,
        expect.any(Object),
      ])

      const result = await (options.queryFn as () => Promise<McpCallPage>)()
      expect(listMcpCalls).toHaveBeenCalledWith({
        page: 2,
        size: 20,
        keyId: 'key-1',
        toolName: 'halo_get_post',
        outcome: 'SUCCESS',
        keyword: 'hello',
        from: '2026-08-21T08:00:00.000Z',
      })
      expect(result).toEqual(page)

      listMcpCalls.mockClear()
      vi.setSystemTime(new Date('2026-08-22T09:30:00.000Z'))
      await (options.queryFn as () => Promise<McpCallPage>)()
      expect(listMcpCalls).toHaveBeenCalledWith({
        page: 2,
        size: 20,
        keyId: 'key-1',
        toolName: 'halo_get_post',
        outcome: 'SUCCESS',
        keyword: 'hello',
        from: '2026-08-21T09:30:00.000Z',
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('refetches every 5 seconds while visible and stops while hidden', async () => {
    visibility.mockReturnValue(ref('visible'))
    useQueryMock.mockReturnValue({ data: ref(null) })

    await mountComposable({ page: 1, size: 20 })
    let options = useQueryMock.mock.calls[useQueryMock.mock.calls.length - 1]![0]
    expect((options.refetchInterval as () => number | false)()).toBe(5000)
    expect(options.keepPreviousData).toBe(true)

    visibility.mockReturnValue(ref('hidden'))
    await mountComposable({ page: 1, size: 20 })
    options = useQueryMock.mock.calls[useQueryMock.mock.calls.length - 1]![0]
    expect((options.refetchInterval as () => number | false)()).toBe(false)
  })

  it('fetches call details by id and invalidates queries after clear', async () => {
    const idRef = ref<number | undefined>(42)
    getMcpCall.mockResolvedValue({
      data: {
        id: 42,
        startedAt: '2026-08-21T08:00:00Z',
        durationMillis: 15,
        keyId: 'key-1',
        keyDisplayName: 'Automation',
        keyPrefix: 'hmcp_key',
        ownerName: 'admin',
        toolName: 'halo_get_post',
        sourceType: 'BUILT_IN',
        outcome: 'SUCCESS',
        argumentsTruncated: false,
        responseTruncated: false,
      },
    })

    const DetailComponent = defineComponent({
      setup() {
        useCallDetail(idRef)
        useClearCalls()
      },
      template: '<div />',
    })
    await mount(DetailComponent)

    const detailOptions = useQueryMock.mock.calls[useQueryMock.mock.calls.length - 1]![0]
    expect((detailOptions.queryKey as Ref<unknown>).value).toEqual([QK_CALL_DETAIL, 42])
    expect((detailOptions.enabled as Ref<boolean>).value).toBe(true)
    await (detailOptions.queryFn as () => Promise<McpCallDetail>)()
    expect(getMcpCall).toHaveBeenCalledWith({ id: 42 })

    const clearOptions = useMutationMock.mock.calls[useMutationMock.mock.calls.length - 1]![0]
    clearMcpCalls.mockResolvedValue()
    await (clearOptions.mutationFn as () => Promise<void>)()
    expect(clearMcpCalls).toHaveBeenCalled()
    await (clearOptions.onSuccess as () => Promise<void>)()
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: [QK_RECENT_CALLS] })
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: [QK_CALL_DETAIL] })
  })
})
