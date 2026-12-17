import type { DbInspectResult, DbOperationRequest, RunSummary } from '@shared/types'
import { parseInspectLog } from '../database/parse'
import { buildContainerOperationPlaybook } from '../database/docker'
import { buildInspectPlaybook, buildOperationPlaybook } from '../database/playbook'
import { cleanRequest, limit as cleanLimit } from '../database/validation'
import type { RunService } from './run.service'

const KIND_SLUG: Record<DbOperationRequest['operation']['kind'], string> = {
  createUser: 'create-user',
  createDatabase: 'create-database',
  grant: 'grant',
  setPassword: 'set-password',
  dropUser: 'drop-user',
  dropDatabase: 'drop-database',
  configure: 'configure'
}

/** Kelola user dan database PostgreSQL atau MySQL/MariaDB di server lewat Ansible. */
export class DatabaseService {
  constructor(private readonly runs: RunService) {}

  inspect(limit: string): Promise<RunSummary> {
    const { content, files } = buildInspectPlaybook()
    const name = 'database-inspect.yml'
    return this.runs.startWithPlaybook(
      { name, content },
      { playbook: name, limit: cleanLimit(limit), checkMode: false, verbosity: 0, extraVars: '' },
      { files }
    )
  }

  async result(runId: string): Promise<DbInspectResult> {
    const run = await this.runs.waitFor(runId)
    return { run, hosts: parseInspectLog(await this.runs.log(runId)) }
  }

  apply(input: DbOperationRequest): Promise<RunSummary> {
    const request = cleanRequest(input)
    const { content, files } = request.container
      ? buildContainerOperationPlaybook(request.engine, request.container, request.operation)
      : buildOperationPlaybook(request.engine, request.operation)
    const name = `database-${request.container ? 'docker-' : ''}${KIND_SLUG[request.operation.kind]}.yml`
    return this.runs.startWithPlaybook(
      { name, content },
      { playbook: name, limit: request.limit, checkMode: false, verbosity: 0, extraVars: '' },
      { files }
    )
  }
}
