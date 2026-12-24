/**
 * Terjemahan bahasa Inggris. Kunci adalah teks bahasa Indonesia persis seperti di kode,
 * termasuk tanda baca dan parameter `{nama}`. Test `i18n.test.ts` memastikan setiap teks yang
 * dibungkus `t()` atau `tk()` punya terjemahan di sini dengan parameter yang sama.
 */
export const CORE: Record<string, string> = {
  /* ---------- Menu utama ---------- */
  Kelola: 'Manage',
  Otomasi: 'Automation',
  Sistem: 'System',
  Dashboard: 'Dashboard',
  Ringkasan: 'Overview',
  'Asisten AI': 'AI assistant',
  'Tanya dan perbaiki server': 'Ask and fix servers',
  Inventory: 'Inventory',
  'Host dan group': 'Hosts and groups',
  Monitoring: 'Monitoring',
  'CPU, RAM, disk server': 'Server CPU, RAM, disk',
  Database: 'Database',
  'User dan database': 'Users and databases',
  'Clone server': 'Clone server',
  'Pindah ke server baru': 'Move to a new server',
  Workflow: 'Workflow',
  'Canvas langkah': 'Step canvas',
  'Paket & Firewall': 'Packages & Firewall',
  'Pasang paket': 'Install packages',
  Playbooks: 'Playbooks',
  'Editor playbook': 'Playbook editor',
  Perintah: 'Commands',
  'Jalankan bash di server': 'Run bash on servers',
  Cloudflare: 'Cloudflare',
  'Tunnel, domain, dan DNS': 'Tunnels, domains, and DNS',
  Terminal: 'Terminal',
  'SSH dan tunnel ke server': 'SSH and tunnels to servers',
  Runs: 'Runs',
  'Riwayat dan log': 'History and logs',
  Settings: 'Settings',
  Executor: 'Executor',

  /* ---------- Judul dan deskripsi halaman ---------- */
  'Agen sysadmin dan DevOps: diagnosa masalah server dan aplikasi, pasang dan konfigurasi layanan, lalu verifikasi hasilnya. Juga bisa dibuka dari halaman mana pun lewat tombol Tanya AI ({keys}).':
    'A sysadmin and DevOps agent: diagnoses server and app problems, installs and configures services, then verifies the result. Also available from any page with the Ask AI button ({keys}).',
  'Salin isi server lama ke server baru: paket, user, konfigurasi, aplikasi, database, dan Docker.':
    'Copy an old server to a new one: packages, users, configuration, apps, databases, and Docker.',
  'Kelola domain dan DNS di Cloudflare, atur SSL, dan online-kan aplikasi di server lewat Cloudflare Tunnel tanpa membuka port.':
    'Manage Cloudflare domains and DNS, set SSL, and put server apps online through Cloudflare Tunnel without opening ports.',
  'Jalankan perintah bash di server sebagai root, ke satu atau banyak server sekaligus.':
    'Run bash commands as root on one or many servers at once.',
  'Ringkasan server dan aktivitas Ansible.': 'Overview of servers and Ansible activity.',
  'Kelola user dan database PostgreSQL atau MySQL/MariaDB di server.':
    'Manage PostgreSQL or MySQL/MariaDB users and databases on your servers.',
  'Daftar server dan pengelompokannya.': 'Your servers and how they are grouped.',
  'Kondisi server langsung lewat SSH dari komputer ini, tanpa Ansible.':
    'Live server health over SSH from this computer, without Ansible.',
  'Tulis dan kelola playbook Ansible.': 'Write and manage Ansible playbooks.',
  'Pilih paket, atur opsinya, pilih server, lalu pasang. Untuk server Ubuntu atau Debian.':
    'Pick packages, set their options, choose servers, then install. For Ubuntu or Debian servers.',
  'Jalankan playbook dan pantau output-nya secara langsung.':
    'Run playbooks and watch their output live.',
  'Atur cara Seasible menjalankan Ansible.': 'Configure how Seasible runs Ansible.',
  'SSH langsung ke server dari komputer ini. Tidak butuh Ansible.':
    'SSH straight to your servers from this computer. No Ansible needed.',
  'SSH langsung ke server dari komputer ini. Tidak butuh WSL maupun Ansible.':
    'SSH straight to your servers from this computer. No WSL or Ansible needed.',

  /* ---------- Bilah judul, status, dan command palette ---------- */
  'Asisten AI ({keys})': 'AI assistant ({keys})',
  'Tanya AI': 'Ask AI',
  'Lebarkan sidebar ({keys})': 'Expand sidebar ({keys})',
  'Ciutkan sidebar ({keys})': 'Collapse sidebar ({keys})',
  'Lebarkan sidebar': 'Expand sidebar',
  'Ciutkan sidebar': 'Collapse sidebar',
  Cari: 'Search',
  'Cari halaman, server, dan perintah…': 'Search pages, servers, and commands…',
  'Ganti ke mode terang': 'Switch to light mode',
  'Ganti ke mode gelap': 'Switch to dark mode',
  'Ganti ke Bahasa Indonesia': 'Switch to Bahasa Indonesia',
  'Memuat…': 'Loading…',
  'Langsung ke server': 'Direct to servers',
  'Control node belum diatur': 'Control node not set',
  'Executor: tempat Ansible dijalankan. Klik untuk mengatur.':
    'Executor: where Ansible runs. Click to configure.',
  '{n} masalah server': '{n} server issues',
  '{n} run berjalan': '{n} runs in progress',
  'Restart & update ke {version}': 'Restart & update to {version}',
  'Mengunduh {version}': 'Downloading {version}',
  'Versi {version} tersedia': 'Version {version} available',
  'Gagal cek update: {error} Klik untuk coba lagi.':
    'Update check failed: {error} Click to try again.',
  'Cek update': 'Check for updates',
  'Cari perintah': 'Search commands',
  'Cari halaman, workflow, atau aksi...': 'Search pages, workflows, or actions...',
  'Tidak ada hasil.': 'No results.',
  Halaman: 'Pages',
  Aksi: 'Actions',
  pilih: 'select',
  buka: 'open',
  'Buat workflow baru': 'Create a new workflow',
  'Kelola user database': 'Manage database users',
  'Pasang paket ke server': 'Install packages on servers',
  'Ciutkan / lebarkan sidebar': 'Collapse / expand sidebar',

  /* ---------- Error halaman ---------- */
  'Detail error disalin': 'Error details copied',
  'Halaman {page} mengalami error': 'The {page} page ran into an error',
  'Halaman lain tetap bisa dipakai. Detailnya tersimpan di logs/main.log.':
    'Other pages still work. Details are saved in logs/main.log.',
  'Muat ulang halaman': 'Reload page',
  'Salin detail': 'Copy details',
  'Ke Dashboard': 'Go to Dashboard',

  /* ---------- Update ---------- */
  'Seasible {version} siap dipasang': 'Seasible {version} is ready to install',
  'Seasible {version} tersedia': 'Seasible {version} is available',
  'Aplikasi akan ditutup sebentar, dipasang, lalu dibuka lagi.':
    'The app will close briefly, install, then reopen.',
  'Anda memakai versi {current}. Dirilis {date}.': 'You are on version {current}. Released {date}.',
  'Anda memakai versi {current}.': 'You are on version {current}.',
  'Mengunduh update…': 'Downloading update…',
  'Aplikasi tetap bisa dipakai selama mengunduh. Dialog ini boleh ditutup.':
    'You can keep using the app while it downloads. This dialog can be closed.',
  'Pengaturan tetap aman: server, password dan key, token Cloudflare, workflow, playbook, environment, dan riwayat chat disimpan terpisah dari aplikasi, jadi tidak ikut terhapus. Sebelum memasang, semuanya juga dicadangkan otomatis ke folder backups di data aplikasi.':
    'Your setup stays safe: servers, passwords and keys, Cloudflare token, workflows, playbooks, environments, and chat history are stored separately from the app, so nothing is removed. Before installing, everything is also backed up automatically to the backups folder in the app data.',
  'Pengaturan tetap aman: server, password dan key, token Cloudflare, workflow, playbook, environment, dan riwayat chat disimpan terpisah dari aplikasi, jadi tidak ikut terhapus.':
    'Your setup stays safe: servers, passwords and keys, Cloudflare token, workflows, playbooks, environments, and chat history are stored separately from the app, so nothing is removed.',
  'Unduh file .dmg: arm64 untuk Apple Silicon, x64 untuk Mac Intel.':
    'Download the .dmg file: arm64 for Apple Silicon, x64 for Intel Macs.',
  'Keluar dari Seasible (⌘Q), buka file .dmg, lalu seret Seasible ke Applications dan pilih Replace.':
    'Quit Seasible (⌘Q), open the .dmg file, then drag Seasible to Applications and choose Replace.',
  'Buka Seasible. Bila macOS menolaknya, buka System Settings > Privacy & Security lalu klik Open Anyway.':
    'Open Seasible. If macOS blocks it, open System Settings > Privacy & Security and click Open Anyway.',
  'Nanti, pasang saat aplikasi ditutup': 'Later, install when the app closes',
  'Restart & pasang': 'Restart & install',
  Nanti: 'Later',
  'Buka halaman unduhan': 'Open download page',
  'Update sekarang': 'Update now',

  /* ---------- Settings ---------- */
  'Bagian Settings': 'Settings sections',
  Umum: 'General',
  'Tema, bahasa, dan tray': 'Theme, language, and tray',
  'Tema, bahasa, dan menu bar': 'Theme, language, and menu bar',
  'Tempat Ansible berjalan': 'Where Ansible runs',
  'Claude, Codex, 9router': 'Claude, Codex, 9router',
  Notifikasi: 'Alerts',
  'Pantau server, Telegram': 'Server checks, Telegram',
  Cadangan: 'Backup',
  'Ekspor dan impor': 'Export and import',
  Tampilan: 'Appearance',
  'Tersimpan otomatis di komputer ini.': 'Saved automatically on this computer.',
  Tema: 'Theme',
  'Berlaku untuk seluruh aplikasi. Output perintah dan data dari server tampil apa adanya.':
    'Applies to the whole app. Command output and server data are shown as is.',
  'Ikuti sistem': 'Follow system',
  Terang: 'Light',
  Gelap: 'Dark',

  /* ---------- Komponen umum ---------- */
  Batal: 'Cancel',
  Lanjutkan: 'Continue',
  Tutup: 'Close',
  'Tutup (Esc)': 'Close (Esc)',
  'Nama variabel': 'Variable name',
  'Nilai variabel': 'Variable value',
  'Hapus variabel': 'Remove variable',
  'Tambah variabel': 'Add variable',
  Sembunyikan: 'Hide',
  Tampilkan: 'Show',
  'Buat password acak': 'Generate random password',
  Tersalin: 'Copied',
  Salin: 'Copy',
  'Hapus yang tersimpan': 'Remove saved value',
  'Pilih...': 'Select...',
  'Ketik untuk mencari…': 'Type to search…',
  'Cari pilihan': 'Search options',
  Memuat: 'Loading',
  'Tidak ada pilihan.': 'No options.',
  'Belum ada output.': 'No output yet.',

  /* ---------- Waktu dan durasi ---------- */
  '{s} dtk': '{s}s',
  '{m} mnt {s} dtk': '{m}m {s}s',
  '{h} jam {m} mnt': '{h}h {m}m',
  '{d} hari {h} jam': '{d}d {h}h',
  '{m} mnt': '{m}m',
  'baru saja': 'just now',
  '{n} menit lalu': '{n} min ago',
  '{n} jam lalu': '{n} h ago',
  '{n} hari lalu': '{n} d ago',

  /* ---------- Tray dan notifikasi Windows ---------- */
  'Seasible tetap berjalan': 'Seasible is still running',
  'Pemantauan server tetap aktif di tray. Klik kanan ikon Seasible lalu pilih Keluar untuk menutup sepenuhnya.':
    'Server monitoring keeps running in the tray. Right-click the Seasible icon and choose Quit to close it completely.',
  'Update Seasible {version} siap dipasang': 'Seasible update {version} is ready to install',
  'Klik untuk membuka Seasible lalu restart. Bisa juga lewat menu ikon tray.':
    'Click to open Seasible and restart. You can also use the tray icon menu.',
  'Anda memakai {current}. Klik untuk melihat perubahan dan memperbarui.':
    'You are on {current}. Click to see what changed and update.',
  'Restart & pasang update {version}': 'Restart & install update {version}',
  'Update {version} tersedia': 'Update {version} available',
  'Semua server normal': 'All servers healthy',
  'Buka Seasible': 'Open Seasible',
  'Cek server sekarang': 'Check servers now',
  Keluar: 'Quit',

  /* ---------- Workflow di menu dan Dashboard ---------- */
  'Urutan langkah otomatis': 'Automated step sequence',
  'Susun langkah, pilih server, lalu jalankan.': 'Arrange steps, choose servers, then run.'
}
