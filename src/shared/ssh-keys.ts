import type { SshKeyFile } from './types'

/** Key yang dicoba bila host tidak memilih private key, berurutan. */
export const DEFAULT_KEY_NAMES = ['id_ed25519', 'id_ecdsa', 'id_rsa']

/**
 * Key default di folder .ssh. `plain` (tanpa passphrase) dipakai langsung saat koneksi;
 * `locked` hanya bisa dipakai setelah passphrase-nya diisi.
 */
export function pickDefaultKeys(keys: SshKeyFile[]): { plain?: SshKeyFile; locked?: SshKeyFile } {
  const defaults = DEFAULT_KEY_NAMES.map((name) =>
    keys.find((key) => key.name.toLowerCase() === name)
  ).filter((key): key is SshKeyFile => Boolean(key))
  return {
    plain: defaults.find((key) => !key.encrypted),
    locked: defaults.find((key) => key.encrypted)
  }
}
