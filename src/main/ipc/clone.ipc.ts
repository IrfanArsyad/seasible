import { IpcChannels } from '@shared/ipc'
import type { CloneAgent, ClonePlanRequest, CloneDbMode, CloneRequest } from '@shared/types'
import type { CloneService } from '../services/clone.service'
import { handle } from './handle'

const strings = (value: unknown): string[] | undefined =>
  Array.isArray(value) ? value.map(String).slice(0, 500) : undefined

const agentOf = (value: unknown): CloneAgent => (value === 'codex' ? 'codex' : 'claude')

export function registerCloneIpc(clone: CloneService): void {
  const ch = IpcChannels.clone
  handle(ch.scan, (hostId: string) => clone.scan(String(hostId)))
  handle(ch.checkTarget, (hostId: string) => clone.checkTarget(String(hostId)))
  handle(ch.start, (request: CloneRequest) =>
    clone.start({
      sourceId: String(request?.sourceId ?? ''),
      targetId: String(request?.targetId ?? ''),
      items: strings(request?.items) ?? [],
      stopContainers: request?.stopContainers !== false,
      excludes: strings(request?.excludes),
      volumes: strings(request?.volumes),
      projects: strings(request?.projects),
      dbModes: dbModes(request?.dbModes),
      ai: request?.ai
        ? {
            planId: String(request.ai.planId ?? ''),
            commands: strings(request.ai.commands) ?? [],
            autoFix: request.ai.autoFix === true
          }
        : undefined
    })
  )
  handle(ch.cancel, () => clone.cancel())
  handle(ch.current, () => clone.current())
  handle(ch.agents, () => clone.agents())
  handle(ch.plan, (request: ClonePlanRequest) =>
    clone.plan({
      sourceId: String(request?.sourceId ?? ''),
      targetId: String(request?.targetId ?? ''),
      agent: agentOf(request?.agent),
      instructions: String(request?.instructions ?? '').slice(0, 2000)
    })
  )
  handle(ch.cancelPlan, () => clone.cancelPlan())
  handle(ch.retryStep, (stepId: string) => clone.retryStep(String(stepId ?? '')))
  handle(ch.repairAccess, (sourceId: string, targetId: string) =>
    clone.repairAccess(String(sourceId ?? ''), String(targetId ?? ''))
  )
  handle(ch.approve, (approvalId: string, allowed: boolean) =>
    clone.approve(String(approvalId), allowed === true)
  )
}

/** Hanya nama container dengan mode yang dikenal. */
function dbModes(value: unknown): Record<string, CloneDbMode> | undefined {
  if (!value || typeof value !== 'object') return undefined
  const modes: Record<string, CloneDbMode> = {}
  for (const [name, mode] of Object.entries(value as Record<string, unknown>))
    if (mode === 'docker' || mode === 'native') modes[String(name).slice(0, 200)] = mode
  return modes
}
