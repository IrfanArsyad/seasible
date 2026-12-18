<script lang="ts">
  import type { AiSkill, AiSkillSummary } from '@shared/types'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { skills } from '../../../stores/skills.svelte'
  import { toast } from '../../../stores/toast.svelte'
  import { attempt } from '../../../utils/action'
  import { Badge, Button, EmptyState, Input, Modal, Spinner, Textarea } from '../../ui'
  import AiText from './AiText.svelte'

  let { open = $bindable(false) }: { open?: boolean } = $props()

  const TEMPLATE = `## Kapan dipakai
-

## Cek cepat (hanya baca)
\`\`\`bash

\`\`\`

## Langkah

## Masalah umum
- gejala → penyebab → perbaikan

## Verifikasi
`

  let query = $state('')
  let selected = $state<AiSkill | null>(null)
  let loading = $state(false)
  let saving = $state(false)
  /** Mode sunting: null berarti hanya melihat. */
  let draft = $state<{
    name: string
    title: string
    description: string
    tags: string
    content: string
    isNew: boolean
  } | null>(null)

  const filtered = $derived.by(() => {
    const q = query.trim().toLowerCase()
    if (!q) return skills.list
    return skills.list.filter((s) =>
      `${s.name} ${s.title} ${s.description} ${s.tags.join(' ')}`.toLowerCase().includes(q)
    )
  })
  const custom = $derived(filtered.filter((s) => s.source === 'custom'))
  const builtin = $derived(filtered.filter((s) => s.source === 'builtin'))

  $effect(() => {
    if (open && !skills.loaded) void attempt(() => skills.load())
  })

  async function pick(item: AiSkillSummary): Promise<void> {
    if (draft && !(await discard())) return
    draft = null
    loading = true
    try {
      selected = await skills.get(item.name)
    } finally {
      loading = false
    }
  }

  async function discard(): Promise<boolean> {
    return confirmDialog.ask({
      title: 'Buang perubahan?',
      message: 'Perubahan skill yang belum disimpan akan hilang.',
      confirmLabel: 'Buang',
      danger: true
    })
  }

  function create(): void {
    selected = null
    draft = { name: '', title: '', description: '', tags: '', content: TEMPLATE, isNew: true }
  }

  function edit(skill: AiSkill): void {
    draft = {
      name: skill.name,
      title: skill.title,
      description: skill.description,
      tags: skill.tags.join(', '),
      content: skill.content,
      isNew: false
    }
  }

  async function save(): Promise<void> {
    if (!draft) return
    saving = true
    const input = {
      name: draft.name.trim().toLowerCase(),
      title: draft.title,
      description: draft.description,
      tags: draft.tags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
      content: draft.content
    }
    const saved = await attempt(() => skills.save(input))
    saving = false
    if (!saved) return
    draft = null
    selected = await skills.get(saved.name)
    toast.success(`Skill "${saved.title}" tersimpan. Asisten memakainya mulai pesan berikutnya.`)
  }

  async function remove(skill: AiSkill): Promise<void> {
    const ok = await confirmDialog.ask({
      title: skill.overrides ? 'Kembalikan ke bawaan?' : 'Hapus skill?',
      message: skill.overrides
        ? `Perubahan pada "${skill.title}" dihapus dan skill bawaan dipakai lagi.`
        : `"${skill.title}" dihapus dari komputer ini.`,
      confirmLabel: skill.overrides ? 'Kembalikan' : 'Hapus',
      danger: true
    })
    if (!ok) return
    const done = await attempt(async () => {
      await skills.remove(skill.name)
      return true
    })
    if (!done) return
    selected = skill.overrides ? await skills.get(skill.name) : null
  }
</script>

