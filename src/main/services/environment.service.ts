import { randomUUID } from 'node:crypto'
import { ENV_NAME_MAX, ENV_VALUE_MAX, ENV_VARS_MAX, envVarNameProblem } from '@shared/env-vars'
import type { EnvironmentInput, EnvVariable, PlaybookEnvironment } from '@shared/types'
import type { JobFile } from '../ansible/executor'
import type { SecretStore } from '../security/secret-store'
import type { JsonStore } from '../storage/json-store'
import { t } from '../app/locale'

interface StoredVariable {
  id: string
  name: string
  secret: boolean
  /** Hanya untuk variabel biasa. Nilai rahasia ada di secret store. */
  value?: string
}

interface StoredEnvironment {
  id: string
  name: string
  variables: StoredVariable[]
}

export interface EnvironmentData {
  environments: StoredEnvironment[]
}

export const emptyEnvironments = (): EnvironmentData => ({ environments: [] })

/** Variabel siap pakai untuk satu run. */
export interface ResolvedEnvironment {
  id: string
  name: string
  /** File `group_vars/all` yang diunggah ke folder run (izin 600, dihapus setelah run). */
  file: JobFile
  /** Nilai rahasia, untuk disensor dari log. */
  secrets: string[]
  /** Rahasia yang belum diisi nilainya. */
  missing: string[]
}

/** Path file vars di folder run. Ansible membaca `group_vars` di samping inventory secara otomatis. */
export const ENV_VARS_FILE = 'group_vars/all/seasible_environment.yml'

const secretKey = (envId: string, varId: string): string => `env:${envId}:${varId}`

/**
 * Environment: kumpulan variabel untuk playbook (misalnya production dan staging).
 * Rahasia disimpan terenkripsi dengan safeStorage dan tidak pernah dikirim ke tampilan atau AI;
 * saat run, nilainya ditulis ke file vars sementara, bukan ke argumen perintah atau riwayat.
 */
export class EnvironmentService {
  constructor(
    private readonly store: JsonStore<EnvironmentData>,
    private readonly secrets: SecretStore
  ) {}

  async list(): Promise<PlaybookEnvironment[]> {
    const { environments } = await this.store.read()
    return Promise.all(environments.map((env) => this.view(env)))
  }

  async save(input: EnvironmentInput): Promise<PlaybookEnvironment> {
    const name = String(input.name ?? '').trim()
    if (!name) throw new Error(t('Nama environment wajib diisi.'))
    if (name.length > ENV_NAME_MAX)
      throw new Error(t('Nama environment maksimal {max} huruf.', { max: ENV_NAME_MAX }))
    const variables = Array.isArray(input.variables) ? input.variables : []
    if (variables.length > ENV_VARS_MAX)
      throw new Error(t('Maksimal {max} variabel.', { max: ENV_VARS_MAX }))

    const { environments } = await this.store.read()
    if (environments.some((e) => e.id !== input.id && e.name.toLowerCase() === name.toLowerCase()))
      throw new Error(t('Environment "{name}" sudah ada.', { name }))
    const previous = input.id ? environments.find((e) => e.id === input.id) : undefined
    if (input.id && !previous)
      throw new Error(t('Environment tidak ditemukan. Muat ulang halaman.'))
    const id = previous?.id ?? randomUUID()

    const seen = new Set<string>()
    const next: StoredVariable[] = []
    const secretWrites: { key: string; value: string }[] = []
    for (const variable of variables) {
      const varName = String(variable.name ?? '').trim()
      const problem = envVarNameProblem(varName)
      if (problem) throw new Error(problem)
      if (seen.has(varName))
        throw new Error(t('Variabel "{name}" ditulis lebih dari sekali.', { name: varName }))
      seen.add(varName)
      const value = String(variable.value ?? '')
      if (value.length > ENV_VALUE_MAX)
        throw new Error(t('Nilai "{name}" terlalu panjang.', { name: varName }))

      const old = variable.id ? previous?.variables.find((v) => v.id === variable.id) : undefined
      const varId = old?.id ?? randomUUID()
      if (variable.secret) {
        if (value) secretWrites.push({ key: secretKey(id, varId), value })
        else if (old && !old.secret && old.value) {
          // Variabel biasa dijadikan rahasia tanpa nilai baru: nilai lamanya ikut dienkripsi.
          secretWrites.push({ key: secretKey(id, varId), value: old.value })
        }
        next.push({ id: varId, name: varName, secret: true })
      } else {
        next.push({ id: varId, name: varName, secret: false, value })
      }
    }

    // Tulis rahasia dulu: bila enkripsi tidak tersedia, tidak ada yang berubah.
    for (const write of secretWrites) await this.secrets.set(write.key, write.value)
    const stale = (previous?.variables ?? []).filter(
      (v) => v.secret && !next.some((n) => n.id === v.id && n.secret)
    )
    for (const v of stale) await this.secrets.delete(secretKey(id, v.id))

    const saved: StoredEnvironment = { id, name, variables: next }
    await this.store.update((data) => {
      const index = data.environments.findIndex((e) => e.id === id)
      if (index >= 0) data.environments[index] = saved
      else data.environments.push(saved)
    })
    return this.view(saved)
  }

  async remove(id: string): Promise<void> {
    const env = (await this.store.read()).environments.find((e) => e.id === id)
    if (!env) return
    for (const v of env.variables) if (v.secret) await this.secrets.delete(secretKey(id, v.id))
    await this.store.update((data) => {
      data.environments = data.environments.filter((e) => e.id !== id)
    })
  }

  /** Cari environment dari id atau nama (nama dipakai asisten AI). */
  async find(idOrName: string): Promise<PlaybookEnvironment | null> {
    const key = idOrName.trim().toLowerCase()
    if (!key) return null
    const env = (await this.store.read()).environments.find(
      (e) => e.id === idOrName || e.name.toLowerCase() === key
    )
    return env ? this.view(env) : null
  }

  /** Siapkan file vars untuk run. */
  async resolve(id: string): Promise<ResolvedEnvironment> {
    const env = (await this.store.read()).environments.find((e) => e.id === id)
    if (!env) throw new Error(t('Environment yang dipilih tidak ada lagi. Pilih environment lain.'))
    const lines = ['# Dibuat Seasible dari environment, dihapus setelah run selesai.']
    const secrets: string[] = []
    const missing: string[] = []
    for (const v of env.variables) {
      if (v.secret) {
        const value = await this.secrets.get(secretKey(env.id, v.id))
        if (value === null) {
          missing.push(v.name)
          continue
        }
        secrets.push(value)
        // !unsafe: nilai dipakai apa adanya, tidak diproses sebagai template Jinja.
        lines.push(`${v.name}: !unsafe ${JSON.stringify(value)}`)
      } else {
        lines.push(`${v.name}: ${JSON.stringify(v.value ?? '')}`)
      }
    }
    return {
      id: env.id,
      name: env.name,
      file: { path: ENV_VARS_FILE, content: `${lines.join('\n')}\n` },
      secrets,
      missing
    }
  }

  private async view(env: StoredEnvironment): Promise<PlaybookEnvironment> {
    const variables: EnvVariable[] = []
    for (const v of env.variables) {
      variables.push(
        v.secret
          ? {
              id: v.id,
              name: v.name,
              secret: true,
              value: '',
              hasValue: await this.secrets.has(secretKey(env.id, v.id))
            }
          : { id: v.id, name: v.name, secret: false, value: v.value ?? '', hasValue: true }
      )
    }
    return { id: env.id, name: env.name, variables }
  }
}
