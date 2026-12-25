import type { McpAccessKey } from '@/api'
import { flushPromises, mount } from '@vue/test-utils'
import { QueryClient, VueQueryPlugin } from '@tanstack/vue-query'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import AccessKeyList from '../AccessKeyList.vue'

const {
  updateMcpAccessKey,
  rotateMcpAccessKey,
  deleteMcpAccessKey,
  toastSuccess,
  toastError,
  warningDialog,
} = vi.hoisted(() => ({
  updateMcpAccessKey: vi.fn<(args: unknown) => Promise<{ data: Record<string, never> }>>(),
  rotateMcpAccessKey: vi.fn<(args: unknown) => Promise<{ data: { token: string } }>>(),
  deleteMcpAccessKey: vi.fn<(args: unknown) => Promise<{ data: Record<string, never> }>>(),
  toastSuccess: vi.fn<(message: string) => void>(),
  toastError: vi.fn<(message: string) => void>(),
  warningDialog: vi.fn<(options: { onConfirm?: () => unknown }) => void>(),
}))

const keysRef = ref<McpAccessKey[] | undefined>([])
const loadingRef = ref(false)
const errorRef = ref(false)
const refetchMock = vi.fn<() => void>()

vi.mock('@/composables/useAccessKeys', () => ({
  QK_ACCESS_KEYS: 'plugin-mcp-server:access-keys',
  useAccessKeys: () => ({
    data: keysRef,
    isLoading: loadingRef,
    isError: errorRef,
    refetch: refetchMock,
  }),
}))

vi.mock('@/api', () => ({
  mcpConsoleApiClient: {
    updateMcpAccessKey,
    rotateMcpAccessKey,
    deleteMcpAccessKey,
  },
}))

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      dayjs: (value?: string) => ({ isBefore: () => Boolean(value) }),
      format: (value: string) => `formatted:${value}`,
      timeAgo: (value: string) => `timeAgo:${value}`,
    },
  },
}))

vi.mock('@halo-dev/components', async () => {
  const components =
    await vi.importActual<typeof import('@halo-dev/components')>('@halo-dev/components')
  return {
    ...components,
    Toast: {
      ...components.Toast,
      success: toastSuccess,
      error: toastError,
    },
    Dialog: {
      ...components.Dialog,
      warning: warningDialog,
    },
  }
})

const keyA: McpAccessKey = {
  name: 'key-a',
  displayName: '内容助手',
  keyPrefix: 'hmcp_aaa',
  ownerName: 'admin',
  enabled: true,
  allowedIpRanges: [],
  allowedTools: ['*'],
}

const keyB: McpAccessKey = {
  name: 'key-b',
  displayName: '临时调试',
  keyPrefix: 'hmcp_bbb',
  ownerName: 'editor',
  enabled: false,
  lastUsedAt: '2026-08-22T08:00:00Z',
  allowedIpRanges: ['203.0.113.10', '203.0.113.0/24'],
  allowedTools: ['halo_get_post'],
}

const DrawerStub = defineComponent({
  props: ['accessKey'],
  emits: ['close', 'edit', 'rotate', 'delete'],
  template: `
    <div data-testid="key-drawer">
      <span>{{ accessKey.name }}</span>
      <button type="button" data-action="close" @click="$emit('close')">close</button>
      <button type="button" data-action="edit" @click="$emit('edit')">edit</button>
      <button type="button" data-action="rotate" @click="$emit('rotate')">rotate</button>
      <button type="button" data-action="delete" @click="$emit('delete')">delete</button>
    </div>
  `,
})

const EditingModalStub = defineComponent({
  props: ['accessKey'],
  emits: ['close'],
  template: '<div data-testid="editing-modal">{{ accessKey.name }}</div>',
})

const SecretModalStub = defineComponent({
  props: ['token'],
  emits: ['close'],
  template: '<div data-testid="secret-modal">{{ token }}</div>',
})

function mountList() {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: { retry: false },
      mutations: { retry: false },
    },
  })
  return mount(AccessKeyList, {
    global: {
      plugins: [[VueQueryPlugin, { queryClient }]],
      stubs: {
        AccessKeyDetailDrawer: DrawerStub,
        AccessKeyEditingModal: EditingModalStub,
        AccessKeySecretModal: SecretModalStub,
      },
      directives: {
        tooltip: () => {},
      },
    },
  })
}

function findRow(wrapper: ReturnType<typeof mountList>, displayName: string) {
  return wrapper.findAll('tbody tr').find((row) => row.text().includes(displayName))!
}

