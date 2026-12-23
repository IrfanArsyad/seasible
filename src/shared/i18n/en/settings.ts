/** Terjemahan bahasa Inggris: Settings, panduan setup, komponen UI, dan layout. Lihat `core.ts` untuk aturan kunci. */
export const SETTINGS: Record<string, string> = {
  /* ---------- Settings: umum ---------- */
  'Berjalan di latar': 'Run in background',
  'Supaya pemantauan server tetap jalan walau jendela Seasible ditutup.':
    'Keeps server monitoring running even when the Seasible window is closed.',
  'Tetap berjalan di {tray} saat jendela ditutup':
    'Keep running in the {tray} when the window is closed',
  'Tutup jendela hanya menyembunyikan Seasible. Untuk keluar sepenuhnya, klik kanan ikon Seasible di tray lalu pilih Keluar.':
    'Closing the window only hides Seasible. To quit completely, right-click the Seasible icon in the tray and choose Quit.',
  'Tutup jendela hanya menyembunyikan Seasible. Untuk keluar sepenuhnya, tekan ⌘Q atau klik ikon Seasible di menu bar lalu pilih Keluar.':
    'Closing the window only hides Seasible. To quit completely, press ⌘Q, or click the Seasible icon in the menu bar and choose Quit.',
  'Jalankan saat komputer menyala': 'Start when the computer starts',
  'Seasible langsung aktif di {tray} setelah login, tanpa membuka jendela.':
    'Seasible starts in the {tray} after you sign in, without opening a window.',
  'Pengaturan disimpan.': 'Settings saved.',
  'Ada perubahan yang belum disimpan': 'Unsaved changes',
  'Simpan pengaturan': 'Save settings',

  /* ---------- Settings: executor ---------- */
  'Tempat perintah ansible-playbook dijalankan.': 'Where the ansible-playbook command runs.',
  'Langsung ke server (disarankan)': 'Direct to servers (recommended)',
  'Tanpa control node. Cukup aplikasi ini.': 'No control node. Just this app.',
  'Tanpa WSL dan tanpa control node. Cukup aplikasi ini.':
    'No WSL and no control node. Just this app.',
  'WSL di komputer ini': 'WSL on this computer',
  'Ansible dijalankan dari distro WSL.': 'Ansible runs from a WSL distro.',
  'Control node Linux lewat SSH': 'Linux control node over SSH',
  'Satu server Linux menjalankan Ansible ke server lain.':
    'One Linux server runs Ansible against the others.',
  'Seasible terhubung ke satu server Linux yang sudah terpasang Ansible, lalu menjalankan playbook dari sana ke semua host di inventory.':
    'Seasible connects to one Linux server that has Ansible installed, then runs playbooks from there against every host in the inventory.',
  'Pakai host dari inventory': 'Use a host from the inventory',
  'Pilih host untuk mengisi otomatis': 'Pick a host to fill in automatically',
  'Passphrase key host ini ikut dipakai saat disimpan.':
    "This host's key passphrase is also used when you save.",
  'Host control node': 'Control node host',
  Autentikasi: 'Authentication',
  'Passphrase key': 'Key passphrase',
  'Key di komputer ini untuk masuk ke control node. ~ berarti folder user Anda.':
    'Key on this computer used to sign in to the control node. ~ means your user folder.',
  'Kosongkan bila tidak ada': 'Leave empty if none',
  'Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti.':
    'Stored encrypted and cannot be shown again. Enter a new value to replace it.',
  'Disimpan terenkripsi oleh sistem operasi dan tidak bisa ditampilkan lagi.':
    'Encrypted by the operating system and cannot be shown again.',
  'Rahasia dihapus.': 'Secret removed.',
  'Folder kerja di control node': 'Working folder on the control node',
  'File run sementara diletakkan di sini dan dihapus setelah selesai.':
    'Temporary run files go here and are deleted when the run finishes.',
  'Playbook dijalankan di distro WSL pada komputer ini. Pastikan Ansible sudah terpasang di distro tersebut.':
    'Playbooks run in a WSL distro on this computer. Make sure Ansible is installed in that distro.',
  'Distro default': 'Default distro',
  'Seasible terhubung lewat SSH dari komputer ini ke tiap server memakai key di Inventory, lalu menjalankan playbook di server itu sendiri. Ansible dipasang otomatis di server saat run pertama (sekali saja).':
    'Seasible connects over SSH from this computer to each server with the keys in Inventory, then runs the playbook on that server itself. Ansible is installed on the server automatically on the first run (only once).',
  'Tidak perlu memasang WSL atau menyiapkan control node.':
    'No need to install WSL or set up a control node.',
  'Tidak perlu menyiapkan control node.': 'No need to set up a control node.',
  'Tolak koneksi ke server yang fingerprint SSH-nya belum dikenal. Matikan hanya untuk lab atau testing.':
    'Reject connections to servers whose SSH fingerprint is unknown. Turn off only for labs or testing.',

  /* ---------- Settings: asisten AI ---------- */
  'Pilih otak asisten. Asisten bisa membaca kondisi server dan log; perintah ke server selalu menunggu izin Anda.':
    'Choose the brain behind the assistant. It can read server status and logs; commands to servers always wait for your approval.',
  'Provider AI': 'AI provider',
  'Memakai Claude Code yang sudah login di komputer ini, jadi tidak lewat API dan tidak perlu API key: kuotanya ikut langganan Claude Anda. Tool bawaan Claude Code dimatikan; Claude hanya memakai tools Seasible.':
    "Uses Claude Code signed in on this computer, so it doesn't go through the API and needs no API key: usage counts against your Claude subscription. Claude Code's built-in tools are turned off; Claude only uses Seasible tools.",
  'Cek Claude Code': 'Check Claude Code',
  'Memakai Codex CLI yang login dengan akun ChatGPT (Plus/Pro/Team), tanpa API key. Codex berjalan di folder kosong dengan sandbox baca-saja.':
    'Uses Codex CLI signed in with a ChatGPT account (Plus/Pro/Team), no API key needed. Codex runs in an empty folder with a read-only sandbox.',
  'Misalnya {example}': 'For example {example}',
  'Cek Codex': 'Check Codex',
  'Alamat API': 'API URL',
  '9router: http://localhost:20128/v1. Bisa juga OpenAI, OpenRouter, atau Ollama (http://localhost:11434/v1).':
    '9router: http://localhost:20128/v1. OpenAI, OpenRouter, or Ollama (http://localhost:11434/v1) also work.',
  'Kosongkan bila tidak perlu': 'Leave empty if not needed',
  'API key dihapus.': 'API key removed.',
  'Untuk 9router: buat API key di dashboard 9router. Disimpan terenkripsi.':
    'For 9router: create an API key in the 9router dashboard. Stored encrypted.',
  'Klik Tes koneksi untuk memilih': 'Click Test connection to choose',
  'Tes koneksi': 'Test connection',
  'Perintah disalin. Tempel di Terminal.': 'Command copied. Paste it into Terminal.',
  'Perintah disalin. Tempel di PowerShell atau terminal.':
    'Command copied. Paste it into PowerShell or a terminal.',

  /* ---------- Settings: notifikasi ---------- */
  'Notifikasi server': 'Server alerts',
  'Seasible mengecek semua server di latar, juga saat halaman Monitoring tidak dibuka, lalu memberi tahu masalah baru. Klik notifikasinya untuk langsung didiagnosa asisten AI.':
    'Seasible checks all servers in the background, even when the Monitoring page is closed, and tells you about new problems. Click an alert to have the AI assistant diagnose it right away.',
  'Pantau server di latar': 'Monitor servers in the background',
  'Beri tahu saat server tidak bisa dihubungi, disk atau RAM hampir penuh, atau ada service yang gagal.':
    'Alert me when a server is unreachable, disk or RAM is almost full, or a service has failed.',
  Cek: 'Check',
  'Setiap {n} menit': 'Every {n} min',
  'Setiap 1 jam': 'Every hour',
  '{p}% terpakai': '{p}% used',
  'Token bot dihapus.': 'Bot token removed.',

  /* ---------- Settings: Telegram ---------- */
  'Kirim juga ke Telegram': 'Also send to Telegram',
  'Notifikasi sampai ke HP walau Anda tidak di depan komputer.':
    "Alerts reach your phone even when you're away from the computer.",
  'Di Telegram, buka': 'In Telegram, open',
  ', kirim /newbot, lalu salin tokennya.': ', send /newbot, then copy the token.',
  'Buka bot baru Anda dan tekan Start (atau tambahkan bot ke grup tim).':
    'Open your new bot and press Start (or add the bot to a team group).',
  'Tempel token di bawah, tekan Cari chat, lalu Kirim tes.':
    'Paste the token below, press Find chat, then Send test.',
  'Token bot': 'Bot token',
  'Disimpan terenkripsi di komputer ini dan tidak ikut ekspor konfigurasi.':
    'Stored encrypted on this computer and not included in configuration exports.',
  'Tekan Cari chat': 'Press Find chat',
  'Cari chat': 'Find chat',
  'Kirim tes': 'Send test',
  'Pilih chat tujuan:': 'Choose the target chat:',
  'chat pribadi': 'private chat',
  grup: 'group',
  'Kabari juga saat sudah pulih': 'Also notify on recovery',
  'Kirim pesan ketika server kembali normal.': 'Send a message when a server is back to normal.',
  'Belum ada pesan ke bot': 'No messages to the bot yet',
  'Buka bot Anda di Telegram, tekan Start atau kirim pesan apa saja, lalu tekan Cari chat lagi.':
    'Open your bot in Telegram, press Start or send any message, then press Find chat again.',
  'Chat "{name}" dipilih. Simpan pengaturan supaya berlaku.':
    'Chat "{name}" selected. Save settings to apply.',
  'Pesan uji terkirim. Cek Telegram Anda.': 'Test message sent. Check your Telegram.',

  /* ---------- Settings: tes koneksi ---------- */
  'Pastikan control node bisa dijangkau dan Ansible terpasang.':
    'Make sure the control node is reachable and Ansible is installed.',
  'Tes sekarang': 'Test now',
  'Playbook dijalankan dari satu server Linux yang punya Ansible. Pilih salah satu host inventory sebagai control node, lalu klik Pasang Ansible bila belum ada.':
    "Playbooks run from one Linux server that has Ansible. Pick an inventory host as the control node, then click Install Ansible if it isn't installed yet.",
  'Atur control node': 'Set up control node',
  'Simpan pengaturan lalu jalankan tes.': 'Save the settings, then run the test.',
  'Pasang lewat apt, dnf, yum, apk, atau pacman.': 'Install with apt, dnf, yum, apk, or pacman.',
  'Pasang Ansible': 'Install Ansible',

  /* ---------- Settings: cadangan ---------- */
  'Pindah komputer & cadangan': 'Move computers & backup',
  'Simpan server, group, workflow, playbook, environment, skill, memori, dan pengaturan ke satu file. Password, passphrase, token, dan API key tidak ikut karena terenkripsi khusus komputer ini.':
    'Save servers, groups, workflows, playbooks, environments, skills, memory, and settings to one file. Passwords, passphrases, tokens, and API keys are left out because they are encrypted for this computer only.',
  Ekspor: 'Export',
  'Impor…': 'Import…',
  'Isi playbook dan workflow ikut apa adanya. Bila Anda menulis password langsung di dalamnya, simpan file ekspor di tempat aman.':
    'Playbook and workflow contents are exported as is. If you wrote passwords directly in them, keep the export file somewhere safe.',
  'Konfigurasi diekspor': 'Configuration exported',
  'Impor konfigurasi?': 'Import configuration?',
  'Ekspor dari Seasible {version}, {date}: {summary}. Data sekarang diganti dan dicadangkan dulu di folder backups. Aplikasi akan dibuka ulang. Password, passphrase, dan token perlu diisi lagi.':
    'Export from Seasible {version}, {date}: {summary}. Current data will be replaced and backed up first to the backups folder. The app will restart. Passwords, passphrases, and tokens need to be entered again.',
  'Impor dan buka ulang': 'Import and restart',
  '{n} server': 'Servers: {n}',
  '{n} group': 'Groups: {n}',
  '{n} workflow': 'Workflows: {n}',
  '{n} file playbook': 'Playbook files: {n}',
  '{n} environment': 'Environments: {n}',
  '{n} skill custom': 'Custom skills: {n}',
  '{n} catatan memori': 'Memory notes: {n}',

  /* ---------- Panduan langkah awal ---------- */
  'Langkah awal': 'Getting started',
  'Mulai pakai Seasible': 'Get started with Seasible',
  'Ikuti langkah ini sekali. Panduan hilang sendiri setelah semuanya selesai.':
    'Follow these steps once. The guide goes away by itself when everything is done.',
  '{done} dari {total} selesai': '{done} of {total} done',
  'Kemajuan langkah awal': 'Getting started progress',
  'Sembunyikan panduan': 'Hide guide',
  Berikutnya: 'Next',
  'Tambahkan server': 'Add servers',
  'Buka private key': 'Unlock private keys',
  'Hubungi server': 'Reach servers',
  'Siapkan akses root': 'Set up root access',
  'Pilih control node': 'Choose a control node',
  'Pastikan Ansible terpasang': 'Make sure Ansible is installed',
  'Jalankan playbook pertama': 'Run your first playbook',
  '{n} host di inventory': 'Hosts in inventory: {n}',
  'Belum ada server': 'No servers yet',
  'Setelah server ditambahkan': 'After servers are added',
  '{n} host menunggu passphrase': 'Hosts waiting for a passphrase: {n}',
  'Semua private key bisa dipakai': 'All private keys are usable',
  'Menghubungi…': 'Connecting…',
  '{online} dari {total} host online': '{online} of {total} hosts online',
  'Setelah server terhubung': 'After servers are connected',
  '{n} host butuh password sudo': 'Hosts needing a sudo password: {n}',
  '{n} host tanpa sudo': 'Hosts without sudo: {n}',
  'Semua host online bisa menjadi root': 'All online hosts can become root',
  'Langsung dari komputer ini ke tiap server': 'Directly from this computer to each server',
  'Key control node menunggu passphrase': 'Control node key is waiting for a passphrase',
  'Belum dipilih': 'Not chosen yet',
  'Siap menjalankan playbook': 'Ready to run playbooks',
  'Mengecek…': 'Checking…',
  'Belum lolos tes': 'Test not passed yet',
  'Belum dicek': 'Not checked yet',
  'Sudah ada run yang sukses': 'A run has succeeded',
  'Belum ada run yang sukses': 'No successful runs yet',
  '{name} dipakai sebagai control node.': '{name} is now the control node.',
  'Seasible membaca ~/.ssh/config di komputer ini, jadi server yang biasa Anda buka lewat ssh bisa diimport sekaligus beserta key-nya.':
    'Seasible reads ~/.ssh/config on this computer, so the servers you usually open with ssh can be imported at once, keys included.',
  'Import SSH config': 'Import SSH config',
  'Tambah manual': 'Add manually',
  'Tambahkan server dulu di langkah 1.': 'Add servers first in step 1.',
  'Key {key} dikunci passphrase, jadi Seasible belum bisa login ke {hosts}. Isi sekali: passphrase disimpan terenkripsi oleh sistem operasi, tidak pernah ditampilkan lagi, dan otomatis dipakai host lain dengan key yang sama.':
    "Key {key} is locked with a passphrase, so Seasible can't sign in to {hosts} yet. Enter it once: the passphrase is stored encrypted by the operating system, never shown again, and used automatically for other hosts with the same key.",
  'Isi passphrase {name}': 'Enter passphrase for {name}',
  'Semua private key sudah bisa dipakai.': 'All private keys are ready to use.',
  'Terhubung ke {hosts}. Kondisinya bisa dipantau di halaman Monitoring.':
    'Connected to {hosts}. You can watch their health on the Monitoring page.',
  'Menghubungi server lewat SSH…': 'Connecting to servers over SSH…',
  '{name} belum bisa dihubungi': "{name} can't be reached yet",
  'Buka Monitoring': 'Open Monitoring',
  'Hubungkan server dulu di langkah 3.': 'Connect servers first in step 3.',
  'Paket, database, dan workflow butuh akses root. Sudo di {hosts} meminta password. Simpan sekali; dipakai Ansible saat run dan tidak pernah ditampilkan lagi.':
    'Packages, databases, and workflows need root access. Sudo on {hosts} asks for a password. Save it once; Ansible uses it during runs and it is never shown again.',
  'Isi password sudo {name}': 'Enter sudo password for {name}',
  '{hosts} tidak punya sudo': 'No sudo on {hosts}',
  'User SSH host ini bukan root dan tidak punya sudo. Buka Edit host, pilih "su ke root", lalu isi password root.':
    'The SSH user on this host is not root and has no sudo. Open Edit host, choose "su to root", then enter the root password.',
  'Edit {name}': 'Edit {name}',
  'Semua host online bisa menjadi root lewat sudo atau login root.':
    'All online hosts can become root through sudo or a root login.',
  'Paket, database, dan workflow dijalankan Ansible dari satu server Linux. Pilih salah satu server Anda; alamat, user, key, dan passphrase-nya dipakai otomatis.':
    'Ansible runs packages, databases, and workflows from one Linux server. Pick one of your servers; its address, user, key, and passphrase are used automatically.',
  'Key control node masih terkunci': 'Control node key is still locked',
  'Pilih ulang server di bawah agar passphrase-nya ikut disalin, atau isi passphrase key di Settings.':
    'Pick the server below again so its passphrase is copied too, or enter the key passphrase in Settings.',
  'Server untuk control node': 'Server for the control node',
  'Jadikan control node': 'Make control node',
  'Atur manual': 'Set up manually',
  'Key {name} masih terkunci. Isi passphrase-nya dulu di langkah 2.':
    'The key for {name} is still locked. Enter its passphrase first in step 2.',
  'Atur di Settings': 'Set up in Settings',
  'Pilih control node dulu di langkah 5.': 'Choose a control node first in step 5.',
  'Mengecek SSH dan Ansible di control node…': 'Checking SSH and Ansible on the control node…',
  'Memasang Ansible. Biasanya 1 sampai 3 menit…': 'Installing Ansible. Usually 1 to 3 minutes…',
  'Control node bisa dihubungi, tetapi Ansible belum terpasang. Seasible bisa memasangnya lewat package manager server (butuh root atau sudo tanpa password).':
    "The control node is reachable, but Ansible isn't installed. Seasible can install it with the server's package manager (needs root or passwordless sudo).",
  'Tes control node gagal': 'Control node test failed',
  'Siap. {version}': 'Ready. {version}',
  'Seasible mengecek koneksi SSH ke control node dan versi Ansible-nya.':
    'Seasible checks the SSH connection to the control node and its Ansible version.',
  'Ansible gagal dipasang': 'Ansible install failed',
  'Tes lagi': 'Test again',
  'Buka Settings': 'Open Settings',
  'Coba ping semua host dari control node. Kalau hijau, Seasible siap dipakai untuk memasang paket, mengelola database, dan menjalankan workflow.':
    'Try pinging all hosts from the control node. If it turns green, Seasible is ready to install packages, manage databases, and run workflows.',
  'Selesaikan langkah 6 dulu supaya run tidak gagal.':
    "Finish step 6 first so the run doesn't fail.",
  'Jalankan ping': 'Run ping',
  'Buka halaman Run': 'Open Runs page',

  /* ---------- Aplikasi dan update ---------- */
  'Terjadi kesalahan': 'Something went wrong',
  '{message} Detail tersimpan di logs/main.log.': '{message} Details are saved in logs/main.log.',
  'Halaman gagal dimuat: {error}': 'Page failed to load: {error}',
  'Gagal mengunduh update': 'Update download failed',
  'Gagal mengecek update': 'Update check failed',
  'Update otomatis hanya untuk versi terpasang.':
    'Automatic updates are only for the installed version.',
  'Seasible {version} sudah terbaru.': 'Seasible {version} is up to date.',
  'Belum ada versi baru yang diterbitkan.': 'No newer version has been released yet.',

  /* ---------- Komponen umum ---------- */
  Tersimpan: 'Saved',
  Hapus: 'Delete',
  Kritis: 'Critical',
  'Tidak ada yang cocok dengan “{query}”.': 'Nothing matches “{query}”.',
  'Mengumpulkan data…': 'Collecting data…',
  'rata²': 'avg',
  maks: 'max',
  '{n} menit terakhir': 'last {n} min',
  '{label}: {n} titik, terakhir {value}': '{label}: {n} points, latest {value}'
}
