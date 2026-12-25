import type { McpTool } from '@/api'
import { describe, expect, it } from 'vitest'
import {
  ALL_TOOLS,
  filterTools,
  groupTools,
  groupToolsByCategory,
  isAllToolsAllowed,
  summarizeAllowedTools,
  toolBehavior,
  toolBehaviorDescriptions,
  toolBehaviorLabels,
  toolBehaviorTagColors,
  toolCategorySummaries,
  toolStats,
  toolsForPreset,
} from '../tool'

function tool(
  name: string,
  category: string,
  pluginName = 'PluginMcpServer',
  overrides: Partial<McpTool> = {},
): McpTool {
  return {
    name,
    category,
    available: true,
    destructive: false,
    inputSchema: { type: 'object', properties: {} },
    readOnly: true,
    source: {
      pluginName,
      displayName: pluginName,
      type: pluginName === 'PluginMcpServer' ? 'BUILT_IN' : 'PLUGIN',
    },
    title: name,
    description: `${name} description`,
    ...overrides,
  }
}

describe('groupTools', () => {
  it.each(['POST', 'THEME', 'CATEGORY', 'constructor', '__proto__'])(
    'preserves the contributed category label %s',
    (category) => {
      const groups = groupTools([tool('demo__export', category, 'PluginDemo')])

      expect(groups[0]?.categories[0]?.label).toBe(category)
    },
  )

  it('groups contributed tools by their custom categories within each plugin', () => {
    const groups = groupTools([
      tool('PluginLinks__list_links', '友链管理', 'PluginLinks'),
      tool('PluginLinks__create_link', '友链管理', 'PluginLinks'),
      tool('PluginLinks__list_feed_items', '订阅阅读', 'PluginLinks'),
      tool('other__list_links', '友链管理', 'OtherPlugin'),
    ])

    const links = groups.find(({ source }) => source.pluginName === 'PluginLinks')
    expect(links?.toolCount).toBe(3)
    expect(links?.categories).toHaveLength(2)
    expect(links?.categories.find(({ category }) => category === '友链管理')).toMatchObject({
      label: '友链管理',
      tools: [{ name: 'PluginLinks__list_links' }, { name: 'PluginLinks__create_link' }],
    })
    expect(links?.categories.find(({ category }) => category === '订阅阅读')).toMatchObject({
      label: '订阅阅读',
      tools: [{ name: 'PluginLinks__list_feed_items' }],
    })
    expect(groups.find(({ source }) => source.pluginName === 'OtherPlugin')?.toolCount).toBe(1)
  })

  it('groups tools by source and business category', () => {
    const groups = groupTools([
      tool('halo_list_posts', 'POST'),
      tool('halo_get_post', 'POST'),
      tool('halo_list_comments', 'COMMENT'),
      tool('halo_list_theme_setting_groups', 'THEME'),
      tool('demo__export', 'PLUGIN', 'PluginDemo'),
    ])

    expect(groups).toHaveLength(2)
    const builtInGroup = groups[0]
    const pluginGroup = groups[1]
    expect(builtInGroup).toBeDefined()
    expect(pluginGroup).toBeDefined()
    if (!builtInGroup || !pluginGroup) {
      throw new Error('Expected built-in and plugin tool groups')
    }

    expect(builtInGroup).toMatchObject({
      source: { pluginName: 'PluginMcpServer' },
      toolCount: 4,
      categories: [
        { category: 'POST', label: '文章管理' },
        { category: 'COMMENT', label: '评论管理' },
        { category: 'THEME', label: '主题' },
      ],
    })
    const postCategory = builtInGroup.categories[0]
    expect(postCategory).toBeDefined()
    expect(postCategory?.tools.map(({ name }) => name)).toEqual([
      'halo_list_posts',
      'halo_get_post',
    ])
    expect(pluginGroup).toMatchObject({
      source: { pluginName: 'PluginDemo' },
      toolCount: 1,
      categories: [{ category: 'PLUGIN', label: '插件工具' }],
    })
  })
})

