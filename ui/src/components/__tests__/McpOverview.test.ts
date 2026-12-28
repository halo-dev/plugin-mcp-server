import { mount } from '@vue/test-utils'
import { describe, expect, it, vi } from 'vitest'
import { computed, defineComponent, nextTick, ref, type Ref } from 'vue'
import McpOverview from '../McpOverview.vue'

const accessKeysData = ref<unknown[] | undefined>(undefined)
const toolsData = ref<unknown[] | undefined>(undefined)
const callTotal = ref(0)
const callSuccess = ref(0)
const previewItems = ref<unknown[]>([])

vi.mock('@/composables/useAccessKeys', () => ({
  useAccessKeys: () => ({ data: accessKeysData }),
}))

vi.mock('@/composables/useTools', () => ({
  useTools: () => ({ data: toolsData }),
}))

interface RecentCallQuery {
  page: number
  size: number
  outcome?: string
}

vi.mock('@/composables/useRecentCalls', () => ({
  useRecentCalls: (query: Ref<RecentCallQuery>) => {
    if (query.value.size === 5) {
      return {
        data: computed(() => ({ total: callTotal.value, items: previewItems.value })),
      }
    }
    if (query.value.outcome) {
      return { data: computed(() => ({ total: callSuccess.value })) }
    }
    return { data: computed(() => ({ total: callTotal.value })) }
  },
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

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      format: (value: string) => `formatted:${value}`,
      timeAgo: (value: string) => `timeAgo:${value}`,
    },
  },
}))

const CardStub = defineComponent({
  props: ['title', 'flush'],
  template: `
    <div class="v-card">
      <div class="v-card-header">
        <slot name="title">{{ title }}</slot>
        <div class="v-card-actions"><slot name="actions" /></div>
      </div>
      <div class="v-card-body"><slot /></div>
      <div class="v-card-footer"><slot name="footer" /></div>
    </div>
  `,
})

const ButtonStub = defineComponent({
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot /></button>',
})

function mountComponent() {
  return mount(McpOverview, {
    global: {
      stubs: {
        VCard: CardStub,
        Card: CardStub,
        VButton: ButtonStub,
        Button: ButtonStub,
        McpConnectionGuide: { template: '<div data-testid="connection-guide" />' },
        McpCallDetailDrawer: { template: '<div data-testid="call-detail-drawer" />' },
      },
      directives: {
        tooltip: () => {},
      },
    },
  })
}

