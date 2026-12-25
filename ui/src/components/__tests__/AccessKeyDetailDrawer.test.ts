import type { McpAccessKey, McpTool } from '@/api'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, ref } from 'vue'
import AccessKeyDetailDrawer from '../AccessKeyDetailDrawer.vue'

const { dateIsBefore } = vi.hoisted(() => ({
  dateIsBefore: vi.fn<() => boolean>(),
}))

const toolsFixture: McpTool[] = [
  {
    name: 'halo_list_posts',
    title: '查询文章',
    category: 'POST',
    readOnly: true,
    destructive: false,
    available: true,
    inputSchema: {},
    source: { type: 'BUILT_IN', pluginName: 'plugin-mcp-server', displayName: 'MCP Server' },
  },
  {
    name: 'halo_delete_post',
    title: '删除文章',
    category: 'POST',
    readOnly: false,
    destructive: true,
    available: true,
    inputSchema: {},
    source: { type: 'BUILT_IN', pluginName: 'plugin-mcp-server', displayName: 'MCP Server' },
  },
  {
    name: 'halo_list_pages',
    title: '查询页面',
    category: 'PAGE',
    readOnly: true,
    destructive: false,
    available: true,
    inputSchema: {},
    source: { type: 'BUILT_IN', pluginName: 'plugin-mcp-server', displayName: 'MCP Server' },
  },
]

const toolsData = ref<McpTool[] | undefined>(toolsFixture)

vi.mock('@/composables/useTools', () => ({
  useTools: () => ({ data: toolsData }),
}))

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      dayjs: () => ({ isBefore: dateIsBefore }),
      format: (value: string) => `formatted:${value}`,
      timeAgo: (value: string) => `timeAgo:${value}`,
    },
  },
}))

const DrawerStub = defineComponent({
  props: ['title', 'ariaLabel', 'size', 'defaultVisible'],
  emits: ['close'],
  template:
    '<div class="v-drawer"><slot name="header" /><div class="drawer-body"><slot /></div><div class="drawer-footer"><slot name="footer" /></div></div>',
})

const TagStub = defineComponent({
  props: ['color', 'size'],
  template: '<span class="v-tag" :data-color="color"><slot /></span>',
})

const ButtonStub = defineComponent({
  props: ['color', 'variant', 'size', 'loading', 'disabled'],
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\')"><slot name="icon" /><slot /></button>',
})

const baseKey: McpAccessKey = {
  name: 'key-1',
  displayName: '内容助手',
  keyPrefix: 'hmcp_3c91e4d2',
  ownerName: 'admin',
  enabled: true,
  creationTimestamp: '2026-12-22T04:10:00Z',
  lastUsedAt: '2026-12-24T02:10:00Z',
  expiresAt: '2027-03-24T04:10:00Z',
  allowedIpRanges: ['203.0.113.10', '203.0.113.0/24'],
  allowedTools: ['halo_list_posts', 'halo_delete_post', 'halo_list_pages'],
}

function mountDrawer(accessKey: McpAccessKey = baseKey) {
  return mount(AccessKeyDetailDrawer, {
    props: { accessKey },
    global: {
      stubs: {
        VDrawer: DrawerStub,
        Drawer: DrawerStub,
        VTag: TagStub,
        Tag: TagStub,
        VButton: ButtonStub,
        Button: ButtonStub,
      },
    },
  })
}