describe('tool behavior helpers', () => {
  it('classifies behavior with destructive taking precedence', () => {
    expect(toolBehavior(tool('a', 'POST', 'PluginMcpServer', { readOnly: true }))).toBe('readOnly')
    expect(
      toolBehavior(tool('b', 'POST', 'PluginMcpServer', { readOnly: false, destructive: false })),
    ).toBe('write')
    expect(
      toolBehavior(tool('c', 'POST', 'PluginMcpServer', { readOnly: true, destructive: true })),
    ).toBe('destructive')
    expect(toolBehaviorLabels).toEqual({
      readOnly: '只读',
      write: '写入',
      destructive: '破坏性',
    })
    expect(toolBehaviorTagColors).toEqual({
      readOnly: 'neutral',
      write: 'info',
      destructive: 'danger',
    })
    expect(toolBehaviorDescriptions.readOnly).toContain('不修改')
    expect(toolBehaviorDescriptions.write).toContain('创建或恢复')
    expect(toolBehaviorDescriptions.destructive).toContain('删除')
  })

  it('counts tools per behavior', () => {
    const stats = toolStats([
      tool('read', 'POST'),
      tool('write', 'POST', 'PluginMcpServer', { readOnly: false }),
      tool('delete', 'POST', 'PluginMcpServer', { destructive: true, readOnly: false }),
      tool('read-delete', 'POST', 'PluginMcpServer', { destructive: true, readOnly: true }),
    ])

    expect(stats).toEqual({ total: 4, readOnly: 1, write: 1, destructive: 2 })
    expect(toolStats([])).toEqual({ total: 0, readOnly: 0, write: 0, destructive: 0 })
  })
})

