<script setup lang="ts">
import { McpRecentCallOutcomeEnum, type McpRecentCall } from '@/api'
import McpConnectionGuide from '@/components/McpConnectionGuide.vue'
import { useAccessKeys } from '@/composables/useAccessKeys'
import { useRecentCalls } from '@/composables/useRecentCalls'
import { useTools } from '@/composables/useTools'
import { formatDuration, outcomeKind } from '@/utils/recent-call'
import type { McpTab } from '@/utils/tabs'
import { toolStats } from '@/utils/tool'
import { VButton, VCard } from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { useNow } from '@vueuse/core'
import { computed } from 'vue'
import KeyIcon from '~icons/mingcute/key-2-line'
import ToolIcon from '~icons/mingcute/tool-line'
import FlashIcon from '~icons/mingcute/flash-line'
import CheckLineIcon from '~icons/mingcute/check-line'
import CloseLineIcon from '~icons/mingcute/close-line'
import TimeLineIcon from '~icons/mingcute/time-line'
import ArrowRightIcon from '~icons/mingcute/arrow-right-line'

const emit = defineEmits<{
  navigate: [tab: McpTab]
  create: []
}>()

const { data: keys } = useAccessKeys()
const { data: tools } = useTools()
const now = useNow({ interval: 60_000 })

const totalQuery = computed(() => ({ page: 1, size: 1 }))
const successQuery = computed(() => ({
  page: 1,
  size: 1,
  outcome: McpRecentCallOutcomeEnum.Success,
}))
const previewQuery = computed(() => ({ page: 1, size: 5 }))

const { data: recentTotal } = useRecentCalls(totalQuery)
const { data: recentSuccess } = useRecentCalls(successQuery)
const { data: recentPreview } = useRecentCalls(previewQuery)

const keyTotal = computed(() => keys.value?.length ?? 0)
const enabledKeyCount = computed(
  () =>
    keys.value?.filter(
      (key) =>
        key.enabled &&
        !key.deletionTimestamp &&
        (!key.expiresAt || new Date(key.expiresAt).getTime() > now.value.getTime()),
    ).length ?? 0,
)

const stats = computed(() => toolStats(tools.value ?? []))

function toolSegmentWidth(count: number) {
  if (!stats.value.total) {
    return '0%'
  }
  return `${(count / stats.value.total) * 100}%`
}

const callTotal = computed(() => recentTotal.value?.total ?? 0)
const callSuccess = computed(() => recentSuccess.value?.total ?? 0)
const callFailed = computed(() => Math.max(0, callTotal.value - callSuccess.value))
const successRateValue = computed(() => {
  if (!callTotal.value) {
    return 0
  }
  return Math.round((callSuccess.value / callTotal.value) * 100)
})

function callSegmentWidth(count: number) {
  if (!callTotal.value) {
    return '0%'
  }
  return `${(count / callTotal.value) * 100}%`
}

const recentCalls = computed<McpRecentCall[]>(() => recentPreview.value?.items ?? [])

const toolTitlesByName = computed(
  () => new Map((tools.value ?? []).map((tool) => [tool.name, tool.title || tool.name])),
)

function toolDisplayName(name: string) {
  return toolTitlesByName.value.get(name) || name
}
</script>

