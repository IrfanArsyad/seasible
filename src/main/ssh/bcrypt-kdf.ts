import { createHash } from 'node:crypto'
import { setImmediate as nextTurn } from 'node:timers/promises'
import { hash as bcryptHash, HASHSIZE } from 'bcrypt-pbkdf'

const sha512 = (data: Uint8Array): Buffer => createHash('sha512').update(data).digest()

let queue: Promise<unknown> = Promise.resolve()

/**
 * bcrypt_pbkdf milik OpenSSH, hasilnya sama dengan `pbkdf` dari paket bcrypt-pbkdf. Versi paket
 * itu bekerja sekali jalan 0,3 sampai 2 detik, dan selama itu seluruh aplikasi membeku. Di sini
 * setiap putaran (sekitar 10 ms) memberi giliran ke pekerjaan lain, dan permintaan yang
 * bersamaan diantrikan supaya potongannya tidak menumpuk.
 *
 * Mengembalikan null bila parameternya tidak sah (misalnya file key rusak).
 */
export function bcryptPbkdf(
  passphrase: Uint8Array,
  salt: Uint8Array,
  length: number,
  rounds: number
): Promise<Buffer | null> {
  const task = queue.then(() => derive(passphrase, salt, length, rounds))
  queue = task.catch(() => undefined)
  return task
}

async function derive(
  passphrase: Uint8Array,
  salt: Uint8Array,
  length: number,
  rounds: number
): Promise<Buffer | null> {
  if (rounds < 1 || !passphrase.length || !salt.length || !length || length > HASHSIZE ** 2)
    return null

  const pass = sha512(passphrase)
  const key = Buffer.alloc(length)
  // Byte tiap blok disebar berselang-seling ke seluruh kunci, bukan disambung.
  const blocks = Math.ceil(length / HASHSIZE)
  for (let block = 0; block < blocks; block++) {
    const counter = Buffer.alloc(4)
    counter.writeUInt32BE(block + 1)
    let input = sha512(Buffer.concat([salt, counter]))
    const output = Buffer.alloc(HASHSIZE)
    for (let round = 0; round < rounds; round++) {
      const hashed = Buffer.alloc(HASHSIZE)
      bcryptHash(pass, input, hashed)
      for (let i = 0; i < HASHSIZE; i++) output[i] ^= hashed[i]
      input = sha512(hashed)
      await nextTurn()
    }
    for (let i = 0; i * blocks + block < length && i < HASHSIZE; i++)
      key[i * blocks + block] = output[i]
  }
  return key
}
