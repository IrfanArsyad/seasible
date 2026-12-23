<script lang="ts">
  import { tk } from '@shared/i18n'
  import { t } from '../../../i18n/index.svelte'
  import { onMount, untrack } from 'svelte'
  import { envVarNameProblem } from '@shared/env-vars'
  import type { PlaybookEnvironment } from '@shared/types'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { playbooks } from '../../../stores/playbooks.svelte'
  import { attempt } from '../../../utils/action'
  import { Alert, Button, EmptyState, Icon, Input, Modal, SecretInput, Switch } from '../../ui'

  interface Props {
    /** Environment yang langsung dibuka. */
    initialId?: string | null
    onclose: () => void
  }

  let { initialId = null, onclose }: Props = $props()

  const DESCRIPTION = tk(
    'Variabel untuk playbook, misalnya production dan staging. Pakai di playbook sebagai {{ nama_variabel }} lalu pilih environment saat menjalankan.'
  )

  interface DraftVariable {
    key: number
    id?: string
    name: string
    secret: boolean
    value: string
    /** Rahasia yang sudah punya nilai tersimpan. */
    stored: boolean
  }

  let open = $state(true)
  let selectedId = $state<string | null>(untrack(() => initialId))
  let creating = $state(false)
  let name = $state('')
  let variables = $state<DraftVariable[]>([])
  let snapshot = $state('')
  let saving = $state(false)
  let nextKey = 0

  const current = $derived(playbooks.environments.find((e) => e.id === selectedId) ?? null)
  const editing = $derived(creating || current !== null)
  const dirty = $derived(editing && serialize() !== snapshot)
  const problems = $derived(
    variables.map((v, i) => {
      if (!v.name.trim() && !v.value) return null
      const problem = envVarNameProblem(v.name.trim())
      if (problem) return t(problem)
      if (variables.findIndex((o) => o.name.trim() === v.name.trim()) !== i)
        return t('Nama ini sudah dipakai di atas.')
      return null
    })
  )
  const canSave = $derived(
    editing && Boolean(name.trim()) && problems.every((p) => !p) && dirty && !saving
  )

  onMount(async () => {
    await attempt(() => playbooks.loadEnvironments())
    const first =
      playbooks.environments.find((e) => e.id === initialId) ?? playbooks.environments[0]
    if (first) load(first)
  })

  function serialize(): string {
    return JSON.stringify({
      name,
      variables: variables.map((v) => [v.name, v.secret, v.value])
    })
  }

  function load(env: PlaybookEnvironment | null): void {
    creating = env === null
    selectedId = env?.id ?? null
    name = env?.name ?? ''
    variables = (env?.variables ?? []).map((v) => ({
      key: nextKey++,
      id: v.id,
      name: v.name,
      secret: v.secret,
      value: v.value,
      stored: v.secret && v.hasValue
    }))
    if (env === null) variables = [blank()]
    snapshot = env === null ? '' : serialize()
  }

  function blank(secret = false): DraftVariable {
    return { key: nextKey++, name: '', secret, value: '', stored: false }
  }

  async function select(env: PlaybookEnvironment | null): Promise<void> {
    if (dirty && !(await discard())) return
    load(env)
  }

  function discard(): Promise<boolean> {
    return confirmDialog.ask({
      title: t('Buang perubahan?'),
      message: t('Perubahan environment ini belum disimpan.'),
      confirmLabel: t('Buang'),
      danger: true
    })
  }

  async function save(): Promise<void> {
    if (!canSave) return
    saving = true
    const saved = await attempt(
      () =>
        playbooks.saveEnvironment({
          id: current?.id,
          name: name.trim(),
          variables: variables
            .filter((v) => v.name.trim())
            .map((v) => ({ id: v.id, name: v.name.trim(), secret: v.secret, value: v.value }))
        }),
      t('Environment disimpan.')
    )
    saving = false
    if (saved) load(saved)
  }

  async function remove(): Promise<void> {
    if (!current) return
    const ok = await confirmDialog.ask({
      title: t('Hapus environment {name}?', { name: current.name }),
      message: t(
        'Semua variabel dan rahasianya ikut dihapus. Playbook yang memakainya perlu environment lain.'
      ),
      confirmLabel: t('Hapus'),
      danger: true
    })
    if (!ok) return
    const id = current.id
    if (
      await attempt(
        () => playbooks.removeEnvironment(id).then(() => true),
        t('Environment dihapus.')
      )
    )
      load(playbooks.environments[0] ?? null)
  }

  async function close(): Promise<void> {
    // Esc atau klik di luar sudah menutup dialog: buka lagi bila perubahan batal dibuang.
    if (dirty && !(await discard())) {
      open = true
      return
    }
    open = false
    onclose()
  }
</script>

