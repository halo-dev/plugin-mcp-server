<script setup lang="ts">
import type { McpCall, McpCallOutcomeEnum, McpCallSourceTypeEnum } from '@/api'
import { useCallDetail } from '@/composables/useRecentCalls'
import { useTools } from '@/composables/useTools'
import {
  formatBytes,
  formatDuration,
  formatPayload,
  outcomeLabels,
  outcomeTagColor,
  sourceLabels,
  sourceTagColor,
} from '@/utils/recent-call'
import { Toast, VAlert, VButton, VDrawer, VLoading, VTag } from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { useClipboard } from '@vueuse/core'
import { computed, toRef } from 'vue'
import CloseLineIcon from '~icons/mingcute/close-line'
import CopyIcon from '~icons/mingcute/copy-2-line'

const props = defineProps<{
  call: McpCall
}>()

const emit = defineEmits<{
  close: []
}>()

const callId = computed(() => props.call.id)
const { data: detail, isLoading, isError, error, refetch } = useCallDetail(callId)
const { data: tools } = useTools()
const { copy } = useClipboard({ legacy: true })

const current = computed(() => detail.value ?? props.call)
const outcome = computed(() => current.value.outcome as McpCallOutcomeEnum)
const sourceType = computed(() => current.value.sourceType as McpCallSourceTypeEnum)

const toolDisplayName = computed(() => {
  const matched = tools.value?.find((tool) => tool.name === current.value.toolName)
  return matched?.title || current.value.toolName
})

const startedAtText = computed(() => {
  const relative = utils.date.timeAgo(current.value.startedAt)
  const absolute = utils.date.format(current.value.startedAt)
  return relative ? `${relative}（${absolute}）` : absolute
})

const formattedArguments = computed(() => formatPayload(detail.value?.argumentsJson))
const formattedResponse = computed(() => formatPayload(detail.value?.responsePreview))

const hasErrorInfo = computed(() => Boolean(current.value.errorCode || current.value.errorMessage))

async function copyText(text: string, label: string) {
  if (!text) {
    return
  }
  await copy(text)
  Toast.success(`已复制${label}`)
}

// Keep prop reference reactive for template usage without unused warnings.
const summaryCall = toRef(props, 'call')
</script>

