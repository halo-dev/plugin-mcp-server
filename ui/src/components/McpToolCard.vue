<script setup lang="ts">
import type { McpTool } from '@/api'
import { toolBehavior, toolBehaviorLabels, toolBehaviorTagColors } from '@/utils/tool'
import { VTag } from '@halo-dev/components'
import RightLineIcon from '~icons/mingcute/right-line'

defineProps<{
  tool: McpTool
}>()

const emit = defineEmits<{
  activate: []
}>()
</script>

<template>
  <button
    type="button"
    class=":uno: grid w-full grid-cols-[minmax(0,1fr)_auto_16px] items-center gap-2 border-t border-border px-4 py-[9px] text-left transition-colors hover:bg-surface-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary lg:grid-cols-[188px_minmax(0,1fr)_auto_16px] lg:gap-3.5"
    :aria-label="`查看 ${tool.title || tool.name} 的详情`"
    @click="emit('activate')"
  >
    <div class=":uno: min-w-0">
      <div class=":uno: truncate text-[13.5px] font-medium text-foreground">
        {{ tool.title || tool.name }}
      </div>
      <code class=":uno: mt-px block truncate font-mono text-[11px] text-foreground-muted">{{
        tool.name
      }}</code>
    </div>
    <div
      class=":uno: hidden truncate text-[12.5px] text-foreground-muted lg:block"
      :title="tool.description"
    >
      {{ tool.description || '' }}
    </div>
    <div class=":uno: flex items-center justify-end gap-1.5">
      <VTag v-if="tool.source.type === 'PLUGIN'" color="primary" size="sm">插件</VTag>
      <VTag :color="toolBehaviorTagColors[toolBehavior(tool)]" size="sm">{{
        toolBehaviorLabels[toolBehavior(tool)]
      }}</VTag>
    </div>
    <RightLineIcon class=":uno: h-3.5 w-3.5 text-foreground-subtle" aria-hidden="true" />
  </button>
</template>