<Modal bind:open title="Environment" description={t(DESCRIPTION)} size="xl" onclose={close}>
  <div class="grid min-h-[420px] grid-cols-[180px_1fr] gap-4">
    <div class="flex flex-col gap-1 border-r border-border pr-3">
      {#each playbooks.environments as env (env.id)}
        <button
          type="button"
          class={[
            'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] transition-colors',
            env.id === selectedId && !creating
              ? 'bg-primary-500/12 text-primary-300'
              : 'text-zinc-300 hover:bg-white/[0.05]'
          ]}
          onclick={() => select(env)}
        >
          <Icon name="layers" size={13} class="shrink-0 text-violet-400" />
          <span class="min-w-0 flex-1 truncate">{env.name}</span>
          <span class="text-[11px] text-zinc-500">{env.variables.length}</span>
        </button>
      {/each}
      {#if creating}
        <div
          class="flex items-center gap-2 rounded-md bg-primary-500/12 px-2 py-1.5 text-[13px] text-primary-300"
        >
          <Icon name="plus" size={13} />
          <span class="truncate">{name.trim() || t('Environment baru')}</span>
        </div>
      {/if}
      <Button
        size="sm"
        variant="ghost"
        icon="plus"
        class="mt-1 justify-start"
        onclick={() => select(null)}
      >
        {t('Environment baru')}
      </Button>
    </div>

    <div class="flex min-w-0 flex-col gap-3">
      {#if editing}
        <Input label={t('Nama environment')} placeholder="production" bind:value={name} />
        <div class="flex items-center justify-between">
          <p class="text-xs font-medium text-zinc-300">{t('Variabel')}</p>
          <div class="flex gap-1">
            <Button size="sm" variant="ghost" icon="plus" onclick={() => variables.push(blank())}>
              {t('Variabel')}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              icon="lock"
              onclick={() => variables.push(blank(true))}
            >
              {t('Rahasia')}
            </Button>
          </div>
        </div>
        {#if variables.length}
          <div
            class="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto_auto] items-start gap-x-2 gap-y-2"
          >
            <span class="text-[11px] text-zinc-500">{t('Nama')}</span>
            <span class="text-[11px] text-zinc-500">{t('Nilai')}</span>
            <span class="text-[11px] text-zinc-500">{t('Rahasia')}</span>
            <span></span>
            {#each variables as variable, i (variable.key)}
              <Input
                placeholder="db_password"
                bind:value={variable.name}
                error={problems[i] ?? undefined}
                mono
              />
              {#if variable.secret}
                <SecretInput
                  bind:value={variable.value}
                  stored={variable.stored}
                  placeholder={variable.stored
                    ? t('Tersimpan. Isi untuk mengganti')
                    : t('Nilai rahasia')}
                />
              {:else}
                <Input placeholder={t('nilai')} bind:value={variable.value} mono />
              {/if}
              <div class="flex h-8 items-center">
                <Switch
                  label={t('Rahasia')}
                  hideLabel
                  bind:checked={variable.secret}
                  onchange={(on) => {
                    // Rahasia tersimpan tidak bisa dibaca balik: jadikan biasa berarti isi ulang.
                    if (!on && variable.stored) {
                      variable.stored = false
                      variable.value = ''
                    }
                  }}
                />
              </div>
              <Button
                size="icon-sm"
                variant="ghost"
                icon="trash"
                tooltip={t('Hapus variabel')}
                class="mt-0.5"
                onclick={() => variables.splice(i, 1)}
              />
            {/each}
          </div>
        {:else}
          <p class="text-xs text-zinc-500">{t('Belum ada variabel.')}</p>
        {/if}
        <Alert tone="info" icon="shieldCheck" class="mt-auto">
          {t(
            'Nilai rahasia dienkripsi oleh sistem operasi, tidak pernah ditampilkan lagi, tidak terlihat oleh Asisten AI, dan disensor dari log run. Saat run, nilainya dikirim sebagai file sementara yang dihapus setelah selesai.'
          )}
        </Alert>
      {:else}
        <EmptyState
          icon="lock"
          title={t('Belum ada environment')}
          description={t(
            'Buat environment untuk menyimpan variabel seperti alamat database, dan rahasia seperti password atau token.'
          )}
        >
          {#snippet action()}
            <Button variant="primary" icon="plus" onclick={() => select(null)}>
              {t('Environment baru')}
            </Button>
          {/snippet}
        </EmptyState>
      {/if}
    </div>
  </div>

  {#snippet footer()}
    {#if current && !creating}
      <Button variant="ghost" icon="trash" class="mr-auto" onclick={remove}>
        {t('Hapus environment')}
      </Button>
    {/if}
    <Button variant="ghost" onclick={close}>{t('Tutup')}</Button>
    {#if editing}
      <Button variant="primary" icon="save" loading={saving} disabled={!canSave} onclick={save}>
        {t('Simpan')}
      </Button>
    {/if}
  {/snippet}
</Modal>
