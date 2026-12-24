import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, nextTick, ref } from 'vue'
import McpView from '../../views/McpView.vue'

const routeQuery = ref<Record<string, unknown>>({})
const replaceMock = vi.fn<(location: { query?: Record<string, unknown> }) => Promise<void>>()
const pushMock = vi.fn<() => void>()

vi.mock('vue-router', () => ({
  useRoute: () => ({
    get query() {
      return routeQuery.value
    },
  }),
  useRouter: () => ({
    replace: replaceMock,
    push: pushMock,
  }),
}))

const keysData = ref<unknown[] | undefined>([])
const toolsData = ref<unknown[] | undefined>([])

vi.mock('@/composables/useAccessKeys', () => ({
  useAccessKeys: () => ({ data: keysData }),
}))

vi.mock('@/composables/useTools', () => ({
  useTools: () => ({ data: toolsData }),
}))

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      dayjs: () => ({ isBefore: () => false }),
      format: (value: string) => value,
      timeAgo: (value: string) => value,
      toDatetimeLocal: (value: string) => value,
      toISOString: (value: string) => value,
    },
  },
}))

const PageShellStub = defineComponent({
  template: '<div class="page-shell"><slot name="header" /><slot /></div>',
})

const PageHeaderStub = defineComponent({
  props: ['title'],
  template:
    '<header><span class="page-title">{{ title }}</span><slot name="icon" /><slot name="actions" /></header>',
})

const ButtonStub = defineComponent({
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot name="icon" /><slot /></button>',
})

const TabbarStub = defineComponent({
  props: ['activeId', 'items'],
  emits: ['change'],
  template: `
    <nav role="tablist">
      <button
        v-for="item in items"
        :key="item.id"
        type="button"
        role="tab"
        :aria-selected="item.id === activeId"
        @click="$emit('change', item.id)"
      >
        <span>{{ item.label }}</span>
        <span v-if="item.badge !== undefined" class="tab-badge">{{ item.badge }}</span>
      </button>
    </nav>
  `,
})

const OverviewStub = defineComponent({
  emits: ['navigate', 'create'],
  template:
    '<div data-testid="overview"><button type="button" data-action="go-calls" @click="$emit(\'navigate\', \'calls\')">go-calls</button><button type="button" data-action="create" @click="$emit(\'create\')">create-from-overview</button></div>',
})

const KeysPanelStub = defineComponent({
  emits: ['create'],
  template:
    '<div data-testid="keys"><button type="button" data-action="create" @click="$emit(\'create\')">create-from-keys</button></div>',
})

const CreationModalStub = defineComponent({
  emits: ['close'],
  template:
    '<div data-testid="creation-modal"><button type="button" @click="$emit(\'close\')">close-creation</button></div>',
})

function mountView() {
  return mount(McpView, {
    global: {
      stubs: {
        VPageShell: PageShellStub,
        PageShell: PageShellStub,
        VPageHeader: PageHeaderStub,
        PageHeader: PageHeaderStub,
        VButton: ButtonStub,
        Button: ButtonStub,
        VTabbar: TabbarStub,
        Tabbar: TabbarStub,
        McpOverview: OverviewStub,
        AccessKeyList: KeysPanelStub,
        McpToolCatalog: { template: '<div data-testid="tools" />' },
        McpRecentCalls: { template: '<div data-testid="calls" />' },
        AccessKeyCreationModal: CreationModalStub,
      },
    },
  })
}

describe('McpView', () => {
  beforeEach(() => {
    routeQuery.value = {}
    keysData.value = [{ name: 'key-1' }, { name: 'key-2' }]
    toolsData.value = [{ name: 'tool-1' }, { name: 'tool-2' }, { name: 'tool-3' }]
    replaceMock.mockReset().mockImplementation(async (location) => {
      if (location.query) {
        routeQuery.value = location.query
      }
    })
    pushMock.mockReset()
  })

  it('defaults to the overview tab and passes counts to tab badges', () => {
    const wrapper = mountView()

    expect(wrapper.find('[data-testid="overview"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="keys"]').exists()).toBe(false)
    expect(wrapper.get('header .page-title').text()).toBe('MCP 服务')
    const tabs = wrapper.findAll('[role="tab"]')
    expect(tabs.map((tab) => tab.text().replace(/\s+/g, ' '))).toEqual([
      '概览',
      '访问密钥2',
      '工具目录3',
      '调用记录',
    ])
    expect(tabs[0]?.attributes('aria-selected')).toBe('true')
  })

  it('falls back to overview for an unknown tab query value', () => {
    routeQuery.value = { tab: 'unknown' }
    const wrapper = mountView()

    expect(wrapper.find('[data-testid="overview"]').exists()).toBe(true)
  })

  it('renders the requested tab from the URL query', () => {
    routeQuery.value = { tab: 'keys' }
    const keys = mountView()
    expect(keys.find('[data-testid="keys"]').exists()).toBe(true)
    expect(keys.find('[data-testid="overview"]').exists()).toBe(false)

    routeQuery.value = { tab: 'tools' }
    expect(mountView().find('[data-testid="tools"]').exists()).toBe(true)

    routeQuery.value = { tab: 'calls' }
    expect(mountView().find('[data-testid="calls"]').exists()).toBe(true)
  })

  it('updates the query with replace when switching tabs and preserves other query params', async () => {
    routeQuery.value = { foo: 'bar' }
    const wrapper = mountView()
    const tabs = wrapper.findAll('[role="tab"]')

    await tabs[2]!.trigger('click')
    await nextTick()

    expect(replaceMock).toHaveBeenCalledWith({ query: { foo: 'bar', tab: 'tools' } })
    expect(pushMock).not.toHaveBeenCalled()
    expect(wrapper.find('[data-testid="tools"]').exists()).toBe(true)
  })

  it('navigates from overview cards and opens the creation modal from header and panels', async () => {
    const wrapper = mountView()

    await wrapper.get('[data-action="go-calls"]').trigger('click')
    await nextTick()
    expect(replaceMock).toHaveBeenCalledWith({ query: { tab: 'calls' } })
    expect(wrapper.find('[data-testid="calls"]').exists()).toBe(true)

    const headerButton = wrapper.findAll('button').find((button) => button.text() === '新建密钥')
    await headerButton!.trigger('click')
    expect(wrapper.find('[data-testid="creation-modal"]').exists()).toBe(true)
    await wrapper.get('[data-testid="creation-modal"] button').trigger('click')
    expect(wrapper.find('[data-testid="creation-modal"]').exists()).toBe(false)

    routeQuery.value = { tab: 'keys' }
    await nextTick()
    expect(wrapper.find('[data-testid="overview"]').exists()).toBe(false)
    await wrapper.get('[data-action="create"]').trigger('click')
    expect(wrapper.find('[data-testid="creation-modal"]').exists()).toBe(true)
  })
})
