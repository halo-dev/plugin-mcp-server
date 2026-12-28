import { axiosInstance } from '@halo-dev/api-client'
import { ConsoleApiMcpHaloRunV1alpha1McpAccessKeyApi } from './generated'

export const mcpConsoleApiClient = new ConsoleApiMcpHaloRunV1alpha1McpAccessKeyApi(
  undefined,
  '',
  axiosInstance,
)

export {
  ListMcpCallsOutcomeEnum,
  McpCallDetailOutcomeEnum,
  McpCallDetailSourceTypeEnum,
  McpCallOutcomeEnum,
  McpCallSourceTypeEnum,
} from './generated'

export type {
  CreateMcpAccessKeyRequest,
  CreatedMcpAccessKey,
  McpAccessKey,
  McpCall,
  McpCallDetail,
  McpCallPage,
  McpTool,
  McpToolSource,
  UpdateMcpAccessKeyRequest,
} from './generated'
