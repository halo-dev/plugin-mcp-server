import type { McpTool } from '@/api'
import type { TagColor } from '@halo-dev/components'

export const ALL_TOOLS = '*'

const categoryLabels: Record<string, string> = {
  CONTENT_SEARCH: '内容搜索',
  POST: '文章管理',
  PAGE: '页面管理',
  CATEGORY: '分类',
  TAG: '标签',
  COMMENT: '评论管理',
  ATTACHMENT: '附件管理',
  THEME: '主题',
  PLUGIN: '插件工具',
}

export function toolCategoryLabel(category: string, sourceType: McpTool['source']['type']) {
  if (sourceType === 'PLUGIN' && category !== 'PLUGIN') {
    return category
  }
  return Object.prototype.hasOwnProperty.call(categoryLabels, category)
    ? categoryLabels[category]!
    : category
}

export interface ToolCategoryGroup {
  category: string
  label: string
  tools: McpTool[]
}

export interface ToolSourceGroup {
  source: McpTool['source']
  categories: ToolCategoryGroup[]
  toolCount: number
}

export function groupTools(tools: McpTool[]): ToolSourceGroup[] {
  const sourceGroups = new Map<
    string,
    {
      source: McpTool['source']
      categories: Map<string, McpTool[]>
    }
  >()

  for (const tool of tools) {
    let sourceGroup = sourceGroups.get(tool.source.pluginName)
    if (!sourceGroup) {
      sourceGroup = { source: tool.source, categories: new Map() }
      sourceGroups.set(tool.source.pluginName, sourceGroup)
    }

    const categoryTools = sourceGroup.categories.get(tool.category) ?? []
    categoryTools.push(tool)
    sourceGroup.categories.set(tool.category, categoryTools)
  }

  return [...sourceGroups.values()].map((group) => ({
    source: group.source,
    categories: [...group.categories].map(([category, categoryTools]) => ({
      category,
      label: toolCategoryLabel(category, group.source.type),
      tools: categoryTools,
    })),
    toolCount: [...group.categories.values()].reduce(
      (count, categoryTools) => count + categoryTools.length,
      0,
    ),
  }))
}

export type ToolBehavior = 'readOnly' | 'write' | 'destructive'
export type ToolBehaviorFilter = ToolBehavior | 'ALL'
export type ToolSourceFilter = 'ALL' | McpTool['source']['type']

export const toolBehaviorLabels: Record<ToolBehavior, string> = {
  readOnly: '只读',
  write: '写入',
  destructive: '破坏性',
}

export const toolBehaviorDescriptions: Record<ToolBehavior, string> = {
  readOnly: '查询数据，不修改站点内容。',
  write: '创建或恢复数据，不覆盖已有内容。',
  destructive: '更新、发布、回收或删除已有数据。',
}

export const toolBehaviorTagColors: Record<ToolBehavior, TagColor> = {
  readOnly: 'neutral',
  write: 'info',
  destructive: 'danger',
}

export function toolBehavior(tool: Pick<McpTool, 'readOnly' | 'destructive'>): ToolBehavior {
  if (tool.destructive) {
    return 'destructive'
  }
  if (tool.readOnly) {
    return 'readOnly'
  }
  return 'write'
}

export function toolSourceLabel(sourceType: McpTool['source']['type']) {
  return sourceType === 'BUILT_IN' ? '内置' : '插件'
}

export function isAllToolsAllowed(allowedTools: string[]) {
  return allowedTools.includes(ALL_TOOLS)
}

export interface ToolStats {
  total: number
  readOnly: number
  write: number
  destructive: number
}

export function toolStats(tools: McpTool[]): ToolStats {
  const stats: ToolStats = {
    total: tools.length,
    readOnly: 0,
    write: 0,
    destructive: 0,
  }
  for (const tool of tools) {
    stats[toolBehavior(tool)] += 1
  }
  return stats
}

export interface ToolCatalogCategory {
  label: string
  tools: McpTool[]
}

