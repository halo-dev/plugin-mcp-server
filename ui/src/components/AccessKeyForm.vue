<script setup lang="ts">
import type { McpAccessKey, McpTool, UpdateMcpAccessKeyRequest } from '@/api'
import ToolPicker from '@/components/ToolPicker.vue'
import { ALL_TOOLS, isAllToolsAllowed, type ToolPreset } from '@/utils/tool'
import { submitForm } from '@formkit/core'
import { VAlert, VButton, VSwitch } from '@halo-dev/components'
import { utils } from '@halo-dev/ui-shared'
import { shallowRef } from 'vue'

const props = defineProps<{
  accessKey?: McpAccessKey
  tools: McpTool[]
}>()

const emit = defineEmits<{
  submit: [input: UpdateMcpAccessKeyRequest]
}>()

const formId = `mcp-access-key-form-${props.accessKey?.name ?? 'new'}`
const displayName = shallowRef(props.accessKey?.displayName ?? '')
const expiresAt = shallowRef(
  props.accessKey?.expiresAt ? utils.date.toDatetimeLocal(props.accessKey.expiresAt) : '',
)
const enabled = shallowRef(props.accessKey?.enabled ?? true)
const allowedIpRanges = shallowRef((props.accessKey?.allowedIpRanges ?? []).join('\n'))
const allowAllTools = shallowRef(isAllToolsAllowed(props.accessKey?.allowedTools ?? []))

const availableNames = new Set(props.tools.map((tool) => tool.name))
const selectedToolNames = shallowRef(
  allowAllTools.value
    ? []
    : [
        ...new Set(
          (props.accessKey?.allowedTools ?? []).filter((name) => availableNames.has(name)),
        ),
      ],
)
const unavailableAllowedTools = shallowRef(
  (props.accessKey?.allowedTools ?? []).filter(
    (name) => name !== ALL_TOOLS && !availableNames.has(name),
  ),
)

function handlePreset(preset: ToolPreset) {
  if (preset === 'none') {
    unavailableAllowedTools.value = []
  }
}

function removeUnavailableTool(name: string) {
  unavailableAllowedTools.value = unavailableAllowedTools.value.filter((item) => item !== name)
}

function onSubmit() {
  const selectedNames = new Set(selectedToolNames.value)
  emit('submit', {
    displayName: displayName.value,
    allowedIpRanges: [
      ...new Set(
        allowedIpRanges.value
          .split(/\r?\n/)
          .map((range) => range.trim())
          .filter(Boolean),
      ),
    ],
    allowedTools: allowAllTools.value
      ? [ALL_TOOLS]
      : [
          ...unavailableAllowedTools.value,
          ...props.tools.filter((tool) => selectedNames.has(tool.name)).map((tool) => tool.name),
        ],
    expiresAt: expiresAt.value ? utils.date.toISOString(expiresAt.value) : undefined,
    enabled: enabled.value,
  })
}

defineExpose({
  submit: () => submitForm(formId),
})
</script>

<template>
  <FormKit :id="formId" type="form" :actions="false" @submit="onSubmit">
    <div class=":uno: flex flex-col gap-3.5">
      <FormKit
        v-model="displayName"
        type="text"
        name="displayName"
        label="名称"
        placeholder="例如：内容自动化"
        validation="required|length:1,100"
      />
      <div class=":uno: grid gap-3.5 sm:grid-cols-2">
        <FormKit
          v-model="expiresAt"
          type="datetime-local"
          name="expiresAt"
          label="过期时间"
          help="留空表示永不过期"
        />
        <div v-if="accessKey" class=":uno: flex flex-col gap-1.5">
          <span class=":uno: text-[13px] font-medium text-foreground-secondary">启用</span>
          <div class=":uno: flex h-8 items-center gap-2">
            <VSwitch v-model="enabled" aria-label="启用" />
            <span class=":uno: text-xs text-foreground-subtle">关闭后该密钥立即失效</span>
          </div>
        </div>
      </div>
      <FormKit
        v-model="allowedIpRanges"
        type="textarea"
        name="allowedIpRanges"
        label="允许访问的 IP"
        help="每行填写一个 IPv4、IPv6 或 CIDR；留空表示不限制。使用反向代理时需确保客户端来源地址可信。"
        :placeholder="'203.0.113.10\n203.0.113.0/24\n2001:db8::/32'"
        :rows="3"
      />
    </div>

    <div class=":uno: mt-4 flex flex-col gap-2.5">
      <div class=":uno: flex items-center justify-between gap-3">
        <div class=":uno: min-w-0">
          <div class=":uno: text-[13px] font-medium text-foreground-secondary">
            自动允许所有工具
          </div>
          <div class=":uno: mt-0.5 text-[11.5px] text-foreground-subtle">
            启用后，当前及后续新增的工具都会自动生效。
          </div>
        </div>
        <VSwitch v-model="allowAllTools" aria-label="自动允许所有工具" />
      </div>

      <VAlert
        v-if="allowAllTools"
        color="warning"
        title="此密钥将自动获得当前及未来新增的全部工具权限"
        description="包括第三方插件提供的工具，以及可能修改或删除数据的高风险工具。新增工具不会再次请求确认，请仅用于完全可信的客户端，并建议同时限制访问 IP 和过期时间。"
        :closable="false"
      />

      <div v-else class=":uno: flex flex-col gap-2">
        <ToolPicker v-model="selectedToolNames" :tools="tools" @preset="handlePreset" />
        <div v-if="unavailableAllowedTools.length" class=":uno: text-xs text-warning-strong">
          <div class=":uno: mb-1">暂不可用的既有工具授权默认保留，可单独移除：</div>
          <div
            v-for="(name, index) in unavailableAllowedTools"
            :key="`${name}-${index}`"
            class=":uno: flex items-center gap-2"
          >
            <code class=":uno: font-mono">{{ name }}</code>
            <VButton
              size="xs"
              :aria-label="`移除暂不可用工具授权 ${name}`"
              @click="removeUnavailableTool(name)"
            >
              移除
            </VButton>
          </div>
        </div>
        <p class=":uno: m-0 text-[11.5px] text-foreground-subtle">
          新增工具不会自动授予现有密钥；「内容管理」预设不含破坏性工具。
        </p>
      </div>
    </div>
  </FormKit>
</template>
