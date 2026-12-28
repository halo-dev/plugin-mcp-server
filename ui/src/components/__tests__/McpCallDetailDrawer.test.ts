import type { McpCall, McpCallDetail } from '@/api'
import { McpCallOutcomeEnum, McpCallSourceTypeEnum } from '@/api'
import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import McpCallDetailDrawer from '../McpCallDetailDrawer.vue'

const detailRef = ref<McpCallDetail | undefined>(undefined)
const isLoadingRef = ref(false)
const isErrorRef = ref(false)
const errorRef = ref<Error | null>(null)
const copyMock = vi.fn<() => Promise<void>>()

vi.mock('@vueuse/core', () => ({
  useClipboard: () => ({ copy: copyMock }),
}))

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      format: (value: string) => `formatted:${value}`,
      timeAgo: (value: string) => `timeAgo:${value}`,
    },
  },
}))

vi.mock('@/composables/useRecentCalls', () => ({
  useCallDetail: () => ({
    data: detailRef,
    isLoading: isLoadingRef,
    isError: isErrorRef,
    error: errorRef,
    refetch: vi.fn<() => void>(),
  }),
}))

vi.mock('@/composables/useTools', () => ({
  useTools: () => ({
    data: ref([{ name: 'halo_get_post', title: '获取文章' }]),
  }),
}))

vi.mock('@/api', () => ({
  McpCallOutcomeEnum: {
    Success: 'SUCCESS',
    ToolError: 'TOOL_ERROR',
    ProtocolError: 'PROTOCOL_ERROR',
    InternalError: 'INTERNAL_ERROR',
    Cancelled: 'CANCELLED',
  },
  McpCallSourceTypeEnum: {
    BuiltIn: 'BUILT_IN',
    Plugin: 'PLUGIN',
    Unknown: 'UNKNOWN',
  },
}))

const DrawerStub = defineComponent({
  template: `
    <div class="v-drawer">
      <div class="drawer-header"><slot name="header" /></div>
      <div class="drawer-body"><slot /></div>
      <div class="drawer-footer"><slot name="footer" /></div>
    </div>
  `,
})

const AlertStub = defineComponent({
  props: ['title', 'description'],
  template: '<div class="v-alert">{{ title }} {{ description }}</div>',
})

const ButtonStub = defineComponent({
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot name="icon" /><slot /></button>',
})

const TagStub = defineComponent({
  template: '<span class="v-tag"><slot /></span>',
})

describe('McpCallDetailDrawer', () => {
  it('renders full context, error banner, formatted arguments, and response preview', () => {
    const summary: McpCall = {
      id: 7,
      startedAt: '2026-08-22T08:00:00Z',
      durationMillis: 45,
      keyId: 'key-1',
      keyDisplayName: '内容助手',
      keyPrefix: 'hmcp_abc',
      ownerName: 'admin',
      toolName: 'halo_get_post',
      sourceType: McpCallSourceTypeEnum.BuiltIn,
      sourcePlugin: 'mcp-server',
      outcome: McpCallOutcomeEnum.ToolError,
      errorCode: 'NOT_FOUND',
      errorMessage: 'Post not found: missing',
      clientIp: '203.0.113.10',
      userAgent: 'Claude-Code/2.0',
      hasArguments: true,
      hasResponse: true,
    }
    detailRef.value = {
      ...summary,
      requestId: 'req-7',
      protocolVersion: '2025-11-25',
      argumentsJson: '{"name":"missing"}',
      argumentsTruncated: true,
      responsePreview: '{"error":{"code":"NOT_FOUND"}}',
      responseTruncated: false,
      responseBytes: 30,
    }

    const wrapper = mount(McpCallDetailDrawer, {
      props: { call: summary },
      global: {
        stubs: {
          VDrawer: DrawerStub,
          Drawer: DrawerStub,
          VAlert: AlertStub,
          Alert: AlertStub,
          VButton: ButtonStub,
          Button: ButtonStub,
          VTag: TagStub,
          Tag: TagStub,
          VLoading: { template: '<div class="v-loading" />' },
          Loading: { template: '<div class="v-loading" />' },
        },
      },
    })

    const text = wrapper.text()
    expect(text).toContain('获取文章')
    expect(text).toContain('NOT_FOUND')
    expect(text).toContain('Post not found: missing')
    expect(text).toContain('req-7')
    expect(text).toContain('203.0.113.10')
    expect(text).toContain('Claude-Code/2.0')
    expect(text).toContain('2025-11-25')
    expect(text).toContain('"name": "missing"')
    expect(text).toContain('已截断')
    expect(text).toContain('30 B')
  })
})
