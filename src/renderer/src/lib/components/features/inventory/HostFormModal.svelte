<script lang="ts">
  import { onMount, tick, untrack } from 'svelte'
  import { tk } from '@shared/i18n'
  import { pickDefaultKeys } from '@shared/ssh-keys'
  import { slide } from 'svelte/transition'
  import type { Host, HostAuthMethod, HostInput, HostTestResult } from '@shared/types'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { monitoring } from '../../../stores/monitoring.svelte'
  import { ssh } from '../../../stores/ssh.svelte'
  import { attempt } from '../../../utils/action'
  import {
    Alert,
    Button,
    Checkbox,
    CheckboxGroup,
    Field,
    FormSection,
    Input,
    KeyValueEditor,
    Modal,
    SecretInput,
    Select,
    Tabs,
    Textarea
  } from '../../ui'
  import SshKeyPicker from '../ssh/SshKeyPicker.svelte'

  interface Props {
    host: Host | null
    /** Kolom yang langsung difokuskan saat form dibuka. */
    focus?: 'passphrase' | 'sudo' | 'password'
    onclose: () => void
  }

  let { host, focus, onclose }: Props = $props()

  let form = $state<HostInput>(
    untrack(() => ({
      id: host?.id,
      name: host?.name ?? '',
      address: host?.address ?? '',
      port: host?.port ?? 22,
      user: host?.user ?? '',
      groupIds: [...(host?.groupIds ?? [])],
      vars: { ...(host?.vars ?? {}) },
      notes: host?.notes ?? '',
      // Host tanpa key yang key default-nya terkunci: tawarkan key itu supaya passphrase bisa diisi.
      privateKeyPath:
        host?.privateKeyPath ||
        (host?.keyLocked || focus === 'passphrase' ? (host?.defaultKeyPath ?? '') : ''),
      authMethod: host?.authMethod ?? 'key',
      becomeMethod: host?.becomeMethod ?? 'sudo',
      disabled: host?.disabled ?? false
    }))
  )
  // Host baru langsung memakai key default di .ssh (yang juga dipakai perintah ssh), supaya
  // key berpassphrase ketahuan saat itu juga dan tidak gagal diam-diam belakangan.
  /** Folder .ssh di komputer ini kosong: sarankan login password. */
  let noKeys = $state(false)
  onMount(async () => {
    const keys = await attempt(() => ssh.loadKeys())
    if (!keys) return
    noKeys = keys.length === 0
    if (host || form.privateKeyPath.trim()) return
    const { plain, locked } = pickDefaultKeys(keys)
    form.privateKeyPath = (plain ?? locked)?.path ?? ''
  })

  const authTabs: { id: HostAuthMethod; label: string }[] = $derived([
    { id: 'key', label: t('SSH key') },
    { id: 'password', label: t('Password') },
    { id: 'both', label: t('Keduanya') }
  ])
  const authHints: Record<HostAuthMethod, string> = {
    key: tk(
      'Login dengan private key. Kosongkan pilihan key untuk memakai ssh-agent atau key default di folder .ssh.'
    ),
    password: tk('Login cukup dengan user dan password, tanpa SSH key.'),
    both: tk(
      'Key dicoba lebih dulu. Bila key ditolak, terkunci, atau tidak ada, Seasible masuk dengan password.'
    )
  }
  const authMethod = $derived(form.authMethod ?? 'key')
  const usesKey = $derived(authMethod !== 'password')
  const usesPassword = $derived(authMethod !== 'key')

  /** Password login baru. Tidak pernah diisi dari data tersimpan. */
  let password = $state('')
  let clearPassword = $state(false)
  const passwordStored = $derived(Boolean(host?.hasPassword) && !clearPassword)
  const passwordMissing = $derived(authMethod === 'password' && !passwordStored && !password)
  /** Password sudo biasanya sama dengan password login user itu. */
  let sudoFromLogin = $state(untrack(() => !host?.hasSudoPassword))

  /** Passphrase baru. Tidak pernah diisi dari data tersimpan. */
  let passphrase = $state('')
  let clearPassphrase = $state(false)
  /** Password sudo baru. Sama seperti passphrase, tidak pernah dibaca kembali. */
  let sudoPassword = $state('')
  let clearSudo = $state(false)
  let saving = $state(false)
  let saveTried = $state(false)

  const sudoStored = $derived(Boolean(host?.hasSudoPassword) && !clearSudo)
  /** Hasil cek monitoring: cara user ini bisa menjadi root. */
  const sudoAccess = $derived(host ? monitoring.metrics.get(host.id)?.sudo : undefined)
  const sudoAsks = $derived(sudoAccess === 'password')
  const useSu = $derived(form.becomeMethod === 'su')
  const becomeOptions = $derived([
    {
      value: 'sudo' as const,
      label: 'sudo',
      description: t('User ini punya hak sudo. Isi password user ini bila sudo memintanya.')
    },
    {
      value: 'su' as const,
      label: t('su ke root'),
      description: t('User biasa tanpa hak sudo. Butuh password akun root.')
    }
  ])
  const isRoot = $derived(form.user.trim() === 'root')

  const groupOptions = $derived(
    inventory.groups.map((g) => ({ value: g.id, label: g.name, description: g.description }))
  )

  const keyPath = $derived(form.privateKeyPath.trim())
  const knownKey = $derived(ssh.findKey(keyPath))
  /** Passphrase lama hanya berlaku untuk key yang sama. */
  const stored = $derived(
    Boolean(host?.hasPassphrase) && host?.privateKeyPath === keyPath && !clearPassphrase
  )
  /** Key yang diketahui berpassphrase: dari daftar key .ssh, atau dari status host tersimpan. */
  const encrypted = $derived(
    knownKey?.encrypted === true || (Boolean(host?.keyLocked) && host?.privateKeyPath === keyPath)
  )
  /** Sembunyikan kolom untuk key di folder .ssh yang jelas tidak berpassphrase. */
  const showPassphrase = $derived(
    usesKey && Boolean(keyPath) && (stored || knownKey?.encrypted !== false)
  )

  const passphraseHint = $derived(
    stored
      ? t('Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti.')
      : encrypted
        ? t('Isi sekali. Disimpan terenkripsi di komputer ini dan tidak bisa ditampilkan lagi.')
        : t('Kosongkan bila key tidak memakai passphrase.')
  )
  /** Key terkunci dan passphrase belum diisi: host belum bisa dipakai monitoring maupun run. */
  const locked = $derived(
    Boolean(keyPath) &&
      !stored &&
      encrypted &&
      !passphrase &&
      !(usesPassword && (passwordStored || password))
  )
  /** Password login juga dipakai untuk sudo: kolom password sudo tidak perlu diisi lagi. */
  const sudoLinked = $derived(usesPassword && !useSu && sudoFromLogin)
  const keyFile = $derived(keyPath.split(/[\\/]/).pop())

  /** Isian form dalam bentuk yang dikirim ke main process, untuk simpan maupun uji koneksi. */
  function buildInput(): HostInput {
    return {
      ...form,
      privateKeyPath: usesKey ? form.privateKeyPath : '',
      passphrase: !showPassphrase ? undefined : passphrase || (clearPassphrase ? null : undefined),
      password: !usesPassword ? null : password || (clearPassword ? null : undefined),
      sudoFromLogin: !isRoot && sudoLinked,
      sudoPassword: isRoot
        ? null
        : sudoLinked
          ? undefined
          : sudoPassword || (clearSudo ? null : undefined)
    }
  }

  /** Hasil uji koneksi terakhir, berlaku selama isian login tidak berubah. */
  let test = $state<{ result: HostTestResult; signature: string } | null>(null)
  let testing = $state(false)
  let testBox = $state<HTMLDivElement>()
  const signature = $derived(
    JSON.stringify([
      form.address.trim(),
      form.port,
      form.user.trim(),
      authMethod,
      usesKey ? keyPath : '',
      passphrase,
      password,
      sudoPassword,
      sudoLinked,
      form.becomeMethod,
      clearPassphrase,
      clearPassword,
      clearSudo
    ])
  )
  const testResult = $derived(test?.signature === signature ? test.result : null)
  /** Login berhasil tetapi akses root belum beres. */
  const testWarns = $derived(
    testResult?.ok === true &&
      (testResult.sudoPasswordOk === false ||
        testResult.sudo === 'none' ||
        (testResult.sudo === 'password' && testResult.sudoPasswordOk === undefined) ||
        (useSu && !sudoPassword && !sudoStored))
  )
  const testDetails = $derived(
    testResult?.ok
      ? [
          testResult.hostname,
          testResult.os,
          testResult.latencyMs !== undefined ? `${testResult.latencyMs} ms` : ''
        ]
          .filter(Boolean)
          .join(' · ')
      : ''
  )

  async function testConnection(): Promise<void> {
    if (!form.address.trim()) {
      test = {
        signature,
        result: { ok: false, issue: 'network', message: t('Isi alamat host dulu.') }
      }
    } else {
      testing = true
      const at = signature
      const result = await attempt(() => inventory.testHost(buildInput()))
      testing = false
      if (result) test = { result, signature: at }
    }
    await tick()
    revealTest()
  }

  /** Tampilkan hasil uji di area form yang bisa digulir; dipanggil lagi setelah animasi muncul. */
  const revealTest = (): void => testBox?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })

  async function submit(event: SubmitEvent): Promise<void> {
    event.preventDefault()
    saveTried = true
    if (passwordMissing) return
    saving = true
    const input = buildInput()
    const saved = await attempt(
      () => inventory.saveHost(input),
      host ? t('Host diperbarui.') : t('Host ditambahkan.')
    )
    saving = false
    if (saved) {
      // Host lain dengan key yang sama ikut terbuka, jadi ikut dicoba ulang.
      for (const h of inventory.hosts) {
        if (
          h.id === saved.id ||
          (saved.privateKeyPath && h.privateKeyPath === saved.privateKeyPath)
        )
          monitoring.retry(h.id)
      }
      onclose()
    }
  }
