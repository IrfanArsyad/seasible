<script lang="ts">
  import { onMount } from 'svelte'
  import { slide } from 'svelte/transition'
  import { tk } from '@shared/i18n'
  import type { HostInput, SshConfigHost } from '@shared/types'
  import { HOST_ALIAS } from '@shared/validation'
  import { t } from '../../../i18n/index.svelte'
  import { inventory } from '../../../stores/inventory.svelte'
  import { ssh } from '../../../stores/ssh.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import {
    Alert,
    Badge,
    Button,
    Checkbox,
    CheckboxGroup,
    EmptyState,
    Icon,
    Modal,
    SecretInput,
    Spinner
  } from '../../ui'

  let { onclose }: { onclose: () => void } = $props()

  let entries = $state<SshConfigHost[] | null>(null)
  let selected = $state<string[]>([])
  let groupIds = $state<string[]>([])
  let useKeys = $state(true)
  let importing = $state(false)
  /** Passphrase per path key. Satu isian dipakai semua host yang memakai key itu. */
  let passphrases = $state<Record<string, string>>({})

  /** Alasan sebuah entri tidak bisa diimport, atau null bila bisa. */
  function blocker(entry: SshConfigHost): string | null {
    if (!HOST_ALIAS.test(entry.alias)) return tk('nama tidak valid')
    if (inventory.hosts.some((h) => h.name === entry.alias)) return tk('sudah ada')
    return null
  }

  const encryptedKey = (entry: SshConfigHost): boolean =>
    Boolean(entry.identityFile && ssh.findKey(entry.identityFile)?.encrypted)

  const keyName = (path: string): string => path.split(/[\\/]/).pop() ?? path

  const importable = $derived((entries ?? []).filter((e) => !blocker(e)))

  /** Key ber-passphrase yang dipakai host terpilih, beserta jumlah host-nya. */
  const lockedKeys = $derived.by(() => {
    if (!useKeys) return []
    const counts: Record<string, number> = {}
    for (const entry of entries ?? []) {
      if (!selected.includes(entry.alias) || !encryptedKey(entry)) continue
      counts[entry.identityFile] = (counts[entry.identityFile] ?? 0) + 1
    }
    return Object.entries(counts).map(([path, hosts]) => ({ path, hosts }))
  })
  const groupOptions = $derived(inventory.groups.map((g) => ({ value: g.id, label: g.name })))

  onMount(async () => {
    void attempt(() => ssh.loadKeys())
    entries = (await attempt(() => ssh.readConfig())) ?? []
    selected = importable.map((e) => e.alias)
  })

  function toggle(alias: string, on: boolean): void {
    selected = on ? [...selected, alias] : selected.filter((a) => a !== alias)
  }

  async function submit(): Promise<void> {
    const chosen = (entries ?? []).filter((e) => selected.includes(e.alias))
    const inputs: HostInput[] = chosen.map((e) => ({
      name: e.alias,
      address: e.hostName,
      port: e.port,
      user: e.user,
      groupIds,
      vars: {},
      notes: 'Diimport dari ~/.ssh/config',
      privateKeyPath: useKeys ? e.identityFile : '',
      passphrase: useKeys ? passphrases[e.identityFile] || undefined : undefined
    }))

    importing = true
    const result = await attempt(() => inventory.importHosts(inputs))
    importing = false
    if (!result) return

    const needPassphrase = useKeys
      ? chosen.filter((e) => encryptedKey(e) && !passphrases[e.identityFile]).length
      : 0
    toast.success(
      t('{n} host diimport.', { n: result.imported }),
      needPassphrase
        ? t('{n} host memakai key ber-passphrase. Isi passphrase lewat Edit host.', {
            n: needPassphrase
          })
        : undefined
    )
    for (const skip of result.skipped)
      toast.error(t('{name} dilewati: {reason}', { name: skip.name, reason: skip.reason }))
    onclose()
  }
</script>

<Modal
  open
  title={t('Import dari SSH config')}
  description={t('Host dari file .ssh/config di komputer ini. File tidak diubah.')}
  size="lg"
  {onclose}
