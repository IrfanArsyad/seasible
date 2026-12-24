/** Terjemahan bahasa Inggris: Dashboard, Inventory, SSH, Runs, Terminal, Perintah. Lihat `core.ts` untuk aturan kunci. */
export const HOSTS: Record<string, string> = {
  /* ---------- Umum di area ini ---------- */
  Host: 'Hosts',
  Group: 'Groups',
  Nama: 'Name',
  Deskripsi: 'Description',
  Alamat: 'Address',
  User: 'User',
  Status: 'Status',
  Key: 'Key',
  Password: 'Password',
  Port: 'Port',
  Server: 'Server',
  Variabel: 'Variables',
  Simpan: 'Save',
  Hapus: 'Delete',
  Edit: 'Edit',
  Opsional: 'Optional',
  Riwayat: 'History',
  Jalankan: 'Run',
  Buka: 'Open',
  Reset: 'Reset',
  Normal: 'Normal',
  Gagal: 'Failed',
  'semua host': 'all hosts',
  '{n} host': 'Hosts: {n}',
  'Semua host ({n})': 'All hosts ({n})',
  'Pilih server': 'Choose a server',
  'Pilih server dulu.': 'Select a server first.',
  'Tambah host': 'Add host',
  'Tambah group': 'Add group',

  /* ---------- Dashboard ---------- */
  'Buat workflow': 'Create workflow',
  'Susun langkah di canvas lalu jalankan.': 'Arrange steps on a canvas, then run them.',
  'Nginx, Docker, VPN, database, firewall, dan lainnya.':
    'Nginx, Docker, VPN, databases, firewall, and more.',
  'User database': 'Database user',
  'Buat user PostgreSQL atau MySQL.': 'Create PostgreSQL or MySQL users.',
  'Kelola server': 'Manage servers',
  'Tambah host atau import SSH config.': 'Add hosts or import an SSH config.',
  'Workflow baru': 'New workflow',
  '{n} group': 'Groups: {n}',
  '{n} playbook': 'Playbooks: {n}',
  'Run berjalan': 'Running',
  '{n} di riwayat': '{n} in history',
  'Tingkat sukses': 'Success rate',
  'Dari run yang selesai': 'Of finished runs',
  'Run terbaru': 'Recent runs',
  'Lihat semua': 'View all',

  /* ---------- Inventory ---------- */
  'File inventory': 'Inventory file',
  'Hapus host?': 'Delete host?',
  'Host {name} akan dihapus dari inventory.': 'Host {name} will be removed from the inventory.',
  'Host dihapus.': 'Host deleted.',
  'Hapus group?': 'Delete group?',
  'Group {name} akan dihapus dan dilepas dari semua host. Host-nya tidak ikut terhapus.':
    'Group {name} will be deleted and removed from all hosts. The hosts themselves are kept.',
  'Group dihapus.': 'Group deleted.',
  'Import SSH config': 'Import SSH config',
  'Group diperbarui.': 'Group updated.',
  'Group ditambahkan.': 'Group added.',
  'Edit group {name}': 'Edit group {name}',
  'Huruf, angka, dan garis bawah saja.': 'Letters, numbers, and underscores only.',
  'Server web produksi': 'Production web servers',
  'Variabel group': 'Group variables',
  'Belum ada group': 'No groups yet',
  'Group memudahkan menjalankan playbook ke banyak server sekaligus.':
    'Groups make it easy to run a playbook on many servers at once.',
  'Inventory disalin.': 'Inventory copied.',
  'File inventory yang dikirim ke Ansible setiap kali run.':
    'The inventory file sent to Ansible on every run.',

  /* ---------- Tabel host ---------- */
  'Aktifkan {name}': 'Enable {name}',
  'Nonaktifkan {name}': 'Disable {name}',
  '{name} aktif lagi.': '{name} is enabled again.',
  '{name} dinonaktifkan. Seasible tidak akan menghubunginya.':
    '{name} is disabled. Seasible will not connect to it.',
  Nonaktif: 'Disabled',
  Aktif: 'Active',
  'Key host ini dikunci passphrase yang belum diisi':
    "This host's key is locked with a passphrase that hasn't been entered",
  'Isi passphrase': 'Enter passphrase',
  'Key: {path} (passphrase tersimpan)': 'Key: {path} (passphrase saved)',
  'Key: {path}': 'Key: {path}',
  'Password SSH tersimpan, dipakai bila key ditolak':
    'SSH password saved, used if the key is rejected',
  'Login dengan password SSH': 'Logs in with an SSH password',
  'Password SSH belum diisi': 'SSH password not entered yet',
  'Riwayat aksi AI': 'AI action history',
  'Belum ada host': 'No hosts yet',
  'Tambahkan server yang ingin dikelola.': 'Add the servers you want to manage.',

  /* ---------- Form host ---------- */
  'SSH key': 'SSH key',
  Keduanya: 'Both',
  'Login dengan private key. Kosongkan pilihan key untuk memakai ssh-agent atau key default di folder .ssh.':
    'Log in with a private key. Leave the key empty to use ssh-agent or the default key in the .ssh folder.',
  'Login cukup dengan user dan password, tanpa SSH key.':
    'Log in with just a user and password, no SSH key.',
  'Key dicoba lebih dulu. Bila key ditolak, terkunci, atau tidak ada, Seasible masuk dengan password.':
    'The key is tried first. If it is rejected, locked, or missing, Seasible logs in with the password.',
  'User ini punya hak sudo. Isi password user ini bila sudo memintanya.':
    "This user has sudo rights. Enter this user's password if sudo asks for it.",
  'su ke root': 'su to root',
  'User biasa tanpa hak sudo. Butuh password akun root.':
    'A regular user without sudo rights. Needs the root account password.',
  'Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti.':
    'Stored encrypted and cannot be shown again. Enter a new value to replace it.',
  'Isi sekali. Disimpan terenkripsi di komputer ini dan tidak bisa ditampilkan lagi.':
    'Enter it once. It is stored encrypted on this computer and cannot be shown again.',
  'Kosongkan bila key tidak memakai passphrase.':
    "Leave empty if the key doesn't use a passphrase.",
  'Isi alamat host dulu.': 'Enter the host address first.',
  'Host diperbarui.': 'Host updated.',
  'Host ditambahkan.': 'Host added.',
  'Edit {name}': 'Edit {name}',
  'Server target yang dikelola lewat Ansible.': 'A target server managed through Ansible.',
  'Alias host di inventory.': 'Host alias in the inventory.',
  'IP atau hostname.': 'IP or hostname.',
  'Akses SSH': 'SSH access',
  'User SSH': 'SSH user',
  'Kosongkan untuk user default.': 'Leave empty for the default user.',
  'Cara login': 'Login method',
  'Belum ada SSH key di komputer ini. Bila server memakai login password, pilih':
    'There are no SSH keys on this computer yet. If the server uses password login, choose',
  'Private key (opsional)': 'Private key (optional)',
  'Kosongkan untuk key di control node': 'Leave empty for the key on the control node',
  'Key di komputer ini, format OpenSSH atau PuTTY (.ppk). Saat run, key diunggah sementara ke control node lalu dihapus.':
    'A key on this computer, in OpenSSH or PuTTY (.ppk) format. During a run, the key is uploaded temporarily to the control node and then deleted.',
  'dikunci passphrase. Tanpa passphrase, Seasible tidak bisa login ke host ini untuk monitoring maupun run.':
    "is locked with a passphrase. Without it, Seasible can't log in to this host for monitoring or runs.",
  'Passphrase key': 'Key passphrase',
  'Wajib untuk key ini': 'Required for this key',
  'Password SSH (cadangan)': 'SSH password (fallback)',
  'Password SSH': 'SSH password',
  'Wajib untuk login password': 'Required for password login',
  'Isi password login SSH.': 'Enter the SSH login password.',
  'Password user {user} di server ini. Disimpan terenkripsi di komputer ini.':
    'Password for user {user} on this server. Stored encrypted on this computer.',
  'Pakai password ini juga untuk sudo': 'Also use this password for sudo',
  'Biasanya password sudo sama dengan password login user ini.':
    "The sudo password is usually the same as this user's login password.",
  'Cara menjadi root': 'How to become root',
  'Dipakai saat memasang paket, mengatur service, database, dan perintah sebagai root.':
    'Used when installing packages, managing services and databases, and running commands as root.',
  'User ini sudah bisa sudo tanpa password, jadi akses root langsung jalan. Password di bawah tidak wajib dan hanya dipakai bila suatu saat sudo memintanya.':
    'This user can already sudo without a password, so root access works right away. The password below is optional and only used if sudo ever asks for it.',
  'User ini tidak punya sudo. Pilih': "This user doesn't have sudo. Choose",
  'lalu isi password root supaya Seasible tetap bisa bekerja sebagai root.':
    'and enter the root password so Seasible can still work as root.',
  'su ke root meminta password. Tanpa password ini, pemasangan paket, database, dan workflow akan gagal karena butuh akses root.':
    'su to root asks for a password. Without it, installing packages, databases, and workflows will fail because they need root access.',
  'Sudo di host ini meminta password. Tanpa password ini, pemasangan paket, database, dan workflow akan gagal karena butuh akses root.':
    'Sudo on this host asks for a password. Without it, installing packages, databases, and workflows will fail because they need root access.',
  'Password root': 'Root password',
  'Password sudo': 'Sudo password',
  'Wajib untuk host ini': 'Required for this host',
  'Tersimpan terenkripsi dan tidak bisa ditampilkan lagi. Isi untuk mengganti, misalnya setelah mengganti cara menjadi root.':
    'Stored encrypted and cannot be shown again. Enter a new value to replace it, for example after changing how to become root.',
  'Password akun root di server ini. Disimpan terenkripsi di komputer ini.':
    'The root account password on this server. Stored encrypted on this computer.',
  'Password user ini untuk sudo. Kosongkan bila sudo tanpa password.':
    "This user's password for sudo. Leave empty if sudo needs no password.",
  'Gagal terhubung': 'Connection failed',
  Lainnya: 'Other',
  'Belum ada group. Buat di tab Group.': 'No groups yet. Create one in the Groups tab.',
  'Variabel host': 'Host variables',
  Catatan: 'Note',
  'Misalnya: server produksi, hubungi tim A sebelum restart.':
    'For example: production server, contact team A before restarting.',
  'Coba login SSH dengan isian form ini tanpa menyimpan':
    'Try an SSH login with these details without saving',
  'Test koneksi': 'Test connection',

  /* ---------- Import SSH config dan pilihan key ---------- */
  'nama tidak valid': 'invalid name',
  'sudah ada': 'already exists',
  '{n} host diimport.': 'Hosts imported: {n}.',
  '{n} host memakai key ber-passphrase. Isi passphrase lewat Edit host.':
    'Hosts using a passphrase-protected key: {n}. Enter the passphrase via Edit host.',
  '{name} dilewati: {reason}': '{name} skipped: {reason}',
  'Import dari SSH config': 'Import from SSH config',
  'Host dari file .ssh/config di komputer ini. File tidak diubah.':
    'Hosts from the .ssh/config file on this computer. The file is not changed.',
  'Tidak ada host': 'No hosts',
  'File .ssh/config tidak ditemukan atau tidak berisi entri Host.':
    'The .ssh/config file was not found or has no Host entries.',
  'Pilih semua': 'Select all',
  'Pilih {name}': 'Select {name}',
  'ProxyJump tidak ikut diimport. Atur lewat variabel ansible_ssh_common_args.':
    'ProxyJump is not imported. Set it with the ansible_ssh_common_args variable.',
  'Key ber-passphrase': 'Passphrase-protected key',
  'Pakai IdentityFile dari config sebagai private key host':
    'Use the IdentityFile from the config as the host private key',
  'Key diunggah sementara ke control node saat run, lalu dihapus.':
    'The key is uploaded temporarily to the control node during a run, then deleted.',
  'Kosongkan untuk diisi nanti lewat Edit host': 'Leave empty to fill in later via Edit host',
  'Dipakai {n} host. Dicek saat import, lalu disimpan terenkripsi.':
    'Hosts using it: {n}. Checked during import, then stored encrypted.',
  'Masukkan ke group (opsional)': 'Add to groups (optional)',
  'Import {n} host': 'Import hosts ({n})',
  'Key di folder .ssh': 'Keys in the .ssh folder',
  'Tidak ada key di folder .ssh': 'No keys in the .ssh folder',
  'Dipilih dari folder lain': 'Picked from other folders',
  'Cari file key… (.ppk, .pem)': 'Browse for a key file… (.ppk, .pem)',
  'Pilih key': 'Choose key',

  /* ---------- Runs ---------- */
  'Hapus semua riwayat run?': 'Delete all run history?',
  '{n} run yang sudah selesai beserta log-nya akan dihapus. Run yang masih berjalan tidak ikut dihapus, dan server tidak diubah.':
    'Finished runs ({n}) and their logs will be deleted. Runs still in progress are kept, and servers are not changed.',
  'Hapus semua': 'Delete all',
  'Riwayat run dihapus.': 'Run history deleted.',
  '{label} disalin.': '{label} copied.',
  'Tampilkan {label}': 'Show {label}',
  'Sembunyikan {label}': 'Hide {label}',
  'Salin {label}': 'Copy {label}',
  'Info akses': 'Access info',
  Akses: 'Access',
  'Cara membuka yang baru dipasang': 'How to open what was just installed',
  'Ulangi di Paket & Firewall': 'Run again in Packages & Firewall',
  'Ulangi di Workflow': 'Run again in Workflow',
  'Ulangi di Database': 'Run again in Database',
  'Permintaan batal dikirim.': 'Cancel request sent.',
  'Run dijalankan ulang.': 'Run restarted.',
  'Hapus run {name}?': 'Delete run {name}?',
  'Run ini beserta log-nya dihapus dari riwayat. Server tidak diubah.':
    'This run and its log are removed from history. Servers are not changed.',
  'Hapus run': 'Delete run',
  'Run dihapus dari riwayat.': 'Run removed from history.',
  'Pilih run': 'Select a run',
  'Pilih run di sebelah kiri untuk melihat output-nya.':
    'Select a run on the left to see its output.',
  'exit {code}': 'exit {code}',
  Batalkan: 'Cancel run',
  'Jalankan ulang': 'Run again',
  'Menunggu output...': 'Waiting for output...',
  'Log tidak tersedia.': 'Log not available.',
  'Belum ada run': 'No runs yet',
  'Riwayat run akan muncul di sini.': 'Run history will appear here.',
  '{n} ok': '{n} ok',
  '{n} berubah': '{n} changed',
  '{n} dilewati': '{n} skipped',
  '{n} gagal': '{n} failed',
  'Tidak terjangkau': 'Unreachable',
  'Tanpa environment': 'No environment',
  '{n} variabel, ada rahasia': 'Variables: {n}, includes secrets',
  '{n} variabel': 'Variables: {n}',
  'Run dimulai.': 'Run started.',
  'Jalankan playbook': 'Run playbook',
  'Pilih playbook': 'Select playbook',
  'Jangan isi password di sini: extra vars tersimpan di riwayat dan tercetak di log. Pakai Rahasia di Environment.':
    "Don't put passwords here: extra vars are saved in history and printed in the log. Use Secrets in Environment.",
  'Simulasi tanpa mengubah server.': 'Simulate without changing servers.',
  Berjalan: 'Running',
  Sukses: 'Success',
  Dibatalkan: 'Cancelled',

  /* ---------- Terminal ---------- */
  'Buka panel web yang berjalan di server (misalnya wg-easy) lewat SSH':
    'Open a web panel running on the server (for example wg-easy) over SSH',
  'Panel web': 'Web panels',
  'Buka terminal': 'Open terminal',
  'Tutup terminal {name}': 'Close terminal {name}',
  'Jalankan sudo -i atau su - sesuai pengaturan host. Password tersimpan diisi otomatis.':
    'Runs sudo -i or su - depending on the host settings. Saved passwords are filled in automatically.',
  'Jadi root': 'Become root',
  'Sambung lagi': 'Reconnect',
  'Belum ada terminal': 'No terminals yet',
  'Pilih server di kanan atas lalu Buka terminal. Bisa membuka beberapa server sekaligus dalam tab.':
    'Select a server at the top right, then Open terminal. You can open several servers at once in tabs.',
  'Terminal ini sudah login sebagai root.': 'This terminal is already logged in as root.',
  'Pintasan keyboard terminal': 'Terminal keyboard shortcuts',
  'Keyboard di terminal': 'Terminal keyboard',
  'Ukuran huruf {size}px': 'Font size {size}px',
  'Perkecil huruf': 'Decrease font size',
  'Perbesar huruf': 'Increase font size',
  'Salin teks yang dipilih': 'Copy selected text',
  'Ctrl+C saat ada pilihan': 'Ctrl+C with a selection',
  'Salin (tanpa pilihan: hentikan perintah)': 'Copy (without a selection: stop the command)',
  Tempel: 'Paste',
  'Klik kanan': 'Right-click',
  'Salin bila ada pilihan, selain itu tempel': 'Copy if there is a selection, otherwise paste',
  'Ctrl+klik link': 'Ctrl+click a link',
  'Buka link di browser': 'Open the link in the browser',
  'Perbesar, perkecil, reset huruf (juga Ctrl+scroll)':
    'Increase, decrease, reset font size (also Ctrl+scroll)',
  'Hentikan perintah': 'Stop the command',
  '⌘+klik link': '⌘+click a link',
  '⌥+seret': '⌥+drag',
  'Pilih teks saat program memakai mouse (tmux, htop, vim)':
    'Select text while a program uses the mouse (tmux, htop, vim)',
  'Pindah per kata': 'Move by word',
  'Perbesar, perkecil, reset huruf': 'Increase, decrease, reset font size',
  'Gulir riwayat layar': 'Scroll screen history',
  'Tombol lain': 'Other keys',
  'Diteruskan ke server: Tab, Ctrl+W/U/K/R/L/D/Z, Alt+B/F, panah, dll.':
    'Sent to the server: Tab, Ctrl+W/U/K/R/L/D/Z, Alt+B/F, arrows, etc.',
  'Diteruskan ke server: Tab, ⌃W/U/K/R/L/D/Z, panah, dll.':
    'Sent to the server: Tab, ⌃W/U/K/R/L/D/Z, arrows, etc.',
  'Panel web di server': 'Web panels on the server',
  'Buka panel yang berjalan di server (misalnya wg-easy) tanpa membuka port ke internet. Lalu lintasnya lewat koneksi SSH ke server.':
    'Open panels running on the server (for example wg-easy) without exposing ports to the internet. Traffic goes through the SSH connection to the server.',
  'Sembunyikan panel': 'Hide panel',
  'Port panel di {name}': 'Panel port on {name}',
  'Port panel di server': 'Panel port on the server',
  'Panel port {port}': 'Panel port {port}',
  'Buka panel di browser': 'Open panel in the browser',
  'Tutup akses panel': 'Close panel access',
  'Belum ada panel yang dibuka': 'No panels open yet',
  'Isi port panel lalu Buka. Panel server terbuka di browser.':
    'Enter the panel port, then Open. The server panel opens in the browser.',

  /* ---------- Perintah ---------- */
  'Riwayat perintah': 'Command history',
  '# Boleh beberapa baris, seperti skrip bash.': '# Multiple lines are fine, like a bash script.',
  'Jalankan perintah berisiko?': 'Run a risky command?',
  'Perintah ini terdeteksi {reason}, dan akan dijalankan di {target} sebagai root. Pastikan sudah benar sebelum lanjut.':
    'This command was detected as {reason}, and will run on {target} as root. Make sure it is correct before continuing.',
  'Perintah ini terdeteksi {reason}, dan akan dijalankan di {target}. Pastikan sudah benar sebelum lanjut.':
    'This command was detected as {reason}, and will run on {target}. Make sure it is correct before continuing.',
  'Tetap jalankan': 'Run anyway',
  'Perintah dijalankan.': 'Command started.',
  'Jalankan perintah': 'Run a command',
  'Perintah bash dijalankan di setiap server target lewat Ansible. Output tampil per server dan tersimpan di riwayat.':
    'The bash command runs on every target server through Ansible. Output is shown per server and saved in history.',
  'Sebagai root': 'As root',
  'Lewat sudo di server.': 'Through sudo on the server.',
  'untuk menjalankan. Perintah interaktif (nano, htop, top) tidak didukung; pakai versi non-interaktif, misalnya':
    'to run. Interactive commands (nano, htop, top) are not supported; use a non-interactive form, for example',
  'Cari perintah siap pakai': 'Search ready-made commands',
  'Cari perintah siap pakai: disk, log, port, docker, ssl…':
    'Search ready-made commands: disk, log, port, docker, ssl…',
  '{n} perintah': 'Commands: {n}',
  'Saran perintah': 'Command suggestions',
  'Tidak ada perintah yang cocok dengan “{query}”. Tulis perintah sendiri di kotak di atas.':
    'No commands match “{query}”. Write your own command in the box above.',

  /* Alasan dari `dangerReason` (@shared/dangerous-command), dipakai di konfirmasi perintah. */
  'menghapus seluruh isi folder root atau home': 'deleting everything in the root or home folder',
  'memformat disk': 'formatting a disk',
  'menulis langsung ke disk': 'writing directly to a disk',
  'menimpa disk': 'overwriting a disk',
  'mematikan atau me-restart server': 'shutting down or restarting the server',
  'fork bomb yang membuat server macet': 'a fork bomb that hangs the server',
  'mengubah izin seluruh sistem': 'changing permissions on the whole system',
  'mengubah pemilik seluruh sistem': 'changing ownership of the whole system',
  'mengubah firewall, bisa memutus akses SSH':
    'changing the firewall, which can cut off SSH access',
  'menghapus user': 'deleting a user',
  'mematikan SSH, akses ke server bisa hilang': 'stopping SSH, which can lose access to the server',
  'menghapus paket': 'removing packages',

  /* Perintah siap pakai (SnippetPicker) */
  'Info OS dan kernel': 'OS and kernel info',
  'Uptime & beban': 'Uptime & load',
  Memori: 'Memory',
  'Proses teratas (CPU)': 'Top processes (CPU)',
  'Proses teratas (RAM)': 'Top processes (RAM)',
  'User yang sedang login': 'Logged-in users',
  'Waktu dan zona waktu': 'Time and time zone',
  Disk: 'Disk',
  'Folder terbesar di /var': 'Largest folders in /var',
  'File di atas 500 MB': 'Files over 500 MB',
  Inode: 'Inodes',
  Jaringan: 'Network',
  'Port terbuka': 'Open ports',
  'Koneksi aktif per IP': 'Active connections per IP',
  'IP dan interface': 'IPs and interfaces',
  'DNS resolver': 'DNS resolver',
  'Tes koneksi internet': 'Test internet connection',
  Service: 'Services',
  'Service gagal': 'Failed services',
  'Service yang berjalan': 'Running services',
  'Timer terjadwal': 'Scheduled timers',
  Log: 'Logs',
  'Error log terbaru': 'Recent error log',
  'Login SSH gagal': 'Failed SSH logins',
  'Error Nginx terbaru': 'Recent Nginx errors',
  'Pesan kernel': 'Kernel messages',
  Paket: 'Packages',
  'Update tersedia': 'Available updates',
  'Paket terakhir dipasang': 'Recently installed packages',
  Docker: 'Docker',
  'Container berjalan': 'Running containers',
  'Pemakaian resource container': 'Container resource usage',
  'Disk Docker': 'Docker disk usage',
  Keamanan: 'Security',
  'Status firewall': 'Firewall status',
  'Status Fail2ban': 'Fail2ban status',
  'Sertifikat SSL (certbot)': 'SSL certificates (certbot)',
  Web: 'Web',
  'Tes config Nginx': 'Test Nginx config',
  'Domain di Nginx': 'Domains in Nginx',

  /* ---------- Pilih server ---------- */
  'Tambahkan server di Inventory dulu, lalu pilih di sini.':
    'Add a server in Inventory first, then choose it here.',
  'Cari server': 'Search servers',
  'Pola khusus, atau server yang sudah dihapus atau dinonaktifkan':
    'A custom pattern, or a server that was deleted or disabled',
  'Batalkan pilihan {name}': 'Deselect {name}',
  'Semua server ({n})': 'All servers ({n})',
  '{address} · lewat group {group}': '{address} · via group {group}'
}
