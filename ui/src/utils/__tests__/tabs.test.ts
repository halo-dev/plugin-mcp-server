import { describe, expect, it } from 'vitest'
import { DEFAULT_MCP_TAB, normalizeMcpTab } from '../tabs'

describe('normalizeMcpTab', () => {
  it('accepts supported tabs', () => {
    expect(normalizeMcpTab('overview')).toBe('overview')
    expect(normalizeMcpTab('keys')).toBe('keys')
    expect(normalizeMcpTab('tools')).toBe('tools')
    expect(normalizeMcpTab('calls')).toBe('calls')
  })

  it('falls back to overview for missing or unknown values', () => {
    expect(normalizeMcpTab(undefined)).toBe(DEFAULT_MCP_TAB)
    expect(normalizeMcpTab(null)).toBe(DEFAULT_MCP_TAB)
    expect(normalizeMcpTab('unknown')).toBe('overview')
    expect(normalizeMcpTab(123)).toBe('overview')
    expect(normalizeMcpTab(['keys'])).toBe('overview')
  })
})
