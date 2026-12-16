import { IpcChannels } from '@shared/ipc'
import type { CommandRequest } from '@shared/types'
import type { CommandService } from '../services/command.service'
import { handle } from './handle'

export function registerCommandIpc(commands: CommandService): void {
  handle(IpcChannels.commands.run, (request: CommandRequest) => commands.run(request))
}
