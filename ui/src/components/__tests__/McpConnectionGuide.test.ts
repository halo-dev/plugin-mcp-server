import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent } from 'vue'
import McpConnectionGuide from '../McpConnectionGuide.vue'

const { toastSuccess, toastError } = vi.hoisted(() => ({
  toastSuccess: vi.fn<(message: string) => void>(),
  toastError: vi.fn<(message: string) => void>(),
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
  }
})

const SegmentedStub = defineComponent({
  props: ['modelValue', 'options'],
  emits: ['update:modelValue'],
  template:
    '<div><button v-for="option in options" :key="option.value" type="button" :aria-pressed="option.value === modelValue" @click="$emit(\'update:modelValue\', option.value)">{{ option.label }}</button></div>',
})

const writeText = vi.fn<(value: string) => Promise<void>>()

function mountGuide() {
  return mount(McpConnectionGuide, {
    global: {
      stubs: {
        VSegmentedControl: SegmentedStub,
        SegmentedControl: SegmentedStub,
      },
    },
  })
}

function normalizedText(wrapper: ReturnType<typeof mountGuide>) {
  return wrapper.text().replace(/\s+/g, ' ')
}

describe('McpConnectionGuide', () => {
  beforeEach(() => {
    toastSuccess.mockReset()
    toastError.mockReset()
    writeText.mockReset().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
  })

  it('renders the endpoint, client segments, language bar and help text', () => {
    const wrapper = mountGuide()
    const endpoint = `${window.location.origin}/mcp`

    expect(wrapper.text()).toContain(endpoint)
    expect(wrapper.text()).toContain('Claude Code')
    expect(wrapper.text()).toContain('Codex')
    expect(wrapper.text()).toContain('Cursor')
    expect(wrapper.text()).toContain('VS Code')
    expect(wrapper.text()).toContain('bash')
    expect(wrapper.text()).toContain(
      'claude mcp add --transport http halo ' +
        endpoint +
        " --header 'Authorization: Bearer ${HALO_MCP_TOKEN}'",
    )
    expect(normalizedText(wrapper)).toContain('配置不包含密钥本身')
    expect(wrapper.text()).toContain('HALO_MCP_TOKEN')
    expect(wrapper.find('a').exists()).toBe(false)
  })

  it('switches client guides with language label and install actions', async () => {
    const wrapper = mountGuide()
    const clientButton = (label: string) =>
      wrapper.findAll('button').find((button) => button.text() === label)!

    await clientButton('Codex').trigger('click')
    expect(wrapper.text()).toContain('toml')
    expect(wrapper.text()).toContain('[mcp_servers.halo]')
    expect(wrapper.find('a').exists()).toBe(false)

    await clientButton('Cursor').trigger('click')
    expect(wrapper.text()).toContain('json')
    expect(wrapper.text()).toContain('Bearer ${env:HALO_MCP_TOKEN}')
    expect(wrapper.get('a').text()).toBe('安装')
    expect(wrapper.get('a').attributes('href')).toMatch(/^cursor:\/\//)

    await clientButton('VS Code').trigger('click')
    expect(wrapper.text()).toContain('Bearer ${input:halo-mcp-token}')
    expect(wrapper.get('a').attributes('href')).toMatch(/^vscode:mcp\/install\?/)
  })

  it('constrains the code block and scrolls code horizontally', () => {
    const wrapper = mountGuide()
    const pre = wrapper.get('pre')
    const codeBlock = pre.element.parentElement as HTMLElement

    expect(wrapper.classes()).toContain('min-w-0')
    expect(codeBlock.className).toContain('overflow-hidden')
    expect(codeBlock.className).toContain('min-w-0')
    expect(pre.classes()).toContain('overflow-x-auto')
    expect(pre.classes()).toContain('whitespace-pre')
  })

  it('copies the endpoint and current client configuration', async () => {
    const wrapper = mountGuide()
    const endpoint = `${window.location.origin}/mcp`

    await wrapper.get('button[aria-label="复制 MCP 端点"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenLastCalledWith(endpoint)
    expect(toastSuccess).toHaveBeenLastCalledWith('MCP 端点已复制')

    await wrapper.get('button[aria-label="复制接入配置"]').trigger('click')
    await flushPromises()
    expect(writeText).toHaveBeenLastCalledWith(
      'claude mcp add --transport http halo ' +
        endpoint +
        " --header 'Authorization: Bearer ${HALO_MCP_TOKEN}'",
    )
    expect(toastSuccess).toHaveBeenLastCalledWith('配置已复制')
  })
})
