export const MCP_TABS = ['overview', 'keys', 'tools', 'calls'] as const

export type McpTab = (typeof MCP_TABS)[number]

export const DEFAULT_MCP_TAB: McpTab = 'overview'

export function normalizeMcpTab(value: unknown): McpTab {
  if (typeof value === 'string' && (MCP_TABS as readonly string[]).includes(value)) {
    return value as McpTab
  }
  return DEFAULT_MCP_TAB
}
