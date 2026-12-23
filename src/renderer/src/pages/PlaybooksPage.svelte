<script lang="ts">
  import { t } from '../lib/i18n/index.svelte'
  import PlaybookGuide from '../lib/components/features/playbooks/PlaybookGuide.svelte'
  import { ansibleEditor } from '../lib/editor/ansible'
  import { onMount, untrack } from 'svelte'
  import { extractSecrets, findHardcodedSecrets, redactHardcodedSecrets } from '@shared/env-vars'
  import Page from '../lib/components/layout/Page.svelte'
  import PlaybookList from '../lib/components/features/playbooks/PlaybookList.svelte'
  import EnvironmentModal from '../lib/components/features/playbooks/EnvironmentModal.svelte'
  import PlaybookNameModal from '../lib/components/features/playbooks/PlaybookNameModal.svelte'
  import { Alert, Button, Card, CodeEditor, EmptyState, Select } from '../lib/components/ui'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { clip, providePageContext } from '../lib/stores/page-context.svelte'
  import { playbooks } from '../lib/stores/playbooks.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { runs } from '../lib/stores/runs.svelte'
  import { attempt } from '../lib/utils/action'

  const NEW_TEMPLATE = `- name: Playbook baru
  hosts: all
  become: true
  tasks:
    - name: Contoh task
      ansible.builtin.debug:
        msg: "Halo dari {{ inventory_hostname }}"
`

  let selected = $state<string | null>(null)
  let content = $state('')
  let saved = $state('')
  let saving = $state(false)
  let nameModal = $state<'create' | 'rename' | null>(null)

  const dirty = $derived(content !== saved)
  let envOpen = $state(false)
  let moving = $state(false)
  let moveTarget = $state('')
  /** Password/token yang ditulis langsung di playbook: sebaiknya dipindah ke environment. */
  const hardcoded = $derived(selected ? findHardcodedSecrets(content) : [])
  const envOptions = $derived(playbooks.environments.map((e) => ({ value: e.id, label: e.name })))

  providePageContext('playbooks', () => [
    `Daftar playbook: ${playbooks.items.map((p) => p.name).join(', ') || 'kosong'}`,
    selected
      ? `File terbuka: ${selected}${dirty ? ' (ada perubahan yang belum disimpan)' : ''}. Isi di editor (rahasia yang tertulis langsung disembunyikan):\n\`\`\`yaml\n${clip(redactHardcodedSecrets(content))}\n\`\`\``
      : 'Belum ada file yang dibuka.'
  ])

  onMount(async () => {
    await attempt(() => playbooks.load())
    void attempt(() => playbooks.loadEnvironments())
    if (!selected && !playbooks.requested && playbooks.items[0]) await open(playbooks.items[0].name)
  })

  // Buka file yang diminta dari luar halaman ini, misalnya tombol "Buka" di chat AI.
  $effect(() => {
    const name = playbooks.requested
    if (!name) return
    playbooks.requested = null
    untrack(() => void open(name))
  })

  // AI mengubah file yang sedang terbuka: muat ulang bila belum ada perubahan di editor.
  $effect(() => {
    const { name, n } = playbooks.externalChange
    if (!n) return
    untrack(() => {
      if (name === selected && !dirty) void open(name)
    })
  })

  async function open(name: string): Promise<void> {
    if (dirty && !(await confirmDiscard())) return
    const file = await attempt(() => playbooks.read(name))
    if (!file) return
    selected = file.name
    content = saved = file.content
  }

  function confirmDiscard(): Promise<boolean> {
    return confirmDialog.ask({
      title: t('Buang perubahan?'),
      message: t('Perubahan yang belum disimpan akan hilang.'),
      confirmLabel: t('Buang'),
      danger: true
    })
  }

  async function save(): Promise<void> {
    if (!selected || !dirty) return
    saving = true
    const ok = await attempt(
      () => playbooks.save({ name: selected!, content }, selected!),
      t('Playbook disimpan.')
    )
    saving = false
    if (ok) saved = content
  }

  async function create(name: string): Promise<boolean> {
    const ok = await attempt(
      () => playbooks.save({ name, content: NEW_TEMPLATE }),
      t('Playbook dibuat.')
    )
    if (!ok) return false
    selected = name
    content = saved = NEW_TEMPLATE
    return true
  }

  async function rename(name: string): Promise<boolean> {
    if (!selected) return false
    const ok = await attempt(
      () => playbooks.save({ name, content }, selected!),
      t('Playbook di-rename.')
    )
    if (!ok) return false
    selected = name
    saved = content
    return true
  }

  async function remove(): Promise<void> {
    if (!selected) return
    const ok = await confirmDialog.ask({
      title: t('Hapus playbook?'),
      message: t('File {name} akan dihapus permanen.', { name: selected }),
      confirmLabel: t('Hapus'),
      danger: true
    })
    if (!ok) return
    if (await attempt(() => playbooks.remove(selected!).then(() => true), t('Playbook dihapus.'))) {
      selected = null
      content = saved = ''
    }
  }

  /**
   * Pindahkan rahasia yang tertulis langsung ke environment sebagai Rahasia terenkripsi,
   * ganti nilainya di playbook dengan {{ variabel }}, lalu simpan playbook-nya.
   */
  async function moveSecrets(): Promise<void> {
    if (!selected) return
    moving = true
    await attempt(() => playbooks.loadEnvironments())
    const env =
      playbooks.environments.find((e) => e.id === moveTarget) ?? playbooks.environments[0] ?? null
    const { content: next, variables: found } = extractSecrets(
      content,
      new Set(env?.variables.map((v) => v.name) ?? [])
    )
    const file = selected
    const envName = env?.name ?? 'default'
    const ok =
      found.length > 0 &&
      (await attempt(
        async () => {
          await playbooks.saveEnvironment({
            id: env?.id,
            name: envName,
            variables: [
              ...(env?.variables ?? []).map((v) => ({
                id: v.id,
                name: v.name,
                secret: v.secret,
                value: v.secret ? '' : v.value
              })),
              ...found.map((f) => ({ name: f.name, secret: true, value: f.value }))
            ]
          })
          await playbooks.save({ name: file, content: next }, file)
          return true
        },
        t('{n} rahasia dipindahkan ke environment {env}. Pilih environment itu saat menjalankan.', {
          n: found.length,
          env: envName
        })
      ))
    moving = false
    if (ok) {
      content = saved = next
      const target = playbooks.environments.find((e) => e.name === envName)
      if (target) runs.draft.environment = target.id
    }
  }

  function runSelected(): void {
    if (!selected) return
    runs.prefill({ playbook: selected })
    router.go('runs')
  }

  /** Fitur editor khusus Ansible: warna modul/Jinja, saran otomatis, dan cek error. */
  const ansibleExtensions = ansibleEditor(t)
  let editor = $state<CodeEditor | null>(null)
  let guideOpen = $state(localStorage.getItem('seasible.playbook-guide') !== '0')
  function setGuide(open: boolean): void {
    guideOpen = open
    localStorage.setItem('seasible.playbook-guide', open ? '1' : '0')
  }
