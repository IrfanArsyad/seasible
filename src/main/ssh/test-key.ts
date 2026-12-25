import { utils } from 'ssh2'

export interface TestKeyPair {
  private: string
  public: string
}

/**
 * Pasangan key Ed25519 untuk tes. Pembuat key bawaan ssh2 sesekali (sekitar 1 dari 125) membuat
 * key yang tidak bisa dibacanya sendiri, jadi ulangi sampai keduanya terbaca.
 */
export function testKeyPair(): TestKeyPair {
  for (;;) {
    const pair = utils.generateKeyPairSync('ed25519')
    const readable = [pair.private, pair.public].every(
      (key) => !(utils.parseKey(key) instanceof Error)
    )
    if (readable) return pair
  }
}
