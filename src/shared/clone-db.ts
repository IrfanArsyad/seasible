import type {
  CloneDbContainer,
  CloneDbEngine,
  CloneDbMode,
  CloneNativeDb,
  CloneTarget
} from './types'

export const DB_ENGINE_LABEL: Record<CloneDbEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL/MariaDB'
}

export function nativeDb(
  target: CloneTarget | null,
  engine: CloneDbEngine
): CloneNativeDb | undefined {
  return target?.databases?.find((d) => d.engine === engine)
}

/**
 * Keterangan pilihan default: database di container tetap di Docker, mengikuti server lama.
 * Pengguna yang memutuskan bila ingin memakai database server (bawaan) di server baru.
 */
export function dockerNote(c: CloneDbContainer, target: CloneTarget | null): string {
  const label = DB_ENGINE_LABEL[c.engine]
  const native = nativeDb(target, c.engine)
  if (!c.running)
    return 'Container tidak berjalan di server lama, jadi datanya tidak bisa dipindah ke database server. Tetap di Docker: volumenya disalin apa adanya.'
  if (!native)
    return `Tetap di Docker seperti di server lama. Bila memilih database server, ${label} dipasang di server baru dan datanya (user dan password ikut) dipindah ke sana.`
  const clash = c.ports.includes(native.port)
  if (!clash)
    return `Server baru sudah menjalankan ${label} ${native.version} di port ${native.port}. Tetap di Docker, keduanya bisa jalan bersama. Bila memilih database server, datanya dipindah ke ${label} itu dan containernya tidak dijalankan lagi.`
  return native.databases === 0
    ? `Server baru sudah menjalankan ${label} ${native.version} di port ${native.port} yang sama, masih kosong. Tetap di Docker: ${label} server dimatikan (tidak dihapus) supaya container bisa memakai port itu. Pakai database server: datanya dipindah ke sana dan containernya tidak dijalankan lagi.`
    : `Server baru sudah menjalankan ${label} ${native.version} di port ${native.port} yang sama, dan sudah berisi data. Tetap di Docker akan berebut port; pilih database server supaya datanya digabung ke sana.`
}

/** Mode final tiap container: pilihan pengguna, selain itu tetap di Docker seperti server lama. */
export function resolveDbModes(
  containers: CloneDbContainer[],
  chosen?: Record<string, CloneDbMode>
): Record<string, CloneDbMode> {
  const modes: Record<string, CloneDbMode> = {}
  // Container yang berhenti tidak bisa di-dump, jadi tidak bisa dipindah ke database server.
  for (const c of containers)
    modes[c.name] = chosen?.[c.name] === 'native' && c.running ? 'native' : 'docker'
  return modes
}
