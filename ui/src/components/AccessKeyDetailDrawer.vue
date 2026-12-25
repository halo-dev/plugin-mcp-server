<script setup lang="ts">
import type { McpAccessKey } from '@/api'
import { useTools } from '@/composables/useTools'
import { isAllToolsAllowed, summarizeAllowedTools } from '@/utils/tool'
import { VButton, VDrawer, VTag, type TagColor } from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { computed } from 'vue'
import CloseLineIcon from '~icons/mingcute/close-line'
import DeleteIcon from '~icons/mingcute/delete-line'

const props = defineProps<{
  accessKey: McpAccessKey
}>()

const emit = defineEmits<{
  close: []
  edit: []
  rotate: []
  delete: []
}>()

const { data: tools } = useTools()

const expired = computed(
  () =>
    Boolean(props.accessKey.expiresAt) &&
    utils.date.dayjs(props.accessKey.expiresAt).isBefore(utils.date.dayjs()),
)

type KeyStatus = 'active' | 'disabled' | 'expired'

const status = computed<KeyStatus>(() => {
  if (expired.value) {
    return 'expired'
  }
  return props.accessKey.enabled ? 'active' : 'disabled'
})

const statusMeta: Record<KeyStatus, { label: string; color: TagColor }> = {
  active: { label: '启用中', color: 'success' },
  disabled: { label: '已停用', color: 'neutral' },
  expired: { label: '已过期', color: 'danger' },
}

const statusLabel = computed(() => statusMeta[status.value].label)
const statusTagColor = computed(() => statusMeta[status.value].color)

const allowAllTools = computed(() => isAllToolsAllowed(props.accessKey.allowedTools))
const allowedToolsSummary = computed(() =>
  summarizeAllowedTools(props.accessKey.allowedTools, tools.value ?? []),
)

const lastUsedText = computed(() => {
  if (!props.accessKey.lastUsedAt) {
    return '从未'
  }
  const relative = utils.date.timeAgo(props.accessKey.lastUsedAt)
  return `${relative ? `${relative}` : ''}（${utils.date.format(props.accessKey.lastUsedAt)}）`
})
</script>

