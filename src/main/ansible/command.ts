import type { AnsibleSettings, RunRequest } from '@shared/types'

export interface PlaybookCommand {
  inventoryPath: string
  playbookPath: string
  request: RunRequest
}

/** Susun argumen `ansible-playbook` dari permintaan run. */
export function buildPlaybookArgs({
  inventoryPath,
  playbookPath,
  request
}: PlaybookCommand): string[] {
  const args = ['ansible-playbook', '-i', inventoryPath, playbookPath]
  if (request.limit) args.push('--limit', request.limit)
  if (request.checkMode) args.push('--check', '--diff')
  if (request.verbosity > 0) args.push(`-${'v'.repeat(Math.min(request.verbosity, 4))}`)
  if (request.extraVars) args.push('-e', request.extraVars)
  return args
}

export function ansibleEnv(settings: AnsibleSettings): Record<string, string> {
  return {
    ANSIBLE_FORCE_COLOR: '1',
    ANSIBLE_RETRY_FILES_ENABLED: 'False',
    ANSIBLE_HOST_KEY_CHECKING: settings.hostKeyChecking ? 'True' : 'False',
    ANSIBLE_PIPELINING: 'True',
    PYTHONUNBUFFERED: '1'
  }
}
