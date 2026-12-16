import type { CommandRequest, RunSummary } from '@shared/types'
import { api } from '../api/client'
import { runs } from './runs.svelte'

/** Awalan nama playbook run yang berasal dari halaman Perintah. */
export const COMMAND_PREFIX = 'perintah-'

export const isCommandRun = (run: RunSummary | null | undefined): boolean =>
  Boolean(run?.playbook.startsWith(COMMAND_PREFIX))

class CommandStore {
  draft = $state<CommandRequest>({ command: '', limit: '', become: true })

  /** Riwayat perintah, terbaru di atas. Sumbernya riwayat run biasa. */
  history = $derived(runs.items.filter((r) => isCommandRun(r)))

  /** Jalankan isian form; run barunya langsung dipilih supaya output-nya tampil. */
  async run(): Promise<RunSummary> {
    const run = await api.commands.run($state.snapshot(this.draft) as CommandRequest)
    runs.track(run)
    runs.selectedId = run.id
    return run
  }
}

export const commands = new CommandStore()
