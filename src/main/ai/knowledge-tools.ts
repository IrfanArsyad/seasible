import type { MemoryService } from '../services/memory.service'
import type { SkillService } from '../services/skill.service'
import { t } from '../app/locale'
import { redactSecrets } from './diagnostics'

/** Tool pengetahuan asisten: memori lintas percakapan dan pustaka skill. Tidak menyentuh server. */
export const KNOWLEDGE_TOOLS = new Set([
  'read_skill',
  'find_skills',
  'remember',
  'recall',
  'forget',
  'save_skill'
])

export interface KnowledgeToolContext {
  memory: MemoryService
  skills: SkillService
  /** Apakah nama host ada di inventory. */
  hostExists: (name: string) => Promise<boolean>
  /** Tampilkan langkah tool di chat. */
  report: (summary: string, ok?: boolean) => void
}

export async function runKnowledgeTool(
  name: string,
  args: Record<string, unknown>,
  ctx: KnowledgeToolContext
): Promise<string> {
  switch (name) {
    case 'read_skill': {
      const skill = await ctx.skills.get(String(args.name ?? ''))
      if (!skill) {
        const names = (await ctx.skills.list()).map((s) => s.name).join(', ')
        return `Skill "${String(args.name ?? '')}" tidak ada. Yang tersedia: ${names}`
      }
      ctx.report(t('Membaca skill {name}', { name: skill.title }))
      return `# Skill: ${skill.title}\n\n${skill.content}`
    }
    case 'find_skills': {
      const query = String(args.query ?? '')
      ctx.report(t('Mencari skill: {query}', { query }))
      const found = await ctx.skills.search(query)
      return found.length
        ? JSON.stringify(found.map((s) => ({ name: s.name, description: s.description })))
        : 'Tidak ada skill yang cocok. Kerjakan dengan pengetahuanmu sendiri dan bukti dari server.'
    }
    case 'remember': {
      const host = String(args.host ?? '').trim() || null
      if (host && !(await ctx.hostExists(host)))
        return `Host "${host}" tidak ada di inventory. Simpan tanpa host atau pakai nama yang benar.`
      const note = await ctx.memory.save({ host, text: String(args.note ?? '') }, 'ai')
      const text = note.text.slice(0, 80)
      ctx.report(
        host ? t('Mengingat ({host}): {text}', { host, text }) : t('Mengingat: {text}', { text })
      )
      return `Tersimpan di memori dengan id ${note.id}.`
    }
    case 'recall': {
      const host = String(args.host ?? '').trim()
      ctx.report(t('Membaca memori {host}', { host }))
      return (await ctx.memory.hostBlock(host)) || `Belum ada catatan untuk ${host}.`
    }
    case 'forget': {
      const id = String(args.id ?? '').trim()
      const removed = await ctx.memory.remove(id)
      ctx.report(t('Menghapus catatan memori {id}', { id }), removed)
      return removed ? 'Catatan dihapus.' : `Catatan ${id} tidak ditemukan.`
    }
    case 'save_skill': {
      const saved = await ctx.skills.save({
        name: String(args.name ?? ''),
        title: String(args.title ?? ''),
        description: String(args.description ?? ''),
        tags: Array.isArray(args.tags) ? args.tags.map(String) : [],
        content: redactSecrets(String(args.content ?? ''))
      })
      ctx.report(t('Menyimpan skill {name}', { name: saved.title }))
      return `Skill "${saved.name}" tersimpan${saved.overrides ? ' (menimpa skill bawaan)' : ''}. Bisa diubah atau dihapus pengguna di halaman Asisten, menu Skill.`
    }
    default:
      return `Tool "${name}" tidak dikenal.`
  }
}
