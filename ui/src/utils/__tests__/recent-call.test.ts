import { McpRecentCallOutcomeEnum, McpRecentCallSourceTypeEnum } from '@/api'
import { describe, expect, it } from 'vitest'
import {
  formatDuration,
  outcomeKind,
  outcomeLabels,
  outcomeTagColor,
  sourceLabels,
  sourceTagColor,
} from '../recent-call'

describe('recent-call utils', () => {
  it('maps outcomes to Chinese labels', () => {
    expect(outcomeLabels[McpRecentCallOutcomeEnum.Success]).toBe('成功')
    expect(outcomeLabels[McpRecentCallOutcomeEnum.ToolError]).toBe('工具错误')
    expect(outcomeLabels[McpRecentCallOutcomeEnum.ProtocolError]).toBe('协议错误')
    expect(outcomeLabels[McpRecentCallOutcomeEnum.InternalError]).toBe('内部错误')
    expect(outcomeLabels[McpRecentCallOutcomeEnum.Cancelled]).toBe('已取消')
  })

  it('assigns semantic tag colors for outcomes', () => {
    expect(outcomeTagColor[McpRecentCallOutcomeEnum.Success]).toBe('success')
    expect(outcomeTagColor[McpRecentCallOutcomeEnum.ToolError]).toBe('danger')
    expect(outcomeTagColor[McpRecentCallOutcomeEnum.ProtocolError]).toBe('danger')
    expect(outcomeTagColor[McpRecentCallOutcomeEnum.InternalError]).toBe('danger')
    expect(outcomeTagColor[McpRecentCallOutcomeEnum.Cancelled]).toBe('neutral')
  })

  it('maps outcomes to result kinds', () => {
    expect(outcomeKind(McpRecentCallOutcomeEnum.Success)).toBe('success')
    expect(outcomeKind(McpRecentCallOutcomeEnum.ToolError)).toBe('error')
    expect(outcomeKind(McpRecentCallOutcomeEnum.ProtocolError)).toBe('error')
    expect(outcomeKind(McpRecentCallOutcomeEnum.InternalError)).toBe('error')
    expect(outcomeKind(McpRecentCallOutcomeEnum.Cancelled)).toBe('cancelled')
  })

  it('maps sources to Chinese labels', () => {
    expect(sourceLabels[McpRecentCallSourceTypeEnum.BuiltIn]).toBe('内置')
    expect(sourceLabels[McpRecentCallSourceTypeEnum.Plugin]).toBe('插件')
    expect(sourceLabels[McpRecentCallSourceTypeEnum.Unknown]).toBe('未知')
  })

  it('assigns tag colors for sources', () => {
    expect(sourceTagColor[McpRecentCallSourceTypeEnum.BuiltIn]).toBe('neutral')
    expect(sourceTagColor[McpRecentCallSourceTypeEnum.Plugin]).toBe('primary')
    expect(sourceTagColor[McpRecentCallSourceTypeEnum.Unknown]).toBe('neutral')
  })

  it('formats duration in milliseconds or seconds', () => {
    expect(formatDuration(0)).toBe('0 ms')
    expect(formatDuration(999)).toBe('999 ms')
    expect(formatDuration(1500)).toBe('1.50 s')
  })
})