{#snippet item(s: AiSkillSummary)}
  <button
    type="button"
    class={[
      'flex w-full flex-col gap-0.5 rounded-md px-2.5 py-1.5 text-left transition-colors',
      selected?.name === s.name && !draft?.isNew
        ? 'bg-primary-500/12 text-zinc-50'
        : 'text-zinc-300 hover:bg-white/[0.05]'
    ]}
    onclick={() => pick(s)}
  >
    <span class="flex items-center gap-1.5 text-[13px] font-medium">
      <span class="min-w-0 truncate">{s.title}</span>
      {#if s.overrides}<span class="text-[10px] text-amber-400">diubah</span>{/if}
    </span>
    <span class="line-clamp-2 text-[11.5px] leading-snug text-zinc-500">{s.description}</span>
  </button>
{/snippet}

<Modal
  bind:open
  title="Skill asisten"
  description="Runbook sysadmin dan DevOps yang dibaca asisten sebelum memasang, mengonfigurasi, atau mendiagnosa. Tambahkan skill sendiri untuk aplikasi atau kebiasaan server Anda."
  size="xl"
>
  <div class="grid h-[min(64vh,640px)] min-h-0 grid-cols-[260px_1fr] gap-4">
    <div class="flex min-h-0 flex-col gap-2">
      <div class="flex gap-2">
        <Input bind:value={query} icon="search" placeholder="Cari skill…" class="flex-1" />
        <Button icon="plus" size="icon" variant="soft" onclick={create} aria-label="Skill baru" />
      </div>
      <div class="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
        {#if !skills.loaded}
          <div class="flex justify-center py-6"><Spinner /></div>
        {:else}
          {#if custom.length}
            <p
              class="px-2.5 pt-1 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase"
            >
              Buatan sendiri · {custom.length}
            </p>
            {#each custom as s (s.name)}{@render item(s)}{/each}
          {/if}
          {#if builtin.length}
            <p
              class="px-2.5 pt-3 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase"
            >
              Bawaan · {builtin.length}
            </p>
            {#each builtin as s (s.name)}{@render item(s)}{/each}
          {/if}
          {#if !filtered.length}
            <p class="px-2.5 py-4 text-xs text-zinc-500">Tidak ada skill yang cocok.</p>
          {/if}
        {/if}
      </div>
    </div>

    <div class="flex min-h-0 min-w-0 flex-col rounded-lg border border-border">
      {#if draft}
        <div class="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-4">
          <div class="grid grid-cols-2 gap-3">
            <Input
              label="Nama"
              bind:value={draft.name}
              mono
              disabled={!draft.isNew}
              placeholder="app-playrent"
              hint={draft.isNew ? 'Huruf kecil, angka, dan minus.' : undefined}
            />
            <Input label="Judul" bind:value={draft.title} placeholder="Aplikasi Playrent" />
          </div>
          <Input
            label="Kapan dipakai"
            bind:value={draft.description}
            placeholder="Deploy, restart, dan error aplikasi Playrent di server produksi."
            hint="Satu kalimat berisi kata kunci gejala; asisten memilih skill dari kalimat ini."
          />
          <Input label="Tag" bind:value={draft.tags} placeholder="laravel, queue, 500" />
          <Textarea label="Isi (Markdown)" bind:value={draft.content} rows={14} mono />
        </div>
        <div class="flex justify-end gap-2 border-t border-border px-4 py-3">
          <Button variant="ghost" onclick={() => (draft = null)}>Batal</Button>
          <Button variant="primary" icon="save" loading={saving} onclick={save}>
            Simpan skill
          </Button>
        </div>
      {:else if loading}
        <div class="flex flex-1 items-center justify-center"><Spinner /></div>
      {:else if selected}
        {@const skill = selected}
        <div class="flex items-start gap-3 border-b border-border px-4 py-3">
          <div class="min-w-0 flex-1">
            <div class="flex items-center gap-2">
              <h3 class="truncate text-sm font-semibold text-zinc-50">{skill.title}</h3>
              <Badge tone={skill.source === 'custom' ? 'primary' : 'neutral'}>
                {skill.overrides
                  ? 'Bawaan, diubah'
                  : skill.source === 'custom'
                    ? 'Buatan sendiri'
                    : 'Bawaan'}
              </Badge>
            </div>
            <p class="mt-0.5 text-xs text-zinc-500">{skill.description}</p>
            {#if skill.tags.length}
              <div class="mt-1.5 flex flex-wrap gap-1">
                {#each skill.tags.slice(0, 12) as tag (tag)}
                  <span
                    class="rounded bg-white/[0.05] px-1.5 py-px font-mono text-[10.5px] text-zinc-400"
                  >
                    {tag}
                  </span>
                {/each}
              </div>
            {/if}
          </div>
          <div class="flex shrink-0 gap-1">
            <Button size="sm" icon="pencil" onclick={() => edit(skill)}>
              {skill.source === 'builtin' ? 'Sesuaikan' : 'Ubah'}
            </Button>
            {#if skill.source === 'custom'}
              <Button
                size="sm"
                variant="ghost"
                icon={skill.overrides ? 'undo' : 'trash'}
                onclick={() => remove(skill)}
              >
                {skill.overrides ? 'Kembalikan' : 'Hapus'}
              </Button>
            {/if}
          </div>
        </div>
        <div class="min-h-0 flex-1 overflow-y-auto px-4 py-3 text-sm">
          <!-- Judul sudah tampil di atas; heading pertama isi tidak diulang. -->
          <AiText text={skill.content.replace(/^#\s+.*\n+/, '')} />
        </div>
      {:else}
        <div class="flex flex-1 items-center justify-center p-6">
          <EmptyState
            icon="book"
            title={`${skills.list.length} skill siap dipakai`}
            description="Pilih skill untuk melihat isinya, atau buat skill baru berisi catatan aplikasi dan server Anda. Asisten juga bisa menyimpan skill sendiri setelah menyelesaikan masalah baru."
          />
        </div>
      {/if}
    </div>
  </div>
</Modal>
