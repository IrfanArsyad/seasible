import type { DbEngine, DbEngineState, DbHostState, DbOperation, RunSummary } from '@shared/types'
import { api } from '../api/client'
import { t } from '../i18n/index.svelte'
import { runs } from './runs.svelte'

export const ENGINE_LABELS: Record<DbEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MySQL / MariaDB'
}

/** Judul singkat operasi untuk panel progres dan notifikasi. */
export function describeOperation(operation: DbOperation): string {
  switch (operation.kind) {
    case 'createUser':
      return t('Buat user {name}', { name: operation.name })
    case 'createDatabase':
      return t('Buat database {name}', { name: operation.name })
    case 'grant':
      return t('Beri akses {user} ke {database}', {
        user: operation.user,
        database: operation.database
      })
    case 'setPassword':
      return t('Ganti password {user}', { user: operation.user })
    case 'dropUser':
      return t('Hapus user {user}', { user: operation.user })
    case 'dropDatabase':
      return t('Hapus database {name}', { name: operation.name })
    case 'configure':
      return operation.access === 'network'
        ? t('Ubah port ke {port}, akses jaringan', { port: operation.port })
        : t('Ubah port ke {port}, akses lokal', { port: operation.port })
  }
}

export interface DbInstance {
  key: string
  label: string
  state: DbEngineState
}

export interface DbTask {
  title: string
  run: RunSummary
}

/** Nama paket yang dipasang untuk tiap mesin (MySQL dipasang sebagai MariaDB). */
export const ENGINE_INSTALL_LABELS: Record<DbEngine, string> = {
  postgresql: 'PostgreSQL',
  mysql: 'MariaDB'
}

/** Mengelola user dan database di server lewat Ansible. */
class DatabaseStore {
  /** Target: host, group, atau kosong untuk semua host. */
  limit = $state('')
  engine = $state<DbEngine>('postgresql')
  hosts = $state.raw<DbHostState[]>([])
  selectedHost = $state<string | null>(null)

  loading = $state(false)
  inspectRun = $state.raw<RunSummary | null>(null)
  loadedAt = $state<Date | null>(null)
  error = $state<string | null>(null)

  /** Operasi terakhir yang dijalankan, ditampilkan di panel progres. */
  task = $state.raw<DbTask | null>(null)

  /** Instance yang dipilih: '' = terpasang langsung di server, selain itu nama container. */
  instance = $state('')

  host = $derived(this.hosts.find((h) => h.host === this.selectedHost) ?? this.hosts[0] ?? null)
  /** Semua instance mesin terpilih di host ini: di server (bila terpasang) lalu tiap container. */
  instances = $derived.by<DbInstance[]>(() => {
    const host = this.host
    if (!host) return []
    const native = host[this.engine]
    return [
      ...(native.installed ? [{ key: '', label: t('Di server'), state: native }] : []),
      ...(host.docker?.[this.engine] ?? []).map((state) => ({
        key: state.container!.name,
        label: state.container!.name,
        state
      }))
    ]
  })
  state = $derived<DbEngineState | null>(
    this.host
      ? ((this.instances.find((i) => i.key === this.instance) ?? this.instances[0])?.state ??
          this.host[this.engine])
      : null
  )
  /** Container tujuan operasi, bila instance terpilih berjalan di Docker. */
  container = $derived(this.state?.container?.name ?? '')
  taskRunning = $derived(
    this.task ? runs.items.find((r) => r.id === this.task?.run.id)?.status === 'running' : false
  )

  /** Baca user dan database dari server yang dipilih. */
  async inspect(): Promise<void> {
    this.loading = true
    this.error = null
    try {
      const run = await api.database.inspect(this.limit)
      runs.track(run)
      this.inspectRun = run
      const result = await api.database.result(run.id)
      this.inspectRun = result.run
      this.hosts = result.hosts
      this.loadedAt = new Date()
      if (!this.hosts.some((h) => h.host === this.selectedHost)) {
        this.selectedHost = this.hosts[0]?.host ?? null
      }
      if (result.hosts.length === 0) {
        this.error =
          result.run.status === 'cancelled'
            ? t('Pembacaan dibatalkan.')
            : (result.run.error ??
              t('Tidak ada data dari server. Buka log run untuk melihat penyebabnya.'))
      }
    } finally {
      this.loading = false
    }
  }

  async cancelInspect(): Promise<void> {
    if (this.inspectRun?.status === 'running') await api.runs.cancel(this.inspectRun.id)
  }

  /**
   * Jalankan operasi, tunggu selesai, lalu muat ulang data bila sukses. `limit` mempersempit
   * target, misalnya pengaturan port yang hanya untuk host yang sedang dilihat.
   */
  async apply(operation: DbOperation, limit = this.limit): Promise<RunSummary> {
    const container = this.container
    const run = await api.database.apply({
      engine: this.engine,
      // Container hanya ada di satu host, jadi operasinya selalu ke host itu saja.
      limit: container ? (this.host?.host ?? limit) : limit,
      operation: $state.snapshot(operation) as DbOperation,
      ...(container ? { container } : {})
    })
    runs.track(run)
    this.task = {
      title: `${describeOperation(operation)}${container ? ` (container ${container})` : ''}`,
      run
    }
    const finished = await runs.waitFor(run.id)
    if (finished.status === 'success') await this.inspect().catch(() => undefined)
    return finished
  }

  /**
   * Pasang mesin database yang dipilih di satu host lewat resep Paket (PostgreSQL atau MariaDB,
   * opsi default), tunggu selesai, lalu baca ulang supaya user dan database langsung tampil.
   */
  async installEngine(host: string): Promise<RunSummary> {
    const recipeId = this.engine === 'postgresql' ? 'postgresql' : 'mariadb'
    const run = await api.provisioning.run({
      selections: [{ recipeId, options: {} }],
      limit: host,
      checkMode: false
    })
    runs.track(run)
    this.task = {
      title: t('Pasang {engine} di {host}', { engine: ENGINE_INSTALL_LABELS[this.engine], host }),
      run
    }
    const finished = await runs.waitFor(run.id)
    if (finished.status === 'success') await this.inspect().catch(() => undefined)
    return finished
  }

  /** Ganti target. Data lama dibuang karena milik server lain. */
  setLimit(limit: string): void {
    if (limit === this.limit) return
    this.limit = limit
    this.hosts = []
    this.loadedAt = null
    this.error = null
  }
}

export const database = new DatabaseStore()
