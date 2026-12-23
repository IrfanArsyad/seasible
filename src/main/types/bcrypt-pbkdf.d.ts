declare module 'bcrypt-pbkdf' {
  /** Panjang hasil satu putaran, dalam byte. */
  export const HASHSIZE: number
  /** Satu putaran bcrypt_hash milik OpenSSH; `pass` dan `salt` masing-masing 64 byte (SHA-512). */
  export function hash(pass: Uint8Array, salt: Uint8Array, out: Uint8Array): void
  /** bcrypt_pbkdf milik OpenSSH. Mengembalikan 0 bila berhasil, -1 bila parameter tidak valid. */
  export function pbkdf(
    pass: Uint8Array,
    passLength: number,
    salt: Uint8Array,
    saltLength: number,
    key: Uint8Array,
    keyLength: number,
    rounds: number
  ): number
}
