<script lang="ts">
  import type { DbAccess, DbConnection, DbEngine, DbOperation } from '@shared/types'
  import { allowFromError, portError } from '@shared/validation'
  import { t } from '../../../i18n/index.svelte'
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

  const accessOptions: SelectOption<DbAccess>[] = $derived([
    {
      value: 'local',
      label: t('Hanya dari server ini'),
      description: t('Paling aman. Dari komputer Anda pakai tunnel SSH.')
    },
    {
      value: 'network',
      label: t('Dari jaringan'),
      description: t('Aplikasi di server lain bisa konek langsung.')
    }
  ])

  const sourceOptions: SelectOption<'any' | 'custom'>[] = $derived([
    { value: 'custom', label: t('IP atau CIDR tertentu'), description: t('Disarankan') },
    {
      value: 'any',
      label: t('Semua alamat'),
      description: t('Siapa pun di internet bisa mencoba login')
    }
  ])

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

<Modal
  bind:open
  size="sm"
  title={t('Ubah port & akses')}
  description={t('{engine} di {where}', { engine: label, where: host })}
>
  <form id="db-port" class="flex flex-col gap-4" onsubmit={submit}>
    <Input
      label="Port"
      inputmode="numeric"
      maxlength={5}
      mono
      bind:value={port}
      hint={t('Bawaan {port}. Port lain yang sedang dipakai akan ditolak.', { port: defaultPort })}
      error={submitted ? portMessage : undefined}
    />
    <Select label={t('Bisa diakses')} bind:value={access} options={accessOptions} />
    {#if access === 'network'}
      <Select label={t('Izinkan dari')} bind:value={source} options={sourceOptions} />
      {#if source === 'custom'}
        <Input
          label={t('Alamat IP atau CIDR')}
          mono
          placeholder={t('203.0.113.5 atau 10.0.0.0/24')}
          bind:value={allowFrom}
          hint={t('Alamat server aplikasi yang akan konek ke database.')}
          error={submitted ? sourceMessage : undefined}
        />
      {/if}
    {/if}

    <Alert tone={access === 'network' && source === 'any' ? 'warning' : 'info'}>
      {t('{engine} akan di-restart sebentar (beberapa detik).', { engine: label })}
      {#if Number(port) !== connection.port}
        {t('Aplikasi yang memakai port {old} harus diganti ke port {port}.', {
          old: connection.port,
          port
        })}
      {/if}
      {#if access === 'network'}
        {engine === 'postgresql'
          ? t('Login dari jaringan wajib password (pg_hba).')
          : t('Dari jaringan hanya user dengan host % atau IP itu yang bisa login.')}
        {t('Firewall UFW (bila aktif) dibuka untuk {target}.', {
          target: source === 'any' ? t('semua alamat') : allowFrom || t('alamat itu')
        })}
      {:else}
        {t('Aturan firewall untuk port ini ditutup.')}
      {/if}
    </Alert>
  </form>
  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>{t('Batal')}</Button>
    <Button variant="primary" type="submit" form="db-port" icon="check" disabled={!changed}>
      {t('Terapkan')}
    </Button>
  {/snippet}
</Modal>