describe('tool catalog helpers', () => {
  const tools = [
    tool('halo_list_posts', 'POST', 'PluginMcpServer', { title: '查询文章' }),
    tool('halo_create_post', 'POST', 'PluginMcpServer', {
      title: '创建文章',
      readOnly: false,
      destructive: false,
    }),
    tool('halo_delete_post', 'POST', 'PluginMcpServer', {
      title: '删除文章',
      readOnly: false,
      destructive: true,
      description: '删除指定文章',
    }),
    tool('halo_list_pages', 'PAGE', 'PluginMcpServer', { title: '查询页面' }),
    tool('PluginLinks__list_links', '友链管理', 'PluginLinks', {
      title: '查询友链',
      readOnly: true,
    }),
  ]

  it('groups by display label and keeps custom plugin categories', () => {
    const groups = groupToolsByCategory(tools)

    expect(groups.map(({ label }) => label)).toEqual(['文章管理', '页面管理', '友链管理'])
    expect(groups[0]?.tools).toHaveLength(3)
    expect(toolCategorySummaries(tools)).toEqual([
      { label: '文章管理', count: 3 },
      { label: '页面管理', count: 1 },
      { label: '友链管理', count: 1 },
    ])
  })

  it('keeps plugin categories whose raw key matches a built-in category separate', () => {
    const groups = groupToolsByCategory([
      tool('halo_get_post', 'POST', 'PluginMcpServer'),
      tool('plugin__get', 'POST', 'PluginDemo'),
    ])

    expect(groups.map(({ label }) => label)).toEqual(['文章管理', 'POST'])
  })

  it('filters by query, category, source and behavior in combination', () => {
    expect(filterTools(tools, { query: ' 删除 ' }).map(({ name }) => name)).toEqual([
      'halo_delete_post',
    ])
    expect(filterTools(tools, { query: 'halo_list' }).map(({ name }) => name)).toEqual([
      'halo_list_posts',
      'halo_list_pages',
    ])
    expect(filterTools(tools, { query: '查询友链' }).map(({ name }) => name)).toEqual([
      'PluginLinks__list_links',
    ])
    expect(filterTools(tools, { category: '文章管理' }).map(({ name }) => name)).toEqual([
      'halo_list_posts',
      'halo_create_post',
      'halo_delete_post',
    ])
    expect(filterTools(tools, { sourceType: 'PLUGIN' }).map(({ name }) => name)).toEqual([
      'PluginLinks__list_links',
    ])
    expect(filterTools(tools, { behavior: 'write' }).map(({ name }) => name)).toEqual([
      'halo_create_post',
    ])
    expect(
      filterTools(tools, {
        category: '文章管理',
        behavior: 'readOnly',
        sourceType: 'BUILT_IN',
      }).map(({ name }) => name),
    ).toEqual(['halo_list_posts'])
    expect(filterTools(tools, { query: 'missing' })).toEqual([])
  })

  it('computes tool names for presets using the existing rules', () => {
    const mixed = [
      tool('builtin_read', 'POST'),
      tool('builtin_write', 'POST', 'PluginMcpServer', { readOnly: false }),
      tool('builtin_delete', 'POST', 'PluginMcpServer', { readOnly: false, destructive: true }),
      tool('destructive_but_readonly', 'POST', 'PluginMcpServer', {
        readOnly: true,
        destructive: true,
      }),
      tool('plugin_read', '友链管理', 'PluginLinks'),
      tool('plugin_write', '友链管理', 'PluginLinks', {
        readOnly: false,
        destructive: false,
      }),
    ]

    expect(toolsForPreset(mixed, 'read')).toEqual([
      'builtin_read',
      'destructive_but_readonly',
      'plugin_read',
    ])
    expect(toolsForPreset(mixed, 'content')).toEqual(['builtin_read', 'builtin_write'])
    expect(toolsForPreset(mixed, 'all')).toEqual(mixed.map(({ name }) => name))
    expect(toolsForPreset(mixed, 'none')).toEqual([])
  })

  it('summarizes allowed tools by category and keeps unknown entries', () => {
    const summary = summarizeAllowedTools(
      ['halo_list_posts', ALL_TOOLS, 'halo_delete_post', 'halo_list_pages', 'missing_tool'],
      tools,
    )

    expect(summary.total).toBe(4)
    expect(summary.availableCount).toBe(3)
    expect(summary.unavailableCount).toBe(1)
    expect(summary.categories).toEqual([
      { label: '文章管理', count: 2 },
      { label: '页面管理', count: 1 },
    ])
    expect(summary.items).toEqual([
      {
        name: 'halo_list_posts',
        title: '查询文章',
        available: true,
        categoryLabel: '文章管理',
      },
      {
        name: 'halo_delete_post',
        title: '删除文章',
        available: true,
        categoryLabel: '文章管理',
      },
      {
        name: 'halo_list_pages',
        title: '查询页面',
        available: true,
        categoryLabel: '页面管理',
      },
      { name: 'missing_tool', title: 'missing_tool', available: false },
    ])
  })

  it('deduplicates allowed tools and counts only available tools in categories', () => {
    const summary = summarizeAllowedTools(
      [
        'halo_list_posts',
        'halo_list_posts',
        'halo_list_pages',
        'missing_tool',
        'missing_tool',
        ALL_TOOLS,
      ],
      tools,
    )

    expect(summary.total).toBe(3)
    expect(summary.availableCount).toBe(2)
    expect(summary.unavailableCount).toBe(1)
    expect(summary.categories).toEqual([
      { label: '文章管理', count: 1 },
      { label: '页面管理', count: 1 },
    ])
    expect(summary.items).toEqual([
      {
        name: 'halo_list_posts',
        title: '查询文章',
        available: true,
        categoryLabel: '文章管理',
      },
      {
        name: 'halo_list_pages',
        title: '查询页面',
        available: true,
        categoryLabel: '页面管理',
      },
      { name: 'missing_tool', title: 'missing_tool', available: false },
    ])
  })

  it('detects the wildcard allowed tools marker', () => {
    expect(isAllToolsAllowed(['*'])).toBe(true)
    expect(isAllToolsAllowed(['halo_list_posts'])).toBe(false)
    expect(isAllToolsAllowed([])).toBe(false)
  })
})