<template>
  <VDrawer
    :title="toolDisplayName"
    :aria-label="`调用详情：${toolDisplayName}`"
    :size="660"
    default-visible
    :show-close="false"
    @close="emit('close')"
  >
    <template #header>
      <div class=":uno: flex w-full min-w-0 items-start justify-between gap-3">
        <div class=":uno: flex min-w-0 flex-1 flex-col gap-1">
          <div class=":uno: truncate text-base font-semibold text-foreground">
            {{ toolDisplayName }}
          </div>
          <div class=":uno: flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
            <code class=":uno: font-mono text-xs text-foreground-secondary">{{
              current.toolName
            }}</code>
            <VTag :color="outcomeTagColor[outcome]" size="sm">{{ outcomeLabels[outcome] }}</VTag>
            <VTag v-if="current.errorCode" color="danger" size="sm">{{ current.errorCode }}</VTag>
            <span class=":uno: font-mono text-xs text-foreground-muted">{{
              formatDuration(current.durationMillis)
            }}</span>
          </div>
        </div>
        <button
          type="button"
          class=":uno: inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[5px] text-foreground-secondary transition-colors hover:bg-surface-hover hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          aria-label="关闭"
          @click="emit('close')"
        >
          <CloseLineIcon class=":uno: h-4 w-4" aria-hidden="true" />
        </button>
      </div>
    </template>

    <div class=":uno: flex flex-col gap-[18px]">
      <VAlert
        v-if="hasErrorInfo"
        color="danger"
        :title="current.errorCode ? `错误：${current.errorCode}` : '调用失败'"
        :description="current.errorMessage || '工具返回错误但未提供详细错误信息。'"
        :closable="false"
      />

      <section>
        <div class=":uno: mb-2 text-xs font-semibold text-foreground-secondary">调用上下文</div>
        <dl class=":uno: m-0 grid grid-cols-[96px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
          <dt class=":uno: text-[12.5px] text-foreground-muted">记录 ID</dt>
          <dd class=":uno: m-0 min-w-0 font-mono text-xs text-foreground">
            #{{ summaryCall.id }}
            <template v-if="detail?.requestId">
              <span class=":uno: text-foreground-muted"> · JSON-RPC ID: </span>
              <span>{{ detail.requestId }}</span>
            </template>
          </dd>

          <dt class=":uno: text-[12.5px] text-foreground-muted">调用时间</dt>
          <dd class=":uno: m-0 min-w-0 text-foreground">{{ startedAtText }}</dd>

          <dt class=":uno: text-[12.5px] text-foreground-muted">耗时</dt>
          <dd class=":uno: m-0 min-w-0 font-mono text-xs text-foreground">
            {{ formatDuration(current.durationMillis) }}
          </dd>

          <dt class=":uno: text-[12.5px] text-foreground-muted">访问密钥</dt>
          <dd class=":uno: m-0 min-w-0 text-foreground">
            {{ current.keyDisplayName }}
            <span class=":uno: font-mono text-xs text-foreground-muted">
              ({{ current.keyPrefix }}… · {{ current.ownerName }})
            </span>
          </dd>

          <dt class=":uno: text-[12.5px] text-foreground-muted">工具来源</dt>
          <dd class=":uno: m-0 flex min-w-0 flex-wrap items-center gap-1.5 text-foreground">
            <VTag :color="sourceTagColor[sourceType]" size="sm">{{
              sourceLabels[sourceType]
            }}</VTag>
            <code
              v-if="current.sourcePlugin"
              class=":uno: font-mono text-xs text-foreground-secondary"
              >{{ current.sourcePlugin }}</code
            >
          </dd>

          <dt class=":uno: text-[12.5px] text-foreground-muted">客户端 IP</dt>
          <dd class=":uno: m-0 min-w-0 font-mono text-xs text-foreground">
            {{ current.clientIp || '-' }}
          </dd>

          <dt class=":uno: text-[12.5px] text-foreground-muted">客户端标识</dt>
          <dd class=":uno: m-0 min-w-0 break-all text-xs text-foreground-secondary">
            {{ current.userAgent || '-' }}
          </dd>

          <dt v-if="detail?.protocolVersion" class=":uno: text-[12.5px] text-foreground-muted">
            协议版本
          </dt>
          <dd
            v-if="detail?.protocolVersion"
            class=":uno: m-0 min-w-0 font-mono text-xs text-foreground"
          >
            {{ detail.protocolVersion }}
          </dd>
        </dl>
      </section>

      <section v-if="current.resultSummary">
        <div class=":uno: mb-1.5 text-xs font-semibold text-foreground-secondary">结果摘要</div>
        <div
          class=":uno: rounded-md border border-border bg-surface-subtle px-3 py-2 text-[13px] leading-[1.6] text-foreground"
        >
          {{ current.resultSummary }}
        </div>
      </section>

      <div v-if="isLoading" class=":uno: py-4">
        <VLoading />
      </div>
      <div
        v-else-if="isError"
        class=":uno: flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-subtle px-3 py-2.5 text-xs text-danger-strong"
      >
        加载完整载荷失败：{{ error?.message || '请稍后重试。' }}
        <VButton size="xs" @click="refetch()">重试</VButton>
      </div>
      <template v-else-if="detail">
        <section>
          <div class=":uno: mb-1.5 flex items-center justify-between gap-2">
            <div class=":uno: flex items-center gap-2">
              <span class=":uno: text-xs font-semibold text-foreground-secondary">请求参数</span>
              <VTag v-if="detail.argumentsTruncated" color="warning" size="sm">已截断</VTag>
            </div>
            <VButton
              v-if="formattedArguments"
              size="xs"
              color="neutral"
              @click="copyText(formattedArguments, '请求参数')"
            >
              <template #icon>
                <CopyIcon />
              </template>
              复制
            </VButton>
          </div>
          <pre
            v-if="formattedArguments"
            class=":uno: m-0 max-h-[300px] overflow-auto rounded-md border border-border bg-surface-subtle p-3 font-mono text-xs leading-[1.6] text-foreground whitespace-pre-wrap break-words"
            >{{ formattedArguments }}</pre>
          <div
            v-else
            class=":uno: rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs text-foreground-muted"
          >
            无参数
          </div>
        </section>

        <section>
          <div class=":uno: mb-1.5 flex items-center justify-between gap-2">
            <div class=":uno: flex items-center gap-2">
              <span class=":uno: text-xs font-semibold text-foreground-secondary">返回预览</span>
              <span
                v-if="detail.responseBytes !== undefined && detail.responseBytes !== null"
                class=":uno: font-mono text-[11px] text-foreground-muted"
              >
                {{ formatBytes(detail.responseBytes) }}
              </span>
              <VTag v-if="detail.responseTruncated" color="warning" size="sm">已截断</VTag>
            </div>
            <VButton
              v-if="formattedResponse"
              size="xs"
              color="neutral"
              @click="copyText(formattedResponse, '返回预览')"
            >
              <template #icon>
                <CopyIcon />
              </template>
              复制
            </VButton>
          </div>
          <pre
            v-if="formattedResponse"
            class=":uno: m-0 max-h-[320px] overflow-auto rounded-md border border-border bg-surface-subtle p-3 font-mono text-xs leading-[1.6] text-foreground whitespace-pre-wrap break-words"
            >{{ formattedResponse }}</pre>
          <div
            v-else
            class=":uno: rounded-md border border-border bg-surface-subtle px-3 py-2 text-xs text-foreground-muted"
          >
            无返回内容
          </div>
        </section>
      </template>
    </div>

    <template #footer>
      <div class=":uno: flex justify-end">
        <VButton color="neutral" @click="emit('close')">关闭</VButton>
      </div>
    </template>
  </VDrawer>
</template>
