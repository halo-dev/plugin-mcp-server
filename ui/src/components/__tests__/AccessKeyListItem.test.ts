import type { McpAccessKey } from '@/api'
import { mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'

import AccessKeyListItem from '../AccessKeyListItem.vue'

const { dateIsBefore } = vi.hoisted(() => ({
  dateIsBefore: vi.fn<() => boolean>(),
}))

vi.mock('@halo-dev/ui-shared', () => ({
  utils: {
    date: {
      dayjs: () => ({ isBefore: dateIsBefore }),
      format: (value: string) => value,
      timeAgo: (value: string) => `timeAgo:${value}`,
    },
  },
}))

const DropdownStub = defineComponent({
  template: '<div><slot /><slot name="popper" /></div>',
})

const DropdownItemStub = defineComponent({
  emits: ['click'],
  template: '<button type="button" @click="$emit(\'click\', $event)"><slot /></button>',
})

const DropdownDividerStub = defineComponent({
  template: '<hr />',
})

const accessKey: McpAccessKey = {
  name: 'key-1',
  displayName: '内容自动化',
  keyPrefix: 'hmcp_test',
  ownerName: 'admin',
  enabled: true,
  expiresAt: '2026-12-01T00:00:00Z',
  lastUsedAt: '2026-08-22T08:00:00Z',
  allowedIpRanges: ['203.0.113.0/24'],
  allowedTools: ['halo_get_post'],
}

function mountListItem(mcpAccessKey = accessKey, changingEnabled = false) {
  return mount(AccessKeyListItem, {
    props: { mcpAccessKey, changingEnabled },
    global: {
      stubs: {
        VDropdown: DropdownStub,
        Dropdown: DropdownStub,
        VDropdownItem: DropdownItemStub,
        DropdownItem: DropdownItemStub,
        VDropdownDivider: DropdownDividerStub,
        DropdownDivider: DropdownDividerStub,
      },
      directives: {
        tooltip: () => {},
      },
    },
  })
}

describe('AccessKeyListItem', () => {
  beforeEach(() => {
    dateIsBefore.mockReset().mockReturnValue(false)
  })

  it('renders key identity, permissions, IP restriction and last used time', () => {
    const wrapper = mountListItem()
    const text = wrapper.text()

    expect(text).toContain('内容自动化')
    expect(text).toContain('hmcp_test…')
    expect(text).toContain('admin 创建')
    expect(text).toContain('1 个工具')
    expect(text).toContain('1 个范围')
    expect(text).toContain('timeAgo:2026-08-22T08:00:00Z')
    expect(text).not.toContain('已过期')
  })

  it('shows unrestricted IP and never-used states', () => {
    const wrapper = mountListItem({
      ...accessKey,
      allowedIpRanges: [],
      lastUsedAt: undefined,
    })

    expect(wrapper.text()).toContain('不限制')
    expect(wrapper.text()).toContain('从未')
  })

  it('shows automatic access instead of a tool count for the wildcard', () => {
    const wrapper = mountListItem({ ...accessKey, allowedTools: ['*'] })

    expect(wrapper.text()).toContain('全部工具（自动）')
    expect(wrapper.text()).not.toContain('1 个工具')
  })

  it('shows an expired tag when the key has expired', () => {
    dateIsBefore.mockReturnValue(true)

    const wrapper = mountListItem()

    expect(wrapper.text()).toContain('已过期')
  })

  it('selects the row on click and Enter', async () => {
    const wrapper = mountListItem()

    await wrapper.get('tr').trigger('click')
    await wrapper.get('tr').trigger('keydown', { key: 'Enter' })

    expect(wrapper.emitted('select')).toHaveLength(2)
  })

  it('toggles enabled state without selecting the row', async () => {
    const wrapper = mountListItem()

    await wrapper.get('button[role="switch"]').trigger('click')

    expect(wrapper.emitted('toggle-enabled')?.[0]).toEqual([false])
    expect(wrapper.emitted('select')).toBeUndefined()
  })

  it('emits edit, rotate and delete from the action menu', async () => {
    const wrapper = mountListItem()
    const buttons = wrapper.findAll('button')
    const findButton = (label: string) => buttons.find((button) => button.text() === label)!

    await findButton('编辑').trigger('click')
    await findButton('轮换密钥').trigger('click')
    await findButton('删除').trigger('click')

    expect(wrapper.emitted('edit')).toHaveLength(1)
    expect(wrapper.emitted('rotate')).toHaveLength(1)
    expect(wrapper.emitted('delete')).toHaveLength(1)
  })

  it('disables the switch and hides actions while the key is being deleted', () => {
    const wrapper = mountListItem({
      ...accessKey,
      deletionTimestamp: '2026-08-22T08:00:00Z',
    })

    expect(wrapper.get('button[role="switch"]').attributes('disabled')).toBeDefined()
    expect(wrapper.findAll('button').some((button) => button.text() === '编辑')).toBe(false)
  })
})
