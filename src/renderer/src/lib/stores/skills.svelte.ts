import type { AiSkill, AiSkillInput, AiSkillSummary } from '@shared/types'
import { api } from '../api/client'

/** Pustaka skill asisten AI (runbook sysadmin/DevOps): bawaan aplikasi dan buatan sendiri. */
class SkillsStore {
  list = $state<AiSkillSummary[]>([])
  loaded = $state(false)

  async load(): Promise<void> {
    this.list = await api.ai.skillsList()
    this.loaded = true
  }

  get(name: string): Promise<AiSkill | null> {
    return api.ai.skillsGet(name)
  }

  async save(input: AiSkillInput): Promise<AiSkillSummary> {
    const saved = await api.ai.skillsSave(input)
    await this.load()
    return saved
  }

  async remove(name: string): Promise<void> {
    await api.ai.skillsRemove(name)
    await this.load()
  }
}

export const skills = new SkillsStore()