<template>
  <div class=":uno: flex flex-col gap-3.5">
    <div class=":uno: grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <button
        type="button"
        class=":uno: flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3.5 text-left shadow-xs transition-colors hover:border-border-strong hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="查看访问密钥"
        @click="emit('navigate', 'keys')"
      >
        <div class=":uno: flex items-center justify-between gap-2 text-foreground-muted">
          <span class=":uno: text-xs font-medium">访问密钥</span>
          <span
            class=":uno: inline-flex h-[26px] w-[26px] items-center justify-center rounded-md bg-surface-muted"
          >
            <KeyIcon class=":uno: h-4 w-4" />
          </span>
        </div>
        <div class=":uno: text-[24px] font-semibold leading-[1.15] tracking-[-0.01em] tabular-nums">
          {{ keyTotal }}
        </div>
        <div class=":uno: truncate text-xs text-foreground-muted">
          {{ enabledKeyCount }} 个已启用
        </div>
      </button>

      <button
        type="button"
        class=":uno: flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3.5 text-left shadow-xs transition-colors hover:border-border-strong hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="查看工具目录"
        @click="emit('navigate', 'tools')"
      >
        <div class=":uno: flex items-center justify-between gap-2 text-foreground-muted">
          <span class=":uno: text-xs font-medium">已注册工具</span>
          <span
            class=":uno: inline-flex h-[26px] w-[26px] items-center justify-center rounded-md bg-surface-muted"
          >
            <ToolIcon class=":uno: h-4 w-4" />
          </span>
        </div>
        <div class=":uno: text-[24px] font-semibold leading-[1.15] tracking-[-0.01em] tabular-nums">
          {{ stats.total }}
        </div>
        <div class=":uno: truncate text-xs text-foreground-muted">
          只读 {{ stats.readOnly }} · 写入 {{ stats.write }} · 破坏性 {{ stats.destructive }}
        </div>
        <div
          class=":uno: mt-1 flex h-[5px] gap-px overflow-hidden rounded-full bg-surface-muted"
          aria-hidden="true"
        >
          <span
            class=":uno: block h-full bg-foreground-subtle"
            :style="{ width: toolSegmentWidth(stats.readOnly) }"
          />
          <span
            class=":uno: block h-full bg-primary"
            :style="{ width: toolSegmentWidth(stats.write) }"
          />
          <span
            class=":uno: block h-full bg-danger"
            :style="{ width: toolSegmentWidth(stats.destructive) }"
          />
        </div>
      </button>

      <button
        type="button"
        class=":uno: flex flex-col gap-1.5 rounded-lg border border-border bg-surface p-3.5 text-left shadow-xs transition-colors hover:border-border-strong hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="查看调用记录"
        @click="emit('navigate', 'calls')"
      >
        <div class=":uno: flex items-center justify-between gap-2 text-foreground-muted">
          <span class=":uno: text-xs font-medium">最近调用</span>
          <span
            class=":uno: inline-flex h-[26px] w-[26px] items-center justify-center rounded-md bg-surface-muted"
          >
            <FlashIcon class=":uno: h-4 w-4" />
          </span>
        </div>
        <div class=":uno: text-[24px] font-semibold leading-[1.15] tracking-[-0.01em] tabular-nums">
          {{ callTotal }}
        </div>
        <div class=":uno: truncate text-xs text-foreground-muted">
          成功 {{ callSuccess }} · 失败 {{ callFailed }} · 成功率 {{ successRateValue }}%
        </div>
        <div
          class=":uno: mt-1 flex h-[5px] gap-px overflow-hidden rounded-full bg-surface-muted"
          aria-hidden="true"
        >
          <span
            class=":uno: block h-full bg-success"
            :style="{ width: callSegmentWidth(callSuccess) }"
          />
          <span
            class=":uno: block h-full bg-danger"
            :style="{ width: callSegmentWidth(callFailed) }"
          />
        </div>
      </button>
    </div>

    <div
      v-if="keys && !keys.length"
      class=":uno: flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3"
    >
      <div class=":uno: min-w-0">
        <div class=":uno: text-sm font-medium text-foreground">尚未创建 MCP 访问密钥</div>
        <div class=":uno: mt-0.5 text-xs text-foreground-muted">
          创建密钥后，即可在 Claude Code、Codex、Cursor、VS Code 等客户端中接入 Halo。
        </div>
      </div>
      <VButton color="primary" size="sm" @click="emit('create')">创建密钥</VButton>
    </div>

    <div
      class=":uno: grid grid-cols-1 items-start gap-3.5 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]"
    >
      <div class=":uno: min-w-0">
        <VCard title="接入指引">
          <McpConnectionGuide />
        </VCard>
      </div>

      <div class=":uno: min-w-0">
        <VCard flush title="最近调用">
          <template #actions>
            <button
              type="button"
              class=":uno: inline-flex items-center gap-1 rounded text-xs font-medium text-link transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              @click="emit('navigate', 'calls')"
            >
              查看全部
              <ArrowRightIcon class=":uno: h-3.5 w-3.5" />
            </button>
          </template>

          <div v-if="recentCalls.length" class=":uno: flex flex-col">
            <div
              v-for="call in recentCalls"
              :key="call.id"
              class=":uno: flex items-center gap-2.5 border-b border-border px-4 py-2.5 last:border-b-0"
            >
              <span
                class=":uno: inline-flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full"
                :class="{
                  'bg-success-soft text-success-strong': outcomeKind(call.outcome) === 'success',
                  'bg-danger-soft text-danger-strong': outcomeKind(call.outcome) === 'error',
                  'bg-surface-muted text-foreground-muted':
                    outcomeKind(call.outcome) === 'cancelled',
                }"
                aria-hidden="true"
              >
                <CheckLineIcon
                  v-if="outcomeKind(call.outcome) === 'success'"
                  class=":uno: h-3 w-3"
                />
                <CloseLineIcon
                  v-else-if="outcomeKind(call.outcome) === 'error'"
                  class=":uno: h-3 w-3"
                />
                <TimeLineIcon v-else class=":uno: h-3 w-3" />
              </span>
              <div class=":uno: min-w-0 flex-1">
                <div class=":uno: truncate text-[13px] font-medium text-foreground">
                  {{ toolDisplayName(call.toolName) }}
                </div>
                <div class=":uno: mt-px truncate text-[11.5px] text-foreground-muted">
                  {{ call.keyDisplayName }} · {{ call.toolName }} ·
                  {{ formatDuration(call.durationMillis) }}
                </div>
              </div>
              <span
                v-tooltip="utils.date.format(call.startedAt)"
                class=":uno: shrink-0 whitespace-nowrap text-[11.5px] text-foreground-subtle"
                >{{ utils.date.timeAgo(call.startedAt) }}</span
              >
            </div>
          </div>
          <div v-else class=":uno: px-4 py-10 text-center text-sm text-foreground-muted">
            暂无调用记录
          </div>
        </VCard>
      </div>
    </div>
  </div>
</template>
