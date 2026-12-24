<script setup lang="ts">
import McpConnectionGuide from '@/components/McpConnectionGuide.vue'
import { VAlert, VButton, VModal, VSpace } from '@halo-dev/components'
import { useClipboard } from '@vueuse/core'
import { useTemplateRef } from 'vue'

const { token } = defineProps<{
  token: string
}>()

const emit = defineEmits<{
  close: []
}>()

const modal = useTemplateRef<InstanceType<typeof VModal>>('modal')

const { copy, copied } = useClipboard({
  source: token,
  legacy: true,
})
</script>

<template>
  <VModal
    ref="modal"
    title="保存 MCP 密钥"
    :width="760"
    :centered="false"
    mount-to-body
    @close="emit('close')"
  >
    <div class=":uno: flex flex-col gap-4">
      <VAlert
        color="warning"
        title="请立即保存并妥善保管"
        description="完整密钥只显示这一次，关闭后无法再次查看，只能轮换生成新的密钥。不要在任何地方泄露或分享密钥，避免造成不必要的损失。"
        :closable="false"
      />
      <div>
        <div class=":uno: mb-1.5 text-[13px] font-medium text-foreground-secondary">MCP 密钥</div>
        <div
          class=":uno: w-full break-all rounded-md border border-border-strong bg-surface-subtle px-3 py-2.5 font-mono text-[12.5px] leading-[1.65] text-foreground"
        >
          {{ token }}
        </div>
      </div>
      <div>
        <div class=":uno: mb-2 text-sm font-medium text-foreground-secondary">接入方式</div>
        <McpConnectionGuide />
      </div>
    </div>
    <template #footer>
      <VSpace>
        <VButton color="primary" @click="copy()">{{ copied ? '已复制' : '复制密钥' }}</VButton>
        <VButton @click="modal?.close()">关闭</VButton>
      </VSpace>
    </template>
  </VModal>
</template>
