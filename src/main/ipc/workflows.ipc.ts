import { IpcChannels } from '@shared/ipc'
import type { WorkflowInput, WorkflowRunRequest } from '@shared/types'
import type { WorkflowService } from '../services/workflow.service'
import { handle } from './handle'

export function registerWorkflowIpc(workflows: WorkflowService): void {
  const ch = IpcChannels.workflows
  handle(ch.list, () => workflows.list())
  handle(ch.get, (id: string) => workflows.get(id))
  handle(ch.save, (input: WorkflowInput) => workflows.save(input))
  handle(ch.remove, (id: string) => workflows.remove(id))
  handle(ch.preview, (input: WorkflowInput) => workflows.preview(input))
  handle(ch.check, (input: WorkflowInput) => workflows.check(input))
  handle(ch.run, (request: WorkflowRunRequest) => workflows.run(request))
}
