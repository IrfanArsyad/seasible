import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { AiSkill, AiSkillInput, AiSkillSummary } from '@shared/types'
import {
  parseSkill,
  projectTraces,
  renderSkill,
  SKILL_NAME,
  skillProblem,
  skillScore
} from '../ai/skills/format'
import { t } from '../app/locale'

function summary(skill: AiSkill): AiSkillSummary {
  const { content: _content, ...rest } = skill
  void _content
  return rest
}

/**
 * Pustaka skill asisten: skill bawaan aplikasi ditambah skill custom di folder data pengguna.
 * Skill custom bernama sama menimpa skill bawaan, supaya pengguna bisa menyesuaikannya.
 */
export class SkillService {
  constructor(
    private readonly dir: string,
    private readonly builtins: readonly AiSkill[],
    /** Nama dan alamat server pengguna, supaya tidak ikut tertulis di skill. */
    private readonly knownNames: () => Promise<string[]> = async () => []
  ) {}

  async list(): Promise<AiSkillSummary[]> {
    return (await this.all()).map(summary)
  }

  async get(name: string): Promise<AiSkill | null> {
    const key = name.trim().toLowerCase().replace(/\.md$/, '')
    return (await this.all()).find((s) => s.name === key) ?? null
  }

  /** Skill yang paling cocok dengan kata kunci, terbaik lebih dulu. */
  async search(query: string, limit = 5): Promise<AiSkillSummary[]> {
    return (await this.all())
      .map((skill) => ({ skill, score: skillScore(skill, query) }))
      .filter((r) => r.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .map((r) => summary(r.skill))
  }

  /**
   * Nama server, alamat, atau domain pengguna yang tertulis di skill. Kata yang juga dipakai
   * skill bawaan (misalnya "nginx" atau "web") dianggap kosakata umum, bukan jejak proyek.
   */
  private projectTraces(input: AiSkillInput, names: readonly string[]): string[] {
    const corpus = this.builtins
      .map((s) => `${s.name} ${s.title} ${s.tags.join(' ')} ${s.content}`)
      .join('\n')
      .toLowerCase()
    const specific = names.filter((n) => n && !corpus.includes(n.trim().toLowerCase()))
    return projectTraces(input, specific)
  }

  async save(input: AiSkillInput): Promise<AiSkillSummary> {
    const clean: AiSkillInput = {
      name: String(input.name ?? '')
        .trim()
        .toLowerCase(),
      title: String(input.title ?? '').trim(),
      description: String(input.description ?? '').trim(),
      tags: Array.isArray(input.tags) ? input.tags.map(String).slice(0, 20) : [],
      content: String(input.content ?? '')
    }
    const problem = skillProblem(clean)
    if (problem) throw new Error(problem)
    const traces = this.projectTraces(clean, await this.knownNames().catch(() => []))
    if (traces.length)
      throw new Error(
        t(
          'Skill harus berlaku untuk server mana pun, tapi berisi data lingkungan pengguna: {traces}. Tulis ulang dengan contoh umum (example.com, /opt/app, <host>); fakta khusus server simpan di Memori.',
          { traces: traces.join(', ') }
        )
      )
    await mkdir(this.dir, { recursive: true })
    const file = this.file(clean.name)
    await writeFile(`${file}.tmp`, renderSkill(clean), 'utf8')
    await rename(`${file}.tmp`, file)
    const saved = await this.get(clean.name)
    if (!saved) throw new Error(t('Skill gagal disimpan.'))
    return summary(saved)
  }

  /** Hapus skill custom. Skill bawaan tidak bisa dihapus (yang tertimpa kembali ke bawaan). */
  async remove(name: string): Promise<void> {
    if (!SKILL_NAME.test(name)) throw new Error(t('Nama skill tidak valid.'))
    if (!(await this.custom()).some((s) => s.name === name))
      throw new Error(t('Skill bawaan tidak bisa dihapus.'))
    await rm(this.file(name), { force: true })
  }

  private file(name: string): string {
    return join(this.dir, `${name}.md`)
  }

  private async custom(): Promise<AiSkill[]> {
    let names: string[]
    try {
      names = await readdir(this.dir)
    } catch {
      return []
    }
    const skills: AiSkill[] = []
    for (const file of names) {
      const base = file.replace(/\.md$/i, '')
      if (!file.toLowerCase().endsWith('.md') || !SKILL_NAME.test(base)) continue
      try {
        const parsed = parseSkill(await readFile(join(this.dir, file), 'utf8'), base)
        // Nama file yang menentukan, supaya tidak ada dua skill dengan nama sama.
        skills.push({ ...parsed, name: base, source: 'custom' })
      } catch {
        // File rusak dilewati.
      }
    }
    return skills
  }

  private async all(): Promise<AiSkill[]> {
    const custom = await this.custom()
    const names = new Set(custom.map((s) => s.name))
    const builtinNames = new Set(this.builtins.map((s) => s.name))
    return [
      ...this.builtins.filter((s) => !names.has(s.name)),
      ...custom.map((s) => (builtinNames.has(s.name) ? { ...s, overrides: true } : s))
    ].sort((a, b) => a.name.localeCompare(b.name))
  }
}