describe('McpOverview', () => {
  it('renders key, tool and call stats with recent call preview', () => {
    accessKeysData.value = [
      { enabled: true },
      { enabled: false },
      { enabled: true, deletionTimestamp: '2026-08-22T08:00:00Z' },
      { enabled: true, expiresAt: '2020-01-01T00:00:00Z' },
    ]
    toolsData.value = [
      { name: 'halo_list_posts', title: '查询文章', readOnly: true, destructive: false },
      { name: 'halo_create_post', title: '创建文章', readOnly: false, destructive: false },
      { name: 'halo_delete_post', title: '删除文章', readOnly: false, destructive: true },
    ]
    callTotal.value = 10
    callSuccess.value = 5
    previewItems.value = [
      {
        id: 1,
        toolName: 'halo_list_posts',
        keyDisplayName: '内容助手',
        durationMillis: 12,
        startedAt: '2026-08-22T08:00:00Z',
        outcome: 'SUCCESS',
      },
      {
        id: 2,
        toolName: 'halo_delete_post',
        keyDisplayName: '工作助手',
        durationMillis: 1500,
        startedAt: '2026-08-22T07:00:00Z',
        outcome: 'TOOL_ERROR',
      },
      {
        id: 3,
        toolName: 'unknown_tool',
        keyDisplayName: '临时密钥',
        durationMillis: 9,
        startedAt: '2026-08-22T06:00:00Z',
        outcome: 'CANCELLED',
      },
    ]

    const wrapper = mountComponent()
    const text = wrapper.text()

    expect(text).toContain('4')
    expect(text).toContain('1 个已启用')
    expect(text).toContain('只读 1 · 写入 1 · 破坏性 1')
    expect(text).toContain('成功 5 · 失败 5 · 成功率 50%')
    expect(text).toContain('查询文章')
    expect(text).toContain('内容助手 · halo_list_posts · 12 ms')
    expect(text).toContain('timeAgo:2026-08-22T08:00:00Z')
    expect(text).toContain('timeAgo:2026-08-22T07:00:00Z')
    expect(text).toContain('unknown_tool')
    expect(wrapper.find('[data-testid="connection-guide"]').exists()).toBe(true)
  })

  it('constrains overview grids and cards to avoid horizontal overflow', () => {
    accessKeysData.value = []
    toolsData.value = []
    callTotal.value = 0
    callSuccess.value = 0
    previewItems.value = []

    const wrapper = mountComponent()
    const overviewGrid = wrapper
      .findAll('div')
      .find((element) => element.classes().includes('lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]'))
    expect(overviewGrid).toBeDefined()
    expect(overviewGrid!.classes()).toContain('grid')
    expect(overviewGrid!.classes()).toContain('grid-cols-1')
    const columns = Array.from(overviewGrid!.element.children)
    expect(columns).toHaveLength(2)
    expect(columns[0]?.className).toContain('min-w-0')
    expect(columns[1]?.className).toContain('min-w-0')

    const statsGrid = wrapper
      .findAll('div')
      .find(
        (element) =>
          element.classes().includes('sm:grid-cols-2') &&
          element.classes().includes('lg:grid-cols-3'),
      )
    expect(statsGrid).toBeDefined()
    expect(statsGrid!.classes()).toContain('grid-cols-1')
  })

  it('navigates to the matching tab from stat cards and recent calls', async () => {
    accessKeysData.value = [{ enabled: true }]
    toolsData.value = []
    callTotal.value = 0
    callSuccess.value = 0
    previewItems.value = []

    const wrapper = mountComponent()

    await wrapper.get('button[aria-label="查看访问密钥"]').trigger('click')
    await wrapper.get('button[aria-label="查看工具目录"]').trigger('click')
    await wrapper.get('button[aria-label="查看调用记录"]').trigger('click')
    const viewAll = wrapper.findAll('button').find((button) => button.text().includes('查看全部'))
    await viewAll!.trigger('click')

    expect(wrapper.emitted('navigate')).toEqual([['keys'], ['tools'], ['calls'], ['calls']])
  })

  it('shows onboarding hint with a create action when there are no keys', async () => {
    accessKeysData.value = []
    toolsData.value = []
    callTotal.value = 0
    callSuccess.value = 0
    previewItems.value = []

    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('尚未创建 MCP 访问密钥')
    expect(wrapper.text()).toContain('0 个已启用')
    expect(wrapper.text()).toContain('只读 0 · 写入 0 · 破坏性 0')

    const create = wrapper.findAll('button').find((button) => button.text() === '创建密钥')
    await create!.trigger('click')

    expect(wrapper.emitted('create')).toHaveLength(1)
  })

  it('renders zero stats and empty recent calls when there are no calls', () => {
    accessKeysData.value = [{ enabled: true }]
    toolsData.value = []
    callTotal.value = 0
    callSuccess.value = 0
    previewItems.value = []

    const wrapper = mountComponent()
    const text = wrapper.text()

    expect(text).toContain('成功 0 · 失败 0 · 成功率 0%')
    expect(text).toContain('暂无调用记录')
  })

  it('updates the enabled count after a key expires while the page is open', async () => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-09-01T00:00:00Z'))
    accessKeysData.value = [{ enabled: true, expiresAt: '2026-09-01T00:00:30Z' }]
    toolsData.value = []
    callTotal.value = 0
    callSuccess.value = 0
    previewItems.value = []
    const wrapper = mountComponent()

    expect(wrapper.text()).toContain('1 个已启用')
    await vi.advanceTimersByTimeAsync(60_000)
    await nextTick()
    expect(wrapper.text()).toContain('0 个已启用')

    wrapper.unmount()
    vi.useRealTimers()
  })
})
