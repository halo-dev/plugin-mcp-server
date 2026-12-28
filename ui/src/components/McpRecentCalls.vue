<script setup lang="ts">
import {
  type ListMcpCallsOutcomeEnum,
  type McpCall,
  McpCallOutcomeEnum,
  type McpCallOutcomeEnum as McpCallOutcomeEnumType,
} from '@/api'
import McpCallDetailDrawer from '@/components/McpCallDetailDrawer.vue'
import { useAccessKeys } from '@/composables/useAccessKeys'
import { useClearCalls, useRecentCalls } from '@/composables/useRecentCalls'
import { useTools } from '@/composables/useTools'
import {
  type CallTimeRange,
  formatDuration,
  outcomeLabels,
  outcomeTagColor,
  sourceLabels,
  sourceTagColor,
} from '@/utils/recent-call'
import {
  Dialog,
  type FilterDropdownValue,
  Toast,
  VAlert,
  VButton,
  VCard,
  VEmpty,
  VFilterDropdown,
  VLoading,
  VPagination,
  VTag,
} from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { refDebounced } from '@vueuse/core'
import { computed, ref, shallowRef, watch } from 'vue'
import DeleteIcon from '~icons/mingcute/delete-line'
import RefreshIcon from '~icons/mingcute/refresh-1-line'
import SearchIcon from '~icons/mingcute/search-line'

const { data: keys } = useAccessKeys()
const { data: tools } = useTools()
const { mutateAsync: clearCalls, isLoading: isClearing } = useClearCalls()

const page = ref(1)
const keywordInput = shallowRef('')
const debouncedKeyword = refDebounced(keywordInput, 250)
const timeRange = ref<FilterDropdownValue | undefined>(undefined)
const keyId = ref<FilterDropdownValue | undefined>(undefined)
const toolName = ref<FilterDropdownValue | undefined>(undefined)
const outcome = ref<FilterDropdownValue | undefined>(undefined)
const selectedCall = shallowRef<McpCall>()

function filterValue(value: FilterDropdownValue | undefined) {
  return typeof value === 'string' ? value || undefined : undefined
}

function normalizedTimeRange(value: FilterDropdownValue | undefined): CallTimeRange {
  return value === '24h' || value === '7d' || value === '30d' ? value : ''
}

watch([debouncedKeyword, timeRange, keyId, toolName, outcome], () => {
  page.value = 1
})

const hasActiveFilters = computed(() =>
  Boolean(
    keywordInput.value.trim() ||
    filterValue(timeRange.value) ||
    filterValue(keyId.value) ||
    filterValue(toolName.value) ||
    filterValue(outcome.value),
  ),
)

const query = computed(() => {
  const trimmedKeyword = debouncedKeyword.value.trim()
  return {
    page: page.value,
    size: 20,
    keyId: filterValue(keyId.value),
    toolName: filterValue(toolName.value),
    outcome: filterValue(outcome.value) as ListMcpCallsOutcomeEnum | undefined,
    keyword: trimmedKeyword || undefined,
    timeRange: normalizedTimeRange(timeRange.value),
  }
})

const { data, isLoading, isError, error, refetch, isFetching } = useRecentCalls(query)

const timeRangeOptions = [
  { label: '近 24 小时', value: '24h' },
  { label: '近 7 天', value: '7d' },
  { label: '近 30 天', value: '30d' },
]

const outcomeOptions = computed(() => {
  return Object.values(McpCallOutcomeEnum).map((value) => ({
    value,
    label: outcomeLabels[value as McpCallOutcomeEnumType],
  }))
})

function handleRefresh() {
  refetch()
}

function handlePageChange(nextPage: number) {
  page.value = nextPage
}

function clearFilters() {
  keywordInput.value = ''
  timeRange.value = undefined
  keyId.value = undefined
  toolName.value = undefined
  outcome.value = undefined
  page.value = 1
}

function confirmClearCalls() {
  Dialog.warning({
    title: '清空调用记录',
    description: '将永久删除本地保存的所有 MCP 调用记录，且无法恢复。',
    confirmType: 'danger',
    confirmText: '清空',
    cancelText: '取消',
    onConfirm: async () => {
      try {
        await clearCalls()
        selectedCall.value = undefined
        page.value = 1
        Toast.success('已清空调用记录')
      } catch (err) {
        const message = err instanceof Error ? err.message : '请稍后重试'
        Toast.error(`清空失败：${message}`)
      }
    },
  })
}

const keyFilterOptions = computed(() => {
  return (
    keys.value?.map((key) => {
      return {
        label: `${key.displayName} (${key.keyPrefix}…)`,
        value: key.name,
      }
    }) || []
  )
})

