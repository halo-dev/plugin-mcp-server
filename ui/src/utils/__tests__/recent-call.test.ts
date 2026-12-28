import { McpCallOutcomeEnum, McpCallSourceTypeEnum } from '@/api'
import { describe, expect, it } from 'vitest'
import {
  formatBytes,
  formatDuration,
  formatPayload,
  outcomeKind,
  outcomeLabels,
  outcomeTagColor,
  resolveTimeRangeFrom,
  sourceLabels,
  sourceTagColor,
} from '../recent-call'

describe('recent-call utils', () => {
  it('maps outcomes to Chinese labels', () => {
    expect(outcomeLabels[McpCallOutcomeEnum.Success]).toBe('成功')
    expect(outcomeLabels[McpCallOutcomeEnum.ToolError]).toBe('工具错误')
    expect(outcomeLabels[McpCallOutcomeEnum.ProtocolError]).toBe('协议错误')
    expect(outcomeLabels[McpCallOutcomeEnum.InternalError]).toBe('内部错误')
    expect(outcomeLabels[McpCallOutcomeEnum.Cancelled]).toBe('已取消')
  })

  it('assigns semantic tag colors for outcomes', () => {
    expect(outcomeTagColor[McpCallOutcomeEnum.Success]).toBe('success')
    expect(outcomeTagColor[McpCallOutcomeEnum.ToolError]).toBe('danger')
    expect(outcomeTagColor[McpCallOutcomeEnum.ProtocolError]).toBe('danger')
    expect(outcomeTagColor[McpCallOutcomeEnum.InternalError]).toBe('danger')
    expect(outcomeTagColor[McpCallOutcomeEnum.Cancelled]).toBe('neutral')
  })

  it('maps outcomes to result kinds', () => {
    expect(outcomeKind(McpCallOutcomeEnum.Success)).toBe('success')
    expect(outcomeKind(McpCallOutcomeEnum.ToolError)).toBe('error')
    expect(outcomeKind(McpCallOutcomeEnum.ProtocolError)).toBe('error')
    expect(outcomeKind(McpCallOutcomeEnum.InternalError)).toBe('error')
    expect(outcomeKind(McpCallOutcomeEnum.Cancelled)).toBe('cancelled')
  })

  it('maps sources to Chinese labels', () => {
    expect(sourceLabels[McpCallSourceTypeEnum.BuiltIn]).toBe('内置')
    expect(sourceLabels[McpCallSourceTypeEnum.Plugin]).toBe('插件')
    expect(sourceLabels[McpCallSourceTypeEnum.Unknown]).toBe('未知')
  })

  it('assigns tag colors for sources', () => {
    expect(sourceTagColor[McpCallSourceTypeEnum.BuiltIn]).toBe('neutral')
    expect(sourceTagColor[McpCallSourceTypeEnum.Plugin]).toBe('primary')
    expect(sourceTagColor[McpCallSourceTypeEnum.Unknown]).toBe('neutral')
  })

  it('formats duration in milliseconds or seconds', () => {
    expect(formatDuration(0)).toBe('0 ms')
    expect(formatDuration(999)).toBe('999 ms')
    expect(formatDuration(1500)).toBe('1.50 s')
  })

  it('formats byte sizes and JSON payloads', () => {
    expect(formatBytes(undefined)).toBe('-')
    expect(formatBytes(512)).toBe('512 B')
    expect(formatBytes(2048)).toBe('2.0 KB')
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.00 MB')
    expect(formatPayload('{"a":1}')).toBe('{\n  "a": 1\n}')
    expect(formatPayload('truncated...')).toBe('truncated...')
    expect(formatPayload(undefined)).toBe('')
  })

  it('resolves time ranges relative to now', () => {
    const now = new Date('2026-08-22T08:00:00.000Z')
    expect(resolveTimeRangeFrom('', now)).toBeUndefined()
    expect(resolveTimeRangeFrom('24h', now)).toBe('2026-08-21T08:00:00.000Z')
    expect(resolveTimeRangeFrom('7d', now)).toBe('2026-08-15T08:00:00.000Z')
    expect(resolveTimeRangeFrom('30d', now)).toBe('2026-07-23T08:00:00.000Z')
  })
})