export function groupToolsByCategory(tools: McpTool[]): ToolCatalogCategory[] {
  const groups = new Map<string, ToolCatalogCategory>()
  for (const tool of tools) {
    const label = toolCategoryLabel(tool.category, tool.source.type)
    let group = groups.get(label)
    if (!group) {
      group = { label, tools: [] }
      groups.set(label, group)
    }
    group.tools.push(tool)
  }
  return [...groups.values()]
}

export interface ToolCatalogCategorySummary {
  label: string
  count: number
}

export function toolCategorySummaries(tools: McpTool[]): ToolCatalogCategorySummary[] {
  return groupToolsByCategory(tools).map((group) => ({
    label: group.label,
    count: group.tools.length,
  }))
}

export interface ToolCatalogFilters {
  query?: string
  category?: string
  sourceType?: ToolSourceFilter
  behavior?: ToolBehaviorFilter
}

export function filterTools(tools: McpTool[], filters: ToolCatalogFilters): McpTool[] {
  const query = filters.query?.trim().toLowerCase() ?? ''
  return tools.filter((tool) => {
    if (
      filters.category &&
      toolCategoryLabel(tool.category, tool.source.type) !== filters.category
    ) {
      return false
    }
    if (
      filters.sourceType &&
      filters.sourceType !== 'ALL' &&
      tool.source.type !== filters.sourceType
    ) {
      return false
    }
    if (filters.behavior && filters.behavior !== 'ALL' && toolBehavior(tool) !== filters.behavior) {
      return false
    }
    if (query) {
      const matches =
        (tool.title ?? '').toLowerCase().includes(query) ||
        tool.name.toLowerCase().includes(query) ||
        (tool.description ?? '').toLowerCase().includes(query)
      if (!matches) {
        return false
      }
    }
    return true
  })
}

export type ToolPreset = 'read' | 'content' | 'all' | 'none'

export function toolsForPreset(tools: McpTool[], preset: ToolPreset): string[] {
  if (preset === 'none') {
    return []
  }
  if (preset === 'all') {
    return tools.map((tool) => tool.name)
  }
  if (preset === 'read') {
    return tools.filter((tool) => tool.readOnly).map((tool) => tool.name)
  }
  return tools
    .filter((tool) => tool.source.type === 'BUILT_IN' && !tool.destructive)
    .map((tool) => tool.name)
}

export interface AllowedToolItem {
  name: string
  title: string
  available: boolean
  categoryLabel?: string
}

export interface AllowedToolCategorySummary {
  label: string
  count: number
}

export interface AllowedToolsSummary {
  total: number
  availableCount: number
  unavailableCount: number
  categories: AllowedToolCategorySummary[]
  items: AllowedToolItem[]
}

export function summarizeAllowedTools(
  allowedTools: string[],
  tools: McpTool[],
): AllowedToolsSummary {
  const toolsByName = new Map(tools.map((tool) => [tool.name, tool]))
  const categoryCounts = new Map<string, number>()
  const items: AllowedToolItem[] = []
  const seen = new Set<string>()
  let availableCount = 0
  let unavailableCount = 0

  for (const name of allowedTools) {
    if (name === ALL_TOOLS || seen.has(name)) {
      continue
    }
    seen.add(name)
    const tool = toolsByName.get(name)
    if (!tool) {
      unavailableCount += 1
      items.push({ name, title: name, available: false })
      continue
    }
    availableCount += 1
    const categoryLabel = toolCategoryLabel(tool.category, tool.source.type)
    items.push({
      name: tool.name,
      title: tool.title || tool.name,
      available: true,
      categoryLabel,
    })
    categoryCounts.set(categoryLabel, (categoryCounts.get(categoryLabel) ?? 0) + 1)
  }

  return {
    total: items.length,
    availableCount,
    unavailableCount,
    categories: [...categoryCounts].map(([label, count]) => ({ label, count })),
    items,
  }
}
