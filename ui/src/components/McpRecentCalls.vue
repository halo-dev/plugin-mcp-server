<script setup lang="ts">
import {
  type ListMcpRecentCallsOutcomeEnum,
  McpRecentCallOutcomeEnum,
  type McpRecentCallOutcomeEnum as McpRecentCallOutcomeEnumType,
} from '@/api'
import { useAccessKeys } from '@/composables/useAccessKeys'
import { useRecentCalls } from '@/composables/useRecentCalls'
import { useTools } from '@/composables/useTools'
import {
  formatDuration,
  outcomeLabels,
  outcomeTagColor,
  sourceLabels,
  sourceTagColor,
} from '@/utils/recent-call'
import {
  type FilterDropdownValue,
  VButton,
  VCard,
  VEmpty,
  VFilterDropdown,
  VLoading,
  VPagination,
  VTag,
} from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { computed, ref, watch } from 'vue'
import RefreshIcon from '~icons/mingcute/refresh-1-line'
import InfoIcon from '~icons/mingcute/information-line'

const { data: keys } = useAccessKeys()
const { data: tools } = useTools()

const page = ref(1)
const keyId = ref<FilterDropdownValue | undefined>('')
const toolName = ref<FilterDropdownValue | undefined>('')
const outcome = ref<FilterDropdownValue | undefined>('')

function filterValue(value: FilterDropdownValue | undefined) {
  return typeof value === 'string' ? value || undefined : undefined
}

watch([keyId, toolName, outcome], () => {
  page.value = 1
})

const hasActiveFilters = computed(() =>
  Boolean(filterValue(keyId.value) || filterValue(toolName.value) || filterValue(outcome.value)),
)

const query = computed(() => ({
  page: page.value,
  size: 20,
  keyId: filterValue(keyId.value),
  toolName: filterValue(toolName.value),
  outcome: filterValue(outcome.value) as ListMcpRecentCallsOutcomeEnum | undefined,
}))

const { data, isLoading, isError, error, refetch, isFetching } = useRecentCalls(query)

const outcomeOptions = computed(() => {
  return [
    {
      label: '全部',
      value: '',
    },
    ...Object.values(McpRecentCallOutcomeEnum).map((value) => ({
      value,
      label: outcomeLabels[value as McpRecentCallOutcomeEnumType],
    })),
  ]
})

function handleRefresh() {
  refetch()
}

function handlePageChange(nextPage: number) {
  page.value = nextPage
}

function clearFilters() {
  keyId.value = ''
  toolName.value = ''
  outcome.value = ''
  page.value = 1
}

const keyFilterOptions = computed(() => {
  return [
    {
      label: '全部',
      value: '',
    },
    ...(keys.value?.map((key) => {
      return {
        label: `${key.displayName} (${key.keyPrefix}…)`,
        value: key.name,
      }
    }) || []),
  ]
})

const toolFilterOptions = computed(() => {
  return [
    {
      label: '全部',
      value: '',
    },
    ...(tools.value?.map((tool) => {
      return {
        label: tool.title ? `${tool.title} · ${tool.name}` : tool.name,
        value: tool.name,
      }
    }) || []),
  ]
})

const toolTitlesByName = computed(() => {
  return new Map(tools.value?.map((tool) => [tool.name, tool.title || tool.name]) || [])
})

function toolDisplayName(name: string) {
  return toolTitlesByName.value.get(name) || name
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
        <VButton size="sm" :loading="isFetching" :disabled="isFetching" @click="handleRefresh">
          <template #icon>
            <RefreshIcon />
          </template>
          刷新
        </VButton>
      </div>
    </template>

    <div class=":uno: flex flex-wrap items-center gap-2 border-b border-border px-4 py-2.5">
      <VFilterDropdown v-model="keyId" label="密钥" :options="keyFilterOptions" />
      <VFilterDropdown v-model="toolName" label="工具" :options="toolFilterOptions" />
      <VFilterDropdown v-model="outcome" label="结果" :options="outcomeOptions" />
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
      加载失败：{{ error?.message || '无法获取最近调用，请稍后重试。' }}
      <VButton size="xs" :loading="isFetching" @click="handleRefresh">重试</VButton>
    </div>
    <VEmpty
      v-else-if="!isLoading && !data?.items.length"
      :title="hasActiveFilters ? '没有匹配的调用记录' : '暂无调用记录'"
      :message="hasActiveFilters ? '调整筛选条件后再试。' : '当前实例尚未记录 MCP 工具调用。'"
    />
    <template v-else>
      <div class=":uno: overflow-x-auto">
        <table class=":uno: w-full min-w-[760px] border-collapse text-left">
          <thead>
            <tr
              class=":uno: border-b border-border bg-surface-subtle text-[11.5px] text-foreground-muted"
            >
              <th class=":uno: px-4 py-2.5 font-medium" style="width: 12%">时间</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 28%">工具</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 22%">密钥</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 9%">耗时</th>
              <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 9%">来源</th>
              <th class=":uno: px-4 py-2.5 font-medium" style="width: 10%">结果</th>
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
              class=":uno: border-b border-border last:border-b-0"
            >
              <td class=":uno: px-4 py-3 align-middle">
                <span
                  v-tooltip="utils.date.format(call.startedAt)"
                  class=":uno: whitespace-nowrap text-[12.5px] text-foreground-secondary"
                >
                  {{ utils.date.timeAgo(call.startedAt) }}
                </span>
              </td>
              <td class=":uno: px-3.5 py-3 align-middle">
                <div class=":uno: text-[13px] font-medium text-foreground">
                  {{ toolDisplayName(call.toolName) }}
                </div>
                <div class=":uno: mt-px font-mono text-[11px] text-foreground-muted">
                  {{ call.toolName }}
                </div>
              </td>
              <td class=":uno: px-3.5 py-3 align-middle">
                <div class=":uno: text-[13px] text-foreground">{{ call.keyDisplayName }}</div>
                <div class=":uno: mt-px font-mono text-[11px] text-foreground-muted">
                  {{ call.keyPrefix }}… · {{ call.ownerName }}
                </div>
              </td>
              <td
                class=":uno: whitespace-nowrap px-3.5 py-3 align-middle font-mono text-xs text-foreground-secondary"
              >
                {{ formatDuration(call.durationMillis) }}
              </td>
              <td class=":uno: px-3.5 py-3 align-middle">
                <VTag :color="sourceTagColor[call.sourceType]" size="sm">{{
                  sourceLabels[call.sourceType]
                }}</VTag>
              </td>
              <td class=":uno: px-4 py-3 align-middle">
                <VTag :color="outcomeTagColor[call.outcome]" size="sm">{{
                  outcomeLabels[call.outcome]
                }}</VTag>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div
        v-if="isError && !isLoading"
        class=":uno: border-t border-border px-4 py-2 text-xs text-danger-strong"
      >
        加载失败：{{ error?.message || '无法获取最近调用，请稍后重试。' }}
      </div>
    </template>

    <template #footer>
      <div class=":uno: flex flex-wrap items-center justify-between gap-3">
        <div class=":uno: inline-flex items-center gap-1.5 text-[11.5px] text-foreground-subtle">
          <InfoIcon class=":uno: h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          仅保留当前实例最近 500 条记录，重启或重载后清空
        </div>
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
</template>