const toolFilterOptions = computed(() => {
  return (
    tools.value?.map((tool) => {
      return {
        label: tool.title ? `${tool.title} · ${tool.name}` : tool.name,
        value: tool.name,
      }
    }) || []
  )
})

const toolTitlesByName = computed(() => {
  return new Map(tools.value?.map((tool) => [tool.name, tool.title || tool.name]) || [])
})

function toolDisplayName(name: string) {
  return toolTitlesByName.value.get(name) || name
}

function callHint(call: McpCall) {
  if (call.errorMessage) {
    return call.errorMessage
  }
  if (call.resultSummary) {
    return call.resultSummary
  }
  return ''
}
</script>

<template>
  <VCard flush>
    <template #header>
      <div class=":uno: flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div class=":uno: flex items-center gap-2.5">
          <span class=":uno: text-sm font-medium text-foreground">调用记录</span>
          <span class=":uno: inline-flex items-center gap-1.5 text-[11.5px] text-foreground-subtle">
            <span class=":uno: h-1.5 w-1.5 shrink-0 rounded-full bg-success" aria-hidden="true" />
            每 5 秒自动刷新
          </span>
        </div>
        <div class=":uno: flex items-center gap-2">
          <VButton
            size="sm"
            color="danger"
            variant="soft"
            :loading="isClearing"
            :disabled="isClearing || !(data?.total ?? 0)"
            @click="confirmClearCalls"
          >
            <template #icon>
              <DeleteIcon />
            </template>
            清空记录
          </VButton>
          <VButton size="sm" :loading="isFetching" :disabled="isFetching" @click="handleRefresh">
            <template #icon>
              <RefreshIcon />
            </template>
            刷新
          </VButton>
        </div>
      </div>
    </template>

    <div v-if="data && !data.storageHealthy" class=":uno: border-b border-border px-4 py-3">
      <VAlert
        color="warning"
        title="调用记录异常"
        :description="data.storageError || '调用记录暂时不可用，请检查服务端日志或稍后重试。'"
        :closable="false"
      />
    </div>

    <div class=":uno: flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
      <label
        class=":uno: flex h-8 w-full max-w-[260px] items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2.5 text-foreground-muted transition-all focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30"
      >
        <SearchIcon class=":uno: h-3.5 w-3.5 shrink-0" />
        <input
          v-model="keywordInput"
          type="search"
          placeholder="搜索工具、错误、IP、参数或摘要"
          aria-label="搜索调用记录"
          class=":uno: min-w-0 flex-1 border-none bg-transparent p-0 text-[13px] text-foreground outline-none placeholder:text-foreground-subtle"
        />
      </label>
      <VFilterDropdown
        v-model="timeRange"
        label="时间"
        show-clear-option
        clear-label="全部时间"
        :options="timeRangeOptions"
      />
      <VFilterDropdown
        v-model="keyId"
        label="密钥"
        show-clear-option
        clear-label="全部"
        :options="keyFilterOptions"
      />
      <VFilterDropdown
        v-model="toolName"
        label="工具"
        show-clear-option
        clear-label="全部"
        :options="toolFilterOptions"
      />
      <VFilterDropdown
        v-model="outcome"
        label="结果"
        show-clear-option
        clear-label="全部"
        :options="outcomeOptions"
      />
      <button
        type="button"
        class=":uno: inline-flex items-center rounded px-1 py-0.5 text-xs font-medium text-link transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        @click="clearFilters"
      >
        清空筛选
      </button>
      <span class=":uno: flex-1"></span>
      <span class=":uno: whitespace-nowrap text-xs text-foreground-muted">
        共 {{ data?.total ?? 0 }} 条匹配
      </span>
    </div>

    <div
      v-if="isError && !isLoading && !data?.items.length"
      class=":uno: flex flex-wrap items-center gap-2 px-4 py-3 text-sm text-danger-strong"
    >
      加载失败：{{ error?.message || '无法获取调用记录，请稍后重试。' }}
      <VButton size="xs" :loading="isFetching" @click="handleRefresh">重试</VButton>
    </div>
    <VEmpty
      v-else-if="!isLoading && !data?.items.length"
      :title="hasActiveFilters ? '没有匹配的调用记录' : '暂无调用记录'"
      :message="hasActiveFilters ? '调整筛选条件后再试。' : '尚未记录任何 MCP 工具调用。'"
    />
    <template v-else>
      <div class=":uno: overflow-x-auto">
        <table class=":uno: w-full min-w-[880px] border-collapse text-left">
          <thead>
            <tr
              class=":uno: border-b border-border bg-surface-subtle text-[11.5px] text-foreground-muted"
            >
              <th class=":uno: px-4 py-2.5 font-medium" style="width: 24%">工具</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 20%">密钥 / 来源 IP</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 9%">耗时</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 27%">结果 / 摘要</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 12%">时间</th>
              <th class=":uno: px-4 py-2.5 text-right font-medium" style="width: 8%">操作</th>
            </tr>
          </thead>
          <tbody v-if="isLoading">
            <tr>
              <td colspan="6" class=":uno: py-4">
                <VLoading />
              </td>
            </tr>
          </tbody>
          <tbody v-else>
            <tr
              v-for="call in data?.items ?? []"
              :key="call.id"
              tabindex="0"
              class=":uno: cursor-pointer border-b border-border transition-colors last:border-b-0 hover:bg-surface-hover focus-visible:bg-surface-hover focus-visible:outline-none"
              @click="selectedCall = call"
              @keydown.enter.prevent="selectedCall = call"
            >
              <td class=":uno: px-4 py-3 align-middle">
                <div class=":uno: flex items-center gap-1.5">
                  <span class=":uno: truncate text-[13px] font-medium text-foreground">
                    {{ toolDisplayName(call.toolName) }}
                  </span>
                  <VTag :color="sourceTagColor[call.sourceType]" size="sm">{{
                    sourceLabels[call.sourceType]
                  }}</VTag>
                </div>
                <div class=":uno: mt-px truncate font-mono text-[11px] text-foreground-muted">
                  {{ call.toolName }}
                  <template v-if="call.sourcePlugin && call.sourceType === 'PLUGIN'">
                    · {{ call.sourcePlugin }}
                  </template>
                </div>
              </td>
              <td class=":uno: px-3.5 py-3 align-middle">
                <div class=":uno: truncate text-[13px] text-foreground">
                  {{ call.keyDisplayName }}
                </div>
                <div class=":uno: mt-px truncate font-mono text-[11px] text-foreground-muted">
                  {{ call.keyPrefix }}… · {{ call.ownerName }}
                  <template v-if="call.clientIp"> · {{ call.clientIp }}</template>
                </div>
              </td>
              <td
                class=":uno: whitespace-nowrap px-3.5 py-3 align-middle font-mono text-xs text-foreground-secondary"
              >
                {{ formatDuration(call.durationMillis) }}
              </td>
              <td class=":uno: max-w-[300px] px-3.5 py-3 align-middle">
                <div class=":uno: flex flex-wrap items-center gap-1.5">
                  <VTag :color="outcomeTagColor[call.outcome]" size="sm">{{
                    outcomeLabels[call.outcome]
                  }}</VTag>
                  <code
                    v-if="call.errorCode"
                    class=":uno: rounded bg-danger-soft px-1.5 py-0.5 font-mono text-[11px] text-danger-strong"
                    >{{ call.errorCode }}</code
                  >
                </div>
                <div
                  v-if="callHint(call)"
                  class=":uno: mt-1 truncate text-[11.5px]"
                  :class="call.errorMessage ? 'text-danger-strong' : 'text-foreground-muted'"
                  :title="callHint(call)"
                >
                  {{ callHint(call) }}
                </div>
              </td>
              <td class=":uno: px-3.5 py-3 align-middle">
                <span
                  v-tooltip="utils.date.format(call.startedAt)"
                  class=":uno: whitespace-nowrap text-[12.5px] text-foreground-secondary"
                >
                  {{ utils.date.timeAgo(call.startedAt) }}
                </span>
              </td>
              <td class=":uno: px-4 py-3 text-right align-middle">
                <button
                  type="button"
                  class=":uno: inline-flex items-center rounded px-1.5 py-0.5 text-xs font-medium text-link transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                  @click.stop="selectedCall = call"
                >
                  详情
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="isError && !isLoading"
        class=":uno: border-t border-border px-4 py-2 text-xs text-danger-strong"
      >
        加载失败：{{ error?.message || '无法获取调用记录，请稍后重试。' }}
      </div>
    </template>

    <template #footer>
      <div class=":uno: flex justify-end">
        <VPagination
          v-model:page="page"
          :size="20"
          :total="data?.total || 0"
          :size-options="[20]"
          @update:page="handlePageChange"
        />
      </div>
    </template>
  </VCard>

  <McpCallDetailDrawer v-if="selectedCall" :call="selectedCall" @close="selectedCall = undefined" />
</template>
