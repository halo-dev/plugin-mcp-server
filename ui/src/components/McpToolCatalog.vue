<script setup lang="ts">
import type { McpTool } from '@/api'
import McpToolCard from '@/components/McpToolCard.vue'
import McpToolDetailDrawer from '@/components/McpToolDetailDrawer.vue'
import { useTools } from '@/composables/useTools'
import {
  filterTools,
  groupToolsByCategory,
  toolCategorySummaries,
  type ToolBehaviorFilter,
  type ToolSourceFilter,
} from '@/utils/tool'
import {
  type FilterDropdownValue,
  VButton,
  VCard,
  VEmpty,
  VFilterDropdown,
  VLoading,
} from '@halo-dev/components'
import { computed, ref, shallowRef, watch } from 'vue'
import SearchIcon from '~icons/mingcute/search-line'

const { data: tools, isLoading, isError, isFetching, refetch } = useTools()

const query = shallowRef('')
const selectedCategory = shallowRef('')
const sourceType = ref<FilterDropdownValue | undefined>(undefined)
const behavior = ref<FilterDropdownValue | undefined>(undefined)
const selectedTool = shallowRef<McpTool>()

const sourceOptions = [
  { label: '内置工具', value: 'BUILT_IN' },
  { label: '插件工具', value: 'PLUGIN' },
]

const behaviorOptions = [
  { label: '只读', value: 'readOnly' },
  { label: '写入', value: 'write' },
  { label: '破坏性', value: 'destructive' },
]

function sourceFilterValue(value: FilterDropdownValue | undefined): ToolSourceFilter {
  return value === 'BUILT_IN' || value === 'PLUGIN' ? value : 'ALL'
}

function behaviorFilterValue(value: FilterDropdownValue | undefined): ToolBehaviorFilter {
  return value === 'readOnly' || value === 'write' || value === 'destructive' ? value : 'ALL'
}

const allTools = computed(() => tools.value ?? [])
const baseFilteredTools = computed(() =>
  filterTools(allTools.value, {
    query: query.value,
    sourceType: sourceFilterValue(sourceType.value),
    behavior: behaviorFilterValue(behavior.value),
  }),
)
const categorySummaries = computed(() => toolCategorySummaries(baseFilteredTools.value))
const effectiveCategory = computed(() =>
  selectedCategory.value &&
  categorySummaries.value.some((category) => category.label === selectedCategory.value)
    ? selectedCategory.value
    : '',
)

watch(
  effectiveCategory,
  (category) => {
    if (selectedCategory.value !== category) {
      selectedCategory.value = category
    }
  },
  { flush: 'sync' },
)

const filteredTools = computed(() =>
  effectiveCategory.value
    ? filterTools(baseFilteredTools.value, { category: effectiveCategory.value })
    : baseFilteredTools.value,
)
const groups = computed(() => groupToolsByCategory(filteredTools.value))

function clearFilters() {
  query.value = ''
  selectedCategory.value = ''
  sourceType.value = undefined
  behavior.value = undefined
}
</script>

