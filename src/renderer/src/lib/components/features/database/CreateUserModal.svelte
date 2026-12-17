<script lang="ts">
  import type { DbEngine, DbOperation } from '@shared/types'
  import {
    DB_MYSQL_HOST,
    DB_NAME,
    DB_PASSWORD_MAX,
    DB_PASSWORD_MIN,
    DB_USER_NAME,
    DEFAULT_MYSQL_HOST
  } from '@shared/validation'
  import { slide } from 'svelte/transition'
  import { Button, Input, Modal, PasswordInput, Select, Switch } from '../../ui'

  interface Props {
    open?: boolean
    engine: DbEngine
    onsubmit: (operation: DbOperation) => void
    /** MySQL: pilihan awal `Boleh konek dari`. Container memakai %, karena aplikasi konek dari container lain. */
    defaultHost?: 'localhost' | '%'
  }

  let { open = $bindable(false), engine, onsubmit, defaultHost = 'localhost' }: Props = $props()

  let name = $state('')
  let password = $state('')
  let hostMode = $state<'localhost' | '%' | 'custom'>('localhost')
  let customHost = $state('')
  let superuser = $state(false)
  let createDb = $state(false)
  let withDatabase = $state(true)
  let databaseName = $state('')
  let submitted = $state(false)

  $effect(() => {
    if (!open) return
    name = ''
    password = ''
    hostMode = defaultHost
    customHost = ''
    superuser = false
    createDb = false
    withDatabase = true
    databaseName = ''
    submitted = false
  })

  const host = $derived(hostMode === 'custom' ? customHost.trim() : hostMode)
  const dbName = $derived(databaseName.trim() || name.trim())

  const errors = $derived({
    name: DB_USER_NAME.test(name.trim())
      ? undefined
      : 'Huruf kecil, angka, atau _, diawali huruf/_ (maks. 32).',
    password:
      password.length < DB_PASSWORD_MIN
        ? `Minimal ${DB_PASSWORD_MIN} karakter.`
        : password.length > DB_PASSWORD_MAX
          ? `Maksimal ${DB_PASSWORD_MAX} karakter.`
          : /[\r\n]/.test(password)
            ? 'Tidak boleh berisi baris baru.'
            : undefined,
    host: engine === 'mysql' && !DB_MYSQL_HOST.test(host) ? 'Host tidak valid.' : undefined,
    database: withDatabase && !DB_NAME.test(dbName) ? 'Nama database tidak valid.' : undefined
  })
  const valid = $derived(Object.values(errors).every((e) => !e))

  function submit(event: SubmitEvent): void {
    event.preventDefault()
    submitted = true
    if (!valid) return
    onsubmit({
      kind: 'createUser',
      name: name.trim(),
      password,
      ...(engine === 'mysql' ? { host: host || DEFAULT_MYSQL_HOST } : { superuser, createDb }),
      ...(withDatabase ? { database: dbName } : {})
    })
    open = false
  }
</script>

<Modal
  bind:open
  title="Buat user database"
  description="Password hanya dikirim ke server dan tidak disimpan di Seasible."
>
  <form id="create-db-user" class="flex flex-col gap-4" onsubmit={submit}>
    <div class={['grid gap-4', engine === 'mysql' && 'sm:grid-cols-2']}>
      <Input
        label="Nama user"
        placeholder="app_user"
        bind:value={name}
        spellcheck="false"
        autocomplete="off"
        error={submitted ? errors.name : undefined}
      />
      {#if engine === 'mysql'}
        <Select
          label="Boleh konek dari"
          bind:value={hostMode}
          options={[
            { value: 'localhost', label: 'Server ini saja', description: 'localhost' },
            {
              value: '%',
              label: defaultHost === '%' ? 'Semua host (container)' : 'Semua host',
              description:
                defaultHost === '%' ? '% untuk aplikasi di container lain' : '% (hati-hati)'
            },
            { value: 'custom', label: 'Host/IP tertentu' }
          ]}
        />
      {/if}
    </div>
    {#if engine === 'mysql' && hostMode === 'custom'}
      <div transition:slide={{ duration: 150 }}>
        <Input
          label="Host atau IP"
          placeholder="10.0.0.%"
          bind:value={customHost}
          mono
          error={submitted ? errors.host : undefined}
        />
      </div>
    {/if}

    <PasswordInput
      label="Password"
      bind:value={password}
      hint="Klik ikon tongkat untuk membuat password acak, lalu salin sebelum menyimpan."
      error={submitted ? errors.password : undefined}
    />

    {#if engine === 'postgresql'}
      <div class="grid gap-3 rounded-lg border border-border bg-white/[0.015] p-3 sm:grid-cols-2">
        <Switch label="Boleh membuat database" bind:checked={createDb} />
        <Switch
          label="Superuser"
          description="Akses penuh ke semua database."
          bind:checked={superuser}
        />
      </div>
    {/if}

    <div class="rounded-lg border border-border bg-white/[0.015] p-3">
      <Switch
        label="Buat database untuk user ini"
        description={engine === 'postgresql'
          ? 'User menjadi pemilik database.'
          : 'User mendapat semua hak pada database.'}
        bind:checked={withDatabase}
      />
      {#if withDatabase}
        <div class="mt-3" transition:slide={{ duration: 150 }}>
          <Input
            label="Nama database"
            placeholder={name.trim() || 'app_db'}
            bind:value={databaseName}
            spellcheck="false"
            hint="Kosongkan untuk memakai nama user."
            error={submitted ? errors.database : undefined}
          />
        </div>
      {/if}
    </div>
  </form>

  {#snippet footer()}
    <Button variant="ghost" onclick={() => (open = false)}>Batal</Button>
    <Button variant="primary" type="submit" form="create-db-user" icon="userPlus">Buat user</Button>
  {/snippet}
</Modal>