</script>

<Page title={t('Playbooks')} description={t('Tulis dan kelola playbook Ansible.')} layout="fill">
  {#snippet actions()}
    <Button icon="lock" onclick={() => (envOpen = true)}>Environment</Button>
    <Button icon="folder" onclick={() => attempt(() => playbooks.openFolder())}>
      {t('Buka folder')}
    </Button>
    <Button variant="primary" icon="plus" onclick={() => (nameModal = 'create')}>
      {t('Playbook baru')}
    </Button>
  {/snippet}

  <div class="grid min-h-0 flex-1 grid-cols-[220px_minmax(0,1fr)] gap-4">
    <Card padded={false} class="overflow-y-auto">
      <PlaybookList items={playbooks.items} {selected} onselect={open} />
    </Card>

    <Card padded={false} class="min-h-0">
      {#if selected}
        <div class="flex h-full min-h-0 flex-col">
          <div
            class="flex flex-wrap items-center justify-between gap-3 border-b border-border px-4 py-2.5"
          >
            <div class="flex items-center gap-2">
              <span class="font-mono text-xs text-zinc-200">{selected}</span>
              {#if dirty}<span class="text-[11px] text-amber-400">{t('belum disimpan')}</span>{/if}
            </div>
            <div class="flex gap-2">
              <Button
                size="sm"
                variant="ghost"
                icon="pencil"
                onclick={() => (nameModal = 'rename')}
              >
                {t('Rename')}
              </Button>
              <Button size="sm" variant="ghost" icon="trash" onclick={remove}>{t('Hapus')}</Button>
              <Button
                size="sm"
                variant={guideOpen ? 'soft' : 'ghost'}
                icon="book"
                aria-pressed={guideOpen}
                onclick={() => setGuide(!guideOpen)}
              >
                {t('Panduan')}
              </Button>
              <Button size="sm" icon="play" onclick={runSelected}>{t('Jalankan')}</Button>
              <Button
                size="sm"
                variant="primary"
                icon="save"
                loading={saving}
                disabled={!dirty}
                onclick={save}
              >
                {t('Simpan')}
              </Button>
            </div>
          </div>
          {#if hardcoded.length}
            <Alert
              tone="warning"
              icon="lock"
              class="mx-3 mt-3"
              title={t('Ada rahasia yang ditulis langsung')}
            >
              {hardcoded
                .slice(0, 4)
                .map((s) => t('baris {line} ({key})', { line: s.line, key: s.key }))
                .join(', ')}{hardcoded.length > 4
                ? t(', dan {n} lagi', { n: hardcoded.length - 4 })
                : ''}. {t(
                'File playbook tersimpan polos dan bisa ikut terbaca. Pindahkan ke environment supaya terenkripsi dan disensor dari log.'
              )}
              {#snippet action()}
                <div class="flex items-center gap-2">
                  {#if envOptions.length > 1}
                    <Select
                      options={envOptions}
                      bind:value={moveTarget}
                      placeholder={t('Pilih environment')}
                      class="w-40"
                    />
                  {/if}
                  <Button
                    size="sm"
                    variant="soft"
                    icon="lock"
                    loading={moving}
                    onclick={moveSecrets}
                  >
                    {envOptions.length > 1
                      ? t('Pindahkan')
                      : t('Pindahkan ke {env}', {
                          env: playbooks.environments[0]?.name ?? t('environment default')
                        })}
                  </Button>
                </div>
              {/snippet}
            </Alert>
          {/if}
          <div class="flex min-h-0 flex-1">
            <div class="min-h-0 min-w-0 flex-1 p-3">
              <CodeEditor
                bind:this={editor}
                bind:value={content}
                onsave={save}
                extensions={ansibleExtensions}
              />
            </div>
            {#if guideOpen}
              <PlaybookGuide
                oninsert={(text) => editor?.insertBlock(text)}
                onclose={() => setGuide(false)}
              />
            {/if}
          </div>
        </div>
      {:else}
        <EmptyState
          icon="file"
          title={t('Pilih playbook')}
          description={t('Pilih playbook di kiri, atau buat yang baru.')}
        />
      {/if}
    </Card>
  </div>
</Page>

{#if envOpen}
  <EnvironmentModal onclose={() => (envOpen = false)} />
{/if}

{#if nameModal === 'create'}
  <PlaybookNameModal
    title={t('Playbook baru')}
    confirmLabel={t('Buat')}
    onsubmit={create}
    onclose={() => (nameModal = null)}
  />
{:else if nameModal === 'rename' && selected}
  <PlaybookNameModal
    title={t('Rename playbook')}
    initialName={selected}
    confirmLabel={t('Rename')}
    onsubmit={rename}
    onclose={() => (nameModal = null)}
  />
{/if}
