<script setup lang="ts">
import AccessKeyList from '@/components/AccessKeyList.vue'
import McpOverview from '@/components/McpOverview.vue'
import McpRecentCalls from '@/components/McpRecentCalls.vue'
import McpToolCatalog from '@/components/McpToolCatalog.vue'
import { VPageHeader, VPageShell } from '@halo-dev/components'
import McpLineIcon from '~icons/mingcute/mcp-line'
</script>

<template>
  <VPageShell>
    <template #header>
      <VPageHeader title="MCP 服务">
        <template #icon>
          <McpLineIcon />
        </template>
      </VPageHeader>
    </template>

    <div class=":uno: flex flex-col gap-4">
      <McpOverview />
      <AccessKeyList />
      <McpRecentCalls />
      <McpToolCatalog />
    </div>
  </VPageShell>
</template>
