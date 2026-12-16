<script lang="ts">
  import { commands } from '../../../stores/commands.svelte'
  import { confirmDialog } from '../../../stores/confirm.svelte'
  import { attempt } from '../../../utils/action'
  import { dangerReason } from '@shared/dangerous-command'
  import { Button, Card, Kbd, Switch, Textarea } from '../../ui'
  import TargetSelect from '../inventory/TargetSelect.svelte'

  /** Perintah yang sering dipakai untuk mengecek server. Hanya membaca, tidak mengubah apa pun. */
  const SNIPPETS: { label: string; command: string }[] = [
    { label: 'Disk', command: 'df -h -x tmpfs -x devtmpfs' },
    { label: 'Memori', command: 'free -h' },
    { label: 'Uptime & beban', command: 'uptime' },
    { label: 'Service gagal', command: 'systemctl --failed --no-pager' },
    { label: 'Port terbuka', command: 'ss -ltnp' },
    { label: 'Proses teratas', command: 'ps aux --sort=-%cpu | head -n 15' },
    { label: 'Error log terbaru', command: 'journalctl -p err -n 50 --no-pager' },
    { label: 'Update tersedia', command: 'apt list --upgradable 2>/dev/null' },
    { label: 'Info OS', command: 'cat /etc/os-release && uname -a' }
  ]

  const PLACEHOLDER = 'systemctl status nginx\n# Boleh beberapa baris, seperti skrip bash.'

  let running = $state(false)
  const empty = $derived(!commands.draft.command.trim())

  async function run(): Promise<void> {
    if (empty || running) return
    const reason = dangerReason(commands.draft.command)
    if (reason) {
      const target = commands.draft.limit || 'semua host'
      const ok = await confirmDialog.ask({
        title: 'Jalankan perintah berisiko?',
        message: `Perintah ini terdeteksi ${reason}, dan akan dijalankan di ${target}${commands.draft.become ? ' sebagai root' : ''}. Pastikan sudah benar sebelum lanjut.`,
        confirmLabel: 'Tetap jalankan',
        danger: true
      })
      if (!ok) return
    }
    running = true
    await attempt(() => commands.run(), 'Perintah dijalankan.')
    running = false
  }

  function onkeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault()
      void run()
    }
  }
</script>

<Card
  title="Jalankan perintah"
  description="Perintah bash dijalankan di setiap server target lewat Ansible. Output tampil per server dan tersimpan di riwayat."
>
  <div class="flex flex-col gap-4">
    <Textarea
      label="Perintah"
      placeholder={PLACEHOLDER}
      rows={5}
      mono
      spellcheck="false"
      bind:value={commands.draft.command}
      {onkeydown}
    />

    <div class="flex flex-wrap gap-1.5" aria-label="Perintah siap pakai">
      {#each SNIPPETS as snippet (snippet.label)}
        <Button
          size="sm"
          variant="soft"
          title={snippet.command}
          onclick={() => (commands.draft.command = snippet.command)}
        >
          {snippet.label}
        </Button>
      {/each}
    </div>

    <div class="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-4">
      <TargetSelect bind:value={commands.draft.limit} />
      <div class="flex items-center gap-4 pb-1">
        <Switch
          label="Sebagai root"
          description="Lewat sudo di server."
          bind:checked={commands.draft.become}
        />
        <Button variant="primary" icon="play" loading={running} disabled={empty} onclick={run}>
          Jalankan
        </Button>
      </div>
    </div>

    <p class="flex items-center gap-1.5 text-xs text-zinc-500">
      <Kbd>Ctrl</Kbd><Kbd>Enter</Kbd> untuk menjalankan. Perintah interaktif (nano, htop, top) tidak didukung;
      pakai versi non-interaktif, misalnya <code class="font-mono">top -bn1</code>.
    </p>
  </div>
</Card>
