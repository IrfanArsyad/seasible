/** Terjemahan bahasa Inggris: pesan main process di src/main/services. Lihat `core.ts` untuk aturan kunci. */
export const MAIN_SERVICES: Record<string, string> = {
  /* ---------- Asisten AI ---------- */
  '{url} menjawab {status}.': '{url} responded with {status}.',
  'API key salah atau belum diisi.': 'The API key is wrong or empty.',
  'Terhubung. {n} model tersedia.': 'Connected. Models available: {n}.',
  'Terhubung, tetapi belum ada model.': 'Connected, but no models are available yet.',
  'Tidak bisa menghubungi {url}: {error}. Pastikan 9router sudah berjalan.':
    'Cannot reach {url}: {error}. Make sure 9router is running.',
  'Daftar model Codex belum ada. Jalankan Codex sekali atau ketik nama modelnya.':
    'No Codex model list yet. Run Codex once or type the model name.',
  'Pilih model AI dulu di Settings, bagian Asisten AI.':
    'Choose an AI model first in Settings, under AI assistant.',
  'Saya berhenti di sini supaya tidak berputar terlalu lama. Mau saya lanjutkan?':
    "I'm stopping here so I don't go in circles for too long. Should I continue?",
  'Tidak bisa menghubungi AI di {url}: {error}. Pastikan 9router berjalan.':
    'Cannot reach the AI at {url}: {error}. Make sure 9router is running.',
  'AI menolak permintaan ({status}): {detail}': 'The AI rejected the request ({status}): {detail}',
  'kesalahan tidak dikenal': 'unknown error',
  'Melihat daftar server': 'Viewing the server list',
  'Mengecek kondisi {host}': 'Checking the health of {host}',
  'Melihat riwayat run': 'Viewing run history',
  'Membaca log run': 'Reading the run log',
  'Melihat katalog paket': 'Viewing the package catalog',
  'Melihat daftar workflow': 'Viewing workflows',
  'Membaca workflow {name}': 'Reading workflow {name}',
  'Melihat daftar playbook': 'Viewing playbooks',
  'Membaca playbook {name}': 'Reading playbook {name}',
  'Melihat daftar environment': 'Viewing environments',
  'Melihat {path} di komputer ini': 'Viewing {path} on this computer',
  'Melihat daftar drive di komputer ini': 'Viewing drives on this computer',
  'Mengecek {url}': 'Checking {url}',
  Dokumen: 'Document',
  'Membuat {name}': 'Creating {name}',
  'semua server': 'all servers',
  'AI ingin menjalankan perintah di': 'AI wants to run a command on',
  'Menyimpan playbook {name}': 'Saving playbook {name}',
  'Playbook {name} tidak berubah': 'Playbook {name} unchanged',
  'AI ingin mengganti isi playbook': 'AI wants to replace the contents of playbook',
  'Playbook {name} diperbarui': 'Playbook {name} updated',
  'Playbook {name} dibuat': 'Playbook {name} created',
  'AI ingin mensimulasikan playbook di': 'AI wants to simulate a playbook on',
  'AI ingin menjalankan playbook di': 'AI wants to run a playbook on',
  '(check mode, tidak mengubah server)': "(check mode, doesn't change the servers)",
  'host sesuai playbook': 'hosts set in the playbook',
  'Menyusun workflow {name}': 'Building workflow {name}',
  'Workflow {name} disimpan': 'Workflow {name} saved',
  'AI ingin mensimulasikan workflow di': 'AI wants to simulate a workflow on',
  'AI ingin menjalankan workflow di': 'AI wants to run a workflow on',
  'Mengenali server {host} (tersimpan {n} menit lalu)':
    'Getting to know server {host} (saved {n} min ago)',
  'Mengenali server {host} (tersimpan {n} jam lalu)':
    'Getting to know server {host} (saved {n} h ago)',
  'Mengenali server {host}': 'Getting to know server {host}',
  'Membaca {path} · {host}': 'Reading {path} · {host}',

  /* ---------- Pemantauan latar dan notifikasi ---------- */
  'Notifikasi Telegram gagal: {reason}': 'Telegram notification failed: {reason}',
  'Klik untuk diagnosa dengan AI.': 'Click to diagnose with AI.',

  /* ---------- Riwayat chat, dokumen, memori, skill ---------- */
  'ID percakapan tidak valid.': 'Invalid conversation ID.',
  'Percakapan terlalu besar untuk disimpan. Mulai percakapan baru.':
    'The conversation is too large to save. Start a new conversation.',
  'Isi dokumen kosong.': 'The document is empty.',
  'Isi dokumen terlalu panjang (maks. 1 MB).': 'The document is too long (max. 1 MB).',
  'File sudah dihapus. Minta asisten membuatnya lagi.':
    'The file has been deleted. Ask the assistant to create it again.',
  'Pilih chat tujuan di Telegram, lalu kirim.': 'Pick the chat in Telegram, then send.',
  'File disalin. Di Telegram, buka chat tujuan lalu tekan {keys}.':
    'File copied. In Telegram, open the chat and press {keys}.',
  'Telegram Desktop belum terpasang. Unduh di desktop.telegram.org, lalu coba lagi.':
    'Telegram Desktop is not installed. Download it from desktop.telegram.org, then try again.',
  'WhatsApp Desktop belum terpasang. Pasang dari {store} (cari "WhatsApp"), lalu coba lagi.':
    'WhatsApp Desktop is not installed. Install it from the {store} (search for "WhatsApp"), then try again.',
  'File disalin. Di WhatsApp, buka chat tujuan lalu tekan {keys}, kemudian kirim.':
    'File copied. In WhatsApp, open the chat, press {keys}, then send.',
  'Catatan kosong.': 'The note is empty.',
  'Skill harus berlaku untuk server mana pun, tapi berisi data lingkungan pengguna: {traces}. Tulis ulang dengan contoh umum (example.com, /opt/app, <host>); fakta khusus server simpan di Memori.':
    'A skill must apply to any server, but this one contains data from your environment: {traces}. Rewrite it with generic examples (example.com, /opt/app, <host>); keep server-specific facts in Memory.',
  'Skill gagal disimpan.': 'The skill could not be saved.',
  'Nama skill tidak valid.': 'Invalid skill name.',
  'Skill bawaan tidak bisa dihapus.': 'Built-in skills cannot be deleted.',

  /* ---------- Clone server ---------- */
  'Disk server baru penuh.': 'The new server disk is full.',
  'Penyalinan gagal.': 'Copy failed.',
  'Dump tidak dipulihkan.': 'The dump was not restored.',
  'Pemindaian tidak selesai.': 'The scan did not finish.',
  'Masih ada clone yang berjalan.': 'A clone is still running.',
  'Server lama dan server baru harus berbeda.': 'The old and new servers must be different.',
  'Pindai server lama dulu.': 'Scan the old server first.',
  'Membaca port, service, container, situs web, dan folder di kedua server...':
    'Reading ports, services, containers, websites, and folders on both servers...',
  'Merapikan format rencana...': 'Tidying up the plan format...',
  'Host tidak ditemukan di Inventory.': 'Host not found in Inventory.',
  'Rencana AI sudah kedaluwarsa. Susun ulang rencananya.':
    'The AI plan is out of date. Build the plan again.',
  'AI: persiapan server baru': 'AI: prepare the new server',
  'AI: penyesuaian setelah semua tersalin': 'AI: adjustments after everything is copied',
  'Data clone ini sudah tidak tersedia. Jalankan clone lagi.':
    'The data for this clone is no longer available. Run the clone again.',
  'Clone masih berjalan.': 'The clone is still running.',
  'Langkah ini tidak bisa diulang sendiri.': 'This step cannot be retried on its own.',
  'Pilih server lama dan server baru dulu.': 'Choose the old and new servers first.',
  'Tidak bisa dipulihkan otomatis karena {host} login sebagai {user}. Simpan password sudo di Edit host.':
    'Cannot be restored automatically because {host} logs in as {user}. Save the sudo password in Edit host.',
  'Tidak bisa masuk ke {host} sebagai {old}: {error} Pulihkan manual lewat panel VPS, atau simpan password sudo {user} di Edit host.':
    'Cannot log in to {host} as {old}: {error} Restore it manually from the VPS panel, or save the sudo password for {user} in Edit host.',
  'Sudo {user} belum pulih.': 'Sudo for {user} is not restored yet.',
  '{user} bisa sudo lagi di {host} dan user {old} sudah dihapus. Jalankan clone lagi.':
    '{user} can use sudo again on {host} and user {old} has been removed. Run the clone again.',
  '{user} bisa sudo lagi di {host}. Jalankan clone lagi.':
    '{user} can use sudo again on {host}. Run the clone again.',
  '{from} → {to}, ruang kosong {free}, perlu sekitar {need}':
    '{from} → {to}, {free} free, about {need} needed',
  'Disk server baru tidak cukup: perlu sekitar {need}, tersedia {free}.':
    'Not enough disk on the new server: about {need} needed, {free} available.',
  '{agent} sedang memeriksa masalah ini...': '{agent} is looking into this problem...',
  'AI tidak bisa memeriksa: {error}': 'The AI could not check: {error}',
  '{title} (ditolak: {reason})': '{title} (rejected: {reason})',
  'Usulan ditolak Seasible: {list}': 'Suggestions rejected by Seasible: {list}',
  'AI memperbaiki: {step}': 'AI fix: {step}',
  'Menunggu persetujuan Anda.': 'Waiting for your approval.',
  'Perbaiki "{step}"?': 'Fix "{step}"?',
  'Tidak disetujui.': 'Not approved.',
  'Diulang setelah perbaikan AI': 'Retried after the AI fix',
  'Setelah diperbaiki, langkah ini berhasil.': 'After the fix, this step succeeded.',
  'Setelah diperbaiki dan diulang, masalahnya masih ada.':
    'After the fix and a retry, the problem is still there.',
  'Setelah diulang statusnya: {status}.': 'Status after the retry: {status}.',
  '{agent}: ringkasan hasil clone': '{agent}: clone summary',
  'Cek aplikasi di server baru lewat IP-nya dulu (atau edit file hosts di komputer Anda) sebelum memindahkan DNS.':
    "Check the apps on the new server through its IP first (or edit your computer's hosts file) before moving DNS.",
  'Arahkan DNS {domains} ke IP {address}. Sertifikat SSL diperpanjang otomatis setelah DNS mengarah ke server baru.':
    'Point the DNS for {domains} to IP {address}. SSL certificates renew automatically once DNS points to the new server.',
  ', dan lainnya': ', and more',
  'server baru': 'the new server',
  'Server lama tidak diubah. Matikan atau hapus setelah server baru berjalan beberapa hari tanpa masalah.':
    'The old server was not changed. Shut it down or delete it after the new server has run a few days without problems.',
  '{host} memakai su. Clone server butuh login root atau sudo.':
    '{host} uses su. Clone server needs a root login or sudo.',
  'Ditolak: {reason}.': 'Rejected: {reason}.',
  '(gagal, kode {code})': '(failed, code {code})',
  '{ok} dari {total} perintah berhasil': '{ok} of {total} commands succeeded',
  '{total} perintah berhasil': 'Commands succeeded: {total}',
  '{size} terkirim (terkompresi)': '{size} sent (compressed)',
  '{size} disalin, beberapa file berubah saat dibaca':
    '{size} copied, some files changed while being read',
  '{size} disalin': '{size} copied',
  'Menyalin image buatan sendiri: {images}': 'Copying custom-built images: {images}',
  'Sebagian image gagal dimuat di server baru.': 'Some images failed to load on the new server.',
  'Persiapan: koneksi, akses root, dan ruang disk':
    'Preparation: connection, root access, and disk space',
  'IPv6 dimatikan dari boot di server baru, padahal aktif di server lama. Sudah diaktifkan dan berlaku setelah server baru di-reboot: reboot setelah clone selesai, lalu Ulangi langkah Firewall (supaya aturan IPv6 ikut dibuat) dan langkah Docker bila ada project yang gagal.':
    'IPv6 is disabled at boot on the new server, but enabled on the old one. It has been enabled and takes effect after the new server reboots: reboot when the clone finishes, then retry the Firewall step (so IPv6 rules are created too) and the Docker step if any project failed.',
  '{n} paket dipasang': 'Packages installed: {n}',
  ', {n} tidak tersedia di server baru: {list}': ', {n} not available on the new server: {list}',
  'apt-get gagal (kode {code}). Lihat log.': 'apt-get failed (code {code}). See the log.',
  'User Linux, password, SSH key, dan sudoers': 'Linux users, passwords, SSH keys, and sudoers',
  '{users} user dibuat, {keys} SSH key ditambahkan':
    'Users created: {users}, SSH keys added: {keys}',
  'Folder aplikasi dan data': 'App and data folders',
  'File service, timer, dan cron job': 'Service files, timers, and cron jobs',
  'Alihkan milik user login server lama ke user login server baru':
    "Hand the old server login user's files over to the new server login user",
  '{user} bukan user biasa di server lama, tidak ada yang dialihkan':
    '{user} is not a regular user on the old server, nothing to hand over',
  'Milik {from} (file, cron, service, PM2) sekarang milik {to}':
    "{from}'s files, cron jobs, services, and PM2 now belong to {to}",
  'Database PostgreSQL (semua database, user, dan password)':
    'PostgreSQL databases (all databases, users, and passwords)',
  '{size} dump terkirim': '{size} of dump sent',
  'pg_dumpall gagal di server lama.': 'pg_dumpall failed on the old server.',
  '{size} dump dipulihkan, {n} galat (lihat log)': '{size} of dump restored, {n} errors (see log)',
  '{size} dump dipulihkan': '{size} of dump restored',
  'Database MySQL / MariaDB (database, user, dan hak akses)':
    'MySQL / MariaDB databases (databases, users, and privileges)',
  '{size} dump dipulihkan, ada galat (lihat log)': '{size} of dump restored, with errors (see log)',
  'Database dari container ke database bawaan server baru':
    "Databases from containers into the new server's built-in database",
  '{container} → {engine} bawaan': '{container} → built-in {engine}',
  'Dump dari container {name} kosong atau gagal.':
    'The dump from container {name} is empty or failed.',
  '{list} dipulihkan ke database bawaan, ada galat (lihat log)':
    '{list} restored to the built-in database, with errors (see log)',
  '{list} dipulihkan ke database bawaan': '{list} restored to the built-in database',
  'Docker: volume dan project compose': 'Docker: volumes and compose projects',
  'Tidak ada container yang perlu dijalankan di server baru, jadi Docker tidak dipasang.':
    'No containers need to run on the new server, so Docker was not installed.',
  'Project {list} hanya berisi database yang sudah dipindah ke database bawaan.':
    'Project {list} only contains databases that were moved to the built-in database.',
  'Tidak ada volume atau project compose yang dipilih.': 'No volumes or compose projects selected.',
  'Container di server lama dihentikan sebentar selama volume disalin, lalu dinyalakan lagi.':
    'Containers on the old server are stopped briefly while volumes are copied, then started again.',
  'Volume disalin sambil container tetap berjalan.':
    'Volumes are copied while the containers keep running.',
  'Tidak dinyalakan karena berhenti di server lama: {list}':
    'Not started because they are stopped on the old server: {list}',
  'Mencoba lagi: {list}': 'Trying again: {list}',
  '{volumes} volume, {projects} project berjalan':
    'Volumes: {volumes}, projects running: {projects}',
  ', gagal: {list}': ', failed: {list}',
  ', foldernya tidak ada: {list}': ', folder missing: {list}',
  '{n} project tidak dinyalakan karena berhenti di server lama ({list})':
    'Projects not started because they are stopped on the old server: {n} ({list})',
  '{n} image buatan sendiri disalin': 'Custom-built images copied: {n}',
  'IPv6 dimatikan di kernel server baru (ipv6.disable=1), padahal ada project yang membuat network IPv6. Hapus ipv6.disable=1 dari GRUB lalu reboot, atau matikan enable_ipv6 di file compose project itu':
    "IPv6 is disabled in the new server's kernel (ipv6.disable=1), but a project creates an IPv6 network. Remove ipv6.disable=1 from GRUB and reboot, or turn off enable_ipv6 in that project's compose file",
  'docker compose tidak terpasang di server baru':
    'docker compose is not installed on the new server',
  'Aktifkan dan nyalakan service': 'Enable and start services',
  'systemctl tidak bisa dipakai di server baru (PID 1: {init}). {result}, lewat /etc/init.d.':
    'systemctl cannot be used on the new server (PID 1: {init}). {result}, through /etc/init.d.',
  'Pulihkan proses PM2': 'Restore PM2 processes',
  'Pemeriksaan akhir': 'Final check',
  'Status service tidak bisa diperiksa karena systemd tidak berjalan di server baru; lihat langkah "Aktifkan dan nyalakan service".':
    'Service status cannot be checked because systemd is not running on the new server; see the "Enable and start services" step.',
  'Service gagal di server baru: {list}': 'Failed services on the new server: {list}',
  'Tidak ada service yang gagal.': 'No failed services.',
  'Port yang terbuka di server lama tapi belum di server baru: {list}':
    'Ports open on the old server but not yet on the new one: {list}',
  'Semua port yang didengarkan server lama juga didengarkan server baru.':
    'Every port the old server listens on is also open on the new server.',

  /* ---------- Cloudflare ---------- */
  'Token belum punya izin Zone › Zone Settings › Edit, jadi SSL dan HTTPS tidak bisa dibaca atau diubah. Tambahkan izin itu di token bila ingin mengaturnya dari sini.':
    "The token lacks the Zone › Zone Settings › Edit permission, so SSL and HTTPS can't be read or changed. Add that permission to the token to manage them from here.",
  'Jenis record {type} belum didukung dari aplikasi.':
    'Record type {type} is not supported in the app yet.',
  'Nama record "{name}" tidak valid.': 'Invalid record name "{name}".',
  'Isi record wajib diisi.': 'Record content is required.',
  'Record A harus berisi alamat IPv4, misalnya 192.0.2.10.':
    'An A record must contain an IPv4 address, for example 192.0.2.10.',
  'Record AAAA harus berisi alamat IPv6.': 'An AAAA record must contain an IPv6 address.',
  'Record {type} harus berisi nama host, bukan IP. Untuk IP pakai record A.':
    'A {type} record must contain a host name, not an IP. Use an A record for an IP.',
  'Nama host "{name}" tidak valid.': 'Invalid host name "{name}".',
  'Isi TXT terlalu panjang.': 'The TXT content is too long.',
  'Prioritas MX antara 0 dan 65535.': 'MX priority must be between 0 and 65535.',
  'membaca akun': 'read accounts',
  'membaca zona': 'read zones',
  'Token valid, tetapi tidak bisa melihat akun maupun domain (zona) mana pun. Biasanya izinnya sudah benar tapi resource-nya belum dipilih. Edit token di dashboard Cloudflare: bagian Account Resources pilih "Include" lalu akun Anda, dan bagian Zone Resources pilih "Include › All zones" (atau domain tertentu). Izin yang dibutuhkan: {permissions}.':
    'The token is valid, but it cannot see any account or domain (zone). Usually the permissions are right but no resources are selected. Edit the token in the Cloudflare dashboard: under Account Resources choose "Include" and your account, and under Zone Resources choose "Include › All zones" (or specific domains). Required permissions: {permissions}.',
  'Token bisa membaca akun {names}, tetapi belum punya izin Cloudflare Tunnel. Edit token: tambahkan izin Account › Cloudflare Tunnel › Edit, dan pastikan Account Resources memilih akun tersebut.':
    'The token can read account {names}, but lacks the Cloudflare Tunnel permission. Edit the token: add Account › Cloudflare Tunnel › Edit, and make sure Account Resources includes that account.',
  'Isi API token Cloudflare.': 'Enter a Cloudflare API token.',
  'Token tidak boleh berisi spasi. Salin ulang tokennya.':
    'The token cannot contain spaces. Copy the token again.',
  'Akun Cloudflare tidak ditemukan. Hubungkan ulang token.':
    'Cloudflare account not found. Reconnect the token.',
  'membaca domain (Zone › Zone › Read)': 'read domains (Zone › Zone › Read)',
  'membaca domain': 'read domains',
  'membaca DNS (Zone › DNS › Read)': 'read DNS (Zone › DNS › Read)',
  'mengubah DNS (Zone › DNS › Edit)': 'change DNS (Zone › DNS › Edit)',
  'membuat DNS (Zone › DNS › Edit)': 'create DNS (Zone › DNS › Edit)',
  'menghapus DNS (Zone › DNS › Edit)': 'delete DNS (Zone › DNS › Edit)',
  'membaca pengaturan': 'read settings',
  'Mode SSL tidak dikenal.': 'Unknown SSL mode.',
  'Pengaturan tidak dikenal.': 'Unknown setting.',
  'Token belum punya izin Zone › Cache Purge › Purge. Tambahkan izin itu di token untuk mengosongkan cache dari sini.':
    'The token lacks the Zone › Cache Purge › Purge permission. Add that permission to the token to purge the cache from here.',
  'membaca DNS': 'read DNS',
  'membaca tunnel (Account › Cloudflare Tunnel)': 'read tunnels (Account › Cloudflare Tunnel)',
  'Nama tunnel hanya boleh huruf, angka, titik, minus, dan garis bawah.':
    'A tunnel name can only contain letters, numbers, dots, hyphens, and underscores.',
  'Tunnel "{name}" sudah ada.': 'Tunnel "{name}" already exists.',
  'membuat tunnel (Account › Cloudflare Tunnel › Edit)':
    'create tunnels (Account › Cloudflare Tunnel › Edit)',
  'memutus konektor': 'disconnect connectors',
  'menghapus tunnel (Account › Cloudflare Tunnel › Edit)':
    'delete tunnels (Account › Cloudflare Tunnel › Edit)',
  'Pilih server tujuan.': 'Choose a target server.',
  'membaca tunnel': 'read tunnels',
  'mengambil token tunnel (Account › Cloudflare Tunnel › Edit)':
    'get the tunnel token (Account › Cloudflare Tunnel › Edit)',
  'Token tunnel dari Cloudflare tidak dikenali. Coba lagi.':
    'The tunnel token from Cloudflare was not recognized. Try again.',
  'Pasang {name}': 'Install {name}',
  'Cloudflare belum terhubung. Masukkan API token dulu.':
    'Cloudflare is not connected. Enter an API token first.',
  'Akun Cloudflare belum dipilih. Hubungkan ulang token.':
    'No Cloudflare account selected. Reconnect the token.',
  'membaca rute tunnel': 'read tunnel routes',
  'mengubah rute tunnel (Account › Cloudflare Tunnel › Edit)':
    'change tunnel routes (Account › Cloudflare Tunnel › Edit)',
  'ID Cloudflare tidak valid.': 'Invalid Cloudflare ID.',

  /* ---------- Perintah, environment, playbook, run ---------- */
  '(+{n} baris)': '(+{n} lines)',
  'Tulis perintah yang ingin dijalankan.': 'Type the command you want to run.',
  'Perintah terlalu panjang (maksimal {max} karakter).':
    'The command is too long (max. {max} characters).',
  'Nama environment wajib diisi.': 'Environment name is required.',
  'Nama environment maksimal {max} huruf.': 'Environment name can be at most {max} characters.',
  'Maksimal {max} variabel.': 'At most {max} variables.',
  'Environment "{name}" sudah ada.': 'Environment "{name}" already exists.',
  'Environment tidak ditemukan. Muat ulang halaman.': 'Environment not found. Reload the page.',
  'Variabel "{name}" ditulis lebih dari sekali.': 'Variable "{name}" appears more than once.',
  'Nilai "{name}" terlalu panjang.': 'The value of "{name}" is too long.',
  'Environment yang dipilih tidak ada lagi. Pilih environment lain.':
    'The selected environment no longer exists. Choose another environment.',
  'Playbook "{name}" tidak ditemukan.': 'Playbook "{name}" not found.',
  'Playbook "{name}" sudah ada.': 'Playbook "{name}" already exists.',
  'Nama playbook harus diakhiri .yml atau .yaml, dan hanya berisi huruf, angka, titik, garis bawah, atau tanda hubung.':
    'A playbook name must end in .yml or .yaml and contain only letters, numbers, dots, underscores, or hyphens.',
  'Pilih playbook yang valid.': 'Choose a valid playbook.',
  'Run tidak ditemukan.': 'Run not found.',
  'Run ini sudah tidak berjalan.': 'This run is no longer running.',
  'Run ini membawa data rahasia sementara (misalnya password database) yang tidak disimpan, jadi tidak bisa diulang dari sini. Ulangi dari halaman asalnya.':
    'This run carried temporary secrets (such as a database password) that are not saved, so it cannot be rerun from here. Rerun it from the page it came from.',
  'Playbook {name} tidak ada lagi di workspace, jadi run ini tidak bisa diulang.':
    'Playbook {name} is no longer in the workspace, so this run cannot be rerun.',
  'Run masih berjalan. Batalkan dulu sebelum menghapus.':
    'The run is still in progress. Cancel it before deleting.',
  'Aplikasi ditutup saat run masih berjalan.': 'The app was closed while the run was in progress.',
  'Key untuk {names} tidak bisa dibuka: {error} Host tersebut akan gagal login di run ini; host lain tetap dijalankan.':
    'The key for {names} cannot be opened: {error} Those hosts will fail to log in during this run; other hosts still run.',
  'Environment tidak tersedia.': 'Environments are not available.',
  'Rahasia {names} di environment "{env}" belum diisi. Isi dulu lewat tombol Environment di halaman Playbooks.':
    'Secrets {names} in environment "{env}" are empty. Fill them in with the Environment button on the Playbooks page first.',
  'ID run tidak valid.': 'Invalid run ID.',

  /* ---------- Inventory ---------- */
  'Nama variabel "{key}" tidak valid. Gunakan huruf, angka, dan garis bawah.':
    'Invalid variable name "{key}". Use letters, numbers, and underscores.',
  'Nama host wajib diisi dan hanya boleh berisi huruf, angka, titik, garis bawah, atau tanda hubung.':
    'A host name is required and can only contain letters, numbers, dots, underscores, or hyphens.',
  'Alamat host wajib diisi.': 'Host address is required.',
  'Nama group wajib diisi dan hanya boleh berisi huruf, angka, dan garis bawah.':
    'A group name is required and can only contain letters, numbers, and underscores.',
  'Nama group "{name}" sudah dipakai Ansible.': 'Group name "{name}" is reserved by Ansible.',
  'Host tidak ditemukan.': 'Host not found.',
  'Nama sudah dipakai.': 'Name already in use.',
  'Isi password login SSH, atau pilih login dengan SSH key.':
    'Enter the SSH login password, or choose to log in with an SSH key.',
  'Pilih private key dulu sebelum mengisi passphrase.':
    'Choose a private key before entering a passphrase.',
  'Host "{name}" sudah ada.': 'Host "{name}" already exists.',
  'Nama "{name}" sudah dipakai sebagai nama group.':
    'The name "{name}" is already used by a group.',
  'Group "{name}" sudah ada.': 'Group "{name}" already exists.',
  'Nama "{name}" sudah dipakai sebagai nama host.': 'The name "{name}" is already used by a host.',
  'Group tidak ditemukan.': 'Group not found.',

  /* ---------- Monitoring ---------- */
  '{n} paket terpasang.': 'Packages installed: {n}.',
  'Sebagian repo tidak bisa diambil, jadi paket dari sana belum diperbarui.':
    'Some repositories could not be fetched, so packages from them were not updated.',
  'Belum didukung di sistem server ini.': "Not supported on this server's system yet.",
  'Port yang sedang dipakai tidak bisa dibaca, jadi firewall tidak dinyalakan.':
    'The ports in use could not be read, so the firewall was not turned on.',
  'Dilewati karena langkah sebelumnya gagal.': 'Skipped because an earlier step failed.',
  'Firewall lain sudah aktif di server ini, jadi UFW tidak dinyalakan supaya aturannya tidak bentrok.':
    'Another firewall is already active on this server, so UFW was not enabled, to avoid conflicting rules.',
  'Server ini memakai VRRP, IPsec, atau tunnel yang bisa terputus oleh UFW, jadi firewall tidak dinyalakan. Atur aturannya sendiri dulu.':
    'This server uses VRRP, IPsec, or a tunnel that UFW could cut off, so the firewall was not enabled. Set up its rules yourself first.',
  'Firewall tidak bisa menyala dengan benar, jadi dimatikan lagi supaya server tetap bisa diakses.':
    'The firewall could not start correctly, so it was turned off again to keep the server reachable.',
  'Koneksi ke {host} putus sebelum perbaikan dimulai. Coba lagi.':
    'The connection to {host} was lost before the fix started. Try again.',
  'Server sudah selesai restart.': 'The server has finished restarting.',
  'Proses paket lain (biasanya update otomatis) masih berjalan setelah ditunggu 10 menit. Coba lagi nanti.':
    'Another package process (usually automatic updates) was still running after 10 minutes. Try again later.',
  'Disk server penuh. Kosongkan dulu lewat tab Penyimpanan, lalu coba lagi.':
    'The server disk is full. Free some space in the Storage tab, then try again.',
  'Server tidak bisa mengunduh paket. Periksa koneksi internet dan DNS di server.':
    'The server cannot download packages. Check its internet connection and DNS.',
  'Kunci salah satu repo paket kedaluwarsa atau belum terpasang. Lihat output di bawah.':
    'The key of a package repository has expired or is not installed. See the output below.',
  'Paket {name} gagal dipasang. Lihat output di bawah.':
    'Package {name} failed to install. See the output below.',
  'Ada paket yang saling bentrok di server. Lihat output di bawah.':
    'Some packages on the server conflict with each other. See the output below.',
  'Gagal (exit code {code}). Lihat output di bawah.':
    'Failed (exit code {code}). See the output below.',
  'Pilih minimal satu perbaikan.': 'Choose at least one fix.',
  'Seasible masuk ke {host} sebagai root dengan password, jadi mematikan login itu akan mengunci diri sendiri. Pasang SSH key dulu di Edit host.':
    'Seasible signs in to {host} as root with a password, so turning that off would lock itself out. Set up an SSH key in Edit host first.',
  'Perbaikan lain masih berjalan di {host}.': 'Another fix is still running on {host}.',
  '{host} memakai su untuk root, jadi perbaikan dijalankan lewat halaman Perintah.':
    '{host} uses su for root, so fixes run from the Commands page.',
  'Perbaikan tidak bisa dimulai di {host}. {detail}': 'The fix could not start on {host}. {detail}',
  'Perbaikan berhenti di tengah jalan: server restart atau prosesnya dihentikan.':
    'The fix stopped partway: the server restarted or the process was killed.',
  'Koneksi ke {host} putus dan belum bisa disambung lagi. Perbaikannya tetap berjalan di server; buka lagi tab Keamanan nanti untuk melihat hasilnya.':
    'The connection to {host} was lost and could not be restored yet. The fix keeps running on the server; open the Security tab again later to see the result.',
  'Server sedang restart. Biasanya kembali online dalam 1-2 menit.':
    'The server is restarting. It is usually back online in 1-2 minutes.',
  'Tidak bisa menjadi root di {host}. Password sudo yang tersimpan mungkin salah.':
    'Could not become root on {host}. The saved sudo password may be wrong.',
  'Perbaikan butuh akses root di {host}. Isi password sudo-nya dulu.':
    'Fixes need root access on {host}. Enter its sudo password first.',
  'Path tidak valid.': 'Invalid path.',
  'Nama service tidak valid.': 'Invalid service name.',
  'Aksi tidak dikenal.': 'Unknown action.',
  '{unit} dipakai untuk koneksi ke server, jadi tidak dimatikan dari sini.':
    "{unit} is used to connect to the server, so it can't be disabled from here.",
  '{host} memakai su untuk root. Jalankan "{command}" lewat halaman Perintah dengan opsi root.':
    '{host} uses su for root. Run "{command}" from the Commands page with the root option.',
  'Butuh akses root. Simpan password sudo untuk {host} di Inventory, lalu coba lagi.':
    'Root access is needed. Save the sudo password for {host} in Inventory, then try again.',
  'Password sudo {host} yang tersimpan salah. Perbarui di Inventory.':
    'The saved sudo password for {host} is wrong. Update it in Inventory.',
  'Log {name}': 'Log for {name}',
  '{unit} masih berjalan setelah dihentikan.': '{unit} is still running after being stopped.',
  '{unit} dihentikan.': '{unit} stopped.',
  '{unit} berhasil dijalankan dan sekarang berjalan.': '{unit} started and is now running.',
  '{unit} berhasil di-restart dan sekarang berjalan.': '{unit} restarted and is now running.',
  '{unit} masih {state} setelah dijalankan. Lihat log di bawah untuk penyebabnya.':
    '{unit} is still {state} after starting. See the log below for the cause.',
  '{unit} masih {state} setelah di-restart. Lihat log di bawah untuk penyebabnya.':
    '{unit} is still {state} after restarting. See the log below for the cause.',
  '{unit} dihentikan dan tidak dinyalakan saat boot.': "{unit} stopped and won't start at boot.",
  'Tidak bisa mematikan {unit}.': 'Cannot disable {unit}.',
  'Status gagal {unit} dihapus.': 'Failed status of {unit} cleared.',
  'Tidak bisa menghapus status gagal {unit}.': 'Cannot clear the failed status of {unit}.',
  'Bagian tidak dikenal.': 'Unknown section.',
  'Aksi pembersihan tidak dikenal.': 'Unknown cleanup action.',
  'Pembersihan butuh akses root di {host}. Isi password sudo di Edit host.':
    'Cleanup needs root access on {host}. Enter the sudo password in Edit host.',
  'Password sudo {host} yang tersimpan salah.': 'The saved sudo password for {host} is wrong.',
  '{size} kembali tersedia.': '{size} freed.',
  '{label}: selesai.': '{label}: done.',
  '{label} gagal.': '{label} failed.',
  'PID tidak valid.': 'Invalid PID.',
  'Sinyal {signal} dikirim ke PID {pid}.': '{signal} signal sent to PID {pid}.',
  'Tidak bisa menghentikan PID {pid}. Proses milik user lain butuh akses root.':
    "Cannot stop PID {pid}. Another user's process needs root access.",
  'Tidak bisa menghentikan PID {pid}.': 'Cannot stop PID {pid}.',
  'ID container tidak valid.': 'Invalid container ID.',
  'Container {id} di-restart.': 'Container {id} restarted.',
  'Container {id} gagal di-restart.': 'Container {id} failed to restart.',
  'Container {id} dihentikan.': 'Container {id} stopped.',
  'Container {id} gagal dihentikan.': 'Container {id} failed to stop.',
  'Container {id} dijalankan.': 'Container {id} started.',
  'Container {id} gagal dijalankan.': 'Container {id} failed to start.',
  'Host {name} sedang nonaktif.': 'Host {name} is disabled.',
  'Waktu habis saat menghubungi host.': 'Timed out while contacting the host.',

  /* ---------- Settings ---------- */
  'Mode executor tidak dikenal.': 'Unknown executor mode.',
  'Metode autentikasi tidak dikenal.': 'Unknown authentication method.',
  'Port SSH harus di antara 1 dan 65535.': 'The SSH port must be between 1 and 65535.',
  'Chat ID Telegram berupa angka (misalnya 123456789) atau @nama_channel.':
    'A Telegram chat ID is a number (for example 123456789) or @channel_name.',
  'Nama model hanya boleh berisi huruf, angka, titik, titik dua, dan tanda hubung.':
    'A model name can only contain letters, numbers, dots, colons, and hyphens.',
  'Alamat API AI harus diawali http:// atau https://':
    'The AI API address must start with http:// or https://',
  'Control node belum diatur. Buka Settings, lalu isi host dan username control node, atau pilih salah satu host inventory sebagai control node.':
    'The control node is not set. Open Settings and enter the control node host and username, or pick an inventory host as the control node.',
  'Private key untuk control node belum dipilih di Settings.':
    'No private key is selected for the control node in Settings.',
  'Key control node memakai passphrase. Isi passphrase key di Settings, bagian control node.':
    'The control node key uses a passphrase. Enter the key passphrase in Settings, under control node.',

  /* ---------- Terminal dan workflow ---------- */
  'Maksimal {max} terminal terbuka. Tutup salah satu dulu.':
    'At most {max} terminals can be open. Close one first.',
  'Terhubung, tetapi shell tidak bisa dibuka: {error}':
    'Connected, but the shell could not be opened: {error}',
  'Sesi selesai.': 'Session ended.',
  'Koneksi ke server terputus.': 'The connection to the server was lost.',
  'Terminal ini sudah tertutup.': 'This terminal is already closed.',
  'Port lokal tidak bisa dibuka: {error}': 'The local port could not be opened: {error}',
  'ID node "{id}" tidak valid.': 'Invalid node ID "{id}".',
  'Jenis node tidak dikenal.': 'Unknown node type.',
  'Ada ID node yang ganda.': 'Some node IDs are duplicated.',
  'Workflow tidak ditemukan.': 'Workflow not found.',
  'Nama workflow wajib diisi.': 'Workflow name is required.'
}
