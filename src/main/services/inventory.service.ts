import { randomUUID } from 'node:crypto'
import { basename } from 'node:path'
import type {
  Group,
  GroupInput,
  Host,
  HostAuthMethod,
  HostImportResult,
  HostInput,
  Vars
} from '@shared/types'
import { ANSIBLE_IDENTIFIER, HOST_ALIAS, RESERVED_GROUPS } from '@shared/validation'
import { renderInventoryIni, type InventorySnapshot } from '../ansible/inventory-ini'
import type { SecretStore } from '../security/secret-store'
import { pickDefaultKeys } from '@shared/ssh-keys'
import { usableAgent } from '../ssh/connect'
import { keyIsEncrypted, listPrivateKeys, verifyPassphrase } from '../ssh/key-files'
import type { JsonStore } from '../storage/json-store'
import { t } from '../app/locale'

export type InventoryData = InventorySnapshot

export const emptyInventory = (): InventoryData => ({ hosts: [], groups: [] })

/** Path Windows tidak peka huruf besar dan boleh memakai garis miring apa pun. */
const samePath = (a: string, b: string): boolean =>
  a.replace(/\//g, '\\').toLowerCase() === b.replace(/\//g, '\\').toLowerCase()

const byName = <T extends { name: string }>(a: T, b: T): number => a.name.localeCompare(b.name)

/** Field host yang diisi pengguna, tanpa id, waktu, dan status rahasia. */
type HostFields = Omit<
  HostInput,
  'id' | 'passphrase' | 'sudoPassword' | 'password' | 'sudoFromLogin'
>

const passphraseKey = (hostId: string): string => `host.${hostId}.passphrase`
const sudoKey = (hostId: string): string => `host.${hostId}.sudo`
const passwordKey = (hostId: string): string => `host.${hostId}.password`

/** Cara login host; data lama tanpa field ini memakai key. */
export const authMethodOf = (host: Pick<Host, 'authMethod'>): HostAuthMethod =>
  host.authMethod === 'password' || host.authMethod === 'both' ? host.authMethod : 'key'

/** Host dari versi lama belum punya field baru. */
function withHostDefaults(host: Host): Host {
  return {
    ...host,
    privateKeyPath: host.privateKeyPath ?? '',
    hasPassphrase: Boolean(host.hasPassphrase),
    hasSudoPassword: Boolean(host.hasSudoPassword),
    hasPassword: Boolean(host.hasPassword),
    authMethod: authMethodOf(host)
  }
}

function cleanVars(vars: Vars): Vars {
  const result: Vars = {}
  for (const [rawKey, value] of Object.entries(vars ?? {})) {
    const key = rawKey.trim()
    if (!key) continue
    if (!ANSIBLE_IDENTIFIER.test(key)) {
      throw new Error(
        t('Nama variabel "{key}" tidak valid. Gunakan huruf, angka, dan garis bawah.', { key })
      )
    }
    result[key] = String(value ?? '')
  }
  return result
}

function normalizeHost(input: HostInput): HostFields {
  const name = input.name?.trim() ?? ''
  const address = input.address?.trim() ?? ''
  const port = Number(input.port) || 22

  if (!HOST_ALIAS.test(name)) {
    throw new Error(
      t(
        'Nama host wajib diisi dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.'
      )
    )
  }
  if (!address) throw new Error(t('Alamat host wajib diisi.'))
  if (/\s/.test(address)) throw new Error(t('Alamat host tidak boleh mengandung spasi.'))
  if (port < 1 || port > 65535) throw new Error(t('Port harus di antara 1 dan 65535.'))

  return {
    name,
    address,
    port,
    user: input.user?.trim() ?? '',
    groupIds: [...new Set(input.groupIds ?? [])],
    vars: cleanVars(input.vars),
    notes: input.notes?.trim() ?? '',
    authMethod: authMethodOf(input),
    // Login password saja tidak memakai key sama sekali.
    privateKeyPath: input.authMethod === 'password' ? '' : (input.privateKeyPath?.trim() ?? ''),
    becomeMethod: input.becomeMethod === 'su' ? 'su' : 'sudo',
    disabled: Boolean(input.disabled)
  }
}

function normalizeGroup(input: GroupInput): Omit<GroupInput, 'id'> {
  const name = input.name?.trim() ?? ''
  if (!ANSIBLE_IDENTIFIER.test(name)) {
    throw new Error(
      t('Nama group wajib diisi dan hanya boleh berisi huruf, angka, dan garis bawah.')
    )
  }
  if (RESERVED_GROUPS.includes(name))
    throw new Error(t('Nama group "{name}" sudah dipakai Ansible.', { name }))

  return { name, description: input.description?.trim() ?? '', vars: cleanVars(input.vars) }
}

/** Kelola host dan group, serta ekspor ke format inventory Ansible. */
export class InventoryService {
  constructor(
    private readonly store: JsonStore<InventoryData>,
    private readonly secrets: SecretStore
  ) {}

  async listHosts(): Promise<Host[]> {
    const hosts = (await this.store.read()).hosts.map(withHostDefaults).sort(byName)
    // Host tanpa private key memakai ssh-agent atau key default di .ssh. Bila satu-satunya
    // key default dikunci passphrase dan tidak ada ssh-agent, host itu juga menunggu passphrase.
    const { plain, locked } = hosts.some((h) => !h.privateKeyPath)
      ? pickDefaultKeys(await listPrivateKeys())
      : {}
    const defaultKeyPath = !plain && locked ? locked.path : undefined
    const agent = Boolean(defaultKeyPath && (await usableAgent()))
    return Promise.all(
      hosts.map(async (host) => {
        // Login password saja tidak menyentuh key. Bila password tersimpan sebagai cadangan,
        // key yang terkunci tidak menghalangi login.
        if (host.authMethod === 'password') return { ...host, keyLocked: false }
        const fallback = host.authMethod === 'both' && Boolean(host.hasPassword)
        return host.privateKeyPath
          ? {
              ...host,
              keyLocked:
                !fallback && !host.hasPassphrase && (await keyIsEncrypted(host.privateKeyPath))
            }
          : { ...host, keyLocked: !fallback && Boolean(defaultKeyPath) && !agent, defaultKeyPath }
      })
    )
  }

  /** Passphrase key milik host. Hanya dipakai main process saat menyiapkan run. */
  async passphraseFor(hostId: string): Promise<string | null> {
    return this.secrets.get(passphraseKey(hostId))
  }

  /** Password login SSH host. Hanya dipakai main process saat menghubungi host. */
  async passwordFor(hostId: string): Promise<string | null> {
    return this.secrets.get(passwordKey(hostId))
  }

  /** Password sudo host. Hanya dipakai main process saat menyiapkan run. */
  async sudoPasswordFor(hostId: string): Promise<string | null> {
    return this.secrets.get(sudoKey(hostId))
  }

  async listGroups(): Promise<Group[]> {
    return [...(await this.store.read()).groups].sort(byName)
  }

  /** Data inventory untuk run. Host nonaktif tidak ikut, jadi tidak pernah dihubungi Ansible. */
  async snapshot(): Promise<InventoryData> {
    const data = await this.store.read()
    return { ...data, hosts: data.hosts.filter((h) => !h.disabled).map(withHostDefaults) }
  }

  /** Nama host yang sedang nonaktif. */
  async disabledHostNames(): Promise<string[]> {
    return (await this.store.read()).hosts.filter((h) => h.disabled).map((h) => h.name)
  }

  async setHostDisabled(id: string, disabled: boolean): Promise<Host> {
    let saved: Host | undefined
    await this.store.update((data) => {
      const host = data.hosts.find((h) => h.id === id)
      if (!host) throw new Error(t('Host tidak ditemukan.'))
      host.disabled = Boolean(disabled)
      host.updatedAt = new Date().toISOString()
      saved = withHostDefaults(host)
    })
    return saved!
  }

  /** Pratinjau inventory. Key dari komputer ini ditampilkan sebagai path di folder run. */
  async exportIni(): Promise<string> {
    return renderInventoryIni(await this.store.read(), (host) =>
      host.privateKeyPath ? `<folder-run>/keys/${basename(host.privateKeyPath)}` : undefined
    )
  }

  /**
   * Tambah banyak host sekaligus. Host yang namanya sudah dipakai atau datanya tidak valid dilewati.
   * Passphrase dicek sekali per key; bila ada yang salah, tidak ada host yang diimport.
   */
  async importHosts(inputs: HostInput[]): Promise<HostImportResult> {
    const result: HostImportResult = { imported: 0, skipped: [] }
    const secrets: { id: string; passphrase: string }[] = []

    const checked = new Set<string>()
    for (const input of inputs) {
      const path = input.privateKeyPath?.trim()
      if (!input.passphrase || !path) continue
      const key = JSON.stringify([path, input.passphrase])
      if (checked.has(key)) continue
      await verifyPassphrase(path, input.passphrase)
      checked.add(key)
    }

    await this.store.update((data) => {
      const now = new Date().toISOString()
      for (const input of inputs) {
        let clean: HostFields
        try {
          clean = normalizeHost(input)
        } catch (error) {
          result.skipped.push({ name: input.name, reason: (error as Error).message })
          continue
        }
        if (
          data.hosts.some((h) => h.name === clean.name) ||
          data.groups.some((g) => g.name === clean.name)
        ) {
          result.skipped.push({ name: clean.name, reason: t('Nama sudah dipakai.') })
          continue
        }
        const groupIds = clean.groupIds.filter((id) => data.groups.some((g) => g.id === id))
        const id = randomUUID()
        const passphrase = clean.privateKeyPath ? input.passphrase || null : null
        if (passphrase) secrets.push({ id, passphrase })
        data.hosts.push({
          ...clean,
          groupIds,
          hasPassphrase: Boolean(passphrase),
          hasSudoPassword: false,
          id,
          createdAt: now,
          updatedAt: now
        })
        result.imported++
      }
    })

    for (const [index, { id, passphrase }] of secrets.entries()) {
      try {
        await this.secrets.set(passphraseKey(id), passphrase)
      } catch (error) {
        // Host tetap diimport, hanya tanpa passphrase.
        for (const rest of secrets.slice(index)) await this.setHasPassphrase(rest.id, false)
        throw error
      }
    }

    return result
  }

  async saveHost(input: HostInput): Promise<Host> {
    const clean = normalizeHost(input)
    const newPassphrase = input.passphrase || null
    const newPassword = clean.authMethod === 'key' ? null : input.password || null
    // Password sudo sama dengan password login: ambil yang baru diketik, atau yang tersimpan.
    const loginForSudo =
      input.sudoFromLogin && clean.authMethod !== 'key'
        ? (newPassword ?? (input.id ? await this.passwordFor(input.id) : null))
        : null
    const newSudo = loginForSudo || input.sudoPassword || null
    let saved: Host | undefined

    if (clean.authMethod === 'password' && !newPassword && !input.id) {
      throw new Error(t('Isi password login SSH, atau pilih login dengan SSH key.'))
    }

    // Cek passphrase sebelum disimpan supaya salah ketik langsung ketahuan, bukan saat run.
    if (newPassphrase) {
      if (!clean.privateKeyPath)
        throw new Error(t('Pilih private key dulu sebelum mengisi passphrase.'))
      await verifyPassphrase(clean.privateKeyPath, newPassphrase)
    }

    await this.store.update((data) => {
      if (data.hosts.some((h) => h.name === clean.name && h.id !== input.id)) {
        throw new Error(t('Host "{name}" sudah ada.', { name: clean.name }))
      }
      if (data.groups.some((g) => g.name === clean.name)) {
        throw new Error(t('Nama "{name}" sudah dipakai sebagai nama group.', { name: clean.name }))
      }

      const now = new Date().toISOString()
      const groupIds = clean.groupIds.filter((id) => data.groups.some((g) => g.id === id))

      if (input.id) {
        const existing = data.hosts.find((h) => h.id === input.id)
        if (!existing) throw new Error(t('Host tidak ditemukan.'))
        if (
          clean.authMethod === 'password' &&
          !newPassword &&
          (input.password === null || !existing.hasPassword)
        ) {
          throw new Error(t('Isi password login SSH, atau pilih login dengan SSH key.'))
        }
        // Passphrase lama hanya berlaku untuk key yang sama.
        const keep =
          input.passphrase !== null &&
          Boolean(existing.hasPassphrase) &&
          existing.privateKeyPath === clean.privateKeyPath
        saved = {
          ...existing,
          ...clean,
          groupIds,
          hasPassphrase: Boolean(newPassphrase) || keep,
          hasSudoPassword:
            Boolean(newSudo) || (input.sudoPassword !== null && Boolean(existing.hasSudoPassword)),
          // Password login lama tetap disimpan selama cara login masih memakainya.
          hasPassword:
            clean.authMethod !== 'key' &&
            (Boolean(newPassword) || (input.password !== null && Boolean(existing.hasPassword))),
          // Form edit yang tidak mengirim status tidak boleh mengaktifkan host diam-diam.
          disabled: input.disabled === undefined ? Boolean(existing.disabled) : clean.disabled,
          updatedAt: now
        }
        data.hosts = data.hosts.map((h) => (h.id === input.id ? saved! : h))
      } else {
        saved = {
          ...clean,
          groupIds,
          hasPassphrase: Boolean(newPassphrase),
          hasSudoPassword: Boolean(newSudo),
          hasPassword: Boolean(newPassword),
          id: randomUUID(),
          createdAt: now,
          updatedAt: now
        }
        data.hosts.push(saved)
      }
    })

    const host = saved!
    if (newPassphrase) {
      try {
        await this.secrets.set(passphraseKey(host.id), newPassphrase)
      } catch (error) {
        await this.setHasPassphrase(host.id, false)
        throw error
      }
      await this.shareWithSameKey(host, newPassphrase)
    } else if (!host.hasPassphrase) {
      await this.secrets.delete(passphraseKey(host.id))
    }

    if (newPassword) {
      try {
        await this.secrets.set(passwordKey(host.id), newPassword)
      } catch (error) {
        await this.store.update((data) => {
          data.hosts = data.hosts.map((h) => (h.id === host.id ? { ...h, hasPassword: false } : h))
        })
        throw error
      }
    } else if (!host.hasPassword) {
      await this.secrets.delete(passwordKey(host.id))
    }

    if (newSudo) {
      try {
        await this.secrets.set(sudoKey(host.id), newSudo)
      } catch (error) {
        await this.store.update((data) => {
          data.hosts = data.hosts.map((h) =>
            h.id === host.id ? { ...h, hasSudoPassword: false } : h
          )
        })
        throw error
      }
    } else if (!host.hasSudoPassword) {
      await this.secrets.delete(sudoKey(host.id))
    }

    return host
  }

  async deleteHost(id: string): Promise<void> {
    await this.store.update((data) => {
      data.hosts = data.hosts.filter((h) => h.id !== id)
    })
    await this.secrets.delete(passphraseKey(id))
    await this.secrets.delete(sudoKey(id))
    await this.secrets.delete(passwordKey(id))
  }

  /**
   * Host lain yang memakai file key yang sama tetapi belum punya passphrase ikut dibuka,
   * supaya pengguna tidak perlu mengetik passphrase yang sama berkali-kali.
   * Passphrase sudah diverifikasi terhadap file key itu, jadi pasti cocok.
   */
  private async shareWithSameKey(source: Host, passphrase: string): Promise<void> {
    // Host tanpa private key yang jatuh ke key default terkunci yang sama juga ikut dibuka.
    const { plain, locked } = pickDefaultKeys(await listPrivateKeys())
    const sameAsDefault =
      !plain && locked !== undefined && samePath(locked.path, source.privateKeyPath)

    const targets = (await this.store.read()).hosts.filter(
      (h) =>
        h.id !== source.id &&
        !h.hasPassphrase &&
        (h.privateKeyPath === source.privateKeyPath || (sameAsDefault && !h.privateKeyPath))
    )
    for (const target of targets) {
      try {
        await this.secrets.set(passphraseKey(target.id), passphrase)
        await this.store.update((data) => {
          data.hosts = data.hosts.map((h) =>
            h.id === target.id
              ? { ...h, privateKeyPath: source.privateKeyPath, hasPassphrase: true }
              : h
          )
        })
      } catch {
        // Host itu tetap terkunci dan bisa diisi sendiri lewat Edit host.
      }
    }
  }

  private async setHasPassphrase(id: string, value: boolean): Promise<void> {
    await this.store.update((data) => {
      data.hosts = data.hosts.map((h) => (h.id === id ? { ...h, hasPassphrase: value } : h))
    })
  }

  async saveGroup(input: GroupInput): Promise<Group> {
    const clean = normalizeGroup(input)
    let saved: Group | undefined

    await this.store.update((data) => {
      if (data.groups.some((g) => g.name === clean.name && g.id !== input.id)) {
        throw new Error(t('Group "{name}" sudah ada.', { name: clean.name }))
      }
      if (data.hosts.some((h) => h.name === clean.name)) {
        throw new Error(t('Nama "{name}" sudah dipakai sebagai nama host.', { name: clean.name }))
      }

      const now = new Date().toISOString()
      if (input.id) {
        const existing = data.groups.find((g) => g.id === input.id)
        if (!existing) throw new Error(t('Group tidak ditemukan.'))
        saved = { ...existing, ...clean, updatedAt: now }
        data.groups = data.groups.map((g) => (g.id === input.id ? saved! : g))
      } else {
        saved = { ...clean, id: randomUUID(), createdAt: now, updatedAt: now }
        data.groups.push(saved)
      }
    })

    return saved!
  }

  /** Hapus group sekaligus melepasnya dari semua host. */
  async deleteGroup(id: string): Promise<void> {
    await this.store.update((data) => {
      data.groups = data.groups.filter((g) => g.id !== id)
      data.hosts = data.hosts.map((h) => ({
        ...h,
        groupIds: h.groupIds.filter((gid) => gid !== id)
      }))
    })
  }
}
