import { McpCallOutcomeEnum, McpCallSourceTypeEnum } from '@/api'
import type { TagColor } from '@halo-dev/components'

export const outcomeLabels: Record<McpCallOutcomeEnum, string> = {
  [McpCallOutcomeEnum.Success]: '成功',
  [McpCallOutcomeEnum.ToolError]: '工具错误',
  [McpCallOutcomeEnum.ProtocolError]: '协议错误',
  [McpCallOutcomeEnum.InternalError]: '内部错误',
  [McpCallOutcomeEnum.Cancelled]: '已取消',
}

export const outcomeTagColor: Record<McpCallOutcomeEnum, TagColor> = {
  [McpCallOutcomeEnum.Success]: 'success',
  [McpCallOutcomeEnum.ToolError]: 'danger',
  [McpCallOutcomeEnum.ProtocolError]: 'danger',
  [McpCallOutcomeEnum.InternalError]: 'danger',
  [McpCallOutcomeEnum.Cancelled]: 'neutral',
}

export type RecentCallOutcomeKind = 'success' | 'error' | 'cancelled'

export function outcomeKind(outcome: McpCallOutcomeEnum): RecentCallOutcomeKind {
  if (outcome === McpCallOutcomeEnum.Success) {
    return 'success'
  }
  if (outcome === McpCallOutcomeEnum.Cancelled) {
    return 'cancelled'
  }
  return 'error'
}

export const sourceLabels: Record<McpCallSourceTypeEnum, string> = {
  [McpCallSourceTypeEnum.BuiltIn]: '内置',
  [McpCallSourceTypeEnum.Plugin]: '插件',
  [McpCallSourceTypeEnum.Unknown]: '未知',
}

export const sourceTagColor: Record<McpCallSourceTypeEnum, TagColor> = {
  [McpCallSourceTypeEnum.BuiltIn]: 'neutral',
  [McpCallSourceTypeEnum.Plugin]: 'primary',
  [McpCallSourceTypeEnum.Unknown]: 'neutral',
}

export type CallTimeRange = '' | '24h' | '7d' | '30d'

const RANGE_HOURS: Record<Exclude<CallTimeRange, ''>, number> = {
  '24h': 24,
  '7d': 24 * 7,
  '30d': 24 * 30,
}

export function resolveTimeRangeFrom(
  range: CallTimeRange,
  now: Date = new Date(),
): string | undefined {
  if (!range) {
    return undefined
  }
  const hours = RANGE_HOURS[range]
  if (!hours) {
    return undefined
  }
  return new Date(now.getTime() - hours * 60 * 60 * 1000).toISOString()
}

export function formatDuration(millis: number): string {
  if (millis < 1000) {
    return `${millis} ms`
  }
  return `${(millis / 1000).toFixed(2)} s`
}

export function formatBytes(bytes?: number): string {
  if (bytes === undefined || bytes === null || bytes < 0) {
    return '-'
  }
  if (bytes < 1024) {
    return `${bytes} B`
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)} KB`
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

export function formatPayload(raw?: string): string {
  if (!raw) {
    return ''
  }
  try {
    return JSON.stringify(JSON.parse(raw), null, 2)
  } catch {
    return raw
  }
}
