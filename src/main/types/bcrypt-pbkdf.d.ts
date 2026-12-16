declare module 'bcrypt-pbkdf' {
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
