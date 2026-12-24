<script lang="ts" setup>
import type { McpAccessKey } from '@/api'
import { isAllToolsAllowed } from '@/utils/tool'
import { VDropdown, VDropdownDivider, VDropdownItem, VSwitch, VTag } from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { computed } from 'vue'
import DotsIcon from '~icons/mingcute/dots-line'

const props = defineProps<{
  mcpAccessKey: McpAccessKey
  changingEnabled?: boolean
}>()

const emit = defineEmits<{
  select: []
  'toggle-enabled': [enabled: boolean]
  edit: []
  rotate: []
  delete: []
}>()

const expired = computed(
  () =>
    Boolean(props.mcpAccessKey.expiresAt) &&
    utils.date.dayjs(props.mcpAccessKey.expiresAt).isBefore(utils.date.dayjs()),
)

const allowAllTools = computed(() => isAllToolsAllowed(props.mcpAccessKey.allowedTools))

function handleEnabledChange(value: boolean) {
  emit('toggle-enabled', value)
}
</script>

<template>
  <tr
    class=":uno: cursor-pointer border-b border-border last:border-b-0 hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
    tabindex="0"
    :aria-label="`查看密钥 ${mcpAccessKey.displayName} 详情`"
    @click="emit('select')"
    @keydown.enter="emit('select')"
  >
    <td class=":uno: px-4 py-3 align-middle">
      <div class=":uno: text-[13.5px] font-medium text-foreground">
        {{ mcpAccessKey.displayName }}
      </div>
      <div
        class=":uno: mt-0.5 flex flex-wrap items-center gap-1 text-[11.5px] text-foreground-muted"
      >
        <code class=":uno: font-mono text-[11px]">{{ mcpAccessKey.keyPrefix }}…</code>
        <span>·</span>
        <span>{{ mcpAccessKey.ownerName }} 创建</span>
      </div>
    </td>
    <td class=":uno: px-3.5 py-3 align-middle">
      <VTag v-if="allowAllTools" color="primary">全部工具（自动）</VTag>
      <VTag v-else>{{ mcpAccessKey.allowedTools.length }} 个工具</VTag>
    </td>
    <td class=":uno: px-3.5 py-3 align-middle text-[13px]">
      <span v-if="mcpAccessKey.allowedIpRanges.length">
        {{ mcpAccessKey.allowedIpRanges.length }} 个范围
      </span>
      <span v-else class=":uno: text-foreground-muted">不限制</span>
    </td>
    <td class=":uno: px-3.5 py-3 align-middle text-[13px]">
      <span
        v-tooltip="{
          content: utils.date.format(mcpAccessKey.lastUsedAt),
          disabled: !mcpAccessKey.lastUsedAt,
        }"
      >
        {{ mcpAccessKey.lastUsedAt ? utils.date.timeAgo(mcpAccessKey.lastUsedAt) : '从未' }}
      </span>
    </td>
    <td class=":uno: px-3.5 py-3 align-middle">
      <div class=":uno: flex items-center gap-2">
        <span @click.stop @keydown.enter.stop>
          <VSwitch
            :model-value="mcpAccessKey.enabled"
            :loading="changingEnabled"
            :disabled="Boolean(mcpAccessKey.deletionTimestamp)"
            :aria-label="`切换 ${mcpAccessKey.displayName} 状态`"
            @change="handleEnabledChange"
          />
        </span>
        <VTag v-if="expired" color="danger">已过期</VTag>
      </div>
    </td>
    <td class=":uno: px-4 py-3 align-middle text-right">
      <VDropdown v-if="!mcpAccessKey.deletionTimestamp" placement="bottom-end" :arrow="false">
        <template #default>
          <button
            type="button"
            class=":uno: inline-flex h-7 w-7 items-center justify-center rounded-[5px] text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="更多操作"
            @click.stop
            @keydown.enter.stop
          >
            <DotsIcon class=":uno: h-4 w-4" />
          </button>
        </template>
        <template #popper>
          <VDropdownItem @click.stop="emit('edit')">编辑</VDropdownItem>
          <VDropdownItem @click.stop="emit('rotate')">轮换密钥</VDropdownItem>
          <VDropdownDivider />
          <VDropdownItem type="danger" @click.stop="emit('delete')">删除</VDropdownItem>
        </template>
      </VDropdown>
    </td>
  </tr>
</template>
