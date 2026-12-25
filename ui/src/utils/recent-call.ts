import { McpRecentCallOutcomeEnum, McpRecentCallSourceTypeEnum } from '@/api'
import type { TagColor } from '@halo-dev/components'

export const outcomeLabels: Record<McpRecentCallOutcomeEnum, string> = {
  [McpRecentCallOutcomeEnum.Success]: '成功',
  [McpRecentCallOutcomeEnum.ToolError]: '工具错误',
  [McpRecentCallOutcomeEnum.ProtocolError]: '协议错误',
  [McpRecentCallOutcomeEnum.InternalError]: '内部错误',
  [McpRecentCallOutcomeEnum.Cancelled]: '已取消',
}

export const outcomeTagColor: Record<McpRecentCallOutcomeEnum, TagColor> = {
  [McpRecentCallOutcomeEnum.Success]: 'success',
  [McpRecentCallOutcomeEnum.ToolError]: 'danger',
  [McpRecentCallOutcomeEnum.ProtocolError]: 'danger',
  [McpRecentCallOutcomeEnum.InternalError]: 'danger',
  [McpRecentCallOutcomeEnum.Cancelled]: 'neutral',
}

export type RecentCallOutcomeKind = 'success' | 'error' | 'cancelled'

export function outcomeKind(outcome: McpRecentCallOutcomeEnum): RecentCallOutcomeKind {
  if (outcome === McpRecentCallOutcomeEnum.Success) {
    return 'success'
  }
  if (outcome === McpRecentCallOutcomeEnum.Cancelled) {
    return 'cancelled'
  }
  return 'error'
}

export const sourceLabels: Record<McpRecentCallSourceTypeEnum, string> = {
  [McpRecentCallSourceTypeEnum.BuiltIn]: '内置',
  [McpRecentCallSourceTypeEnum.Plugin]: '插件',
  [McpRecentCallSourceTypeEnum.Unknown]: '未知',
}

export const sourceTagColor: Record<McpRecentCallSourceTypeEnum, TagColor> = {
  [McpRecentCallSourceTypeEnum.BuiltIn]: 'neutral',
  [McpRecentCallSourceTypeEnum.Plugin]: 'primary',
  [McpRecentCallSourceTypeEnum.Unknown]: 'neutral',
}

export function formatDuration(millis: number): string {
  if (millis < 1000) {
    return `${millis} ms`
  }
  return `${(millis / 1000).toFixed(2)} s`
}