describe('AccessKeyList', () => {
  beforeEach(() => {
    keysRef.value = [keyA, keyB]
    loadingRef.value = false
    errorRef.value = false
    refetchMock.mockReset()
    updateMcpAccessKey.mockReset().mockResolvedValue({ data: {} })
    rotateMcpAccessKey.mockReset().mockResolvedValue({ data: { token: 'hmcp_new_token' } })
    deleteMcpAccessKey.mockReset().mockResolvedValue({ data: {} })
    toastSuccess.mockReset()
    toastError.mockReset()
    warningDialog.mockReset()
  })

  it('renders key rows, permission tags and counts', () => {
    const wrapper = mountList()
    const text = wrapper.text()

    expect(text).toContain('内容助手')
    expect(text).toContain('hmcp_aaa…')
    expect(text).toContain('admin 创建')
    expect(text).toContain('全部工具（自动）')
    expect(text).toContain('临时调试')
    expect(text).toContain('1 个工具')
    expect(text).toContain('2 个范围')
    expect(text).toContain('不限制')
    expect(text).toContain('timeAgo:2026-08-22T08:00:00Z')
    expect(text).toContain('2 个密钥')
  })

  it('filters keys by display name or prefix and shows empty search state', async () => {
    const wrapper = mountList()
    const search = wrapper.get('input[aria-label="搜索密钥名称"]')

    await search.setValue('临时')
    expect(wrapper.text()).toContain('临时调试')
    expect(wrapper.text()).not.toContain('内容助手')
    expect(wrapper.text()).toContain('1 个密钥')

    await search.setValue('hmcp_aaa')
    expect(wrapper.text()).toContain('内容助手')
    expect(wrapper.text()).not.toContain('临时调试')

    await search.setValue('missing')
    expect(wrapper.text()).toContain('没有匹配的密钥')
    expect(wrapper.text()).toContain('0 个密钥')
    expect(wrapper.find('table').exists()).toBe(false)
  })

  it('opens and closes the detail drawer for a selected key', async () => {
    const wrapper = mountList()

    await findRow(wrapper, '内容助手').trigger('click')
    expect(wrapper.get('[data-testid="key-drawer"]').text()).toContain('key-a')

    await wrapper.get('[data-testid="key-drawer"] button[data-action="close"]').trigger('click')
    expect(wrapper.find('[data-testid="key-drawer"]').exists()).toBe(false)
  })

  it('updates the complete access key when toggling enabled state', async () => {
    const wrapper = mountList()

    await findRow(wrapper, '内容助手').get('button[role="switch"]').trigger('click')
    await flushPromises()

    expect(updateMcpAccessKey).toHaveBeenCalledWith({
      name: 'key-a',
      updateMcpAccessKeyRequest: {
        displayName: '内容助手',
        allowedIpRanges: [],
        allowedTools: ['*'],
        expiresAt: undefined,
        enabled: false,
      },
    })
    expect(toastSuccess).toHaveBeenCalledWith('MCP 密钥已禁用')
    expect(wrapper.find('[data-testid="key-drawer"]').exists()).toBe(false)
  })

  it('opens the edit modal and rotates or deletes keys from the detail drawer', async () => {
    warningDialog.mockImplementation((options) => {
      void options.onConfirm?.()
    })
    const wrapper = mountList()

    await findRow(wrapper, '内容助手').trigger('click')
    await wrapper.get('[data-testid="key-drawer"] button[data-action="edit"]').trigger('click')
    expect(wrapper.get('[data-testid="editing-modal"]').text()).toContain('key-a')
    expect(wrapper.find('[data-testid="key-drawer"]').exists()).toBe(false)

    await findRow(wrapper, '内容助手').trigger('click')
    await wrapper.get('[data-testid="key-drawer"] button[data-action="rotate"]').trigger('click')
    await flushPromises()
    expect(rotateMcpAccessKey).toHaveBeenCalledWith({ name: 'key-a' })
    expect(wrapper.get('[data-testid="secret-modal"]').text()).toContain('hmcp_new_token')

    await findRow(wrapper, '内容助手').trigger('click')
    await wrapper.get('[data-testid="key-drawer"] button[data-action="delete"]').trigger('click')
    await flushPromises()
    expect(deleteMcpAccessKey).toHaveBeenCalledWith({ name: 'key-a' })
    expect(toastSuccess).toHaveBeenCalledWith('MCP 密钥已删除')
    expect(wrapper.find('[data-testid="key-drawer"]').exists()).toBe(false)
  })

  it('shows the create action in the empty state', async () => {
    keysRef.value = []
    const wrapper = mountList()

    expect(wrapper.text()).toContain('还没有 MCP 密钥')
    const create = wrapper.findAll('button').find((button) => button.text() === '创建密钥')
    await create!.trigger('click')
    expect(wrapper.emitted('create')).toHaveLength(1)
  })

  it('shows error state and retries', async () => {
    errorRef.value = true
    const wrapper = mountList()

    expect(wrapper.text()).toContain('加载失败')
    const retry = wrapper.findAll('button').find((button) => button.text() === '重试')
    await retry!.trigger('click')
    expect(refetchMock).toHaveBeenCalled()
  })
})
