/** Terjemahan bahasa Inggris: Monitoring. Lihat `core.ts` untuk aturan kunci. */
export const MONITORING: Record<string, string> = {
  /* ---------- Halaman Monitoring ---------- */
  'Bermasalah dulu': 'Problems first',
  Nama: 'Name',
  'CPU tertinggi': 'Highest CPU',
  'RAM tertinggi': 'Highest RAM',
  'Disk terpenuh': 'Fullest disk',
  Semua: 'All',
  'Interval pembaruan': 'Refresh interval',
  'Lanjutkan pembaruan otomatis': 'Resume auto refresh',
  'Jeda pembaruan otomatis': 'Pause auto refresh',
  Lanjut: 'Resume',
  Jeda: 'Pause',
  Perbarui: 'Refresh',
  'Belum ada host untuk dipantau': 'No hosts to monitor yet',
  'Tambah host atau import dari SSH config. Monitoring memakai user dan private key yang sama dengan host di Inventory.':
    'Add a host or import from SSH config. Monitoring uses the same user and private key as the host in Inventory.',
  'Buka Inventory': 'Open Inventory',
  Online: 'Online',
  'Diperbarui {time}': 'Updated {time}',
  'Menghubungkan…': 'Connecting…',
  'Perlu perhatian': 'Needs attention',
  'Disk/RAM ≥ 90%, service gagal': 'Disk/RAM ≥ 90%, failed services',
  'Offline / error': 'Offline / error',
  'Tidak bisa diambil datanya': 'Data could not be fetched',
  Nonaktif: 'Disabled',
  'Tidak dipantau': 'Not monitored',
  'Cari nama atau IP': 'Search name or IP',
  Urutkan: 'Sort',
  'Hapus filter': 'Clear filter',
  'Tidak ada host yang cocok dengan filter.': 'No hosts match the filter.',
  'Group ini belum punya host aktif.': 'This group has no active hosts yet.',
  'Nonaktif, tidak dipantau:': 'Disabled, not monitored:',
  '{name} aktif lagi.': '{name} is enabled again.',
  Aktifkan: 'Enable',
  'Pemantauan hanya membaca /proc dan perintah standar; server baru berubah bila Anda menjalankan aksi atau perbaikan. Koneksi memakai user dan private key host (atau ssh-agent dan key default), dan fingerprint server dicek terhadap ~/.ssh/known_hosts.':
    'Monitoring only reads /proc and standard commands; the server only changes when you run an action or a fix. Connections use the host user and private key (or ssh-agent and default keys), and the server fingerprint is checked against ~/.ssh/known_hosts.',

  /* ---------- Kartu host dan status ---------- */
  Detail: 'Details',
  'Detail {name}': '{name} details',
  '{n} core': '{n}-core',
  '{mount} terisi {percent}%': '{mount} at {percent}%',
  'Unduh / unggah': 'Download / upload',
  'Load average 1 menit': '1-minute load average',
  'Lihat dan perbaiki service yang gagal': 'View and fix failed services',
  '1 service gagal': '1 failed service',
  '{n} service gagal': '{n} failed services',
  'Buka detail untuk mengisi password sudo': 'Open details to enter the sudo password',
  'Sudo butuh password': 'Sudo needs a password',
  Menghubungkan: 'Connecting',
  Terkunci: 'Locked',
  'Status server': 'Server status',
  'Langsung lewat SSH.': 'Directly over SSH.',
  'Belum ada host': 'No hosts yet',
  'Tambah host di Inventory untuk mulai memantau.': 'Add hosts in Inventory to start monitoring.',
  '+{n} host lainnya di halaman Monitoring': '+{n} more hosts on the Monitoring page',

  /* ---------- Daftar masalah server ---------- */
  '1 offline': '1 offline',
  '{n} offline': '{n} offline',
  '1 disk hampir penuh': '1 disk nearly full',
  '{n} disk hampir penuh': '{n} disks nearly full',
  '1 RAM tinggi': '1 high RAM',
  '{n} RAM tinggi': '{n} high RAM',
  'Masalah server aktif': 'Active server issues',
  '1 masalah di 1 server': '1 issue on 1 server',
  '{n} masalah di 1 server': '{n} issues on 1 server',
  '{n} masalah di {hosts} server': '{n} issues on {hosts} servers',
  'Dicek ulang di latar secara berkala dan setiap kali halaman Monitoring refresh. Masalah hilang sendiri begitu beres.':
    'Rechecked in the background regularly and whenever the Monitoring page refreshes. Issues clear on their own once resolved.',
  'dicek {ago}': 'checked {ago}',
  'dipantau di latar': 'monitored in background',
  'Cek ulang sekarang': 'Check again now',
  'Atur notifikasi': 'Alert settings',
  'sejak {ago}': 'started {ago}',
  'Diagnosa dengan asisten AI': 'Diagnose with the AI assistant',

  /* ---------- Detail server ---------- */
  Proses: 'Processes',
  Service: 'Services',
  Jaringan: 'Network',
  Penyimpanan: 'Storage',
  Log: 'Logs',
  Keamanan: 'Security',
  Docker: 'Docker',
  'Perintah perbaikan sudah diisi': 'Fix command filled in',
  'Periksa dulu, lalu tekan Jalankan.': 'Review it first, then press Run.',
  'aktif {time}': 'up {time}',
  'Private key masih terkunci': 'Private key is still locked',
  'Host tidak bisa dihubungi': 'Host is unreachable',
  'Gagal mengambil data': 'Failed to fetch data',
  'Lupakan fingerprint lama': 'Forget old fingerprint',
  'Sudo meminta password': 'Sudo asks for a password',
  'Detail server tetap tampil, tetapi sebagian data (log, firewall, proses user lain) dan aksi service butuh akses root. Simpan password sudo user {user}.':
    "Server details still show, but some data (logs, firewall, other users' processes) and service actions need root access. Save the sudo password for user {user}.",
  'Menghubungkan ke {name}…': 'Connecting to {name}…',
  'Salin output': 'Copy output',
  'Riwayat {label}': '{label} history',
  'Diambil tanpa root. Beberapa data (proses milik user lain, log, firewall) bisa tidak lengkap. Simpan password sudo di Inventory untuk data lengkap.':
    "Fetched without root. Some data (other users' processes, logs, firewall) may be incomplete. Save the sudo password in Inventory for full data.",
  'Tanpa root': 'Without root',
  'Muat ulang': 'Reload',
  'Gagal memperbarui: {error}': 'Failed to refresh: {error}',

  /* ---------- Tab ringkasan ---------- */
  'Disk {mount} terisi {percent}% (sisa {free})': 'Disk {mount} at {percent}% ({free} free)',
  'Cari yang besar': 'Find large files',
  'Lihat proses': 'View processes',
  'RAM terpakai {percent}%': 'RAM used {percent}%',
  'Load {load} melebihi jumlah core ({cores})': 'Load {load} exceeds the core count ({cores})',
  'Swap terpakai {used}, server kekurangan RAM': 'Swap used {used}, the server is short on RAM',
  'Akses root': 'Root access',
  Respons: 'Response',
  'Tidak ada': 'None',
  'dari {total}': 'of {total}',
  'Perlu diperhatikan': 'Needs attention',
  'Semua normal. Tidak ada service gagal atau disk yang hampir penuh.':
    'All normal. No failed services or nearly full disks.',
  'Tidak ada data disk.': 'No disk data.',
  'Proses teratas': 'Top processes',
  'Semua proses': 'All processes',

  /* ---------- Service gagal ---------- */
  '{label}: selesai': '{label}: done',
  'Mendiagnosa...': 'Diagnosing...',
  'Tidak penting': 'Not important',
  'Sudah jalan lagi': 'Running again',
  'Perlu diperbaiki': 'Needs fixing',
  Diagnosa: 'Diagnose',
  'Gagal mendiagnosa: {error}': 'Diagnosis failed: {error}',
  'Log lengkap': 'Full log',
  'Cek ulang': 'Recheck',

  /* ---------- Tab proses ---------- */
  Berjalan: 'Running',
  'Paksa hentikan PID {pid}?': 'Force stop PID {pid}?',
  'Hentikan PID {pid}?': 'Stop PID {pid}?',
  'Proses "{command}" langsung dimatikan (SIGKILL) tanpa sempat menyimpan data. Pakai bila "Hentikan" tidak berhasil.':
    'Process "{command}" is killed immediately (SIGKILL) without a chance to save data. Use this when "Stop" does not work.',
  'Proses "{command}" diminta berhenti (SIGTERM). Bila proses ini dijalankan oleh systemd, lebih baik hentikan service-nya.':
    'Process "{command}" is asked to stop (SIGTERM). If systemd runs this process, it is better to stop its service.',
  'Paksa hentikan': 'Force stop',
  Hentikan: 'Stop',
  'Cari perintah, user, atau PID': 'Search command, user, or PID',
  'Cari proses': 'Search processes',
  '{n} proses': 'Processes: {n}',
  'Aksi untuk PID {pid}': 'Actions for PID {pid}',
  'Salin perintah': 'Copy command',
  'Hentikan (TERM)': 'Stop (TERM)',
  'Paksa hentikan (KILL)': 'Force stop (KILL)',
  'Tidak ada proses yang cocok': 'No matching processes',
  'CPU diukur sesaat (top, 0,5 detik). Nilai di atas 100% berarti memakai lebih dari satu core.':
    'CPU is sampled briefly (top, 0.5 seconds). Values above 100% mean more than one core is in use.',

  /* ---------- Tab service ---------- */
  Keterangan: 'Description',
  'Saat boot': 'At boot',
  Status: 'Status',
  'Hentikan {unit}?': 'Stop {unit}?',
  'Restart {unit}?': 'Restart {unit}?',
  '{unit} dipakai untuk koneksi ke server ini. Bila gagal jalan lagi, Seasible bisa kehilangan akses ke SSH server.':
    '{unit} is used to connect to this server. If it fails to come back, Seasible may lose SSH access to the server.',
  '{unit} dipakai untuk koneksi ke server ini. Bila gagal jalan lagi, Seasible bisa kehilangan akses ke jaringan server.':
    "{unit} is used to connect to this server. If it fails to come back, Seasible may lose access to the server's network.",
  '{name} akan berhenti sampai dijalankan lagi atau server reboot.':
    '{name} will stay stopped until it is started again or the server reboots.',
  Restart: 'Restart',
  'Lihat log': 'View log',
  Jalankan: 'Run',
  'Abaikan status gagal': 'Ignore failed status',
  Gagal: 'Failed',
  Mati: 'Stopped',
  'Cari service': 'Search services',
  'Aksi untuk {name}': 'Actions for {name}',
  'Tidak ada service yang gagal': 'No failed services',
  'Tidak ada service yang cocok': 'No matching services',

  /* ---------- Tab Docker ---------- */
  'Hentikan {name}?': 'Stop {name}?',
  'Container {name} ({image}) berhenti sampai dijalankan lagi. Bila restart policy-nya "always", Docker menjalankannya lagi saat reboot.':
    'Container {name} ({image}) stays stopped until it is started again. If its restart policy is "always", Docker starts it again on reboot.',
  Berhenti: 'Stopped',
  'Cari container': 'Search containers',
  'Docker tidak terpasang': 'Docker is not installed',
  'Pasang Docker dari halaman Paket bila server ini akan menjalankan container.':
    'Install Docker from the Packages page if this server will run containers.',
  'Tidak bisa membaca Docker': 'Cannot read Docker',
  'User SSH bukan anggota group docker dan sudo meminta password. Simpan password sudo di Inventory.':
    'The SSH user is not in the docker group and sudo asks for a password. Save the sudo password in Inventory.',
  'Tidak ada container': 'No containers',

  /* ---------- Tab jaringan ---------- */
  Protokol: 'Protocol',
  Alamat: 'Address',
  Akses: 'Access',
  Diterima: 'Received',
  Dikirim: 'Sent',
  'Semua port': 'All ports',
  'Terbuka keluar': 'Exposed',
  'Hanya lokal': 'Local only',
  'Koneksi TCP aktif': 'Active TCP connections',
  'Interface aktif': 'Active interfaces',
  'Port yang mendengarkan': 'Listening ports',
  Lokal: 'Local',
  Publik: 'Public',
  'butuh root': 'needs root',
  'Tidak ada port yang mendengarkan': 'No listening ports',
  '"Publik" berarti port mendengarkan di semua alamat atau alamat luar. Apakah benar bisa diakses dari internet tergantung firewall (lihat tab Keamanan).':
    '"Public" means the port listens on all addresses or an external address. Whether it is really reachable from the internet depends on the firewall (see the Security tab).',

  /* ---------- Tab log ---------- */
  'Error sistem': 'System errors',
  'Login SSH gagal (24 jam)': 'Failed SSH logins (24 h)',
  'Saring baris': 'Filter lines',
  'Saring log': 'Filter logs',
  'IP paling sering gagal': 'IPs with the most failures',
  'Banyak percobaan dari satu IP biasanya brute force. Pasang fail2ban atau matikan login password SSH (lihat tab Keamanan).':
    'Many attempts from one IP are usually brute force. Install fail2ban or turn off SSH password login (see the Security tab).',
  '{n} baris, terbaru di atas': 'Lines: {n}, newest first',
  'Tidak ada baris yang cocok': 'No matching lines',
  'Tidak ada login SSH yang gagal': 'No failed SSH logins',
  'Tidak ada error sejak boot': 'No errors since boot',
  'Tanpa root, sebagian log bisa tidak terbaca.': 'Without root, some logs may be unreadable.',

  /* ---------- Tab penyimpanan ---------- */
  'Tidak ada filesystem dari disk fisik.': 'No filesystems from physical disks.',
  'Analisa {mount}': 'Analyze {mount}',
  'Perangkat blok (lsblk)': 'Block devices (lsblk)',

  /* ---------- Tab keamanan ---------- */
  'Pembaruan paket': 'Package updates',
  '{n} paket bisa diperbarui, {security} di antaranya update keamanan.':
    'Updatable packages: {n}, including {security} security updates.',
  '{n} paket bisa diperbarui.': 'Updatable packages: {n}.',
  'Semua paket sudah terbaru.': 'All packages are up to date.',
  'Perbarui paket': 'Update packages',
  'Restart server': 'Restart server',
  'Perlu restart untuk menerapkan update ({packages}).':
    'A restart is needed to apply updates ({packages}).',
  'Perlu restart untuk menerapkan update.': 'A restart is needed to apply updates.',
  'Tidak ada update yang menunggu restart.': 'No updates waiting for a restart.',
  'UFW aktif.': 'UFW is active.',
  'UFW terpasang tapi tidak aktif. Semua port yang mendengarkan bisa diakses dari luar.':
    'UFW is installed but inactive. All listening ports are reachable from outside.',
  'Firewall {name} aktif.': 'The {name} firewall is active.',
  'Daftar paket belum pernah diambil, jadi pembaruannya belum diketahui.':
    'The package lists have never been downloaded, so updates are unknown.',
  'Daftar paket terakhir diambil {n} hari lalu, jadi pembaruan terbaru belum diketahui.':
    'The package lists were last downloaded {n} days ago, so newer updates are unknown.',
  'Tidak ditemukan firewall (ufw/nftables).': 'No firewall found (ufw/nftables).',
  'Tidak bisa dicek tanpa root.': 'Cannot be checked without root.',
  'Proteksi brute force SSH': 'SSH brute force protection',
  'fail2ban aktif: {banned} IP sedang diblokir, {failed} percobaan gagal tercatat.':
    'fail2ban is active: IPs banned now: {banned}, failed attempts logged: {failed}.',
  'fail2ban belum terpasang untuk SSH.': 'fail2ban is not set up for SSH yet.',
  'Pasang fail2ban': 'Install fail2ban',
  'Login SSH sebagai root': 'SSH login as root',
  'root boleh login dengan password. Sebaiknya hanya dengan key, atau dimatikan.':
    'root can log in with a password. Better to allow keys only, or turn it off.',
  'Root hanya dengan key': 'Root with keys only',
  'Login SSH dengan password': 'SSH password login',
  'Login password masih diizinkan, sasaran utama brute force. Pastikan semua user punya SSH key sebelum mematikannya.':
    'Password login is still allowed, the main target of brute force. Make sure every user has an SSH key before turning it off.',
  'Hanya login dengan key.': 'Key login only.',
  'Port SSH': 'SSH port',
  'SSH di port {port}, maks {tries} percobaan per koneksi.':
    'SSH on port {port}, max {tries} attempts per connection.',
  'Konfigurasi SSH': 'SSH configuration',
  'Tidak bisa dibaca tanpa root.': 'Cannot be read without root.',
  Aman: 'Safe',
  'Perlu dicek': 'Needs a check',
  Berisiko: 'At risk',
  'Tidak diketahui': 'Unknown',
  '{n} hal perlu dicek': 'Items to check: {n}',
  'Pemeriksaan dasar aman': 'Basic checks passed',
  'User dengan shell': 'Users with a shell',
  'Ikon mahkota: root atau anggota group sudo.': 'Crown icon: root or a member of the sudo group.',
  'Login terakhir': 'Recent logins',
  'Riwayat login tidak tersedia.': 'Login history is not available.',
  '{n} paket bisa diperbarui': 'Updatable packages: {n}',
  'Aturan firewall': 'Firewall rules',

  /* ---------- Perbaikan keamanan ---------- */
  Perbaiki: 'Fix',
  'Perbaiki {name}': 'Fix {name}',
  'Pilih yang mau dikerjakan. Langsung dijalankan di server ini sebagai root.':
    'Choose what to do. It runs on this server right away, as root.',
  'Server ini memakai su untuk root, jadi perintahnya dibuka di halaman Perintah.':
    'This server uses su for root, so the commands open on the Commands page.',
  'Buka di Perintah': 'Open in Commands',
  'Perintah utamanya': 'Main commands',
  'Memasang semua pembaruan yang tersedia. File konfigurasi yang pernah Anda ubah tetap dipakai. Layanan yang diperbarui bisa restart sebentar.':
    'Installs all available updates. Configuration files you have changed are kept. Updated services may restart briefly.',
  'IP yang berulang kali gagal login SSH diblokir sementara.':
    'IPs that keep failing SSH logins are blocked for a while.',
  'Login SSH sebagai root dengan password dimatikan. Login root dengan key dan login user lain tidak berubah.':
    'SSH login as root with a password is turned off. Root login with a key and logins of other users stay the same.',
  'Nyalakan firewall (UFW)': 'Turn on the firewall (UFW)',
  'Port SSH, 80, 443, dan semua port yang sedang dipakai layanan tetap terbuka. Port lain tertutup sampai Anda mengizinkannya.':
    'The SSH port, 80, 443, and every port a service is using now stay open. Other ports are closed until you allow them.',
  'Semua layanan di server berhenti 1-2 menit. Dikerjakan paling akhir, dan hanya bila langkah lain berhasil.':
    'Every service on the server stops for 1-2 minutes. Done last, and only if the other steps succeed.',
  'Daftar pembaruan tidak bisa dibaca dari {name}.':
    'The list of updates could not be read from {name}.',
  'Hanya bisa dicek di sistem yang memakai apt, dnf, atau yum.':
    'Can only be checked on systems that use apt, dnf, or yum.',
  'Sudah terbaru. {n} paket masih ditahan apt karena dirilis bertahap atau di-hold.':
    'Up to date. Packages still held back by apt (phased release or on hold): {n}.',
  Perbaikan: 'Fix progress',
  'Perbaikan selesai': 'Fix finished',
  'Perbaikan gagal': 'Fix failed',
  'Memulai…': 'Starting…',
  'Menunggu proses lain di server selesai…': 'Waiting for another process on the server to finish…',
  'Koneksi putus': 'Connection lost',
  'Koneksi putus, menyambung lagi…': 'Connection lost, reconnecting…',
  'Sedang dikerjakan di server…': 'Working on the server…',
  'Sembunyikan output': 'Hide output',
  'Tampilkan output': 'Show output',
  'Berjalan di server, jadi tetap diselesaikan walau halaman ini atau Seasible ditutup. Update besar bisa beberapa menit.':
    'This runs on the server, so it finishes even if you close this page or Seasible. Large updates can take several minutes.',
  '{host}: perbaikan selesai': '{host}: fix finished',
  '{host}: perbaikan gagal': '{host}: fix failed',
  '{host}: koneksi putus': '{host}: connection lost',
  'Lihat kemajuannya': 'View progress',
  Diperbaiki: 'Fixing',

  /* ---------- Analisa disk ---------- */
  'Klik satu disk untuk mencari apa yang memenuhinya: folder dan file terbesar, log, Docker, cache, dan file terhapus yang masih dipakai proses.':
    'Click a disk to find what is filling it: the largest folders and files, logs, Docker, cache, and deleted files still held by processes.',
  '+{n} file lagi': '+{n} more files',
  'Membersihkan {label} ({step}/{total})…': 'Cleaning {label} ({step}/{total})…',
  'Bersihkan disk {mount}': 'Clean up disk {mount}',
  'Hanya menghapus data yang bisa dibuat ulang. Pilih yang mau dibersihkan.':
    'Only deletes data that can be recreated. Choose what to clean up.',
  'Log journal lama dihapus sampai ukurannya 200 MB. Log terbaru tetap ada.':
    'Old journal logs are deleted until the journal is 200 MB. Recent logs are kept.',
  'File log hasil rotasi (.gz, .1, .old) di /var/log dihapus. Log yang sedang ditulis tidak disentuh.':
    'Rotated log files (.gz, .1, .old) in /var/log are deleted. Logs being written are left alone.',
  'File .deb di cache apt dihapus. Paket yang terpasang tidak terpengaruh.':
    '.deb files in the apt cache are deleted. Installed packages are not affected.',
  'Image Docker tanpa tag dan cache build dihapus. Container, image yang dipakai, dan volume tidak disentuh.':
    'Untagged Docker images and build cache are deleted. Containers, images in use, and volumes are left alone.',
  'Revisi lama snap yang sudah nonaktif dihapus. Versi yang aktif tetap.':
    'Old disabled snap revisions are deleted. Active versions are kept.',
  'Laporan crash dan core dump dihapus.': 'Crash reports and core dumps are deleted.',
  'apt autoremove: kernel lama dan paket yang tidak lagi dibutuhkan dihapus. Kernel yang sedang berjalan aman.':
    'apt autoremove: old kernels and packages no longer needed are removed. The running kernel is safe.',
  Bersihkan: 'Clean up',
  'Service ini masih memegang file yang sudah dihapus. Restart menutup file itu sehingga ruangnya kembali. Layanan akan berhenti sebentar.':
    'This service still holds files that were deleted. Restarting closes them so the space is freed. The service stops briefly.',
  'Analisa disk {mount}': 'Disk analysis {mount}',
  'Menghitung… disk besar bisa butuh sampai 1 menit.':
    'Calculating… large disks can take up to 1 minute.',
  'Analisa ulang': 'Analyze again',
  'Terpakai (df)': 'Used (df)',
  'Terlihat di folder (du)': 'Visible in folders (du)',
  'jumlah semua folder dan file': 'sum of all folders and files',
  'Selisih tak terlihat': 'Hidden difference',
  'terpakai tapi tidak ada di folder': 'used but not in any folder',
  'File terhapus masih dipakai': 'Deleted files still in use',
  '{n} file': 'Files: {n}',
  'Analisa gagal': 'Analysis failed',
  'Dipindai tanpa root, jadi folder milik user lain (misalnya /var/lib/docker, /root, database) tidak terhitung dan angka di atas bisa lebih kecil dari kenyataan. Simpan password sudo host ini di Inventory untuk hasil lengkap.':
    "Scanned without root, so folders owned by other users (such as /var/lib/docker, /root, databases) are not counted and the numbers above may be lower than reality. Save this host's sudo password in Inventory for full results.",
  '{size} terpakai tetapi tidak terlihat di folder': '{size} used but not visible in folders',
  '{size} di antaranya adalah file yang sudah dihapus tetapi masih dibuka proses (lihat daftar di bawah); restart prosesnya supaya ruang kembali.':
    '{size} of it is deleted files still held open by processes (see the list below); restart those processes to free the space.',
  '{lead}: {extra}file yang tertutup oleh titik mount lain (data ditulis ke folder sebelum disk lain di-mount ke sana), atau metadata filesystem.':
    '{lead}: {extra}files hidden under another mount point (data written to the folder before another disk was mounted there), or filesystem metadata.',
  'Penyebab lain yang umum': 'Other common causes',
  'Penyebab yang umum': 'Common causes',
  'folder yang tidak bisa dibaca tanpa root, ': 'folders unreadable without root, ',
  'File terhapus yang masih dipakai proses': 'Deleted files still used by processes',
  'dibuka {process} (PID {pid})': 'opened by {process} (PID {pid})',
  'Bukan service systemd. Hentikan atau mulai ulang proses ini dari tab Proses.':
    'Not a systemd service. Stop or restart this process from the Processes tab.',
  'tab Proses': 'Processes tab',
  'Pemakan disk umum': 'Common disk hogs',
  'Kernel lama': 'Old kernels',
  '{n} kernel terpasang, yang berjalan {running}. Kernel lama dan paket yang tidak dipakai bisa dihapus dengan apt autoremove.':
    'Installed kernels: {n}, running: {running}. Old kernels and unused packages can be removed with apt autoremove.',
  'Tidak ada tempat umum yang memakan lebih dari 50 MB.':
    'No common location uses more than 50 MB.',
  'Folder & file': 'Folders & files',
  Lokasi: 'Location',
  'total {size}': 'total {size}',
  'Folder kosong atau tidak bisa dibaca tanpa root.':
    'The folder is empty or cannot be read without root.',
  'File terbesar di {mount}': 'Largest files in {mount}',
  'Tidak ada file di atas 20 MB.': 'No files over 20 MB.',
  'Buka foldernya': 'Open its folder',

  /* ---------- Store monitoring ---------- */
  'Tiap 5 detik': 'Every 5 seconds',
  'Tiap 10 detik': 'Every 10 seconds',
  'Tiap 30 detik': 'Every 30 seconds',
  'Tiap menit': 'Every minute',
  'Login langsung sebagai root': 'Logs in directly as root',
  'su ke root, password root tersimpan': 'su to root, root password saved',
  'su ke root, password root belum diisi': 'su to root, root password not set',
  'sudo tanpa password (password tersimpan sebagai cadangan)':
    'Passwordless sudo (password saved as a fallback)',
  'sudo tanpa password, siap dipakai': 'Passwordless sudo, ready to use',
  'sudo, password tersimpan': 'sudo, password saved',
  'sudo meminta password (belum diisi)': 'sudo asks for a password (not set)',
  'Tidak ada sudo. Pakai su ke root di Edit host': 'No sudo. Use su to root in Edit host',

  /* ---------- Notifikasi masalah server ---------- */
  'Diagnosa AI': 'AI diagnosis',
  Lihat: 'View',
  '{n} masalah server baru': '{n} new server issues',
  'Gagal mengecek server': 'Failed to check servers',

  /* ---------- Tombol perbaikan dan penjelasan masalah ---------- */
  'Lupakan fingerprint lama?': 'Forget the old fingerprint?',
  'Lakukan hanya bila Anda yakin {name} memang diinstal ulang atau host key-nya diganti. Fingerprint baru akan diingat pada koneksi berikutnya.':
    'Only do this if you are sure {name} was reinstalled or its host key was replaced. The new fingerprint will be remembered on the next connection.',
  Lupakan: 'Forget',
  'Fingerprint lama dilupakan.': 'Old fingerprint forgotten.',
  'Isi passphrase': 'Enter passphrase',
  'Periksa user & password': 'Check user & password',
  'Periksa user & key': 'Check user & key',
  'Lupakan fingerprint': 'Forget fingerprint',
  'Coba lagi': 'Try again',
  'Edit host': 'Edit host',
  'Atur akses root': 'Set up root access',
  'Buka Settings': 'Open Settings',
  'Atur control node': 'Set up control node',
  'Seasible tidak bisa SSH dari komputer ini ke host ini. Periksa alamat, port SSH, dan firewall host. Monitoring memakai jalur yang sama, jadi statusnya terlihat di Monitoring.':
    'Seasible cannot SSH from this computer to this host. Check the address, SSH port, and host firewall. Monitoring uses the same path, so its status shows in Monitoring.',
  'Fingerprint SSH host ini berubah atau belum dipercaya. Buka Monitoring, detail host, lalu "Lupakan fingerprint lama" bila server memang diinstal ulang.':
    'This host\'s SSH fingerprint changed or is not trusted yet. Open Monitoring, the host details, then "Forget fingerprint" if the server was really reinstalled.',
  'Host menolak login dari komputer ini. Periksa user SSH, private key, dan passphrase host ini.':
    "The host rejected the login from this computer. Check this host's SSH user, private key, and passphrase.",
  'WSL di komputer ini': 'WSL on this computer',
  '{from} tidak bisa SSH ke host ini. Periksa alamat, port SSH, dan firewall host.':
    '{from} cannot SSH to this host. Check the address, SSH port, and host firewall.',
  '{from} tidak bisa SSH ke host ini. Monitoring terhubung dari komputer ini, sedangkan run dari control node, jadi alamat yang hanya bisa dijangkau dari komputer ini (misalnya IP VPN atau LAN rumah) tidak bisa dipakai saat run.':
    '{from} cannot SSH to this host. Monitoring connects from this computer while runs go through the control node, so addresses only reachable from this computer (such as a VPN IP or home LAN) do not work for runs.',
  '{from} menolak fingerprint SSH host ini (Host key verification failed). Matikan "Host key checking" di Settings, atau SSH sekali dari {via} ke host ini supaya fingerprint-nya tersimpan.':
    '{from} rejected this host\'s SSH fingerprint (Host key verification failed). Turn off "Host key checking" in Settings, or SSH once from {via} to this host so its fingerprint is saved.',
  'Host menolak login dari {via}. Periksa user SSH dan private key host ini.':
    "The host rejected the login from {via}. Check this host's SSH user and private key.",
  'Task butuh akses root, tetapi host ini menolak: sudo meminta password, user tidak punya hak sudo, atau password root salah. Buka Edit host, atur "Cara menjadi root" (sudo atau su ke root), lalu isi passwordnya.':
    'The task needs root access, but this host refused: sudo asks for a password, the user has no sudo rights, or the root password is wrong. Open Edit host, choose how to become root (sudo or su to root), then enter the password.',
  'Ansible butuh Python di host target. Pasang python3 di host ini lalu jalankan ulang.':
    'Ansible needs Python on the target host. Install python3 on this host, then run again.',
  'Task gagal di host ini. Lihat log di bawah untuk detailnya.':
    'The task failed on this host. See the log below for details.'
}
