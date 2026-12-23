<script lang="ts">
  import type { RemoteFile } from '@shared/types'
  import { onMount } from 'svelte'
  import { fade } from 'svelte/transition'
  import { t } from '../lib/i18n/index.svelte'
  import { api } from '../lib/api/client'
  import FileTable from '../lib/components/features/files/FileTable.svelte'
  import NameModal from '../lib/components/features/files/NameModal.svelte'
  import PathBar from '../lib/components/features/files/PathBar.svelte'
  import TextFileModal from '../lib/components/features/files/TextFileModal.svelte'
  import TransferPanel from '../lib/components/features/files/TransferPanel.svelte'
  import Page from '../lib/components/layout/Page.svelte'
  import {
    Alert,
    Button,
    Card,
    DropdownMenu,
    EmptyState,
    Icon,
    Input,
    Select,
    Spinner,
    type MenuItem
  } from '../lib/components/ui'
  import { confirmDialog } from '../lib/stores/confirm.svelte'
  import { dialogs } from '../lib/stores/dialogs.svelte'
  import { files } from '../lib/stores/files.svelte'
  import { inventory } from '../lib/stores/inventory.svelte'
  import { router } from '../lib/stores/router.svelte'
  import { toast } from '../lib/stores/toast.svelte'
  import { attempt } from '../lib/utils/action'
  import { isDirLike, isEditable } from '../lib/utils/file-kinds'
  import { forgetHostKey } from '../lib/utils/fixes'
  import { isMac, keys } from '../lib/utils/platform'

  let showTransfers = $state(files.transfers.length > 0)
  let newFolderOpen = $state(false)
  let renameTarget = $state<RemoteFile | null>(null)
  let renameOpen = $state(false)
  let editPath = $state<string | null>(null)
  let editOpen = $state(false)
  let dragging = $state(false)
  /** Area daftar file; menerima pintasan keyboard, juga saat folder kosong. */
  let area = $state<HTMLElement | null>(null)

  const hostOptions = $derived(
    inventory.activeHosts.map((h) => ({ value: h.id, label: h.name, description: h.address }))
  )
  const host = $derived(inventory.hosts.find((h) => h.id === files.hostId) ?? null)
  const listing = $derived(files.listing)
  /** Host key server berubah: tawarkan lupakan fingerprint lama, seperti di Monitoring. */
  const hostKeyChanged = $derived(
    !!files.error && /host key/i.test(files.error) && /berubah|\bchanged\b/i.test(files.error)
  )
  /** Hanya yang terlihat: item yang tersaring tidak boleh ikut terhapus tanpa disadari. */
  const selectedFiles = $derived.by(() => {
    const chosen = new Set(files.selected)
    return files.visible.filter((e) => chosen.has(e.path) && !e.unsupported)
  })

  onMount(() => {
    void attempt(async () => {
      await inventory.load()
      const hosts = inventory.activeHosts
      // Server baru dibuka setelah pengguna menekan Hubungkan. Yang masih terbuka dari kunjungan
      // sebelumnya cukup dimuat ulang.
      if (!hosts.some((h) => h.id === files.hostId))
        files.choose(hosts.length === 1 ? hosts[0].id : '')
      else if (files.listing) await files.refresh().catch(() => undefined)
    })
  })

  // Setelah pindah folder, nama yang diklik sudah tidak ada: kembalikan fokus ke daftar supaya
  // Backspace, Enter, dan Delete tetap jalan. Fokus di kolom isian tidak diganggu.
  const currentPath = $derived(files.path)
  $effect(() => {
    void currentPath
    if (document.activeElement === document.body) area?.focus({ preventScroll: true })
  })

  const baseName = (path: string): string => path.split(/[\\/]/).filter(Boolean).pop() ?? path

  function open(file: RemoteFile): void {
    if (file.unsupported)
      return toast.error(
        t('Nama ini tidak memakai UTF-8, jadi belum bisa diolah di sini. Pakai Terminal.')
      )
    if (isDirLike(file)) void attempt(() => files.open(file.path))
    else if (isEditable(file)) edit(file)
    else void download([file.path])
  }

  function edit(file: RemoteFile): void {
    editPath = file.path
    editOpen = true
  }

  function rename(file: RemoteFile): void {
    renameTarget = file
    renameOpen = true
  }

  async function copyPath(path: string): Promise<void> {
    await attempt(() => api.terminal.writeClipboard(path))
    toast.success(t('Path disalin'), path)
  }

  async function download(paths: string[]): Promise<void> {
    const created = await attempt(() => files.download(paths))
    if (created?.length) showTransfers = true
  }

  async function upload(paths: string[]): Promise<void> {
    const { hostId, path: dir } = files
    if (!paths.length || !dir) return
    const conflicts = files.existingNames(paths.map(baseName))
    let overwrite = false
    if (conflicts.length) {
      const shown = conflicts.slice(0, 3).join(', ') + (conflicts.length > 3 ? ', …' : '')
      overwrite = await confirmDialog.ask({
        title: t('Timpa {n} item yang sudah ada?', { n: conflicts.length }),
        message: t(
          '{names} sudah ada di {path}. File lama diganti dengan yang baru; isi folder digabung.',
          { names: shown, path: dir }
        ),
        confirmLabel: t('Timpa'),
        danger: true
      })
      if (!overwrite) return
    }
    // Izin menimpa hanya untuk yang sudah dikonfirmasi; bentrok lain ditanyakan di panel transfer.
    const names = new Set(conflicts)
    const replace = paths.filter((p) => names.has(baseName(p)))
    const fresh = paths.filter((p) => !names.has(baseName(p)))
    await attempt(async () => {
      const created = [
        ...(await files.upload(hostId, dir, replace, overwrite)),
        ...(await files.upload(hostId, dir, fresh, false))
      ]
      if (created.length) showTransfers = true
    })
  }

  async function pickAndUpload(kind: 'file' | 'folder'): Promise<void> {
    const paths = await attempt(() => api.files.pickUpload(kind))
    if (paths?.length) await upload(paths)
  }

  async function remove(targets: RemoteFile[]): Promise<void> {
    if (!targets.length) return
    const { hostId } = files
    const single = targets.length === 1 ? targets[0] : null
    const ok = await confirmDialog.ask({
      title: single
        ? t('Hapus {name}?', { name: single.name })
        : t('Hapus {n} item?', { n: targets.length }),
      message: single
        ? isDirLike(single) && single.type === 'dir'
          ? t('Folder {path} beserta seluruh isinya dihapus permanen dari server.', {
              path: single.path
            })
          : t('{path} dihapus permanen dari server. Tidak ada tempat sampah.', {
              path: single.path
            })
        : t('{names} dihapus permanen dari server, termasuk seluruh isi folder.', {
            names:
              targets
                .slice(0, 5)
                .map((f) => f.name)
                .join(', ') + (targets.length > 5 ? ` (+${targets.length - 5})` : '')
          }),
      confirmLabel: t('Hapus permanen'),
      danger: true
    })
    if (!ok) return
    if (
      await attempt(() =>
        files
          .remove(
            hostId,
            targets.map((f) => f.path)
          )
          .then(() => true)
      )
    )
      toast.success(
        single
          ? t('{name} dihapus', { name: single.name })
          : t('{n} item dihapus', { n: targets.length })
      )
  }

  function menu(file: RemoteFile): MenuItem[] {
    const dir = isDirLike(file)
    if (file.unsupported) return [{ heading: t('Nama bukan UTF-8, kelola lewat Terminal') }]
    return [
      dir
        ? { label: t('Buka'), icon: 'folder', onselect: () => open(file) }
        : {
            label: t('Sunting'),
            icon: 'pencil',
            disabled: !isEditable(file),
            onselect: () => edit(file)
          },
      {
        label: dir ? t('Unduh folder') : t('Unduh'),
        icon: 'download',
        onselect: () => void download([file.path])
      },
      { label: t('Ganti nama'), icon: 'pencil', shortcut: 'F2', onselect: () => rename(file) },
      { label: t('Salin path'), icon: 'copy', onselect: () => void copyPath(file.path) },
      { separator: true },
      {
        label: t('Hapus'),
        icon: 'trash',
        danger: true,
        shortcut: keys('Del', '⌘⌫'),
        onselect: () => void remove([file])
      }
    ]
  }

  const viewMenu: MenuItem[] = $derived([
    {
      label: files.showHidden ? t('Sembunyikan file tersembunyi') : t('Tampilkan file tersembunyi'),
      icon: files.showHidden ? 'eyeOff' : 'eye',
      onselect: () => files.setShowHidden(!files.showHidden)
    },
    {
      label: t('Ke folder home'),
      icon: 'user',
      disabled: !!listing && !listing.home,
      onselect: () => void attempt(() => files.open(listing?.home ?? null))
    },
    {
      label: t('Salin path folder ini'),
      icon: 'copy',
      disabled: !files.path,
      onselect: () => void copyPath(files.path ?? '/')
    }
  ])

  const uploadMenu: MenuItem[] = $derived([
    { label: t('Unggah file…'), icon: 'file', onselect: () => void pickAndUpload('file') },
    { label: t('Unggah folder…'), icon: 'folder', onselect: () => void pickAndUpload('folder') }
  ])

  function keydown(event: KeyboardEvent): void {
    if (event.target instanceof HTMLInputElement) return
    // Enter di tombol (nama, urutan kolom, menu) adalah klik tombol itu.
    if (event.key === 'Enter' && (event.target as HTMLElement).closest('button')) return
    // Tombol delete di keyboard Mac adalah Backspace; menghapus memakai ⌘⌫ seperti di Finder.
    const deleteKey =
      event.key === 'Delete' || (isMac && event.metaKey && event.key === 'Backspace')
    if (deleteKey && selectedFiles.length) {
      event.preventDefault()
      void remove(selectedFiles)
    } else if (event.key === 'F2' && selectedFiles.length === 1) {
      event.preventDefault()
      rename(selectedFiles[0])
    } else if (event.key === 'Enter' && selectedFiles.length === 1) {
      event.preventDefault()
      open(selectedFiles[0])
    } else if (event.key === 'Backspace') {
      if (isMac && (event.metaKey || event.ctrlKey || event.altKey)) return
      event.preventDefault()
      void attempt(() => files.up())
    } else if (event.key === 'a' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      files.selected = files.visible.filter((f) => !f.unsupported).map((f) => f.path)
    }
  }

  async function refresh(): Promise<void> {
    // Tanpa root: deteksi ulang, siapa tahu password sudo baru saja disimpan.
    if (listing && !listing.asRoot) await api.files.reset(files.hostId).catch(() => undefined)
    await attempt(() => files.refresh())
  }

  async function forgetKey(): Promise<void> {
    const target = host
    const { error } = files
    if (!target || !(await forgetHostKey(target))) return
    // Selama menunggu, pengguna bisa sudah memutus atau memilih server lain: jangan dibuka lagi.
    if (files.hostId === target.id && files.error === error) await attempt(() => files.refresh())
  }

  function hasFiles(event: DragEvent): boolean {
    return [...(event.dataTransfer?.types ?? [])].includes('Files')
  }

  function drop(event: DragEvent): void {
    event.preventDefault()
    dragging = false
    const dropped = [...(event.dataTransfer?.files ?? [])]
      .map((file) => api.files.pathForFile(file))
      .filter(Boolean)
    if (dropped.length) void upload(dropped)
  }
