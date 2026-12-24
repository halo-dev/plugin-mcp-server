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
import { VButton, VCard, VEmpty, VLoading } from '@halo-dev/components'
import { computed, shallowRef } from 'vue'
import SearchIcon from '~icons/mingcute/search-line'
import ArrowDownIcon from '~icons/mingcute/arrow-down-line'

const { data: tools, isLoading, isError, isFetching, refetch } = useTools()

const query = shallowRef('')
const selectedCategory = shallowRef('')
const sourceType = shallowRef<ToolSourceFilter>('ALL')
const behavior = shallowRef<ToolBehaviorFilter>('ALL')
const selectedTool = shallowRef<McpTool>()

const allTools = computed(() => tools.value ?? [])
const categorySummaries = computed(() => toolCategorySummaries(allTools.value))
const filteredTools = computed(() =>
  filterTools(allTools.value, {
    query: query.value,
    category: selectedCategory.value || undefined,
    sourceType: sourceType.value,
    behavior: behavior.value,
  }),
)
const groups = computed(() => groupToolsByCategory(filteredTools.value))

function clearFilters() {
  query.value = ''
  selectedCategory.value = ''
  sourceType.value = 'ALL'
  behavior.value = 'ALL'
}
</script>

<template>
  <VCard flush overflow="visible">
    <template #header>
      <div class=":uno: flex w-full flex-wrap items-center gap-2 px-4 py-3">
        <label
          class=":uno: flex h-8 w-full max-w-[300px] items-center gap-1.5 rounded-md border border-border bg-surface-subtle px-2.5 text-foreground-muted focus-within:border-primary focus-within:ring-2 focus-within:ring-primary"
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
        <div class=":uno: relative">
          <select
            v-model="sourceType"
            aria-label="来源筛选"
            class=":uno: h-8 appearance-none rounded-md border border-border-strong bg-surface pl-2.5 pr-7 text-[13px] text-foreground-secondary outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="ALL">全部来源</option>
            <option value="BUILT_IN">内置工具</option>
            <option value="PLUGIN">插件工具</option>
          </select>
          <ArrowDownIcon
            class=":uno: pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-muted"
            aria-hidden="true"
          />
        </div>
        <div class=":uno: relative">
          <select
            v-model="behavior"
            aria-label="行为筛选"
            class=":uno: h-8 appearance-none rounded-md border border-border-strong bg-surface pl-2.5 pr-7 text-[13px] text-foreground-secondary outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary"
          >
            <option value="ALL">全部行为</option>
            <option value="readOnly">只读</option>
            <option value="write">写入</option>
            <option value="destructive">破坏性</option>
          </select>
          <ArrowDownIcon
            class=":uno: pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-foreground-muted"
            aria-hidden="true"
          />
        </div>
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
    <div v-else class=":uno: grid grid-cols-1 items-start md:grid-cols-[196px_minmax(0,1fr)]">
      <aside
        class=":uno: flex flex-row gap-1 overflow-x-auto border-b border-border p-2 md:sticky md:top-0 md:flex-col md:overflow-visible md:border-b-0 md:border-r md:py-2.5"
        aria-label="工具分类"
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
            selectedCategory === ''
              ? 'bg-primary-soft font-semibold text-primary-strong'
              : 'text-foreground-secondary hover:bg-surface-muted'
          "
          :aria-pressed="selectedCategory === ''"
          @click="selectedCategory = ''"
        >
          <span>全部工具</span>
          <span
            class=":uno: text-[11.5px] font-normal tabular-nums"
            :class="selectedCategory === '' ? 'text-primary-strong' : 'text-foreground-subtle'"
            >{{ allTools.length }}</span
          >
        </button>
        <button
          v-for="category in categorySummaries"
          :key="category.label"
          type="button"
          class=":uno: flex h-8 shrink-0 items-center justify-between gap-2 rounded-md px-2 text-left text-[13px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          :class="
            selectedCategory === category.label
              ? 'bg-primary-soft font-semibold text-primary-strong'
              : 'text-foreground-secondary hover:bg-surface-muted'
          "
          :aria-pressed="selectedCategory === category.label"
          @click="selectedCategory = category.label"
        >
          <span>{{ category.label }}</span>
          <span
            class=":uno: text-[11.5px] font-normal tabular-nums"
            :class="
              selectedCategory === category.label ? 'text-primary-strong' : 'text-foreground-subtle'
            "
            >{{ category.count }}</span
          >
        </button>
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