describe('AccessKeyDetailDrawer', () => {
  beforeEach(() => {
    dateIsBefore.mockReset().mockReturnValue(false)
    toolsData.value = toolsFixture
  })

  it('renders basic info, authorized tool summary, IP restrictions and status', () => {
    const wrapper = mountDrawer()
    const text = wrapper.text().replace(/\s+/g, ' ')

    expect(text).toContain('内容助手')
    expect(text).toContain('hmcp_3c91e4d2…')
    expect(text).toContain('启用中')
    expect(text).toContain('admin · formatted:2026-12-22T04:10:00Z')
    expect(text).toContain('timeAgo:2026-12-24T02:10:00Z（formatted:2026-12-24T02:10:00Z）')
    expect(text).toContain('formatted:2027-03-24T04:10:00Z')
    expect(text).toContain('已授权 3 / 3 个工具')
    expect(text).not.toContain('暂不可用')
    expect(text).toContain('文章管理 2')
    expect(text).toContain('页面管理 1')
    expect(text).toContain('查询文章')
    expect(text).toContain('halo_list_posts')
    expect(text).toContain('删除文章')
    expect(text).toContain('203.0.113.10')
    expect(text).toContain('203.0.113.0/24')
    expect(text).not.toContain('不限制')
  })

  it('renders automatic access and never-used or unlimited states', () => {
    const wrapper = mountDrawer({
      ...baseKey,
      allowedTools: ['*'],
      allowedIpRanges: [],
      lastUsedAt: undefined,
      expiresAt: undefined,
    })
    const text = wrapper.text().replace(/\s+/g, ' ')

    expect(text).toContain('全部工具（自动）')
    expect(text).toContain('当前及后续新增的工具都会自动授权给该密钥。')
    expect(text).not.toContain('已授权')
    expect(text).toContain('最后使用')
    expect(text).toContain('从未')
    expect(text).toContain('永不过期')
    expect(text).toContain('不限制')
  })

  it('shows disabled and expired status tags', () => {
    const disabled = mountDrawer({ ...baseKey, enabled: false })
    expect(disabled.text()).toContain('已停用')
    expect(
      disabled
        .findAll('.v-tag')
        .find((tag) => tag.text() === '已停用')
        ?.attributes('data-color'),
    ).toBe('neutral')

    dateIsBefore.mockReturnValue(true)
    const expired = mountDrawer()
    expect(expired.text()).toContain('已过期')
    expect(
      expired
        .findAll('.v-tag')
        .find((tag) => tag.text() === '已过期')
        ?.attributes('data-color'),
    ).toBe('danger')
  })

  it('shows available tool total and marks stale allowed tools', () => {
    const wrapper = mountDrawer({
      ...baseKey,
      allowedTools: ['halo_list_posts', 'halo_delete_post', 'halo_list_pages', 'missing_tool'],
    })
    const text = wrapper.text().replace(/\s+/g, ' ')

    expect(text).toContain('已授权 3 / 3 个工具')
    expect(text).toContain('· 1 个暂不可用')
    expect(text).not.toContain('4 / 3')
    expect(text).toContain('文章管理 2')
    expect(text).toContain('页面管理 1')
    expect(text).toContain('missing_tool')

    const unavailableTags = wrapper.findAll('.v-tag').filter((tag) => tag.text() === '暂不可用')
    expect(unavailableTags).toHaveLength(1)
    expect(unavailableTags[0]?.attributes('data-color')).toBe('warning')
  })

  it('omits the catalog total while the tool catalog is not loaded', () => {
    toolsData.value = undefined
    const wrapper = mountDrawer()
    const text = wrapper.text().replace(/\s+/g, ' ')

    expect(text).toContain('已授权 3 个工具')
    expect(text).not.toContain('/ 0')
    expect(text).not.toContain('暂不可用')
  })

  it('renders a header close button that emits close', async () => {
    const wrapper = mountDrawer()
    const closeButton = wrapper.get('button[aria-label="关闭"]')

    expect(closeButton.attributes('aria-label')).toBe('关闭')

    await closeButton.trigger('click')

    expect(wrapper.emitted('close')).toHaveLength(1)
  })

  it('emits drawer actions', async () => {
    const wrapper = mountDrawer()
    const findButton = (label: string) =>
      wrapper.findAll('button').find((button) => button.text() === label)!

    await findButton('编辑').trigger('click')
    await findButton('轮换密钥').trigger('click')
    await findButton('删除').trigger('click')
    await wrapper.get('button[aria-label="关闭"]').trigger('click')
    wrapper.findComponent(DrawerStub).vm.$emit('close')

    expect(wrapper.emitted('edit')).toHaveLength(1)
    expect(wrapper.emitted('rotate')).toHaveLength(1)
    expect(wrapper.emitted('delete')).toHaveLength(1)
    expect(wrapper.emitted('close')).toHaveLength(2)
  })
})
