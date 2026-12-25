<script setup lang="ts">
import { mcpConsoleApiClient, type McpAccessKey } from '@/api'
import AccessKeyDetailDrawer from '@/components/AccessKeyDetailDrawer.vue'
import AccessKeyEditingModal from '@/components/AccessKeyEditingModal.vue'
import AccessKeyListItem from '@/components/AccessKeyListItem.vue'
import AccessKeySecretModal from '@/components/AccessKeySecretModal.vue'
import { QK_ACCESS_KEYS, useAccessKeys } from '@/composables/useAccessKeys'
import { Dialog, Toast, VButton, VCard, VEmpty, VLoading, VSpace } from '@halo-dev/components'
import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { computed, shallowRef, watch } from 'vue'
import SearchIcon from '~icons/mingcute/search-line'

const emit = defineEmits<{
  create: []
}>()

const queryClient = useQueryClient()
const { data: keys, isLoading, isError, refetch } = useAccessKeys()

const search = shallowRef('')
const selectedKeyName = shallowRef<string>()
const editingKey = shallowRef<McpAccessKey>()
const rotatedToken = shallowRef('')
const changingKeyName = shallowRef<string>()

const filteredKeys = computed(() => {
  const query = search.value.trim().toLowerCase()
  const list = keys.value ?? []
  if (!query) {
    return list
  }
  return list.filter(
    (key) =>
      key.displayName.toLowerCase().includes(query) || key.keyPrefix.toLowerCase().includes(query),
  )
})

const selectedKey = computed(() => keys.value?.find((key) => key.name === selectedKeyName.value))

watch(keys, (list) => {
  if (selectedKeyName.value && list && !list.some((key) => key.name === selectedKeyName.value)) {
    selectedKeyName.value = undefined
  }
})

function invalidateAccessKeys() {
  return queryClient.invalidateQueries({ queryKey: [QK_ACCESS_KEYS] })
}

const { mutate: changeEnabled } = useMutation({
  mutationFn: async ({ key, enabled }: { key: McpAccessKey; enabled: boolean }) => {
    await mcpConsoleApiClient.updateMcpAccessKey({
      name: key.name,
      updateMcpAccessKeyRequest: {
        displayName: key.displayName,
        allowedIpRanges: key.allowedIpRanges,
        allowedTools: key.allowedTools,
        expiresAt: key.expiresAt,
        enabled,
      },
    })
  },
  onSuccess: async (_, { enabled }) => {
    await invalidateAccessKeys()
    Toast.success(enabled ? 'MCP 密钥已启用' : 'MCP 密钥已禁用')
  },
  onError: (error) => {
    console.error('Failed to change MCP key status', error)
    Toast.error('更新 MCP 密钥状态失败')
  },
  onSettled: () => {
    changingKeyName.value = undefined
  },
})

function handleToggleEnabled(key: McpAccessKey, enabled: boolean) {
  changingKeyName.value = key.name
  changeEnabled({ key, enabled })
}

function handleEdit(key: McpAccessKey) {
  selectedKeyName.value = undefined
  editingKey.value = key
}

function handleRotate(key: McpAccessKey) {
  Dialog.warning({
    title: '轮换 MCP 密钥',
    description: '轮换后旧密钥会立即失效。确定继续吗？',
    confirmType: 'danger',
    confirmText: '轮换',
    onConfirm: async () => {
      try {
        const { data } = await mcpConsoleApiClient.rotateMcpAccessKey({
          name: key.name,
        })
        await invalidateAccessKeys()
        rotatedToken.value = data.token
      } catch (error) {
        console.error('Failed to rotate MCP key', error)
        Toast.error('轮换 MCP 密钥失败')
        throw error
      }
    },
  })
}

