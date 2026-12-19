import { parse as parseYaml } from 'yaml'
import { toMessage } from '@shared/errors'

/** Kesalahan struktur playbook yang jelas sebelum disimpan, atau null bila tampak benar. */
export function playbookProblem(content: string): string | null {
  if (!content.trim()) return 'isinya kosong.'
  let data: unknown
  try {
    data = parseYaml(content)
  } catch (error) {
    return `YAML tidak valid (${toMessage(error).split('\n')[0]}).`
  }
  if (!Array.isArray(data) || data.length === 0)
    return 'playbook harus berupa daftar play (diawali "- name: ..." dengan hosts dan tasks).'
  for (const [index, play] of data.entries()) {
    if (!play || typeof play !== 'object' || Array.isArray(play))
      return `item ke-${index + 1} bukan play.`
    const keys = play as Record<string, unknown>
    if ('import_playbook' in keys || 'ansible.builtin.import_playbook' in keys) continue
    if (!('hosts' in keys)) return `play ke-${index + 1} tidak punya "hosts".`
    for (const section of ['tasks', 'pre_tasks', 'post_tasks', 'handlers'] as const) {
      if (section in keys && !Array.isArray(keys[section]))
        return `"${section}" di play ke-${index + 1} harus berupa daftar task.`
    }
  }
  return null
}
