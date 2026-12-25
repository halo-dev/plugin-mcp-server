<script setup lang="ts">
import type { McpTool } from '@/api'
import {
  groupTools,
  toolBehavior,
  toolBehaviorLabels,
  toolBehaviorTagColors,
  toolsForPreset,
  type ToolPreset,
} from '@/utils/tool'
import { VButton, VTag } from '@halo-dev/components'
import { computed, shallowRef } from 'vue'
import SearchIcon from '~icons/mingcute/search-line'

const props = defineProps<{
  tools: McpTool[]
  modelValue: string[]
}>()

const emit = defineEmits<{
  'update:modelValue': [value: string[]]
  preset: [preset: ToolPreset]
}>()

const query = shallowRef('')
const onlySelected = shallowRef(false)

const selectedNames = computed(() => new Set(props.modelValue))
const selectedCount = computed(
  () => props.tools.filter((tool) => selectedNames.value.has(tool.name)).length,
)

const groups = computed(() => groupTools(props.tools))

const visibleGroups = computed(() => {
  const keyword = query.value.trim().toLowerCase()
  return groups.value
    .map((group) => ({
      source: group.source,
      categories: group.categories
        .map((category) => {
          const visibleTools = category.tools.filter((tool) => {
            if (onlySelected.value && !selectedNames.value.has(tool.name)) {
              return false
            }
            if (!keyword) {
              return true
            }
            return (
              (tool.title ?? '').toLowerCase().includes(keyword) ||
              tool.name.toLowerCase().includes(keyword) ||
              (tool.description ?? '').toLowerCase().includes(keyword)
            )
          })
          return {
            category: category.category,
            label: category.label,
            allTools: category.tools,
            tools: visibleTools,
            totalCount: category.tools.length,
            selectedInCategory: category.tools.filter((tool) => selectedNames.value.has(tool.name))
              .length,
          }
        })
        .filter((category) => category.tools.length > 0),
    }))
    .filter((group) => group.categories.length > 0)
})

function emitSelected(names: Set<string>) {
  emit(
    'update:modelValue',
    props.tools.filter((tool) => names.has(tool.name)).map((tool) => tool.name),
  )
}

function toggleTool(name: string, checked: boolean) {
  const names = new Set(props.modelValue)
  if (checked) {
    names.add(name)
  } else {
    names.delete(name)
  }
  emitSelected(names)
}

function handleToolChange(name: string, event: Event) {
  toggleTool(name, (event.target as HTMLInputElement).checked)
}

function toggleCategory(category: {
  allTools: McpTool[]
  totalCount: number
  selectedInCategory: number
}) {
  const names = new Set(props.modelValue)
  const fullySelected =
    category.totalCount > 0 && category.selectedInCategory === category.totalCount
  for (const tool of category.allTools) {
    if (fullySelected) {
      names.delete(tool.name)
    } else {
      names.add(tool.name)
    }
  }
  emitSelected(names)
}

function applyPreset(preset: ToolPreset) {
  emit('update:modelValue', toolsForPreset(props.tools, preset))
  emit('preset', preset)
}
</script>

