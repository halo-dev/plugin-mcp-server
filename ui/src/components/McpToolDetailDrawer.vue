<script setup lang="ts">
import type { McpTool } from '@/api'
import JsonSchemaViewer from '@/components/JsonSchemaViewer.vue'
import {
  toolBehavior,
  toolBehaviorDescriptions,
  toolBehaviorLabels,
  toolBehaviorTagColors,
  toolCategoryLabel,
  toolSourceLabel,
} from '@/utils/tool'
import { VButton, VDrawer, VTag } from '@halo-dev/components'
import { computed } from 'vue'
import CloseLineIcon from '~icons/mingcute/close-line'

const props = defineProps<{
  tool: McpTool
}>()

const emit = defineEmits<{
  close: []
}>()

const behavior = computed(() => toolBehavior(props.tool))
</script>

<template>
  <VDrawer
    :title="tool.title || tool.name"
    :aria-label="`工具详情：${tool.title || tool.name}`"
    :size="620"
    default-visible
    :show-close="false"
    @close="emit('close')"
  >
    <template #header>
      <div class=":uno: flex w-full min-w-0 items-start justify-between gap-3">
        <div class=":uno: flex min-w-0 flex-1 flex-col gap-1">
          <div class=":uno: truncate text-base font-semibold text-foreground">
            {{ tool.title || tool.name }}
          </div>
          <div class=":uno: flex flex-wrap items-center gap-2 text-xs text-foreground-muted">
            <code class=":uno: font-mono text-xs text-foreground-secondary">{{ tool.name }}</code>
            <VTag :color="toolBehaviorTagColors[behavior]" size="sm">{{
              toolBehaviorLabels[behavior]
            }}</VTag>
            <VTag size="sm" color="neutral">{{ toolSourceLabel(tool.source.type) }}</VTag>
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
      <p
        v-if="tool.description"
        class=":uno: m-0 whitespace-pre-wrap text-[13px] leading-[1.7] text-foreground-secondary"
      >
        {{ tool.description }}
      </p>

      <dl class=":uno: m-0 grid grid-cols-[92px_minmax(0,1fr)] gap-x-3 gap-y-2.5 text-[13px]">
        <dt class=":uno: text-[12.5px] text-foreground-muted">工具名称</dt>
        <dd class=":uno: m-0 min-w-0">
          <code class=":uno: break-all font-mono text-xs text-foreground">{{ tool.name }}</code>
        </dd>
        <dt class=":uno: text-[12.5px] text-foreground-muted">来源</dt>
        <dd class=":uno: m-0 min-w-0 text-foreground">
          {{ tool.source.displayName }}
          <span class=":uno: text-foreground-muted">
            · {{ toolSourceLabel(tool.source.type) }}
            <template v-if="tool.source.version"> · v{{ tool.source.version }}</template>
          </span>
        </dd>
        <dt class=":uno: text-[12.5px] text-foreground-muted">分类</dt>
        <dd class=":uno: m-0 min-w-0 text-foreground">
          {{ toolCategoryLabel(tool.category, tool.source.type) }}
        </dd>
        <dt class=":uno: text-[12.5px] text-foreground-muted">行为</dt>
        <dd class=":uno: m-0 flex min-w-0 flex-wrap items-center gap-1.5">
          <VTag :color="toolBehaviorTagColors[behavior]" size="sm">{{
            toolBehaviorLabels[behavior]
          }}</VTag>
          <span class=":uno: text-xs text-foreground-muted">{{
            toolBehaviorDescriptions[behavior]
          }}</span>
        </dd>
      </dl>

      <JsonSchemaViewer
        title="Input Schema"
        :schema="tool.inputSchema"
        empty-message="该工具未声明输入 Schema"
        default-open
      />
      <JsonSchemaViewer
        title="Output Schema"
        :schema="tool.outputSchema"
        empty-message="该工具未声明输出 Schema"
      />
    </div>

    <template #footer>
      <div class=":uno: flex justify-end">
        <VButton color="neutral" @click="emit('close')">关闭</VButton>
      </div>
    </template>
  </VDrawer>
</template>
