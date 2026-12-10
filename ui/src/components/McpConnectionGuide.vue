<script setup lang="ts">
import { mcpClientGuides, type McpClientId } from '@/utils/mcp-config'
import {
  Toast,
  VButton,
  VSegmentedControl,
  type SegmentedControlOption,
} from '@halo-dev/components'
import { computed, shallowRef, type Component } from 'vue'
import ClaudeIcon from '~icons/simple-icons/claude'
import OpenaiIcon from '~icons/simple-icons/openai'
import CursorIcon from '~icons/simple-icons/cursor'
import VSCodeIcon from '~icons/logos/visual-studio-code'

const icons: Record<McpClientId, Component> = {
  'claude-code': ClaudeIcon,
  codex: OpenaiIcon,
  cursor: CursorIcon,
  vscode: VSCodeIcon,
}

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

async function copy(value: string) {
  try {
    await navigator.clipboard.writeText(value)
    Toast.success('配置已复制')
  } catch (error) {
    Toast.error(error instanceof Error ? error.message : '复制失败')
  }
}
</script>

<template>
  <div>
    <VSegmentedControl v-model="active" :options="guideOptions" size="sm" aria-label="MCP 客户端" />
    <div class=":uno: relative mt-3 rounded-md bg-code p-3 text-code-foreground">
      <pre class=":uno: overflow-x-auto whitespace-pre pr-24 text-xs leading-5">{{
        current.content
      }}</pre>
      <div class=":uno: absolute right-2 top-2 flex items-center gap-2">
        <VButton
          v-if="current.installUrl"
          as="a"
          :href="current.installUrl"
          size="xs"
          color="primary"
        >
          安装
        </VButton>
        <VButton size="xs" color="primary" @click="copy(current.content)">复制</VButton>
      </div>
    </div>
    <p class=":uno: mt-2 text-xs text-foreground-subtle">
      配置不包含密钥本身：Claude Code、Codex、Cursor 从环境变量 HALO_MCP_TOKEN 读取密钥，VS Code
      首次启动时会提示输入并安全保存。
    </p>
  </div>
</template>