<template>
  <div class=":uno: overflow-hidden rounded-md border border-border">
    <div
      class=":uno: flex flex-wrap items-center gap-1.5 border-b border-border bg-surface-subtle px-2.5 py-2"
    >
      <span class=":uno: mr-0.5 text-[11.5px] text-foreground-subtle">快捷预设</span>
      <VButton size="xs" color="neutral" @click="applyPreset('read')">只读</VButton>
      <VButton size="xs" color="neutral" @click="applyPreset('content')">内容管理</VButton>
      <VButton size="xs" color="neutral" @click="applyPreset('all')">全部</VButton>
      <VButton size="xs" color="neutral" @click="applyPreset('none')">清空</VButton>
      <span class=":uno: ml-auto text-xs text-foreground-muted tabular-nums">
        已选 <b class=":uno: font-semibold text-foreground">{{ selectedCount }}</b> /
        {{ tools.length }}
      </span>
    </div>

    <div class=":uno: flex items-center gap-2.5 border-b border-border px-2.5 py-2">
      <label
        class=":uno: flex h-[30px] min-w-0 flex-1 items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2.5 text-foreground-muted focus-within:border-primary focus-within:ring-2 focus-within:ring-primary"
      >
        <SearchIcon class=":uno: h-3.5 w-3.5 shrink-0" />
        <input
          v-model="query"
          type="search"
          placeholder="搜索工具"
          aria-label="搜索工具"
          class=":uno: min-w-0 flex-1 border-none bg-transparent p-0 text-[13px] text-foreground outline-none placeholder:text-foreground-subtle"
        />
      </label>
      <label
        class=":uno: inline-flex cursor-pointer items-center gap-1.5 whitespace-nowrap text-xs text-foreground-secondary"
      >
        <input v-model="onlySelected" type="checkbox" class=":uno: h-3.5 w-3.5 accent-primary" />
        仅看已选
      </label>
    </div>

    <div class=":uno: max-h-[286px] overflow-y-auto bg-surface">
      <template v-if="visibleGroups.length">
        <div v-for="group in visibleGroups" :key="group.source.pluginName">
          <div
            class=":uno: flex items-center gap-2 border-b border-border bg-surface px-3 py-2 text-xs font-medium text-foreground-secondary"
          >
            <span>{{ group.source.displayName }}</span>
            <VTag size="sm">{{ group.source.type === 'BUILT_IN' ? '内置' : '插件' }}</VTag>
          </div>
          <div v-for="category in group.categories" :key="category.category">
            <div
              class=":uno: sticky top-0 z-[1] flex items-center gap-1.5 border-b border-border bg-surface-subtle px-3 py-[7px] text-xs font-semibold text-foreground-secondary"
            >
              <label class=":uno: flex cursor-pointer items-center gap-1.5">
                <input
                  type="checkbox"
                  class=":uno: h-3.5 w-3.5 accent-primary"
                  :checked="
                    category.totalCount > 0 && category.selectedInCategory === category.totalCount
                  "
                  :indeterminate.prop="
                    category.selectedInCategory > 0 &&
                    category.selectedInCategory < category.totalCount
                  "
                  :aria-label="`选择${category.label}分组全部工具`"
                  @change="toggleCategory(category)"
                />
                <span>{{ category.label }}</span>
              </label>
              <span class=":uno: text-[11px] font-normal text-foreground-subtle">{{
                category.totalCount
              }}</span>
              <span class=":uno: ml-auto text-[11px] font-normal text-foreground-muted tabular-nums"
                >{{ category.selectedInCategory }}/{{ category.totalCount }}</span
              >
            </div>
            <label
              v-for="tool in category.tools"
              :key="tool.name"
              class=":uno: flex cursor-pointer items-center gap-2 border-b border-border px-3 py-1.5 pl-[31px] last:border-b-0 hover:bg-surface-subtle"
            >
              <input
                type="checkbox"
                class=":uno: h-3.5 w-3.5 shrink-0 accent-primary"
                :checked="selectedNames.has(tool.name)"
                @change="handleToolChange(tool.name, $event)"
              />
              <span class=":uno: truncate text-[12.5px] text-foreground">{{
                tool.title || tool.name
              }}</span>
              <code
                class=":uno: min-w-0 flex-1 truncate font-mono text-[11px] text-foreground-subtle"
                >{{ tool.name }}</code
              >
              <VTag :color="toolBehaviorTagColors[toolBehavior(tool)]" size="sm">{{
                toolBehaviorLabels[toolBehavior(tool)]
              }}</VTag>
            </label>
          </div>
        </div>
      </template>
      <div v-else class=":uno: px-3 py-[22px] text-center text-[12.5px] text-foreground-muted">
        没有匹配的工具
      </div>
    </div>
  </div>
</template>
