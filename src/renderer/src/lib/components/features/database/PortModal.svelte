<script lang="ts">
  import type { DbAccess, DbConnection, DbEngine, DbOperation } from '@shared/types'
  import { allowFromError, portError } from '@shared/validation'
  import { Alert, Button, Input, Modal, Select, type SelectOption } from '../../ui'

  interface Props {
    open?: boolean
    engine: DbEngine
    connection: DbConnection
    host: string
    onsubmit: (operation: DbOperation) => void
  }

  let { open = $bindable(false), engine, connection, host, onsubmit }: Props = $props()

  let port = $state('')
  let access = $state<DbAccess>('local')
  let source = $state<'any' | 'custom'>('custom')
  let allowFrom = $state('')
  let submitted = $state(false)

  $effect(() => {
    if (!open) return
    port = String(connection.port)
    access = connection.localOnly ? 'local' : 'network'
    source = 'custom'
    allowFrom = ''
    submitted = false
  })

  const label = $derived(engine === 'postgresql' ? 'PostgreSQL' : 'MariaDB')
  const defaultPort = $derived(engine === 'postgresql' ? 5432 : 3306)

  const accessOptions: SelectOption<DbAccess>[] = [
    {
      value: 'local',
      label: 'Hanya dari server ini',
      description: 'Paling aman. Dari komputer Anda pakai tunnel SSH.'
    },
    {
      value: 'network',
      label: 'Dari jaringan',
      description: 'Aplikasi di server lain bisa konek langsung.'
    }
  ]

  const sourceOptions: SelectOption<'any' | 'custom'>[] = [
    { value: 'custom', label: 'IP atau CIDR tertentu', description: 'Disarankan' },
    { value: 'any', label: 'Semua alamat', description: 'Siapa pun di internet bisa mencoba login' }
  ]

  const portMessage = $derived(portError(port))
  const sourceMessage = $derived(
    access === 'network' && source === 'custom' ? allowFromError(allowFrom) : undefined
  )
  const changed = $derived(
    Number(port) !== connection.port ||
      access !== (connection.localOnly ? 'local' : 'network') ||
      access === 'network'
  )

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    submitted = true
    if (portMessage || sourceMessage || !changed) return
    onsubmit({
      kind: 'configure',
      port: Number(port),
      access,
      allowFrom: access === 'network' && source === 'custom' ? allowFrom.trim() : 'any',
      previousPort: connection.port
    })
    open = false
  }
</script>

<Modal bind:open size="sm" title="Ubah port & akses" description={`${label} di ${host}`}>
  <form id="db-port" class="flex flex-col gap-4" onsubmit={submit}>
    <Input
      label="Port"
      inputmode="numeric"
      maxlength={5}
      mono
      bind:value={port}
      hint={`Bawaan ${defaultPort}. Port lain yang sedang dipakai akan ditolak.`}
      error={submitted ? portMessage : undefined}
    />
    <Select label="Bisa diakses" bind:value={access} options={accessOptions} />
    {#if access === 'network'}
      <Select label="Izinkan dari" bind:value={source} options={sourceOptions} />
      {#if source === 'custom'}
        <Input
          label="Alamat IP atau CIDR"
          mono
          placeholder="203.0.113.5 atau 10.0.0.0/24"
          bind:value={allowFrom}
          hint="Alamat server aplikasi yang akan konek ke database."
          error={submitted ? sourceMessage : undefined}
        />
      {/if}
    {/if}

    <Alert tone={access === 'network' && source === 'any' ? 'warning' : 'info'}>
      {label} akan di-restart sebentar (beberapa detik).
      {#if Number(port) !== connection.port}
        Aplikasi yang memakai port {connection.port} harus diganti ke port {port}.
      {/if}
      {#if access === 'network'}
        {engine === 'postgresql'
          ? 'Login dari jaringan wajib password (pg_hba).'
          : 'Dari jaringan hanya user dengan host % atau IP itu yang bisa login.'}
        Firewall UFW (bila aktif) dibuka untuk {source === 'any'
          ? 'semua alamat'
          : allowFrom || 'alamat itu'}.
      {:else}
        Aturan firewall untuk port ini ditutup.
      {/if}
    </Alert>
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>Batal</Button>
    <Button variant="primary" type="submit" form="db-port" icon="check" disabled={!changed}>
      Terapkan
    </Button>
  {/snippet}
</Modal>
