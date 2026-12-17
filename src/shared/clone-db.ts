import type {
  CloneDbChoice,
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
 * Pilihan default untuk database di container bila server baru juga punya database bawaan.
 * Pindah ke bawaan hanya bila aman tanpa mengubah aplikasi: container berjalan (bisa di-dump),
 * tidak dipakai container lain lewat jaringan Docker, dan aplikasi memakai port yang sama.
 */
export function suggestDbMode(c: CloneDbContainer, target: CloneTarget | null): CloneDbChoice {
  const label = DB_ENGINE_LABEL[c.engine]
  const native = nativeDb(target, c.engine)
  const docker = (reason: string): CloneDbChoice => ({ container: c.name, mode: 'docker', reason })
  if (!c.running)
    return docker(
      'Container tidak berjalan di server lama, jadi datanya tidak bisa di-dump. Volumenya disalin apa adanya.'
    )
  if (!native)
    return docker(
      `Server baru belum menjalankan ${label} bawaan. Container dijalankan lagi seperti di server lama.`
    )
  const clash = c.ports.includes(native.port)
  const freed = clash
    ? native.databases === 0
      ? ` ${label} bawaan di server baru masih kosong dan memakai port ${native.port}, jadi dimatikan (tidak dihapus) supaya container bisa memakai port itu.`
      : ` Port ${native.port} juga dipakai ${label} bawaan yang sudah berisi data: perlu diputuskan salah satu.`
    : ''
  if (c.neighbors.length)
    return docker(
      `Dipakai container lain di project ${c.project} (${c.neighbors.join(', ')}) lewat jaringan Docker. Tetap di Docker supaya aplikasi tidak perlu diubah.${freed}`
    )
  if (!clash)
    return docker(
      c.ports.length
        ? `Aplikasi memakai port ${c.ports.join(', ')}, sedangkan ${label} bawaan di port ${native.port}. Tetap di Docker supaya aplikasi tidak perlu diubah.`
        : `Container tidak membuka port ke host, jadi aplikasinya terhubung lewat Docker. Tetap di Docker.`
    )
  return {
    container: c.name,
    mode: 'native',
    reason: `Server baru sudah menjalankan ${label} ${native.version} di port ${native.port}, port yang sama dengan container ini. Datanya dipindah ke sana supaya tidak ada dua ${label} yang berebut port; aplikasi tetap terhubung ke port yang sama.`
  }
}

/** Mode final tiap container: pilihan pengguna/AI bila valid, selain itu default. */
export function resolveDbModes(
  containers: CloneDbContainer[],
  target: CloneTarget | null,
  chosen?: Record<string, CloneDbMode>
): Record<string, CloneDbMode> {
  const modes: Record<string, CloneDbMode> = {}
  for (const c of containers) {
    const pick = chosen?.[c.name]
    // Container yang berhenti tidak bisa di-dump, jadi tidak bisa dipindah ke bawaan.
    modes[c.name] =
      (pick === 'native' && c.running) || pick === 'docker' ? pick : suggestDbMode(c, target).mode
  }
  return modes
}