</script>

<Modal
  open
  title={host ? t('Edit {name}', { name: host.name }) : t('Tambah host')}
  description={t('Server target yang dikelola lewat Ansible.')}
  size="lg"
  {onclose}
>
  <form
    id="host-form"
    class="flex flex-col divide-y divide-border *:py-5 *:first:pt-1 *:last:pb-1"
    onsubmit={submit}
  >
    <FormSection title={t('Server')} icon="server">
      <div class="grid gap-4 sm:grid-cols-2">
        <Input
          label={t('Nama')}
          placeholder="web-01"
          bind:value={form.name}
          required
          hint={t('Alias host di inventory.')}
        />
        <Input
          label={t('Alamat')}
          placeholder="192.168.1.10"
          bind:value={form.address}
          required
          mono
          hint={t('IP atau hostname.')}
        />
      </div>
    </FormSection>

    <FormSection title={t('Akses SSH')} icon="key">
      <div class="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-4">
        <Input
          label={t('User SSH')}
          placeholder="root"
          bind:value={form.user}
          hint={t('Kosongkan untuk user default.')}
        />
        <Input label={t('Port')} type="number" min="1" max="65535" bind:value={form.port} />
      </div>

      <Field label={t('Cara login')} hint={t(authHints[authMethod])}>
        <Tabs
          tabs={authTabs}
          bind:active={() => authMethod, (value) => (form.authMethod = value)}
          class="self-start"
        />
      </Field>

      {#if authMethod === 'key' && noKeys && !keyPath}
        <div transition:slide={{ duration: 160 }}>
          <Alert tone="info" icon="key">
            {t('Belum ada SSH key di komputer ini. Bila server memakai login password, pilih')}
            <button
              type="button"
              class="font-medium text-primary-400 underline-offset-2 hover:underline"
              onclick={() => (form.authMethod = 'password')}
            >
              {t('Password')}
            </button>.
          </Alert>
        </div>
      {/if}

      {#if usesKey}
        <div transition:slide={{ duration: 160 }}>
          <SshKeyPicker
            label={t('Private key (opsional)')}
            bind:value={form.privateKeyPath}
            placeholder={t('Kosongkan untuk key di control node')}
            hint={t(
              'Key di komputer ini, format OpenSSH atau PuTTY (.ppk). Saat run, key diunggah sementara ke control node lalu dihapus.'
            )}
          />
        </div>
      {/if}

      {#if showPassphrase}
        <div class="flex flex-col gap-3" transition:slide={{ duration: 160 }}>
          {#if locked}
            <Alert tone="warning" icon="lock">
              {t('Key')} <span class="font-mono">{keyFile}</span>
              {t(
                'dikunci passphrase. Tanpa passphrase, Seasible tidak bisa login ke host ini untuk monitoring maupun run.'
              )}
            </Alert>
          {/if}
          <SecretInput
            autofocus={focus === 'passphrase'}
            label={t('Passphrase key')}
            placeholder={encrypted ? t('Wajib untuk key ini') : t('Opsional')}
            bind:value={passphrase}
            {stored}
            onclear={() => (clearPassphrase = true)}
            hint={passphraseHint}
          />
        </div>
      {/if}

      {#if usesPassword}
        <div class="flex flex-col gap-3" transition:slide={{ duration: 160 }}>
          <SecretInput
            autofocus={focus === 'password'}
            label={authMethod === 'both' ? t('Password SSH (cadangan)') : t('Password SSH')}
            placeholder={authMethod === 'password'
              ? t('Wajib untuk login password')
              : t('Opsional')}
            bind:value={password}
            stored={passwordStored}
            onclear={() => (clearPassword = true)}
            error={passwordMissing && saveTried ? t('Isi password login SSH.') : undefined}
            hint={passwordStored
              ? t('Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti.')
              : t('Password user {user} di server ini. Disimpan terenkripsi di komputer ini.', {
                  user: form.user.trim() || 'SSH'
                })}
          />
          {#if !isRoot && !useSu}
            <Checkbox
              bind:checked={sudoFromLogin}
              label={t('Pakai password ini juga untuk sudo')}
              description={t('Biasanya password sudo sama dengan password login user ini.')}
            />
          {/if}
        </div>
      {/if}

      {#if !isRoot}
        <div class="flex flex-col gap-3">
          <Select
            label={t('Cara menjadi root')}
            options={becomeOptions}
            bind:value={form.becomeMethod}
            hint={t(
              'Dipakai saat memasang paket, mengatur service, database, dan perintah sebagai root.'
            )}
          />
          {#if sudoAccess === 'nopasswd' && !useSu}
            <Alert tone="success" icon="check">
              {t(
                'User ini sudah bisa sudo tanpa password, jadi akses root langsung jalan. Password di bawah tidak wajib dan hanya dipakai bila suatu saat sudo memintanya.'
              )}
            </Alert>
          {:else if sudoAccess === 'none' && !useSu}
            <Alert tone="warning" icon="shield">
              {t('User ini tidak punya sudo. Pilih')} <b>{t('su ke root')}</b>
              {t('lalu isi password root supaya Seasible tetap bisa bekerja sebagai root.')}
            </Alert>
          {:else if (sudoAsks || useSu) && !sudoStored && !sudoPassword && !sudoLinked}
            <Alert tone="warning" icon="shield">
              {useSu
                ? t(
                    'su ke root meminta password. Tanpa password ini, pemasangan paket, database, dan workflow akan gagal karena butuh akses root.'
                  )
                : t(
                    'Sudo di host ini meminta password. Tanpa password ini, pemasangan paket, database, dan workflow akan gagal karena butuh akses root.'
                  )}
            </Alert>
          {/if}
          {#if !sudoLinked}
            <SecretInput
              autofocus={focus === 'sudo'}
              label={useSu ? t('Password root') : t('Password sudo')}
              placeholder={sudoAsks || useSu ? t('Wajib untuk host ini') : t('Opsional')}
              bind:value={sudoPassword}
              stored={sudoStored}
              onclear={() => (clearSudo = true)}
              hint={sudoStored
                ? t(
                    'Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti, misalnya setelah mengganti cara menjadi root.'
                  )
                : useSu
                  ? t('Password akun root di server ini. Disimpan terenkripsi di komputer ini.')
                  : t('Password user ini untuk sudo. Kosongkan bila sudo tanpa password.')}
            />
          {/if}
        </div>
      {/if}

      {#if testResult}
        <div bind:this={testBox} transition:slide={{ duration: 160 }} onintroend={revealTest}>
          <Alert
            tone={!testResult.ok ? 'danger' : testWarns ? 'warning' : 'success'}
            icon={testResult.ok ? 'plug' : undefined}
            title={testResult.ok ? testResult.message : t('Gagal terhubung')}
          >
            {#if testResult.ok}
              {#if testDetails}<span class="font-mono text-xs">{testDetails}</span>{/if}
            {:else}
              {testResult.message}
            {/if}
          </Alert>
        </div>
      {/if}
    </FormSection>

    <FormSection title={t('Lainnya')} icon="layers">
      <CheckboxGroup
        label={t('Group')}
        options={groupOptions}
        bind:selected={form.groupIds}
        emptyText={t('Belum ada group. Buat di tab Group.')}
      />

      <KeyValueEditor label={t('Variabel host')} bind:value={form.vars} />

      <Textarea
        label={t('Catatan')}
        placeholder={t('Misalnya: server produksi, hubungi tim A sebelum restart.')}
        bind:value={form.notes}
        rows={2}
      />
    </FormSection>
  </form>

  {#snippet footer()}
    <Button
      icon="plug"
      class="mr-auto"
      loading={testing}
      disabled={saving}
      onclick={testConnection}
      tooltip={t('Coba login SSH dengan isian form ini tanpa menyimpan')}
    >
      {t('Test koneksi')}
    </Button>
    <Button variant="ghost" onclick={onclose}>{t('Batal')}</Button>
    <Button variant="primary" type="submit" form="host-form" icon="save" loading={saving}>
      {t('Simpan')}
    </Button>
  {/snippet}
</Modal>
