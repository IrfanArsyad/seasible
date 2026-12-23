import { safeStorage } from 'electron'
import { t } from '../app/locale'
import { SshIssueError } from '../ssh/issue'
import { JsonStore } from '../storage/json-store'

export interface SecretStore {
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  delete(key: string): Promise<void>
  has(key: string): Promise<boolean>
}

/**
 * Menyimpan rahasia terenkripsi dengan `safeStorage` Electron
 * (DPAPI di Windows, Keychain di macOS, libsecret di Linux).
 */
export class SafeSecretStore implements SecretStore {
  private readonly store: JsonStore<Record<string, string>>

  constructor(file: string) {
    this.store = new JsonStore(file, () => ({}))
  }

  async get(key: string): Promise<string | null> {
    const encrypted = (await this.store.read())[key]
    if (!encrypted) return null
    try {
      return safeStorage.decryptString(Buffer.from(encrypted, 'base64'))
    } catch (error) {
      // macOS: akses Keychain ditolak atau Keychain terkunci. Rahasianya masih utuh, jadi jangan
      // dihapus; penolakan berlaku sampai aplikasi dibuka ulang. Jenis `auth` supaya
      // pemantauan tidak menganggap servernya mati.
      if (!safeStorage.isEncryptionAvailable())
        throw new SshIssueError(
          'auth',
          t(
            'Password dan token tersimpan tidak bisa dibuka karena akses ke Keychain ditolak. Buka ulang Seasible, lalu pilih Selalu Izinkan (Always Allow).'
          ),
          { cause: error }
        )
      // Kunci enkripsi berubah (misalnya profil Windows lain atau data hasil salinan).
      // Anggap rahasia belum diisi agar pengguna cukup memasukkannya lagi.
      await this.delete(key)
      return null
    }
  }

  async set(key: string, value: string): Promise<void> {
    if (!safeStorage.isEncryptionAvailable()) {
      throw new Error(
        t('Enkripsi sistem operasi tidak tersedia, rahasia tidak bisa disimpan dengan aman.')
      )
    }
    const encrypted = safeStorage.encryptString(value).toString('base64')
    await this.store.update((data) => {
      data[key] = encrypted
    })
  }

  async delete(key: string): Promise<void> {
    await this.store.update((data) => {
      delete data[key]
    })
  }

  async has(key: string): Promise<boolean> {
    return Boolean((await this.store.read())[key])
  }
}
