<script setup lang="ts">
import AccessKeyCreationModal from '@/components/AccessKeyCreationModal.vue'
import AccessKeyList from '@/components/AccessKeyList.vue'
import McpOverview from '@/components/McpOverview.vue'
import McpRecentCalls from '@/components/McpRecentCalls.vue'
import McpToolCatalog from '@/components/McpToolCatalog.vue'
import { useAccessKeys } from '@/composables/useAccessKeys'
import { useTools } from '@/composables/useTools'
import { normalizeMcpTab, type McpTab } from '@/utils/tabs'
import { VButton, VPageHeader, VPageShell, VTabbar, type TabbarItem } from '@halo-dev/components'
import { computed, shallowRef } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import McpLineIcon from '~icons/mingcute/mcp-line'
import PlusIcon from '~icons/mingcute/plus-line'

const route = useRoute()
const router = useRouter()

const { data: keys } = useAccessKeys()
const { data: tools } = useTools()

const creationModalVisible = shallowRef(false)

const activeTab = computed<McpTab>(() => normalizeMcpTab(route.query.tab))

const tabLabels: Record<McpTab, string> = {
  overview: '概览',
  keys: '访问密钥',
  tools: '工具目录',
  calls: '调用记录',
}

const tabItems = computed<TabbarItem[]>(() => [
  {
    id: 'overview',
    label: '概览',
  },
  {
    id: 'keys',
    label: '访问密钥',
    badge: keys.value ? keys.value.length : undefined,
  },
  {
    id: 'tools',
    label: '工具目录',
    badge: tools.value ? tools.value.length : undefined,
  },
  {
    id: 'calls',
    label: '调用记录',
  },
])

function handleTabChange(value: string | number) {
  const tab = normalizeMcpTab(value)
  if (route.query.tab === tab) {
    return
  }
  router.replace({ query: { ...route.query, tab } })
}

function navigate(tab: McpTab) {
  handleTabChange(tab)
}
</script>

<template>
  <VPageShell>
    <template #header>
      <VPageHeader title="MCP 服务">
        <template #icon>
          <McpLineIcon />
        </template>
        <template #actions>
          <VButton color="primary" @click="creationModalVisible = true">
            <template #icon>
              <PlusIcon />
            </template>
            新建密钥
          </VButton>
        </template>
      </VPageHeader>
    </template>

    <div class=":uno: flex flex-col gap-4">
      <VTabbar :active-id="activeTab" :items="tabItems" @change="handleTabChange" />

      <div role="tabpanel" :aria-label="tabLabels[activeTab]">
        <McpOverview
          v-if="activeTab === 'overview'"
          @navigate="navigate"
          @create="creationModalVisible = true"
        />
        <AccessKeyList v-else-if="activeTab === 'keys'" @create="creationModalVisible = true" />
        <McpToolCatalog v-else-if="activeTab === 'tools'" />
        <McpRecentCalls v-else-if="activeTab === 'calls'" />
      </div>
    </div>

    <AccessKeyCreationModal v-if="creationModalVisible" @close="creationModalVisible = false" />
  </VPageShell>
</template>
