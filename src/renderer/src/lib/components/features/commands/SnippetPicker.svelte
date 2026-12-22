<script lang="ts" module>
  export interface Snippet {
    label: string
    command: string
    group: string
  }

  /** Perintah siap pakai. Semuanya hanya membaca: aman dijalankan kapan saja. */
  export const SNIPPETS: Snippet[] = [
    { group: 'Sistem', label: 'Info OS dan kernel', command: 'cat /etc/os-release && uname -a' },
    { group: 'Sistem', label: 'Uptime & beban', command: 'uptime' },
    { group: 'Sistem', label: 'Memori', command: 'free -h' },
    { group: 'Sistem', label: 'Proses teratas (CPU)', command: 'ps aux --sort=-%cpu | head -n 15' },
    { group: 'Sistem', label: 'Proses teratas (RAM)', command: 'ps aux --sort=-%mem | head -n 15' },
    { group: 'Sistem', label: 'User yang sedang login', command: 'who && last -n 10' },
    { group: 'Sistem', label: 'Waktu dan zona waktu', command: 'timedatectl' },
    { group: 'Disk', label: 'Disk', command: 'df -h -x tmpfs -x devtmpfs' },
    {
      group: 'Disk',
      label: 'Folder terbesar di /var',
      command: 'du -xh --max-depth=2 /var 2>/dev/null | sort -rh | head -n 15'
    },
    {
      group: 'Disk',
      label: 'File di atas 500 MB',
      command:
        'find / -xdev -type f -size +500M -exec ls -lh {} + 2>/dev/null | sort -k5 -rh | head -n 15'
    },
    { group: 'Disk', label: 'Inode', command: 'df -i -x tmpfs -x devtmpfs' },
    { group: 'Jaringan', label: 'Port terbuka', command: 'ss -ltnp' },
    {
      group: 'Jaringan',
      label: 'Koneksi aktif per IP',
      command:
        'ss -tn state established | awk \'NR>1 {split($4,a,":"); print a[1]}\' | sort | uniq -c | sort -rn | head -n 15'
    },
    { group: 'Jaringan', label: 'IP dan interface', command: 'ip -br address' },
    {
      group: 'Jaringan',
      label: 'DNS resolver',
      command: 'resolvectl status 2>/dev/null || cat /etc/resolv.conf'
    },
    {
      group: 'Jaringan',
      label: 'Tes koneksi internet',
      command:
        'curl -sS -o /dev/null -w "HTTP %{http_code} dalam %{time_total} detik\\n" https://www.google.com'
    },
    { group: 'Service', label: 'Service gagal', command: 'systemctl --failed --no-pager' },
    {
      group: 'Service',
      label: 'Service yang berjalan',
      command: 'systemctl list-units --type=service --state=running --no-pager'
    },
    { group: 'Service', label: 'Timer terjadwal', command: 'systemctl list-timers --no-pager' },
    { group: 'Log', label: 'Error log terbaru', command: 'journalctl -p err -n 50 --no-pager' },
    {
      group: 'Log',
      label: 'Login SSH gagal',
      command:
        "journalctl -u ssh -u sshd --since '24 hours ago' --no-pager | grep -i 'failed\\|invalid' | tail -n 30"
    },
    { group: 'Log', label: 'Error Nginx terbaru', command: 'tail -n 50 /var/log/nginx/error.log' },
    { group: 'Log', label: 'Pesan kernel', command: 'dmesg -T 2>/dev/null | tail -n 40' },
    { group: 'Paket', label: 'Update tersedia', command: 'apt list --upgradable 2>/dev/null' },
    {
      group: 'Paket',
      label: 'Paket terakhir dipasang',
      command: "grep ' install ' /var/log/dpkg.log | tail -n 20"
    },
    {
      group: 'Docker',
      label: 'Container berjalan',
      command: 'docker ps --format "table {{.Names}}\\t{{.Status}}\\t{{.Ports}}"'
    },
    { group: 'Docker', label: 'Pemakaian resource container', command: 'docker stats --no-stream' },
    { group: 'Docker', label: 'Disk Docker', command: 'docker system df' },
    { group: 'Keamanan', label: 'Status firewall', command: 'ufw status verbose' },
    { group: 'Keamanan', label: 'Status Fail2ban', command: 'fail2ban-client status' },
    { group: 'Keamanan', label: 'Sertifikat SSL (certbot)', command: 'certbot certificates' },
    { group: 'Web', label: 'Tes config Nginx', command: 'nginx -t' },
    {
      group: 'Web',
      label: 'Domain di Nginx',
      command: "grep -R 'server_name' /etc/nginx/sites-enabled/ 2>/dev/null"
    }
  ]
</script>

