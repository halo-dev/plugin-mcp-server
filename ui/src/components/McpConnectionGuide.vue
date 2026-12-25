<script setup lang="ts">
import { mcpClientGuides, mcpEndpoint, type McpClientId } from '@/utils/mcp-config'
import { Toast, VSegmentedControl, type SegmentedControlOption } from '@halo-dev/components'
import { computed, shallowRef, type Component } from 'vue'
import ClaudeIcon from '~icons/simple-icons/claude'
import OpenaiIcon from '~icons/simple-icons/openai'
import CursorIcon from '~icons/simple-icons/cursor'
import VSCodeIcon from '~icons/logos/visual-studio-code'
import CopyIcon from '~icons/mingcute/copy-line'

const icons: Record<McpClientId, Component> = {
  'claude-code': ClaudeIcon,
  codex: OpenaiIcon,
  cursor: CursorIcon,
  vscode: VSCodeIcon,
}

const endpoint = mcpEndpoint()
const guides = mcpClientGuides()
const active = shallowRef<McpClientId>('claude-code')
const current = computed(() => guides.find((guide) => guide.id === active.value)!)
const guideOptions = computed<SegmentedControlOption<McpClientId>[]>(() =>
  guides.map((guide) => ({
    value: guide.id,
    label: guide.label,
    icon: icons[guide.id],
  })),
)

async function copy(value: string, successMessage: string) {
  try {
    await navigator.clipboard.writeText(value)
    Toast.success(successMessage)
  } catch (error) {
    Toast.error(error instanceof Error ? error.message : '复制失败')
  }
}
</script>

<template>
  <div class=":uno: flex min-w-0 flex-col gap-3">
    <div
      class=":uno: flex flex-wrap items-center gap-2 rounded-md border border-border bg-surface-subtle px-2.5 py-1.5"
    >
      <span class=":uno: whitespace-nowrap text-[11.5px] text-foreground-muted">MCP 端点</span>
      <code
        class=":uno: min-w-0 flex-1 truncate font-mono text-xs text-foreground-secondary"
        :title="endpoint"
        >{{ endpoint }}</code
      >
      <button
        type="button"
        class=":uno: inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-[5px] text-foreground-muted transition-colors hover:bg-surface-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        aria-label="复制 MCP 端点"
        @click="copy(endpoint, 'MCP 端点已复制')"
      >
        <CopyIcon class=":uno: h-3.5 w-3.5" />
      </button>
    </div>

    <div class=":uno: min-w-0 max-w-full overflow-x-auto">
      <VSegmentedControl
        v-model="active"
        :options="guideOptions"
        size="md"
        aria-label="MCP 客户端"
      />
    </div>

    <div class=":uno: min-w-0 overflow-hidden rounded-md bg-code text-code-foreground">
      <div
        class=":uno: flex items-center justify-between gap-2 border-b border-code-foreground/10 px-3 py-1.5"
      >
        <span
          class=":uno: font-mono text-[10.5px] uppercase tracking-[0.06em] text-code-foreground/45"
          >{{ current.language }}</span
        >
        <div class=":uno: flex items-center gap-1.5">
          <a
            v-if="current.installUrl"
            :href="current.installUrl"
            target="_blank"
            rel="noopener noreferrer"
            class=":uno: inline-flex h-6 items-center gap-1 rounded-[5px] bg-code-foreground/15 px-2 text-xs text-code-foreground transition-colors hover:bg-code-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            安装
          </a>
          <button
            type="button"
            class=":uno: inline-flex h-6 items-center gap-1 rounded-[5px] bg-code-foreground/15 px-2 text-xs text-code-foreground transition-colors hover:bg-code-foreground/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            aria-label="复制接入配置"
            @click="copy(current.content, '配置已复制')"
          >
            <CopyIcon class=":uno: h-3.5 w-3.5" />
            复制
          </button>
        </div>
      </div>
      <pre class=":uno: m-0 overflow-x-auto whitespace-pre p-3 text-xs leading-[1.65]">{{
        current.content
      }}</pre>
    </div>

    <p class=":uno: m-0 text-xs text-foreground-subtle leading-[1.6]">
      配置不包含密钥本身：Claude Code、Codex、Cursor 从环境变量
      <code
        class=":uno: rounded bg-surface-muted px-1 py-px font-mono text-[11.5px] text-foreground-muted"
        >HALO_MCP_TOKEN</code
      >
      读取密钥，VS Code 首次启动时会提示输入并安全保存。
    </p>
  </div>
</template>