<template>
  <VDrawer
    :title="accessKey.displayName"
    :aria-label="`密钥详情：${accessKey.displayName}`"
    :size="620"
    default-visible
    :show-close="false"
    @close="emit('close')"
  >
    <template #header>
      <div class=":uno: flex w-full min-w-0 items-start justify-between gap-3">
        <div class=":uno: flex min-w-0 flex-1 flex-col gap-1">
          <div class=":uno: truncate text-base font-semibold text-foreground">
            {{ accessKey.displayName }}
          </div>
          <div class=":uno: flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
            <code class=":uno: font-mono text-xs text-foreground-secondary"
              >{{ accessKey.keyPrefix }}…</code
            >
            <VTag :color="statusTagColor">{{ statusLabel }}</VTag>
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
      <section>
        <div class=":uno: mb-2 text-xs font-semibold text-foreground-secondary">基本信息</div>
        <dl class=":uno: m-0 grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
          <dt class=":uno: text-[12.5px] text-foreground-muted">名称</dt>
          <dd class=":uno: m-0 min-w-0 text-foreground">{{ accessKey.displayName }}</dd>
          <dt class=":uno: text-[12.5px] text-foreground-muted">密钥前缀</dt>
          <dd class=":uno: m-0 min-w-0">
            <code class=":uno: font-mono text-xs text-foreground">{{ accessKey.keyPrefix }}…</code>
          </dd>
          <dt class=":uno: text-[12.5px] text-foreground-muted">创建人 / 时间</dt>
          <dd class=":uno: m-0 min-w-0 text-foreground">
            {{ accessKey.ownerName }} ·
            {{ accessKey.creationTimestamp ? utils.date.format(accessKey.creationTimestamp) : '-' }}
          </dd>
          <dt class=":uno: text-[12.5px] text-foreground-muted">最后使用</dt>
          <dd class=":uno: m-0 min-w-0 text-foreground">{{ lastUsedText }}</dd>
          <dt class=":uno: text-[12.5px] text-foreground-muted">过期时间</dt>
          <dd class=":uno: m-0 min-w-0 text-foreground">
            {{ accessKey.expiresAt ? utils.date.format(accessKey.expiresAt) : '永不过期' }}
          </dd>
        </dl>
      </section>

      <section>
        <div class=":uno: mb-2 text-xs font-semibold text-foreground-secondary">工具权限</div>
        <template v-if="allowAllTools">
          <div class=":uno: flex flex-wrap gap-1.5">
            <VTag color="primary">全部工具（自动）</VTag>
          </div>
          <p class=":uno: mt-2 text-[11.5px] text-foreground-subtle">
            当前及后续新增的工具都会自动授权给该密钥。
          </p>
        </template>
        <template v-else>
          <div
            class=":uno: flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-foreground-secondary"
          >
            <template v-if="tools">
              <span>
                已授权 {{ allowedToolsSummary.availableCount }} / {{ tools.length }} 个工具
              </span>
              <span
                v-if="allowedToolsSummary.unavailableCount"
                class=":uno: inline-flex items-center rounded-[5px] bg-warning-soft px-1.5 py-0.5 text-[11.5px] font-medium text-warning-strong"
              >
                · {{ allowedToolsSummary.unavailableCount }} 个暂不可用
              </span>
            </template>
            <template v-else>已授权 {{ allowedToolsSummary.total }} 个工具</template>
          </div>
          <div
            v-if="allowedToolsSummary.categories.length"
            class=":uno: mt-2 flex flex-wrap gap-1.5"
          >
            <VTag v-for="category in allowedToolsSummary.categories" :key="category.label">
              {{ category.label }} {{ category.count }}
            </VTag>
          </div>
          <div v-if="allowedToolsSummary.items.length" class=":uno: mt-2.5 flex flex-col gap-1.5">
            <div
              v-for="item in allowedToolsSummary.items"
              :key="item.name"
              class=":uno: flex flex-wrap items-center gap-2 text-[12.5px]"
            >
              <span
                class=":uno: text-[12.5px]"
                :class="
                  tools && !item.available ? 'text-foreground-muted' : 'text-foreground-secondary'
                "
                >{{ item.title }}</span
              >
              <code
                v-if="item.name !== item.title"
                class=":uno: font-mono text-[11px] text-foreground-subtle"
                >{{ item.name }}</code
              >
              <VTag v-if="tools && !item.available" color="warning" size="sm">暂不可用</VTag>
            </div>
          </div>
          <p v-else class=":uno: mt-2 text-[11.5px] text-foreground-subtle">尚未授权任何工具。</p>
          <p class=":uno: mt-2 text-[11.5px] text-foreground-subtle">
            新增工具不会自动加入该密钥。
          </p>
        </template>
      </section>

      <section>
        <div class=":uno: mb-2 text-xs font-semibold text-foreground-secondary">访问限制</div>
        <div v-if="accessKey.allowedIpRanges.length" class=":uno: flex flex-wrap gap-1.5">
          <span
            v-for="ip in accessKey.allowedIpRanges"
            :key="ip"
            class=":uno: inline-flex items-center rounded-md bg-surface-muted px-2 py-0.5 text-xs text-foreground-secondary"
          >
            <code class=":uno: font-mono text-[11px] text-foreground-muted">{{ ip }}</code>
          </span>
        </div>
        <span v-else class=":uno: text-[13px] text-foreground-muted">不限制</span>
      </section>
    </div>

    <template #footer>
      <div class=":uno: flex items-center justify-end gap-2">
        <VButton color="danger" variant="soft" @click="emit('delete')">
          <template #icon>
            <DeleteIcon />
          </template>
          删除
        </VButton>
        <VButton color="neutral" @click="emit('rotate')">轮换密钥</VButton>
        <VButton color="primary" @click="emit('edit')">编辑</VButton>
      </div>
    </template>
  </VDrawer>
</template>
