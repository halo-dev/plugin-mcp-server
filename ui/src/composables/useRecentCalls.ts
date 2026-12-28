import {
  mcpConsoleApiClient,
  type ListMcpCallsOutcomeEnum,
  type McpCallDetail,
  type McpCallPage,
} from '@/api'
import { type CallTimeRange, resolveTimeRangeFrom } from '@/utils/recent-call'
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query'
import { useDocumentVisibility } from '@vueuse/core'
import { computed, type Ref } from 'vue'

export const QK_RECENT_CALLS = 'plugin-mcp-server:calls'
export const QK_CALL_DETAIL = 'plugin-mcp-server:call-detail'

export interface RecentCallQuery {
  page: number
  size: number
  keyId?: string
  toolName?: string
  outcome?: ListMcpCallsOutcomeEnum
  keyword?: string
  timeRange?: CallTimeRange
}

export function useRecentCalls(query: Ref<RecentCallQuery>) {
  const visibility = useDocumentVisibility()
  const queryKey = computed(() => [QK_RECENT_CALLS, query.value])

  return useQuery<McpCallPage, Error>({
    queryKey,
    queryFn: async () => {
      const { timeRange, ...filters } = query.value
      const { data } = await mcpConsoleApiClient.listMcpCalls({
        ...filters,
        from: resolveTimeRangeFrom(timeRange ?? ''),
      })
      return data
    },
    refetchInterval: () => (visibility.value === 'visible' ? 5000 : false),
    keepPreviousData: true,
  })
}

export function useCallDetail(id: Ref<number | undefined>) {
  const queryKey = computed(() => [QK_CALL_DETAIL, id.value])

  return useQuery<McpCallDetail, Error>({
    queryKey,
    queryFn: async () => {
      const { data } = await mcpConsoleApiClient.getMcpCall({ id: id.value! })
      return data
    },
    enabled: computed(() => typeof id.value === 'number' && id.value > 0),
  })
}

export function useClearCalls() {
  const queryClient = useQueryClient()

  return useMutation<void, Error, void>({
    mutationFn: async () => {
      await mcpConsoleApiClient.clearMcpCalls()
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: [QK_RECENT_CALLS] })
      await queryClient.invalidateQueries({ queryKey: [QK_CALL_DETAIL] })
    },
  })
}