>
  {#if entries === null}
    <div class="flex justify-center py-10 text-zinc-500"><Spinner size={22} /></div>
  {:else if entries.length === 0}
    <EmptyState
      icon="key"
      title={t('Tidak ada host')}
      description={t('File .ssh/config tidak ditemukan atau tidak berisi entri Host.')}
    />
  {:else}
    <div class="flex flex-col gap-5">
      <div class="overflow-x-auto rounded-lg border border-border">
        <table class="w-full text-left text-sm">
          <thead class="bg-white/[0.02] text-xs text-zinc-500">
            <tr>
              <th class="w-10 px-3 py-2.5">
                <Checkbox
                  aria-label={t('Pilih semua')}
                  checked={importable.length > 0 && selected.length === importable.length}
                  indeterminate={selected.length > 0 && selected.length < importable.length}
                  disabled={importable.length === 0}
                  onchange={(on) => (selected = on ? importable.map((x) => x.alias) : [])}
                />
              </th>
              <th class="px-3 py-2.5 font-medium">{t('Host')}</th>
              <th class="px-3 py-2.5 font-medium">{t('Alamat')}</th>
              <th class="px-3 py-2.5 font-medium">{t('User')}</th>
              <th class="px-3 py-2.5 font-medium">{t('Key')}</th>
            </tr>
          </thead>
          <tbody>
            {#each entries as entry (entry.alias)}
              {@const reason = blocker(entry)}
              {@const isSelected = selected.includes(entry.alias)}
              <tr
                class={[
                  'border-t border-border transition-colors',
                  reason ? 'opacity-50' : 'hover:bg-white/[0.02]',
                  isSelected && 'bg-primary-500/[0.04]'
                ]}
              >
                <td class="px-3 py-2">
                  <Checkbox
                    aria-label={t('Pilih {name}', { name: entry.alias })}
                    disabled={Boolean(reason)}
                    checked={isSelected}
                    onchange={(on) => toggle(entry.alias, on)}
                  />
                </td>
                <td class="px-3 py-2">
                  <div class="flex items-center gap-2">
                    <span class="font-medium text-zinc-100">{entry.alias}</span>
                    {#if reason}<Badge>{t(reason)}</Badge>{/if}
                    {#if entry.proxyJump}
                      <span
                        title={t(
                          'ProxyJump tidak ikut diimport. Atur lewat variabel ansible_ssh_common_args.'
                        )}
                      >
                        <Badge tone="warning">ProxyJump</Badge>
                      </span>
                    {/if}
                  </div>
                </td>
                <td class="px-3 py-2 font-mono text-xs whitespace-nowrap text-zinc-300">
                  {entry.hostName}:{entry.port}
                </td>
                <td class="px-3 py-2 text-zinc-400">{entry.user || '-'}</td>
                <td class="max-w-48 px-3 py-2 font-mono text-xs text-zinc-500">
                  {#if entry.identityFile}
                    <span class="flex min-w-0 items-center gap-1.5" title={entry.identityFile}>
                      <span class="truncate">{keyName(entry.identityFile)}</span>
                      {#if encryptedKey(entry)}
                        <span class="shrink-0 text-amber-400" title={t('Key ber-passphrase')}>
                          <Icon name="lock" size={11} />
                        </span>
                      {/if}
                    </span>
                  {:else}
                    -
                  {/if}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>

      <Checkbox
        bind:checked={useKeys}
        label={t('Pakai IdentityFile dari config sebagai private key host')}
        description={t('Key diunggah sementara ke control node saat run, lalu dihapus.')}
      />

      {#if lockedKeys.length}
        <div transition:slide={{ duration: 160 }}>
          <Alert tone="warning" icon="lock" title={t('Passphrase key')}>
            <div class="mt-2 flex flex-col gap-3">
              {#each lockedKeys as key (key.path)}
                <SecretInput
                  label={keyName(key.path)}
                  placeholder={t('Kosongkan untuk diisi nanti lewat Edit host')}
                  bind:value={() => passphrases[key.path] ?? '', (v) => (passphrases[key.path] = v)}
                  hint={t('Dipakai {n} host. Dicek saat import, lalu disimpan terenkripsi.', {
                    n: key.hosts
                  })}
                />
              {/each}
            </div>
          </Alert>
        </div>
      {/if}

      <CheckboxGroup
        label={t('Masukkan ke group (opsional)')}
        options={groupOptions}
        bind:selected={groupIds}
      />
    </div>
  {/if}

  {#snippet footer()}
    <Button variant="ghost" onclick={onclose}>{t('Batal')}</Button>
    <Button
      variant="primary"
      icon="download"
      loading={importing}
      disabled={selected.length === 0}
      onclick={submit}
    >
      {t('Import {n} host', { n: selected.length })}
    </Button>
  {/snippet}
</Modal>
