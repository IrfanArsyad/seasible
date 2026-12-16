import { IpcChannels } from '@shared/ipc'
import type { DbOperationRequest } from '@shared/types'
import type { DatabaseService } from '../services/database.service'
import { handle } from './handle'

export function registerDatabaseIpc(database: DatabaseService): void {
  const ch = IpcChannels.database
  handle(ch.inspect, (limit: string) => database.inspect(limit))
  handle(ch.result, (runId: string) => database.result(runId))
  handle(ch.apply, (request: DbOperationRequest) => database.apply(request))
}