function handleDelete(key: McpAccessKey) {
  Dialog.warning({
    title: '删除 MCP 密钥',
    description: `确定删除“${key.displayName}”吗？使用该密钥的客户端将立即无法连接。`,
    confirmType: 'danger',
    confirmText: '删除',
    onConfirm: async () => {
      try {
        await mcpConsoleApiClient.deleteMcpAccessKey({ name: key.name })
        await invalidateAccessKeys()
        Toast.success('MCP 密钥已删除')
        if (selectedKeyName.value === key.name) {
          selectedKeyName.value = undefined
        }
      } catch (error) {
        console.error('Failed to delete MCP key', error)
        Toast.error('删除 MCP 密钥失败')
        throw error
      }
    },
  })
}
</script>

<template>
  <VCard flush>
    <template #header>
      <div class=":uno: flex w-full flex-wrap items-center justify-between gap-3 px-4 py-3">
        <label
          class=":uno: flex h-8 w-full max-w-[240px] items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2.5 text-foreground-muted focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 transition-all"
        >
          <SearchIcon class=":uno: h-3.5 w-3.5 shrink-0" />
          <input
            v-model="search"
            type="search"
            placeholder="搜索密钥名称"
            aria-label="搜索密钥名称"
            class=":uno: min-w-0 flex-1 border-none bg-transparent p-0 text-[13px] text-foreground outline-none placeholder:text-foreground-subtle"
          />
        </label>
        <span class=":uno: text-xs text-foreground-muted">{{ filteredKeys.length }} 个密钥</span>
      </div>
    </template>

    <VEmpty v-if="isError" title="加载失败" message="无法获取 MCP 密钥列表，请检查网络后重试。">
      <template #actions>
        <VButton color="primary" @click="refetch()">重试</VButton>
      </template>
    </VEmpty>
    <VEmpty
      v-else-if="!isLoading && !keys?.length"
      title="还没有 MCP 密钥"
      message="生成一个密钥，并为它选择允许调用的工具。"
    >
      <template #actions>
        <VSpace>
          <VButton color="primary" @click="emit('create')">创建密钥</VButton>
          <VButton color="neutral" @click="refetch()">刷新</VButton>
        </VSpace>
      </template>
    </VEmpty>
    <div v-else-if="!isLoading && !filteredKeys.length" class=":uno: px-4 py-11 text-center">
      <div class=":uno: text-sm font-medium text-foreground-secondary">没有匹配的密钥</div>
      <div class=":uno: mt-1 text-[13px] text-foreground-muted">换个关键词试试</div>
    </div>
    <div v-else class=":uno: overflow-x-auto">
      <table class=":uno: w-full min-w-[720px] border-collapse text-left">
        <thead>
          <tr
            class=":uno: border-b border-border bg-surface-subtle text-[11.5px] text-foreground-muted"
          >
            <th class=":uno: px-4 py-2.5 font-medium" style="width: 31%">名称</th>
            <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 17%">工具权限</th>
            <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 13%">IP 限制</th>
            <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 13%">最后使用</th>
            <th class=":uno: px-3.5 py-2.5 font-medium" style="width: 16%">状态</th>
            <th class=":uno: w-11 px-4 py-2.5 font-medium" aria-label="操作"></th>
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
          <AccessKeyListItem
            v-for="key in filteredKeys"
            :key="key.name"
            :mcp-access-key="key"
            :changing-enabled="changingKeyName === key.name"
            @select="selectedKeyName = key.name"
            @toggle-enabled="(enabled) => handleToggleEnabled(key, enabled)"
            @edit="handleEdit(key)"
            @rotate="handleRotate(key)"
            @delete="handleDelete(key)"
          />
        </tbody>
      </table>
    </div>
  </VCard>

  <AccessKeyDetailDrawer
    v-if="selectedKey"
    :access-key="selectedKey"
    @close="selectedKeyName = undefined"
    @edit="handleEdit(selectedKey)"
    @rotate="handleRotate(selectedKey)"
    @delete="handleDelete(selectedKey)"
  />
  <AccessKeyEditingModal
    v-if="editingKey"
    :access-key="editingKey"
    @close="editingKey = undefined"
  />
  <AccessKeySecretModal v-if="rotatedToken" :token="rotatedToken" @close="rotatedToken = ''" />
</template>