<script lang="ts">
  import { Icon } from '../../ui'

  /**
   * Kotak cari bersaran untuk perintah siap pakai: ketik kata kunci (disk, log, docker),
   * pilih dengan panah dan Enter, atau klik. Daftar dikelompokkan per kategori.
   */
  let { onpick }: { onpick: (command: string) => void } = $props()

  let query = $state('')
  let open = $state(false)
  let index = $state(0)
  let list = $state<HTMLElement | null>(null)

  const words = $derived(query.toLowerCase().split(/\s+/).filter(Boolean))
  const shown = $derived(
    SNIPPETS.filter((s) => {
      const text = `${s.label} ${s.group} ${s.command}`.toLowerCase()
      return words.every((w) => text.includes(w))
    })
  )
  const groups = $derived(
    [...new Set(shown.map((s) => s.group))].map((group) => ({
      group,
      items: shown.filter((s) => s.group === group)
    }))
  )

  $effect(() => {
    void query
    index = 0
  })

  function pick(snippet: Snippet): void {
    onpick(snippet.command)
    query = ''
    open = false
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      open = true
      const step = event.key === 'ArrowDown' ? 1 : -1
      index = (index + step + shown.length) % Math.max(shown.length, 1)
      requestAnimationFrame(() =>
        list?.querySelector('[data-active="true"]')?.scrollIntoView({ block: 'nearest' })
      )
    } else if (event.key === 'Enter' && open && shown[index]) {
      event.preventDefault()
      pick(shown[index])
    } else if (event.key === 'Escape' && open) {
      event.stopPropagation()
      open = false
    }
  }

  function highlight(text: string): { text: string; hit: boolean }[] {
    const word = words.find((w) => text.toLowerCase().includes(w))
    if (!word) return [{ text, hit: false }]
    const at = text.toLowerCase().indexOf(word)
    return [
      { text: text.slice(0, at), hit: false },
      { text: text.slice(at, at + word.length), hit: true },
      { text: text.slice(at + word.length), hit: false }
    ].filter((p) => p.text)
  }
</script>

<div class="relative">
  <div
    class={[
      'flex h-8 items-center gap-2 rounded-md border bg-field px-2.5 transition-colors',
      open ? 'border-primary-500/60 ring-[3px] ring-ring' : 'border-input'
    ]}
  >
    <Icon name="search" size={14} class="shrink-0 text-zinc-500" />
    <input
      bind:value={query}
      {onkeydown}
      onfocus={() => (open = true)}
      oninput={() => (open = true)}
      onblur={() => setTimeout(() => (open = false), 150)}
      role="combobox"
      aria-expanded={open}
      aria-controls="snippet-list"
      aria-label="Cari perintah siap pakai"
      placeholder="Cari perintah siap pakai: disk, log, port, docker, ssl…"
      class="h-full min-w-0 flex-1 bg-transparent text-[13px] text-zinc-100 outline-none placeholder:text-zinc-500"
    />
    <span class="shrink-0 text-[11px] text-zinc-500 tabular-nums">{shown.length} perintah</span>
  </div>

  {#if open}
    <div
      bind:this={list}
      id="snippet-list"
      role="listbox"
      tabindex="-1"
      aria-label="Saran perintah"
      class="absolute inset-x-0 top-full z-30 mt-1.5 max-h-80 overflow-y-auto rounded-lg border border-border bg-popover p-1 shadow-popover"
    >
      {#each groups as { group, items } (group)}
        <p class="px-2 pt-2 pb-1 text-[11px] font-medium tracking-wide text-zinc-500 uppercase">
          {group}
        </p>
        {#each items as snippet (snippet.label)}
          {@const active = shown[index] === snippet}
          <button
            type="button"
            role="option"
            aria-selected={active}
            data-active={active}
            onmousedown={(e) => e.preventDefault()}
            onmouseenter={() => (index = shown.indexOf(snippet))}
            onclick={() => pick(snippet)}
            class={[
              'flex w-full items-baseline gap-3 rounded-md px-2 py-1.5 text-left',
              active ? 'bg-white/[0.07]' : 'hover:bg-white/[0.04]'
            ]}
          >
            <span class="w-44 shrink-0 truncate text-[13px] text-zinc-100">
              {#each highlight(snippet.label) as part, i (i)}{#if part.hit}<mark
                    class="rounded-[3px] bg-primary-400/25 text-zinc-50"
                  >
                    {part.text}
                  </mark>{:else}{part.text}{/if}{/each}
            </span>
            <code class="min-w-0 flex-1 truncate bg-transparent p-0 text-[11.5px] text-zinc-500">
              {snippet.command}
            </code>
          </button>
        {/each}
      {:else}
        <p class="px-2 py-4 text-center text-xs text-zinc-500">
          Tidak ada perintah yang cocok dengan “{query}”. Tulis perintah sendiri di kotak di atas.
        </p>
      {/each}
    </div>
  {/if}
</div>