<template>
  <VCard flush overflow="visible">
    <template #header>
      <div class=":uno: flex w-full flex-wrap items-center gap-2 px-4 py-3">
        <label
          class=":uno: flex h-8 w-full max-w-[300px] items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2.5 text-foreground-muted focus-within:border-ring focus-within:ring-2 focus-within:ring-ring/30 transition-all"
        >
          <SearchIcon class=":uno: h-3.5 w-3.5 shrink-0" />
          <input
            v-model="query"
            type="search"
            placeholder="搜索工具名称、标题或描述"
            aria-label="搜索工具"
            class=":uno: min-w-0 flex-1 border-none bg-transparent p-0 text-[13px] text-foreground outline-none placeholder:text-foreground-subtle"
          />
        </label>
        <VFilterDropdown
          v-model="sourceType"
          label="来源"
          aria-label="来源筛选"
          show-clear-option
          clear-label="全部来源"
          :options="sourceOptions"
        />
        <VFilterDropdown
          v-model="behavior"
          label="行为"
          aria-label="行为筛选"
          show-clear-option
          clear-label="全部行为"
          :options="behaviorOptions"
        />
        <span class=":uno: flex-1"></span>
        <span class=":uno: whitespace-nowrap text-xs text-foreground-muted"
          >共 {{ filteredTools.length }} 个工具</span
        >
      </div>
    </template>

    <VLoading v-if="isLoading" />
    <VEmpty
      v-else-if="isError"
      title="工具目录加载失败"
      message="无法获取已注册工具，请检查网络后重试。"
    >
      <template #actions>
        <VButton color="primary" :loading="isFetching" @click="refetch()">重试</VButton>
      </template>
    </VEmpty>
    <div v-else class=":uno: grid grid-cols-1 md:grid-cols-[196px_minmax(0,1fr)]">
      <aside
        class=":uno: min-w-0 border-b border-border md:border-b-0 md:border-r"
        aria-label="工具分类"
      >
        <div
          class=":uno: flex flex-row gap-1 overflow-x-auto p-2 md:sticky md:top-0 md:flex-col md:overflow-visible md:py-2.5"
        >
          <div
            class=":uno: hidden px-2 pb-1.5 pt-1 text-[11px] font-medium tracking-[0.02em] text-foreground-subtle md:block"
          >
            工具分类
          </div>
          <button
            type="button"
            class=":uno: flex h-8 shrink-0 items-center justify-between gap-2 rounded-md px-2 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="
              effectiveCategory === ''
                ? 'bg-primary-soft font-semibold text-primary-strong'
                : 'text-foreground-secondary hover:bg-surface-muted'
            "
            :aria-pressed="effectiveCategory === ''"
            @click="selectedCategory = ''"
          >
            <span>全部工具</span>
            <span
              class=":uno: text-[11.5px] font-normal tabular-nums"
              :class="effectiveCategory === '' ? 'text-primary-strong' : 'text-foreground-subtle'"
              >{{ baseFilteredTools.length }}</span
            >
          </button>
          <button
            v-for="category in categorySummaries"
            :key="category.label"
            type="button"
            class=":uno: flex h-8 shrink-0 items-center justify-between gap-2 rounded-md px-2 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            :class="
              effectiveCategory === category.label
                ? 'bg-primary-soft font-semibold text-primary-strong'
                : 'text-foreground-secondary hover:bg-surface-muted'
            "
            :aria-pressed="effectiveCategory === category.label"
            @click="selectedCategory = category.label"
          >
            <span>{{ category.label }}</span>
            <span
              class=":uno: text-[11.5px] font-normal tabular-nums"
              :class="
                effectiveCategory === category.label
                  ? 'text-primary-strong'
                  : 'text-foreground-subtle'
              "
              >{{ category.count }}</span
            >
          </button>
        </div>
      </aside>

      <div class=":uno: min-w-0 py-1 pb-2">
        <div v-if="!filteredTools.length" class=":uno: px-4 py-11 text-center">
          <div class=":uno: text-sm font-medium text-foreground-secondary">没有找到匹配的工具</div>
          <div class=":uno: mt-1 text-[13px] text-foreground-muted">
            试试更换关键词或清除筛选条件
          </div>
          <VButton class=":uno: mt-3" size="sm" color="neutral" @click="clearFilters">
            清除筛选
          </VButton>
        </div>
        <template v-else>
          <section v-for="group in groups" :key="group.label">
            <div
              class=":uno: flex items-center gap-2 px-4 pb-1.5 pt-3 text-xs font-semibold text-foreground-secondary"
            >
              <span>{{ group.label }}</span>
              <span
                class=":uno: inline-flex items-center rounded-full bg-surface-muted px-1.5 text-[11.5px] font-normal leading-[17px] text-foreground-subtle"
                >{{ group.tools.length }}</span
              >
            </div>
            <McpToolCard
              v-for="tool in group.tools"
              :key="tool.name"
              :tool="tool"
              @activate="selectedTool = tool"
            />
          </section>
        </template>
      </div>
    </div>
  </VCard>

  <McpToolDetailDrawer v-if="selectedTool" :tool="selectedTool" @close="selectedTool = undefined" />
</template>
