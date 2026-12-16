import type { PlaybookMeta, ProvisionRequest, RecipeMeta, RunSummary } from '@shared/types'
import { timestampedPlaybookName } from '../ansible/run-name'
import { composePlaybook, recipeCatalog } from '../provisioning/composer'
import type { PlaybookService } from './playbook.service'
import type { RunService } from './run.service'

/** Pasang paket ke server dengan memilih resep dari katalog. */
export class ProvisioningService {
  constructor(
    private readonly runs: RunService,
    private readonly playbooks: PlaybookService
  ) {}

  catalog(): RecipeMeta[] {
    return recipeCatalog()
  }

  preview(request: ProvisionRequest): string {
    return composePlaybook(request.selections)
  }

  run(request: ProvisionRequest): Promise<RunSummary> {
    const name = timestampedPlaybookName('provision')
    return this.runs.startWithPlaybook(
      { name, content: composePlaybook(request.selections) },
      {
        playbook: name,
        limit: request.limit,
        checkMode: request.checkMode,
        verbosity: 0,
        extraVars: ''
      }
    )
  }

  saveAsPlaybook(request: ProvisionRequest, name: string): Promise<PlaybookMeta> {
    return this.playbooks.save({ name, content: composePlaybook(request.selections) })
  }
}
