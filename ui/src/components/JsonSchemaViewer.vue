<script setup lang="ts">
import { computed } from 'vue'
import ChevronIcon from '~icons/mingcute/right-line'

const props = withDefaults(
  defineProps<{
    title: string
    schema?: Record<string, unknown>
    emptyMessage: string
    defaultOpen?: boolean
  }>(),
  {
    defaultOpen: false,
  },
)

const formattedSchema = computed(() =>
  props.schema ? JSON.stringify(props.schema, null, 2) : undefined,
)
</script>

<template>
  <details class=":uno: overflow-hidden rounded-md border border-border" :open="defaultOpen">
    <summary
      class=":uno: flex cursor-pointer list-none items-center justify-between gap-2 bg-surface-subtle px-3 py-2 text-[12.5px] font-medium text-foreground-secondary select-none"
    >
      <span>{{ title }}</span>
      <ChevronIcon class=":uno: schema-chevron h-3.5 w-3.5 text-foreground-subtle" />
    </summary>
    <div v-if="formattedSchema" class=":uno: border-t border-border bg-surface">
      <VCodemirror :model-value="formattedSchema" language="json" class="w-full" />
    </div>
    <p
      v-else
      class=":uno: m-0 border-t border-border bg-surface px-3 py-2.5 text-[13px] text-foreground-muted"
    >
      {{ emptyMessage }}
    </p>
  </details>
</template>

<style scoped>
.schema-chevron {
  transition: transform 0.15s;
}
details[open] > summary .schema-chevron {
  transform: rotate(90deg);
}
summary::-webkit-details-marker {
  display: none;
}
</style>
