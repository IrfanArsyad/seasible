import type { CommandRequest, RunSummary } from '@shared/types'
import { timestampedPlaybookName } from '../ansible/run-name'
import { buildCommandPlaybook, MAX_COMMAND_LENGTH } from '../command/playbook'
import type { RunService } from './run.service'
import { t } from '../app/locale'

/** Baris pertama perintah untuk riwayat, dipotong bila terlalu panjang. */
function commandLabel(command: string): string {
  const lines = command.split('\n').filter((line) => line.trim())
  const first = lines[0]?.trim() ?? command
  const short = first.length > 60 ? `${first.slice(0, 57)}...` : first
  return lines.length > 1 ? `${short} ${t('(+{n} baris)', { n: lines.length - 1 })}` : short
}

/** Menjalankan perintah bash bebas di server lewat Ansible, tercatat sebagai run biasa. */
export class CommandService {
  constructor(private readonly runs: RunService) {}

  run(input: CommandRequest): Promise<RunSummary> {
    const command = String(input.command ?? '')
      .replace(/\r\n/g, '\n')
      .trim()
    if (!command) throw new Error(t('Tulis perintah yang ingin dijalankan.'))
    if (command.length > MAX_COMMAND_LENGTH) {
      throw new Error(
        t('Perintah terlalu panjang (maksimal {max} karakter).', { max: MAX_COMMAND_LENGTH })
      )
    }

    const name = timestampedPlaybookName('perintah')
    return this.runs.startWithPlaybook(
      { name, content: buildCommandPlaybook(command, Boolean(input.become)) },
      {
        playbook: name,
        limit: input.limit?.trim() ?? '',
        checkMode: false,
        verbosity: 0,
        extraVars: ''
      },
      { label: commandLabel(command) }
    )
  }
}
