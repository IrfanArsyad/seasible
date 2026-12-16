import { IpcChannels } from '@shared/ipc'
import type { RunRequest } from '@shared/types'
import type { RunService } from '../services/run.service'
import { handle } from './handle'

export function registerRunIpc(runs: RunService): void {
  const ch = IpcChannels.runs
  handle(ch.list, () => runs.list())
  handle(ch.start, (request: RunRequest) => runs.start(request))
  handle(ch.cancel, (id: string) => runs.cancel(id))
  handle(ch.rerun, (id: string) => runs.rerun(id))
  handle(ch.remove, (id: string) => runs.remove(id))
  handle(ch.clear, () => runs.clear())
  handle(ch.log, (id: string) => runs.log(id))
}
