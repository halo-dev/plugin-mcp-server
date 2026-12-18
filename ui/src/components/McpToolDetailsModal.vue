<script setup lang="ts">
import type { McpTool } from '@/api'
import JsonSchemaViewer from '@/components/JsonSchemaViewer.vue'
import { toolCategoryLabel } from '@/utils/tool'
import { VButton, VDescription, VDescriptionItem, VModal, VSpace, VTag } from '@halo-dev/components'
import { useTemplateRef } from 'vue'

defineProps<{
  tool: McpTool
}>()

const emit = defineEmits<{
  close: []
}>()

const modal = useTemplateRef<InstanceType<typeof VModal>>('modal')
</script>

<template>
  <VModal
    ref="modal"
    :title="tool.title || tool.name"
    :width="900"
    mount-to-body
    layer-closable
    :centered="false"
    @close="emit('close')"
  >
    <div class=":uno: flex flex-col gap-6">
      <section>
        <div class=":uno: flex flex-wrap items-center gap-2">
          <code class=":uno: break-all text-sm text-foreground-secondary">{{ tool.name }}</code>
          <VTag>{{ tool.source.type === 'BUILT_IN' ? '内置' : '插件' }}</VTag>
          <VTag v-if="tool.destructive" color="danger">破坏性</VTag>
          <VTag v-else-if="tool.readOnly">只读</VTag>
          <VTag v-else>写入</VTag>
        </div>
        <p
          v-if="tool.description"
          class=":uno: mt-3 whitespace-pre-wrap text-sm text-foreground-secondary leading-6"
        >
          {{ tool.description }}
        </p>
      </section>

      <VDescription :columns="2" bordered>
        <VDescriptionItem label="来源">
          {{ tool.source.displayName }}
          <span v-if="tool.source.version" class=":uno: text-foreground-muted">
            v{{ tool.source.version }}
          </span>
        </VDescriptionItem>
        <VDescriptionItem
          label="分类"
          :content="toolCategoryLabel(tool.category, tool.source.type)"
        />
      </VDescription>

      <JsonSchemaViewer
        title="Input Schema"
        :schema="tool.inputSchema"
        empty-message="该工具未声明输入 Schema"
      />
      <JsonSchemaViewer
        title="Output Schema"
        :schema="tool.outputSchema"
        empty-message="该工具未声明输出 Schema"
      />
    </div>
    <template #footer>
      <VSpace>
        <VButton @click="modal?.close()">关闭</VButton>
      </VSpace>
    </template>
  </VModal>
</template>
