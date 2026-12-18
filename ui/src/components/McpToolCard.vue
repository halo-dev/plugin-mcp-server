<script setup lang="ts">
import type { McpTool } from '@/api'
import { VTag } from '@halo-dev/components'
import { computed } from 'vue'

const props = withDefaults(
  defineProps<{
    selectable?: boolean
    tool: McpTool
  }>(),
  {
    selectable: false,
  },
)

const selected = defineModel<boolean>({ default: false })

const emit = defineEmits<{
  activate: []
}>()

const cardClass = computed(() => {
  if (!props.selectable) {
    return 'border-transparent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary'
  }

  return selected.value
    ? 'cursor-pointer border border-primary'
    : 'cursor-pointer border border-border hover:border-border-strong hover:bg-surface-hover'
})

function handleClick() {
  if (!props.selectable) {
    emit('activate')
  }
}
</script>

<template>
  <component
    :is="selectable ? 'label' : 'button'"
    :type="selectable ? undefined : 'button'"
    class=":uno: flex w-full items-start gap-2.5 rounded-lg bg-surface-subtle p-3 text-left transition-colors"
    :class="cardClass"
    :aria-label="selectable ? undefined : `查看 ${tool.title || tool.name} 的详情`"
    @click="handleClick"
  >
    <input
      v-if="selectable"
      v-model="selected"
      type="checkbox"
      class=":uno: mt-0.5 h-4 w-4 shrink-0 accent-primary"
    />
    <div class=":uno: min-w-0 flex-1">
      <div class=":uno: flex items-start justify-between gap-2">
        <div class=":uno: min-w-0">
          <div class=":uno: truncate text-sm text-foreground font-medium">
            {{ tool.title || tool.name }}
          </div>
          <code class=":uno: mt-1 block break-all text-xs text-foreground-muted">{{
            tool.name
          }}</code>
        </div>
        <VTag v-if="tool.destructive" theme="danger">破坏性</VTag>
        <VTag v-else-if="tool.readOnly">只读</VTag>
        <VTag v-else>写入</VTag>
      </div>
      <p v-if="tool.description" class=":uno: mt-2 text-xs text-foreground-muted leading-5">
        {{ tool.description }}
      </p>
    </div>
  </component>
</template>
