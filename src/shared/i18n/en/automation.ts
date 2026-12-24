/** Terjemahan bahasa Inggris: Workflow, Playbooks, dan Clone server. Lihat `core.ts` untuk aturan kunci. */
export const AUTOMATION: Record<string, string> = {
  /* ---------- Umum ---------- */
  Hapus: 'Delete',
  Simpan: 'Save',
  'Simpan ({keys})': 'Save ({keys})',
  Jalankan: 'Run',
  Berjalan: 'Running',
  Buang: 'Discard',
  'Buang perubahan?': 'Discard changes?',
  Buat: 'Create',
  Kembali: 'Back',
  Tambah: 'Add',
  Lewati: 'Skip',
  Ulangi: 'Retry',
  'Coba lagi': 'Try again',
  Selesai: 'Done',
  Dibatalkan: 'Cancelled',
  Mulai: 'Start',
  Panduan: 'Guide',
  'Pilih semua': 'Select all',
  'Tidak ada yang cocok.': 'No matches.',
  'Tanpa nama': 'Untitled',
  'Belum disimpan': 'Unsaved',
  'belum disimpan': 'unsaved',
  'Lihat log': 'View log',
  'Lihat log run': 'View run log',
  'Tutup panel': 'Close panel',
  'Semua server': 'All servers',
  'semua host': 'all hosts',
  'tidak ada': 'none',
  '{n} dipilih': '{n} selected',
  Siap: 'Ready',
  'Belum siap': 'Not ready',
  Memeriksa: 'Checking',
  'Periksa lagi': 'Check again',

  /* ---------- Workflow: toolbar dan daftar ---------- */
  'Workflow baru': 'New workflow',
  'Nama workflow': 'Workflow name',
  'Kelola workflow': 'Manage workflows',
  'Cari workflow': 'Search workflows',
  'Belum ada workflow tersimpan.': 'No saved workflows yet.',
  'Hapus workflow': 'Delete workflow',
  'Hapus workflow {name}': 'Delete workflow {name}',
  'Hapus workflow?': 'Delete workflow?',
  'Workflow "{name}" akan dihapus permanen. Riwayat run-nya tetap ada di halaman Runs.':
    'Workflow "{name}" will be permanently deleted. Its run history stays on the Runs page.',
  'Workflow "{name}" akan dihapus permanen.': 'Workflow "{name}" will be permanently deleted.',
  'Workflow "{name}" dihapus.': 'Workflow "{name}" deleted.',
  'Workflow dihapus.': 'Workflow deleted.',
  'Workflow disimpan.': 'Workflow saved.',
  'Workflow ini punya perubahan yang belum disimpan.': 'This workflow has unsaved changes.',
  'Workflow dijalankan.': 'Workflow started.',
  'Panduan dan contoh workflow': 'Workflow guide and examples',
  'Lihat YAML hasil kompilasi': 'View compiled YAML',

  /* ---------- Workflow: jalur ---------- */
  '{n} langkah: {steps}': '{n} steps: {steps}',

  /* ---------- Workflow: canvas ---------- */
  'Alat canvas': 'Canvas tools',
  'Urungkan ({keys})': 'Undo ({keys})',
  'Ulangi ({keys})': 'Redo ({keys})',
  Rapikan: 'Tidy up',
  'Hapus yang dipilih (Delete). Klik garis sambungan untuk memilihnya.':
    'Delete selection (Delete). Click a connection line to select it.',
  'Canvas terkunci. Klik untuk membuka.': 'Canvas is locked. Click to unlock.',
  'Tutup info akses': 'Close access info',

  /* ---------- Workflow: node ---------- */
  'Tambah node': 'Add node',
  'Sembunyikan panel': 'Hide panel',
  'Klik untuk menambah, atau seret ke canvas': 'Click to add, or drag onto the canvas',
  'Titik awal': 'Starting point',
  'Resep tidak dikenal': 'Unknown recipe',
  Resep: 'Recipe',
  'Hapus langkah': 'Remove step',
  'Hapus ({keys} untuk batal)': 'Remove ({keys} to undo)',
  'Server (titik awal)': 'Server (starting point)',
  'Jalankan di': 'Run on',
  'Langkah ini tidak punya pengaturan.': 'This step has no settings.',

  /* ---------- Workflow: panduan dan contoh ---------- */
  'Minta AI buatkan': 'Ask AI to build one',
  'Server baru yang aman': 'Secure new server',
  'Update, swap, patch otomatis, firewall, dan Fail2ban.':
    'Updates, swap, automatic patches, firewall, and Fail2ban.',
  'Web Node.js + SSL': 'Node.js web app + SSL',
  'PHP / Laravel': 'PHP / Laravel',
  'Nginx, PHP-FPM, MariaDB, situs PHP (folder public), dan HTTPS.':
    'Nginx, PHP-FPM, MariaDB, a PHP site (public folder), and HTTPS.',
  'API Go + SSL': 'Go API + SSL',
  'Go, Nginx sebagai reverse proxy ke port 8080, dan HTTPS.':
    'Go, Nginx as a reverse proxy to port 8080, and HTTPS.',
  'Frontend React / Vue': 'React / Vue frontend',
  'Nginx untuk hasil build SPA (fallback ke index.html) dan HTTPS.':
    'Nginx for an SPA build (falls back to index.html) and HTTPS.',
  'Docker + Portainer': 'Docker + Portainer',
  'Docker beserta panel web untuk mengelola container.':
    'Docker with a web panel for managing containers.',
  'VPN WireGuard': 'WireGuard VPN',
  'wg-easy: VPN dengan panel web untuk membuat akun klien.':
    'wg-easy: a VPN with a web panel for creating client accounts.',

  /* ---------- Workflow: langkah ---------- */
  'Pilih dulu server tujuan workflow ini.': 'Choose the target servers for this workflow first.',
  'Buang perubahan workflow?': 'Discard workflow changes?',
  'Buka workflow': 'Open workflow',
  'Susun langkah otomatis mengikuti sambungan ({keys})':
    'Arrange steps automatically along their connections ({keys})',
  'Gandakan yang dipilih ({keys})': 'Duplicate selection ({keys})',
  'Kunci canvas supaya langkah tidak tergeser': 'Lock the canvas so steps do not move',
  'Klik langkah di panel kiri untuk menambahkannya. Langkah baru otomatis tersambung.':
    'Click a step in the left panel to add it. New steps connect automatically.',
  'Hapus server ini': 'Remove this server',
  'Tambah langkah': 'Add step',
  'Sembunyikan panel langkah': 'Hide steps panel',
  'Alur baru untuk server lain': 'A new flow for other servers',
  'Cari langkah': 'Search steps',
  'Cari langkah...': 'Search steps...',
  'Nama langkah': 'Step name',
  Dilewati: 'Skipped',
  'Sisipkan langkah di bawahnya': 'Insert a step below',
  Gandakan: 'Duplicate',
  'Perlu diisi': 'Needs input',
  'Masukkan ke alur': 'Add to flow',
  Naikkan: 'Move up',
  Turunkan: 'Move down',
  'Menu langkah {name}': 'Menu for step {name}',
  'Menu workflow': 'Workflow menu',

  /* ---------- Workflow: daftar langkah ---------- */
  'Server tujuan': 'Target servers',
  'Server tujuan, alur {n}': 'Target servers, flow {n}',
  'Boleh dikosongkan: Seasible akan bertanya setiap kali dijalankan.':
    'You can leave this empty: Seasible asks every time you run it.',
  'Dipilih saat dijalankan': 'Chosen when you run it',
  'Hapus alur ini': 'Delete this flow',
  'Belum ada langkah. Tambahkan yang mau dikerjakan di server.':
    'No steps yet. Add what you want done on the server.',
  'Dijalankan dari atas ke bawah. Klik langkah untuk mengubah isinya.':
    'Runs from top to bottom. Click a step to edit it.',
  'Alur ini bercabang, jadi urutannya diatur di Canvas.':
    'This flow has branches, so its order is set on the Canvas.',
  'Buka Canvas': 'Open Canvas',
  'Belum tersambung': 'Not connected',
  'Langkah ini tidak akan dijalankan sampai dimasukkan ke alur.':
    'This step will not run until it is added to a flow.',
  'Tambah alur untuk server lain (langkah berbeda)':
    'Add a flow for other servers (different steps)',
  'Pilih yang mau dikerjakan di server.': 'Choose what to do on the server.',
  '{n} langkah perlu diisi dulu': '{n} steps need input first',
  'Isi bagian yang ditandai kuning, lalu workflow siap dijalankan.':
    'Fill in the parts marked yellow, then the workflow is ready to run.',
  Lengkapi: 'Fill in',
  'Langkah "{name}" dihapus.': 'Step "{name}" removed.',
  'Alur "{name}" dihapus.': 'Flow "{name}" removed.',

  /* ---------- Workflow: pilih server lalu jalankan ---------- */
  'Jalankan di server mana?': 'Which servers should it run on?',
  '"{name}" punya {n} alur. Centang yang mau dijalankan, lalu pilih servernya.':
    '"{name}" has {n} flows. Tick the ones to run, then choose their servers.',
  'Tidak ikut dijalankan karena belum tersambung: {steps}':
    'Not included because they are not connected: {steps}',
  'Ini akan berjalan di semua server aktif ({n}).': 'This will run on all active servers ({n}).',
  'Simulasi dulu (check mode)': 'Simulate first (check mode)',
  'Hanya melihat apa yang akan berubah. Server tidak diubah.':
    'Only shows what would change. Servers are not changed.',
  'Pilih server dulu': 'Choose servers first',
  'Pilih alur dulu': 'Choose a flow first',
  'Tidak ada server aktif yang cocok dengan {target}.': 'No active server matches {target}.',
  '{name} = server belum dipilih; Seasible menanyakannya saat dijalankan.':
    '{name} = no server chosen yet; Seasible asks when you run it.',
  'Alur {n}: {name}': 'Flow {n}: {name}',
  'Langkah sebelumnya juga dipakai alur lain, jadi langkah baru ikut berjalan di: {names}. Untuk cabang terpisah, pakai Canvas.':
    'The previous step is shared with other flows, so the new step also runs on: {names}. Use Canvas for a separate branch.',
  'Simulasikan di {n} server': 'Simulate on {n} servers',
  'Jalankan di {n} server': 'Run on {n} servers',
  'Simulasi dimulai.': 'Simulation started.',
  'Tambahkan minimal satu langkah dulu.': 'Add at least one step first.',
  'Lengkapi dulu langkah "{name}".': 'Fill in the step "{name}" first.',

  /* ---------- Workflow: halaman awal ---------- */
  'Beberapa langkah yang dijalankan berurutan di server. Susun sekali, pakai berulang kali.':
    'Several steps that run in order on a server. Build it once, use it again and again.',
  'Pilih langkahnya': 'Choose the steps',
  'Ambil contoh di bawah, susun sendiri, atau minta AI.':
    'Take an example below, build your own, or ask AI.',
  'Isi yang ditandai kuning': 'Fill in what is marked yellow',
  'Misalnya nama domain. Sisanya sudah terisi.':
    'Such as a domain name. The rest is already filled in.',
  'Jalankan, lalu pilih servernya': 'Run it, then choose the servers',
  'Bisa simulasi dulu tanpa mengubah server.':
    'You can simulate first without changing the server.',
  'Workflow tersimpan': 'Saved workflows',
  'Buat baru dari contoh': 'Create new from an example',
  'Mulai kosong': 'Start blank',
  'Nginx, Node.js, PM2, domain ke aplikasi, dan HTTPS.':
    'Nginx, Node.js, PM2, a domain for the app, and HTTPS.',

  /* ---------- Playbooks ---------- */
  'Buka folder': 'Open folder',
  'Playbook baru': 'New playbook',
  Rename: 'Rename',
  'Rename playbook': 'Rename playbook',
  'Perubahan yang belum disimpan akan hilang.': 'Unsaved changes will be lost.',
  'Playbook disimpan.': 'Playbook saved.',
  'Playbook dibuat.': 'Playbook created.',
  'Playbook di-rename.': 'Playbook renamed.',
  'Hapus playbook?': 'Delete playbook?',
  'File {name} akan dihapus permanen.': 'File {name} will be permanently deleted.',
  'Playbook dihapus.': 'Playbook deleted.',
  '{n} rahasia dipindahkan ke environment {env}. Pilih environment itu saat menjalankan.':
    '{n} secrets moved to environment {env}. Choose that environment when you run.',
  'Ada rahasia yang ditulis langsung': 'Secrets are written in plain text',
  'baris {line} ({key})': 'line {line} ({key})',
  ', dan {n} lagi': ', and {n} more',
  'File playbook tersimpan polos dan bisa ikut terbaca. Pindahkan ke environment supaya terenkripsi dan disensor dari log.':
    'Playbook files are stored as plain text and can be read. Move them to an environment so they are encrypted and masked in logs.',
  'Pilih environment': 'Choose environment',
  Pindahkan: 'Move',
  'Pindahkan ke {env}': 'Move to {env}',
  'environment default': 'default environment',
  'Pilih playbook di kiri, atau buat yang baru.':
    'Choose a playbook on the left, or create a new one.',
  'Belum ada playbook': 'No playbooks yet',
  'Nama file': 'File name',
  'Disimpan sebagai {name}': 'Saved as {name}',
  'Ekstensi .yml ditambahkan otomatis.': 'The .yml extension is added automatically.',
  'Gunakan huruf, angka, titik, garis bawah, atau tanda hubung.':
    'Use letters, numbers, dots, underscores, or hyphens.',

  /* ---------- Playbooks: panduan editor ---------- */
  'Tutup panduan': 'Close guide',
  Struktur: 'Structure',
  'Judul play': 'Play title',
  'server tujuan': 'target servers',
  'sebagai root': 'as root',
  Langkah: 'Step',
  'Sisipkan kerangka playbook': 'Insert playbook skeleton',
  'Modul & pola': 'Modules & patterns',
  'Cari: apt, file, loop…': 'Search: apt, file, loop…',
  'Cari panduan': 'Search guide',
  'Sisipkan di bawah kursor': 'Insert below the cursor',
  'Variabel & Jinja': 'Variables & Jinja',
  'Klik untuk menyalin': 'Click to copy',
  'Nama host di Inventory': 'Host name in Inventory',
  'IP utama server': 'Main server IP',
  'Nama OS, mis. Ubuntu': 'OS name, e.g. Ubuntu',
  'Total RAM (MB)': 'Total RAM (MB)',
  'Item saat ini di dalam loop': 'Current item in a loop',
  'Output task yang di-register': 'Output of a registered task',
  'Nilai cadangan bila variabel kosong': 'Fallback value when the variable is empty',
  'Indentasi YAML memakai 2 spasi; garis tipis vertikal membantu meluruskan.':
    'YAML indentation uses 2 spaces; the thin vertical guides help you line things up.',
  'Ketik nama modul atau kunci lalu pilih saran (Ctrl+Spasi untuk memunculkan).':
    'Type a module or key name, then pick a suggestion (Ctrl+Space to show them).',
  'Perintah yang hanya membaca: tambahkan': 'For read-only commands, add',
  'Coba dulu dengan Check mode di halaman Runs sebelum menjalankan sungguhan.':
    'Try it first with Check mode on the Runs page before running it for real.',
  'Simpan cepat dengan {save}; cari dengan {find}.':
    'Save quickly with {save}; search with {find}.',

  /* ---------- Playbooks: environment ---------- */
  'Variabel untuk playbook, misalnya production dan staging. Pakai di playbook sebagai {{ nama_variabel }} lalu pilih environment saat menjalankan.':
    'Variables for playbooks, for example production and staging. Use them in a playbook as {{ variable_name }}, then choose the environment when you run.',
  'Nama ini sudah dipakai di atas.': 'This name is already used above.',
  'Nama variabel wajib diisi.': 'Variable name is required.',
  'Perubahan environment ini belum disimpan.': 'Changes to this environment are not saved.',
  'Environment disimpan.': 'Environment saved.',
  'Hapus environment {name}?': 'Delete environment {name}?',
  'Semua variabel dan rahasianya ikut dihapus. Playbook yang memakainya perlu environment lain.':
    'All its variables and secrets are deleted too. Playbooks that use it will need another environment.',
  'Environment dihapus.': 'Environment deleted.',
  'Environment baru': 'New environment',
  'Nama environment': 'Environment name',
  Rahasia: 'Secret',
  Nama: 'Name',
  Nilai: 'Value',
  nilai: 'value',
  'Tersimpan. Isi untuk mengganti': 'Saved. Type to replace',
  'Nilai rahasia': 'Secret value',
  'Belum ada variabel.': 'No variables yet.',
  'Nilai rahasia dienkripsi oleh sistem operasi, tidak pernah ditampilkan lagi, tidak terlihat oleh Asisten AI, dan disensor dari log run. Saat run, nilainya dikirim sebagai file sementara yang dihapus setelah selesai.':
    'Secret values are encrypted by the operating system, never shown again, hidden from the AI assistant, and masked in run logs. During a run, they are sent as a temporary file that is deleted afterwards.',
  'Belum ada environment': 'No environments yet',
  'Buat environment untuk menyimpan variabel seperti alamat database, dan rahasia seperti password atau token.':
    'Create an environment to store variables such as a database address, and secrets such as passwords or tokens.',
  'Hapus environment': 'Delete environment',

  /* ---------- Clone: progres ---------- */
  'Sistem dan paket': 'System and packages',
  Pengguna: 'Users',
  'Konfigurasi, service, dan keamanan': 'Configuration, services, and security',
  'Aplikasi dan data': 'Apps and data',
  'Selesai dengan catatan': 'Done with notes',
  'Ada yang gagal': 'Some steps failed',
  '{container} pindah ke {engine} server': '{container} moves to {engine} server',
  '{container} tetap di Docker': '{container} stays in Docker',
  'Database di container: {list}.': 'Container databases: {list}.',
  '{agent} mengawasi setiap langkah dan langsung memperbaiki langkah yang gagal.':
    '{agent} watches every step and fixes failed steps right away.',
  '{agent} mengawasi setiap langkah dan meminta persetujuan Anda untuk memperbaiki langkah yang gagal.':
    '{agent} watches every step and asks for your approval before fixing failed steps.',
  'Paket dipasang, user dibuat, dan file serta database dari {source} ditulis ke {target}; file dengan nama sama di {target} ditimpa.':
    'Packages are installed, users are created, and files and databases from {source} are written to {target}; files with the same name on {target} are overwritten.',
  '{source} hanya dibaca, kecuali container Docker yang dihentikan sebentar selama volume disalin.':
    '{source} is only read, except for Docker containers that are stopped briefly while volumes are copied.',
  '{source} hanya dibaca.': '{source} is only read.',
  'Proses bisa memakan waktu lama untuk data besar.': 'This can take a long time for large data.',
  'Jalankan rencana {agent} untuk {target}?': 'Run the {agent} plan for {target}?',
  'Clone {source} ke {target}?': 'Clone {source} to {target}?',
  'Jalankan rencana': 'Run plan',
  'Mulai clone': 'Start clone',
  'Clone {source} ke {target} dimulai': 'Clone of {source} to {target} started',
  'Batalkan clone?': 'Cancel clone?',
  'Langkah yang sedang berjalan dihentikan. Yang sudah tersalin tetap ada di server baru; jalankan clone lagi untuk melanjutkan.':
    'The running step is stopped. What has been copied stays on the new server; run the clone again to continue.',
  'Batalkan clone': 'Cancel clone',
  'Lihat progres clone': 'View clone progress',
  'Clone terakhir': 'Last clone',
  'Diawasi {agent}': 'Supervised by {agent}',
  '{done}/{total} langkah': '{done}/{total} steps',
  'Buka Monitoring': 'Open Monitoring',
  'Ulangi langkah ini, lalu lanjutkan langkah sesudahnya yang terlewati':
    'Retry this step, then continue with the skipped steps after it',
  'Langkah berikutnya': 'Next steps',

  /* ---------- Clone: persiapan ---------- */
  '1. Pilih server': '1. Choose servers',
  'Server lama hanya dibaca. Data dialirkan lewat komputer ini, jadi kedua server tidak perlu saling terhubung.':
    'The old server is only read. Data streams through this computer, so the two servers do not need to reach each other.',
  'Server lama (sumber)': 'Old server (source)',
  'Pilih server': 'Choose a server',
  'Server baru (tujuan)': 'New server (target)',
  'Pilih server kosong': 'Choose an empty server',
  'Pindai dan susun rencana': 'Scan and build a plan',
  Pindai: 'Scan',
  'Tambahkan server baru ke Inventory dulu (beli VPS kosong dengan OS yang sama, lalu tambahkan host-nya).':
    'Add the new server to Inventory first (get an empty VPS with the same OS, then add its host).',
  'Buka Inventory': 'Open Inventory',
  'Memindai {source} (paket, user, konfigurasi, folder, database, Docker) dan memeriksa {target}. Biasanya kurang dari satu menit, lebih lama bila foldernya besar.':
    'Scanning {source} (packages, users, configuration, folders, databases, Docker) and checking {target}. This usually takes under a minute, longer for large folders.',
  'Gagal memindai {name}': 'Could not scan {name}',
  'Gagal memeriksa {name}': 'Could not check {name}',
  'Server lama': 'Old server',
  'Server baru': 'New server',
  '{size} terpakai': '{size} used',
  '{size} kosong': '{size} free',
  'Arsitektur berbeda ({from} → {to}). Program dan paket tidak bisa dipindah ke arsitektur lain.':
    'Different architecture ({from} → {to}). Programs and packages cannot be moved to another architecture.',
  'Sistem operasi berbeda ({from} → {to}). Pasang {from} di server baru supaya paket dan konfigurasi cocok.':
    'Different operating system ({from} → {to}). Install {from} on the new server so packages and configuration match.',
  'Versi berbeda ({from} → {to}). Sebagian paket bisa berganti nama atau versi (misalnya PHP atau PostgreSQL); yang tidak tersedia dilewati dan dilaporkan. Paling aman memakai versi yang sama.':
    'Different version ({from} → {to}). Some packages may change name or version (such as PHP or PostgreSQL); unavailable ones are skipped and reported. Using the same version is safest.',
  'Ruang disk server baru tidak cukup: perlu sekitar {need}, tersedia {free}.':
    'Not enough disk space on the new server: needs about {need}, {free} available.',
  'Server baru sudah berisi data ({list}). File dengan nama sama akan ditimpa isi server lama.':
    'The new server already has data ({list}). Files with the same name will be overwritten by the old server.',
  'Server baru tampaknya sudah dipakai ({n} paket dipasang manual). Clone paling aman ke server yang masih kosong.':
    'The new server seems to be in use already ({n} packages installed manually). Cloning to an empty server is safest.',
  '3. Isi yang disalin': '3. What gets copied',
  '2. Pilih yang disalin': '2. Choose what to copy',
  '{n} dari {total} dipilih · sekitar {size} data':
    '{n} of {total} selected · about {size} of data',
  'sudah dipilih AI, tetap bisa Anda ubah': 'picked by AI, you can still change it',
  Kosongkan: 'Clear',
  'Pilih semua {group}': 'Select all {group}',
  'Dilewati: ': 'Skipped: ',
  'Database di container': 'Container databases',
  'Defaultnya mengikuti server lama: tetap di Docker. Pilih database server bila ingin datanya (user dan password ikut) dipindah ke database yang dipasang langsung di server baru.':
    'By default it follows the old server: it stays in Docker. Choose a database server to move the data (including users and passwords) into a database installed directly on the new server.',
  'Hentikan container sebentar saat menyalin volume':
    'Stop containers briefly while copying volumes',
  'Data database di dalam volume tersalin utuh dan konsisten. Container di server lama mati selama volume disalin, lalu otomatis dinyalakan lagi.':
    'Database data inside volumes is copied complete and consistent. Containers on the old server are stopped while volumes are copied, then started again automatically.',
  'AI hanya menyalin': 'AI only copies',
  'Tidak ikut disalin dari folder aplikasi': 'Not copied from app folders',
  'Cache, file sementara, dan data yang bisa dibuat ulang, supaya tidak ada salinan yang sia-sia.':
    'Caches, temporary files, and data that can be regenerated, so nothing is copied for no reason.',
  'Boleh pola seperti': 'Patterns are allowed, such as',
  'Ikutkan {pattern}': 'Include {pattern}',
  '4. Perintah AI di server baru': '4. AI commands on the new server',
  'Dijalankan sebagai root di server baru saja. Hilangkan centang untuk melewatinya.':
    'Run as root on the new server only. Uncheck to skip.',
  'Sebelum menyalin': 'Before copying',
  'Setelah semua tersalin': 'After everything is copied',
  'Tidak ada penyesuaian tambahan; mesin clone sudah cukup untuk server ini.':
    'No extra adjustments; the clone engine is enough for this server.',
  'Perbaiki otomatis bila ada langkah gagal': 'Fix failed steps automatically',
  'AI mendiagnosis langkah yang gagal lalu langsung menjalankan perbaikannya. Bila dimatikan, setiap perbaikan menunggu persetujuan Anda. Perintah berisiko (hapus folder, sed -i, skrip dari internet) selalu ditanyakan.':
    'AI diagnoses failed steps and runs the fix right away. When off, every fix waits for your approval. Risky commands (deleting folders, sed -i, scripts from the internet) always ask first.',
  'Perlu dicek sendiri': 'Check these yourself',
  'Yang tidak pernah disalin: konfigurasi SSH, jaringan, hostname, fstab, dan kernel, supaya server baru tetap bisa diakses.':
    'Never copied: SSH configuration, network, hostname, fstab, and kernel, so the new server stays reachable.',
  'Jalankan rencana AI ke {host}': 'Run AI plan on {host}',
  'Mulai clone ke {host}': 'Start clone to {host}',
  'Pindahkan server lama ke server baru': 'Move an old server to a new one',
  'Pilih server lama dan server baru, lalu pindai. {agent} membaca kedua server, menyusun rencana tanpa salinan ganda dan bentrokan, lalu mengawasi prosesnya. Anda tetap bisa memeriksa rencananya sebelum mulai.':
    'Choose the old and new servers, then scan. {agent} reads both servers, builds a plan without duplicate copies or conflicts, then supervises the process. You can still review the plan before starting.',
  'Pilih server lama dan server baru yang masih kosong (sebaiknya OS dan versinya sama), lalu pindai. Anda bisa memilih apa saja yang disalin sebelum mulai.':
    'Choose the old server and an empty new server (ideally the same OS and version), then scan. You can choose what gets copied before starting.',

  /* ---------- Clone: AI dan database ---------- */
  'Dikerjakan oleh': 'Done by',
  'AI menyusun rencana, mencegah duplikat dan bentrok, lalu mengawasi.':
    'AI builds the plan, prevents duplicates and conflicts, then supervises.',
  'Anda sendiri yang memilih isi yang disalin.': 'You choose what gets copied yourself.',
  '{agent} belum siap': '{agent} is not ready',
  Penting: 'High',
  Sedang: 'Medium',
  Ringan: 'Low',
  '2. Rencana dari {agent}': '2. Plan from {agent}',
  'AI membaca kedua server, memilih yang perlu disalin, mencegah salinan ganda, dan membereskan bentrokan di server baru.':
    'AI reads both servers, picks what needs copying, prevents duplicate copies, and resolves conflicts on the new server.',
  '{agent} sedang menganalisis kedua server...': '{agent} is analyzing both servers...',
  'Menunggu jawaban...': 'Waiting for a response...',
  'Rencana AI gagal disusun': 'The AI plan could not be built',
  'Pilih sendiri (manual)': 'Choose myself (manual)',
  'Rencana siap.': 'Plan ready.',
  'Analisis lengkap': 'Full analysis',
  'Bentrokan dan solusinya': 'Conflicts and how they are resolved',
  'Tidak ada bentrokan dengan isi server baru.': 'No conflicts with the new server contents.',
  'Usulan yang ditolak Seasible': 'Suggestions rejected by Seasible',
  'Ada yang perlu diubah?': 'Anything to change?',
  'Contoh: jangan salin /home/lama, database di Docker saja, pakai PHP 8.3':
    'Example: do not copy /home/old, keep databases in Docker, use PHP 8.3',
  'Susun ulang rencana': 'Rebuild plan',
  'Dijalankan sebagai root di server baru. Server lama tidak disentuh.':
    'Runs as root on the new server. The old server is not touched.',
  'Jalankan perbaikan': 'Run fix',
  '{target} tidak punya akses root': '{target} has no root access',
  'Bila ini terjadi setelah clone sebelumnya, sudoers user login {target} kemungkinan tertimpa sudoers server lama. Seasible bisa memulihkannya: masuk sebagai user login server lama (ikut dibuat clone), mengembalikan sudo user login {target}, lalu menghapus user lama itu. Username dan password user login {target} tidak diubah.':
    "If this happened after an earlier clone, the sudoers of {target}'s login user were probably overwritten by the old server's sudoers. Seasible can restore it: sign in as the old server's login user (created by the clone), restore sudo for {target}'s login user, then remove that old user. The username and password of {target}'s login user are not changed.",
  'Pulihkan akses root': 'Restore root access',
  'Tetap Docker': 'Keep Docker',
  'Pakai {engine} server': 'Use {engine} server',
  'Pasang {engine} server': 'Install {engine} server',
  '{engine} di Docker': '{engine} in Docker',
  'tidak berjalan': 'not running',
  'Tempat database {name}': 'Where database {name} runs',
  'Server baru sudah punya {engine} {version}. Tetap pakai Docker seperti server lama, atau pakai {engine} server?':
    'The new server already has {engine} {version}. Keep using Docker like the old server, or use the {engine} server?',
  'Saran {agent}: pakai {engine} server.': '{agent} suggests: use {engine} server.',
  'Saran {agent}: tetap Docker.': '{agent} suggests: keep Docker.',
  'Ikuti saran': 'Follow suggestion',

  /* ---------- Pemeriksa playbook dan pilihan paket ---------- */
  'YAML tidak boleh memakai karakter Tab; pakai spasi.':
    'YAML cannot contain Tab characters; use spaces.',
  'Playbook harus berupa daftar play, diawali "- name: ..." lalu hosts dan tasks.':
    'A playbook must be a list of plays, starting with "- name: ..." followed by hosts and tasks.',
  'Play ke-{n} belum punya "hosts" (mis. hosts: all).':
    'Play {n} has no "hosts" yet (for example hosts: all).',
  '"{section}" di play ke-{n} harus berupa daftar task (diawali "- ").':
    '"{section}" in play {n} must be a list of tasks (starting with "- ").',
  'Pilih minimal satu paket.': 'Select at least one package.',
  'Path berisi karakter yang tidak valid.': 'The path contains invalid characters.'
}