</script>

<Page
  title={t('File')}
  description={t('Jelajahi file server, unggah dari komputer ini, dan unduh ke komputer ini.')}
  layout="fill"
>
  {#snippet actions()}
    <div class="flex items-center gap-2">
      <Select
        aria-label="Server"
        placeholder={t('Pilih server')}
        options={hostOptions}
        value={files.hostId}
        onchange={(value: string) => files.choose(value)}
        triggerClass="w-56"
      />
      {#if listing}
        <Button variant="secondary" icon="power" onclick={() => files.disconnect()}>
          {t('Putuskan')}
        </Button>
      {:else}
        <Button
          variant="primary"
          icon="plug"
          disabled={!host}
          loading={files.loading}
          onclick={(event: MouseEvent) => {
            // Klik kedua dari klik ganda di "Putuskan" jatuh di tombol ini.
            if (event.detail <= 1) void attempt(() => files.connectHost())
          }}
        >
          {t('Hubungkan')}
        </Button>
      {/if}
      <Button
        variant={showTransfers ? 'soft' : 'secondary'}
        icon="download"
        onclick={() => (showTransfers = !showTransfers)}
      >
        {t('Transfer')}{#if files.activeTransfers.length}<span
            class="ml-1 rounded-full bg-primary-500/20 px-1.5 text-[11px] text-primary-300 tabular-nums"
          >
            {files.activeTransfers.length}
          </span>{/if}
      </Button>
    </div>
  {/snippet}

  {#if !inventory.activeHosts.length}
    <Card>
      <EmptyState
        icon="server"
        title={t('Belum ada server')}
        description={t('Tambahkan server di Inventory dulu, lalu kelola filenya di sini.')}
      >
        {#snippet action()}
          <Button variant="primary" icon="plus" onclick={() => router.go('inventory')}>
            {t('Buka Inventory')}
          </Button>
        {/snippet}
      </EmptyState>
    </Card>
  {:else}
    <div
      class={[
        'grid min-h-0 flex-1 gap-6',
        showTransfers ? 'grid-cols-[minmax(0,1fr)_340px]' : 'grid-cols-1'
      ]}
    >
      <Card padded={false} class="relative min-h-0 overflow-hidden">
        <!-- svelte-ignore a11y_no_static_element_interactions -->
        <div
          class="@container flex h-full min-h-0 flex-col"
          ondragover={(e) => {
            if (!hasFiles(e)) return
            e.preventDefault()
            dragging = true
          }}
          ondragleave={(e) => {
            // Pindah ke elemen anak bukan berarti keluar dari panel.
            const to = e.relatedTarget
            if (!(to instanceof Node && e.currentTarget.contains(to))) dragging = false
          }}
          ondrop={drop}
        >
          <!-- Juga saat gagal terhubung: folder terakhir bisa bermasalah, jadi folder lain bisa dituju. -->
          {#if listing || (host && files.error)}
            <!-- Panel sempit (mis. panel transfer terbuka): lokasi folder pindah ke baris sendiri. -->
            <div class="flex flex-wrap items-center gap-2 border-b border-border px-3 py-2.5">
              <Button
                size="icon-sm"
                variant="ghost"
                icon="chevronLeft"
                tooltip={t('Kembali')}
                disabled={!files.canGoBack || files.loading}
                onclick={() => attempt(() => files.back())}
              />
              <Button
                size="icon-sm"
                variant="ghost"
                icon="arrowUp"
                tooltip={t('Folder induk ({keys})', { keys: keys('Backspace', '⌫') })}
                disabled={!files.path || files.path === '/' || files.loading}
                onclick={() => attempt(() => files.up())}
              />
              <Button
                size="icon-sm"
                variant="ghost"
                icon="refresh"
                tooltip={t('Muat ulang')}
                disabled={!files.hostId || files.loading}
                onclick={refresh}
              />
              <div
                class="order-last flex min-w-0 basis-full @4xl:order-none @4xl:flex-1 @4xl:basis-0"
              >
                <PathBar
                  path={files.path}
                  home={listing?.home}
                  onopen={(path) => void attempt(() => files.open(path))}
                />
              </div>
              <div class="min-w-28 flex-1 @4xl:w-48 @4xl:flex-none">
                <Input
                  icon="search"
                  placeholder={t('Saring folder ini')}
                  bind:value={files.filter}
                  aria-label={t('Saring folder ini')}
                />
              </div>
              <DropdownMenu items={viewMenu}>
                {#snippet trigger(props)}
                  <Button
                    {...props}
                    size="icon-sm"
                    variant="ghost"
                    icon="more"
                    tooltip={t('Tampilan')}
                  />
                {/snippet}
              </DropdownMenu>
              <Button
                size="sm"
                variant="secondary"
                icon="plus"
                aria-label={t('Folder baru')}
                title={t('Folder baru')}
                disabled={!files.path}
                onclick={() => (newFolderOpen = true)}
              >
                <span class="hidden @md:inline">{t('Folder baru')}</span>
              </Button>
              <DropdownMenu items={uploadMenu}>
                {#snippet trigger(props)}
                  <Button
                    {...props}
                    size="sm"
                    variant="primary"
                    icon="arrowUp"
                    disabled={!files.path}
                  >
                    {t('Unggah')}
                  </Button>
                {/snippet}
              </DropdownMenu>
            </div>
          {/if}

          {#if listing && !listing.asRoot}
            <Alert tone="warning" variant="banner" icon="lock">
              {t(
                'Menjelajah sebagai {user} tanpa akses root: file milik user lain tidak bisa dibuka atau diubah.',
                { user: listing.user || host?.user || 'user' }
              )}
              {#snippet action()}
                {#if host}
                  <Button size="sm" variant="soft" onclick={() => dialogs.editHost(host, 'sudo')}>
                    {t('Simpan password sudo')}
                  </Button>
                {/if}
              {/snippet}
            </Alert>
          {/if}
          {#if listing?.truncated}
            <Alert tone="info" variant="banner">
              {t('Folder ini berisi sangat banyak item; hanya 5000 pertama yang ditampilkan.')}
            </Alert>
          {/if}

          {#if files.error}
            <div class="p-4">
              <Alert tone="danger" title={files.error}>
                {#snippet action()}
                  <div class="flex gap-2">
                    {#if host && hostKeyChanged}
                      <Button size="sm" variant="soft" icon="key" onclick={forgetKey}>
                        {t('Lupakan fingerprint lama')}
                      </Button>
                    {:else if host}
                      <Button size="sm" variant="soft" onclick={() => dialogs.editHost(host)}>
                        {t('Edit host')}
                      </Button>
                    {/if}
                    <Button size="sm" variant="soft" icon="refresh" onclick={refresh}>
                      {t('Coba lagi')}
                    </Button>
                  </div>
                {/snippet}
              </Alert>
            </div>
          {/if}

          {#if !listing && files.loading}
            <div class="flex flex-1 items-center justify-center gap-2 text-sm text-zinc-500">
              <Spinner />
              {t('Menghubungkan ke {host}…', { host: host?.name ?? '' })}
              <Button size="sm" variant="ghost" onclick={() => files.disconnect()}>
                {t('Batal')}
              </Button>
            </div>
          {:else if !listing && !files.error}
            <div class="flex flex-1 items-center justify-center">
              <EmptyState
                icon="plug"
                title={host
                  ? t('Belum terhubung ke {host}', { host: host.name })
                  : t('Pilih server')}
                description={host
                  ? t('Tekan Hubungkan untuk membuka file di server ini.')
                  : t('Pilih server di kanan atas, lalu tekan Hubungkan untuk membuka filenya.')}
              />
            </div>
          {:else if listing}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <div
              bind:this={area}
              class="flex min-h-0 flex-1 flex-col outline-none"
              tabindex="-1"
              onkeydown={keydown}
            >
              {#if files.visible.length}
                <FileTable entries={files.visible} onopen={open} {menu} />
              {:else}
                <div class="flex flex-1 items-center justify-center">
                  <EmptyState
                    compact
                    icon="folder"
                    title={files.filter ? t('Tidak ada yang cocok') : t('Folder kosong')}
                    description={files.filter
                      ? t('Tidak ada item yang namanya mengandung “{query}”.', {
                          query: files.filter
                        })
                      : t('Seret file atau folder dari {app} ke sini untuk mengunggah.', {
                          app: isMac ? 'Finder' : 'Explorer'
                        })}
                  />
                </div>
              {/if}
            </div>
            <!-- Di bawah tabel: bila di atas, baris bergeser setelah klik pertama dan klik ganda meleset. -->
            {#if selectedFiles.length}
              <div
                class="flex items-center gap-2 border-t border-border bg-primary-500/[0.06] px-4 py-2 text-[13px]"
                transition:fade={{ duration: 120 }}
              >
                <span class="font-medium text-zinc-200 tabular-nums">
                  {t('{n} dipilih', { n: selectedFiles.length })}
                </span>
                <span class="flex-1"></span>
                <Button
                  size="sm"
                  variant="ghost"
                  icon="download"
                  onclick={() => download(selectedFiles.map((f) => f.path))}
                >
                  {t('Unduh')}
                </Button>
                {#if selectedFiles.length === 1}
                  <Button
                    size="sm"
                    variant="ghost"
                    icon="pencil"
                    onclick={() => rename(selectedFiles[0])}
                  >
                    {t('Ganti nama')}
                  </Button>
                {/if}
                <Button
                  size="sm"
                  variant="ghost"
                  icon="trash"
                  onclick={() => remove(selectedFiles)}
                >
                  {t('Hapus')}
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  icon="x"
                  tooltip={t('Batal pilih')}
                  onclick={() => (files.selected = [])}
                />
              </div>
            {/if}
            <div
              class="flex items-center gap-3 border-t border-border px-4 py-1.5 text-[11px] text-zinc-500 tabular-nums"
            >
              <span>{t('{n} item', { n: listing.entries.length })}</span>
              {#if files.loading}<Spinner size={12} />{/if}
              <span class="flex-1"></span>
              <span class="flex items-center gap-1">
                <Icon name={listing.asRoot ? 'crown' : 'user'} size={11} />
                {listing.asRoot ? t('Sebagai root') : t('Sebagai {user}', { user: listing.user })}
              </span>
            </div>
          {/if}

          {#if dragging && files.path}
            <div
              class="pointer-events-none absolute inset-2 z-20 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary-400/70 bg-card/90"
              transition:fade={{ duration: 100 }}
            >
              <Icon name="arrowUp" size={28} class="text-primary-400" />
              <p class="text-sm font-medium text-zinc-100">
                {t('Lepas untuk mengunggah ke {path}', { path: files.path })}
              </p>
              <p class="text-xs text-zinc-500">
                {t(
                  'Dikirim per potongan 8 MB dengan cek SHA-256; lanjut sendiri bila koneksi putus.'
                )}
              </p>
            </div>
          {/if}
        </div>
      </Card>

      {#if showTransfers}
        <TransferPanel onclose={() => (showTransfers = false)} />
      {/if}
    </div>
  {/if}
</Page>

<NameModal
  bind:open={newFolderOpen}
  title={t('Folder baru')}
  description={files.path ? t('Dibuat di {path}', { path: files.path }) : undefined}
  label={t('Nama folder')}
  confirmLabel={t('Buat folder')}
  onsubmit={async (name) => Boolean(await attempt(() => files.makeDir(name).then(() => true)))}
/>

<NameModal
  bind:open={renameOpen}
  title={t('Ganti nama')}
  description={renameTarget?.path}
  label={t('Nama baru')}
  initial={renameTarget?.name ?? ''}
  confirmLabel={t('Ganti nama')}
  onsubmit={async (name) =>
    renameTarget
      ? Boolean(await attempt(() => files.rename(renameTarget!, name).then(() => true)))
      : false}
/>

<TextFileModal
  bind:open={editOpen}
  hostId={files.hostId}
  path={editPath}
  onsaved={() => void files.reload()}
/>
