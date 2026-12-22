import { randomUUID } from 'node:crypto'
import type { AiActionRecord } from '@shared/types'
import { JsonStore } from '../storage/json-store'

export interface ActionLogData {
  actions: AiActionRecord[]
}

export const emptyActionLog = (): ActionLogData => ({ actions: [] })

const MAX_ACTIONS = 1000

/** Tool yang mengubah server, workflow, playbook, atau Cloudflare. Tool yang hanya membaca tidak dicatat. */
export const LOGGED_TOOLS = new Set([
  'run_command',
  'run_playbook',
  'run_workflow',
  'save_playbook',
  'save_workflow',
  'copy_files',
  'write_file',
  'upload_local_file',
  'sql_query',
  'cloudflare_dns_save',
  'cloudflare_dns_delete',
  'cloudflare_tunnel_create',
  'cloudflare_route_add',
  'cloudflare_route_remove',
  'cloudflare_install',
  'cloudflare_zone_setting'
])

/** Server atau target dari argumen tool. */
export function actionTargets(args: Record<string, unknown>): string[] {
  const keys = ['host', 'target', 'source_host', 'target_host', 'limit', 'domain', 'hostname']
  const found = keys
    .map((k) => args[k])
    .filter((v): v is string => typeof v === 'string' && v.trim() !== '')
    .flatMap((v) => v.split(/[,:\s]+/))
    .map((v) => v.trim())
    .filter(Boolean)
  return [...new Set(found)].slice(0, 10)
}

/** Riwayat aksi asisten AI: apa yang diubah, di server mana, dan backup-nya bila ada. */
export class ActionLogService {
  constructor(private readonly store: JsonStore<ActionLogData>) {}

  async list(host?: string): Promise<AiActionRecord[]> {
    const { actions } = await this.store.read()
    const filtered = host ? actions.filter((a) => a.targets.includes(host)) : actions
    return [...filtered].reverse()
  }

  async record(entry: Omit<AiActionRecord, 'id' | 'at'>): Promise<void> {
    await this.store.update((data) => {
      data.actions.push({ ...entry, id: randomUUID().slice(0, 8), at: new Date().toISOString() })
      if (data.actions.length > MAX_ACTIONS)
        data.actions.splice(0, data.actions.length - MAX_ACTIONS)
    })
  }

  async clear(): Promise<void> {
    await this.store.update((data) => {
      data.actions = []
    })
  }
}
