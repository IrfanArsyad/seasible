<p align="center">
  <img src="img/logo.png" alt="Logo Seasible" width="96" height="96">
</p>

<h1 align="center">Seasible: Ansible GUI untuk Windows</h1>

<p align="center">
  Kelola, pantau, dan otomasi server Linux dari Windows tanpa menghafal perintah.<br>
  Aplikasi desktop untuk Ansible, monitoring server lewat SSH, database, dan Asisten AI DevOps.
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Bahasa Indonesia</b>
</p>

<p align="center">
  <img alt="Platform Windows dan macOS" src="https://img.shields.io/badge/platform-Windows%20%7C%20macOS-0078D6">
  <img alt="Ansible GUI" src="https://img.shields.io/badge/Ansible-GUI-EE0000">
  <img alt="Server Linux lewat SSH" src="https://img.shields.io/badge/server-Linux%20via%20SSH-01193A">
  <img alt="Electron dan Svelte" src="https://img.shields.io/badge/Electron-Svelte%205-00DEB7">
</p>

<p align="center">
  <img src="docs/hero.svg" alt="Animasi Seasible: notifikasi disk server penuh, Asisten AI mengecek penyebabnya, perintah disetujui, lalu server kembali normal" width="100%">
</p>

**Seasible** adalah aplikasi desktop untuk Windows dan macOS yang dipakai untuk mengelola server Linux (VPS maupun server kantor) dengan [Ansible](https://www.ansible.com/) lewat tampilan grafis. Seasible menambahkan server dari `~/.ssh/config`, memantau CPU, RAM, dan disk langsung lewat SSH, memasang paket dan firewall dengan sekali centang, mengelola database PostgreSQL dan MySQL, serta menyusun workflow otomasi di canvas. Asisten AI-nya bisa mengecek dan memperbaiki server dengan bahasa biasa, dan setiap perubahan menunggu persetujuan Anda. Dibuat oleh [studiolab.id](https://studiolab.id).

## Unduh

Ambil versi terbaru di [halaman Releases](../../releases/latest).

**Windows 10 dan 11**

- `seasible-<versi>-setup.exe`: installer. Versi baru diberitahukan lewat notifikasi dan dipasang setelah Anda setuju.
- `seasible-<versi>-portable.exe`: langsung jalan tanpa instalasi.

Windows SmartScreen mungkin memperingatkan karena installer belum bertanda tangan digital. Klik **More info**, lalu **Run anyway**.

**macOS 13 ke atas** (bila rilis terbaru belum memuat `.dmg`, ambil dari rilis sebelumnya)

- `seasible-<versi>-mac-arm64.dmg`: Mac dengan chip Apple (M1 dan seterusnya).
- `seasible-<versi>-mac-x64.dmg`: Mac dengan prosesor Intel.

Versi Mac belum terdaftar di Apple, jadi macOS menolaknya saat pertama kali dibuka. Geser Seasible ke Applications, buka sekali, lalu pilih **Open Anyway** di **System Settings > Privacy & Security**. Versi baru diberitahukan di aplikasi dan dipasang dengan cara yang sama. Setelah itu macOS bisa meminta password login supaya Seasible boleh membaca password tersimpan dari Keychain: pilih **Selalu Izinkan (Always Allow)**.

## Untuk siapa

- **Developer dan tim kecil** yang punya beberapa VPS dan ingin deploy, update, dan memantaunya tanpa membuka banyak terminal.
- **Sysadmin pengguna Windows** yang ingin memakai Ansible tanpa menyiapkan WSL atau mesin Linux sendiri.
- **Pemula DevOps** yang ingin belajar Ansible: setiap aksi di aplikasi bisa dilihat playbook YAML-nya.

## Fitur utama

| Fitur | Yang bisa dilakukan |
| --- | --- |
| **Asisten AI** | Tanya atau beri perintah dalam bahasa biasa (sebut server dengan `@`). AI mengecek log, service, dan konfigurasi, lalu mengusulkan perbaikan yang Anda setujui dulu. Memakai Claude Code, Codex, atau API yang kompatibel OpenAI, dan modelnya bisa dipilih. |
| **SQL lewat asisten** | Asisten menjalankan query SQL dan impor dump `.sql`/`.sql.gz` di MySQL/MariaDB dan PostgreSQL. Login database dibereskan di server, jadi AI tidak pernah melihat password database. Query baca dijalankan di transaksi read-only. |
| **Unggah file dari Windows** | Minta asisten mengirim file dari disk Windows (misalnya `D:\backup\db.sql.gz`) ke server. Unggahan dipotong per 8 MiB dan tiap potongan diverifikasi, tersambung ulang otomatis, dan bisa dilanjutkan bila koneksi putus. |
| **File manager** | Jelajahi file server, unggah dengan seret dari Explorer, unduh file atau folder utuh, sunting file teks langsung, buat folder, ganti nama, dan hapus. Transfer dipotong per 8 MiB, dicek SHA-256, dan bisa dilanjutkan setelah koneksi putus. |
| **Monitoring server** | CPU, RAM, disk, jaringan, proses teratas, dan service systemd yang gagal, langsung lewat SSH tanpa agent. |
| **Notifikasi** | Server mati, disk atau RAM hampir penuh, dan service gagal diberitahukan lewat notifikasi Windows dan Telegram, dengan tombol Diagnosa AI. |
| **Inventory** | Import `~/.ssh/config`, private key OpenSSH maupun PuTTY `.ppk`, passphrase, dan password sudo per host, semua tersimpan terenkripsi. Tombol **Test koneksi** mengecek login dan akses root sebelum host disimpan. |
| **Paket & Firewall** | Pasang Nginx, Node.js, PHP, PostgreSQL, MySQL, Docker, UFW, Fail2ban, dan lainnya dengan sekali centang. |
| **Database** | Buat, hapus, dan atur hak akses user serta database PostgreSQL dan MySQL/MariaDB. |
| **Workflow** | Susun langkah otomasi sebagai daftar atau di canvas bergaya n8n, lalu jalankan di server yang dicentang. |
| **Playbooks & Runs** | Tulis playbook sendiri, jalankan dengan log realtime, dan simpan riwayatnya. |
| **Terminal & Perintah** | Terminal SSH dan perintah ad-hoc ke beberapa server sekaligus. |
| **Clone server** | Salin konfigurasi, aplikasi, dan database dari satu server ke server lain. |
| **Cloudflare** | Kelola DNS, pengaturan SSL, cache, dan rute Cloudflare Tunnel dari aplikasi yang sama. |
| **Tray & auto-start** | Tetap memantau di latar walau jendela ditutup, dan aktif sendiri saat Windows menyala. |

## Pertanyaan umum (FAQ)

**Apakah Ansible bisa dijalankan dari Windows?**
Ansible sendiri tidak berjalan di Windows. Seasible menjalankannya di server Linux yang Anda pilih sebagai control node, atau di WSL, lalu menampilkan hasilnya di Windows. Fitur monitoring, terminal, dan Asisten AI tidak butuh Ansible sama sekali.

**Bisakah memakai Ansible di Windows tanpa WSL?**
Bisa. Pilih salah satu server Linux yang sudah Anda kelola sebagai control node, dan Seasible menjalankan `ansible-playbook` di sana lewat SSH. Bila Ansible belum ada, tombol **Pasang Ansible** memasangnya lewat apt, dnf, yum, apk, pacman, atau zypper.

**Apakah perlu memasang agent di server?**
Tidak. Seasible hanya memakai SSH, sama seperti Ansible. Server cukup punya akses SSH dan Python 3 untuk menjalankan playbook.

**Server apa saja yang didukung?**
Server Linux apa pun yang bisa diakses lewat SSH untuk monitoring, terminal, perintah, dan Asisten AI. Resep Paket & Firewall dan Database dirancang untuk Ubuntu dan Debian.

**Apakah key PuTTY (`.ppk`) didukung?**
Ya. Key PuTTY versi 2 dan 3 (RSA, ECDSA, Ed25519, DSA), dengan atau tanpa passphrase, diubah ke format OpenSSH di memori saat dipakai. Tidak perlu konversi lewat PuTTYgen, dan file aslinya tidak diubah.

**Apa bedanya dengan AWX, Ansible Tower, atau Semaphore?**
AWX, Ansible Tower, dan Semaphore adalah aplikasi web yang perlu dipasang di server. Seasible adalah aplikasi desktop: cukup dipasang di komputer Anda, langsung terhubung ke server lewat SSH, dan juga memantau server, mengirim notifikasi, serta punya Asisten AI.

**Adakah aplikasi gratis untuk kelola dan monitoring VPS dari Windows?**
Seasible bisa diunduh gratis dari GitHub Releases dan berjalan di Windows 10 dan 11 serta macOS 13 ke atas.

**Amankah AI mengelola server Linux saya?**
Di Seasible, setiap perintah yang mengubah server menunggu persetujuan Anda lewat kartu izin. Ada mode Manual (setiap perintah disetujui) dan mode Otomatis (pengecekan rutin langsung jalan, perubahan berisiko tetap menunggu). Password, key, dan token disamarkan sebelum keluaran apa pun sampai ke AI.

**Apakah password dan private key aman?**
Password, passphrase, dan token disimpan terenkripsi oleh sistem operasi (DPAPI di Windows, Keychain di macOS) dan tidak pernah ditampilkan lagi. Saat run, key dibuka di komputer ini dan salinan sementaranya dihapus setelah selesai. Passphrase tidak pernah dikirim ke server.

**Apakah Asisten AI wajib?**
Tidak. Semua fitur lain berjalan tanpa AI. Asisten AI aktif bila Anda menghubungkan Claude Code, Codex, atau API yang kompatibel OpenAI di Settings.

**Bahasa apa yang dipakai?**
Bawaannya bahasa Indonesia. Pilihan bahasa Inggris tersedia lewat tombol **ID/EN** di bilah judul (atau Settings › Umum); menu, halaman, dialog, dan pesan aplikasi sudah diterjemahkan. Judul langkah di persetujuan dan riwayat asisten AI sebagian masih berbahasa Indonesia. Asisten AI menjawab dalam bahasa yang Anda pakai.

**Bagaimana cara update?**
Seasible mengecek versi baru saat dibuka dan setiap 6 jam, memberi tahu lewat notifikasi, lalu memasangnya setelah Anda setuju. Data dicadangkan otomatis sebelum update.

## Untuk pengembang

Bagian di bawah ini menjelaskan cara kerja dan struktur kode Seasible.

### Menerbitkan versi baru

1. Naikkan `version` di `package.json`, misalnya `0.3.0`.
2. Commit, lalu buat dan push tag yang sama: `git tag v0.3.0 && git push origin main --tags`.
3. GitHub Actions (`.github/workflows/release.yml`) membangun installer dan menerbitkannya di Releases, lengkap dengan `setup.exe` dan `portable.exe`. Aplikasi yang sudah terpasang membaca update otomatis dari Releases repo ini.

## Cara kerja eksekusi

Ansible tidak bisa berjalan langsung di Windows. Seasible menjalankannya lewat salah satu executor berikut:

| Mode          | Cara kerja                                                                                                                                                 | Syarat                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| SSH (default) | Terhubung ke satu control node Linux, mengunggah inventory dan playbook ke folder sementara, menjalankan `ansible-playbook`, lalu membersihkan folder itu. | Server Linux dengan paket `ansible` terpasang. |
| WSL           | Sama, tetapi dijalankan di distro WSL pada komputer ini.                                                                                                   | WSL dengan Ansible terpasang.                  |

### Memakai file SSH dari Windows

- **Import SSH config.** Tombol `Import SSH config` di halaman Inventory membaca `~/.ssh/config` di komputer ini. Wildcard, `!negasi`, dan `Include` didukung. File tidak pernah diubah. `ProxyJump` belum ikut diimport.
- **Private key per host.** Setiap host boleh memakai key dari folder `.ssh` Windows atau folder lain, dalam format OpenSSH, PEM, maupun PuTTY `.ppk`. Saat run, key diunggah ke `<folder-run>/keys/` di control node dengan izin 600, dirujuk lewat `ansible_ssh_private_key_file`, lalu dihapus bersama folder run. Baris CRLF otomatis diubah ke LF.
- **Password sudo per host.** Untuk user non-root yang sudo-nya meminta password. Disimpan terenkripsi seperti passphrase dan tidak bisa ditampilkan lagi. Saat run, password ditulis ke `<folder-run>/host_vars/<host>.yml` (izin 600, dihapus bersama folder run) sebagai `ansible_become_password` dengan tag `!unsafe`, jadi tidak pernah masuk inventory, command line, atau log.
- **Key ber-passphrase.** Isi kolom _Passphrase key_ di form host. Passphrase dicek saat disimpan, lalu disimpan terenkripsi di `data/secrets.json` dan tidak bisa ditampilkan atau disalin lagi, hanya diganti atau dihapus. Saat run, key dibuka di komputer ini dan salinan tanpa passphrase diunggah seperti key biasa, jadi passphrase tidak pernah dikirim ke control node. Format OpenSSH (cipher AES), PEM lama, dan PuTTY `.ppk` v2/v3 didukung. Passphrase ikut terhapus bila key host diganti. Saat import SSH config, key ber-passphrase ditandai ikon gembok dan passphrase-nya cukup diisi sekali per key untuk semua host yang memakainya.
- **Test koneksi.** Form host bisa mencoba login SSH dengan isian yang belum disimpan, lalu menampilkan nama server, OS, waktu respons, dan apakah akses root lewat sudo sudah siap.

### Langkah awal

Dashboard menampilkan panduan **Mulai pakai Seasible** sampai semua langkah selesai. Setiap langkah punya tombol yang langsung mengerjakannya:

1. **Tambahkan server**: import `~/.ssh/config` Windows atau tambah manual.
2. **Buka private key**: key ber-passphrase yang passphrase-nya belum disimpan ditandai _Isi passphrase_. Tombolnya membuka form host tepat di kolom passphrase. Passphrase yang diisi untuk satu host otomatis dipakai host lain dengan file key yang sama.
3. **Hubungi server**: Seasible mencoba SSH ke setiap host. Bila gagal, ada tombol perbaikan sesuai penyebabnya (isi passphrase, periksa user dan key, lupakan fingerprint lama, atau coba lagi).
4. **Siapkan akses root**: Monitoring mengecek sekali per koneksi apakah user bisa menjadi root (`sudo -n true`, tidak pernah meminta password). Bila sudo meminta password, tombol _Isi password sudo_ membuka form host di kolom itu.
5. **Pilih control node**: pilih salah satu server lalu klik **Jadikan control node**. Alamat, user, key, dan passphrase-nya disalin, lalu koneksi langsung dites.
6. **Pastikan Ansible terpasang**: bila belum ada, klik **Pasang Ansible** (apt, dnf, yum, apk, pacman, atau zypper). Memakai root, sudo tanpa password, atau password sudo host inventory yang dipakai sebagai control node.
7. **Jalankan playbook pertama**: ping semua host.

Setiap run yang selesai menampilkan hasil per host dari PLAY RECAP. Host yang gagal diberi penyebab dan petunjuknya: tidak terjangkau dari control node, login ditolak, sudo butuh password, atau Python tidak ada, lengkap dengan tombol perbaikan bila ada.

Selama control node belum siap, run ditolak dengan pesan yang jelas dan tidak masuk riwayat. Run yang gagal karena pengaturan menampilkan tombol menuju tempat memperbaikinya. Pengaturan manual tetap tersedia di Settings (_Pakai host dari inventory_).

Host key server dicek setiap koneksi SSH, baik ke control node maupun saat monitoring: dicocokkan dengan `~/.ssh/known_hosts` Windows (termasuk nama yang di-hash), lalu diingat di `data/known-hosts.json` pada koneksi pertama. Bila host key berubah, koneksi ditolak. Matikan _Host key checking_ di Settings hanya untuk lab.

Resep di menu Paket & Firewall memakai koleksi `community.general` dan `community.postgresql`. Pasang paket `ansible` lengkap di control node, bukan hanya `ansible-core`.

```bash
# Ubuntu/Debian di control node
sudo apt update && sudo apt install -y ansible
```

## Workflow

Workflow adalah beberapa langkah yang dijalankan berurutan di server. Disusun sekali, bisa dipakai berulang kali.

1. **Pilih langkahnya.** Buka workflow tersimpan, ambil contoh siap pakai, susun sendiri, atau minta AI. Langkahnya berasal dari semua resep Paket & Firewall ditambah _Aksi_ (Command, Tulis file, Git clone/pull, Service, Paket apt, Reboot).
2. **Isi yang ditandai kuning**, misalnya nama domain. Sisanya sudah terisi.
3. **Klik _Jalankan_, lalu centang servernya**: satu, beberapa, per group, atau semua. Nyalakan _Simulasi dulu_ untuk melihat perubahannya tanpa mengubah server.

Server di kolom _Server tujuan_ boleh dikosongkan; Seasible akan bertanya setiap kali dijalankan. Hanya server yang dicentang yang dihubungi.

Ada dua tampilan untuk workflow yang sama:

- **Langkah** (bawaan): daftar dari atas ke bawah. Klik langkah untuk mengubah isinya, pakai panah untuk memindahkan, dan menu `…` untuk menyisipkan, menggandakan, atau menghapus.
- **Canvas**: editor node bergaya n8n untuk alur bercabang. Klik atau seret langkah dari panel kiri. Langkah baru otomatis tersambung dari yang sedang dipilih. `Delete` menghapus node atau sambungan, dan langkah sebelum dan sesudahnya disambung kembali.

Selama berjalan, setiap langkah menampilkan status: berjalan, sukses, gagal, atau dilewati. Menu `…` di kanan atas berisi panduan, playbook hasil kompilasi (YAML), dan hapus workflow.

**Aturan kompilasi** (`src/main/workflow/compiler.ts`):

1. Setiap node Server menjadi satu play dengan `hosts` sesuai server yang dipilih, dan `--limit` berisi gabungan semua server itu.
2. Node yang terjangkau dari Server tersebut menjadi task, diurutkan secara topologis. Cabang yang sejajar diurutkan dari posisinya di canvas.
3. Sambungan melingkar dan sambungan yang masuk ke node Server ditolak dengan pesan yang jelas. Langkah yang belum tersambung tidak dijalankan dan disebutkan di dialog Jalankan; pratinjau YAML menolaknya. Workflow tidak bisa dijalankan selama servernya belum dipilih, dan pratinjau YAML menulis `pilih-server` di tempatnya.
4. Nama play dan task diberi awalan `[id-node]`. Renderer membaca awalan itu dari output Ansible untuk menentukan status tiap node.

## Monitoring

Halaman Monitoring terhubung langsung dari komputer ini ke setiap host lewat SSH, memakai user dan private key host (atau ssh-agent Windows dan key default `id_ed25519`/`id_rsa` bila host tidak memakai key). Seasible menjalankan skrip `sh` yang hanya membaca `/proc`, `df`, `ps`, dan `systemctl --failed`, tanpa mengubah apa pun.

- Setiap host diperbarui sendiri (default tiap 5 detik, bisa diubah atau dijeda), jadi host yang mati tidak menahan yang lain. Host offline dicoba ulang tiap 30 detik.
- Koneksi dibiarkan terbuka di antara pembaruan dan ditutup otomatis satu menit setelah halaman ditinggalkan.
- Persen CPU dihitung dari selisih `/proc/stat`; laju jaringan dari `/proc/net/dev` tanpa interface virtual (docker, veth, bridge).
- Ambang warna: kuning mulai 75%, merah mulai 90%. Host dengan disk atau RAM di atas 90% atau service gagal ditandai _Perlu perhatian_.
- Dashboard menampilkan ringkasan status semua host.

## Database

Halaman Database mengelola user dan database **PostgreSQL** serta **MySQL/MariaDB** yang sudah terpasang di server.

1. Pilih target (host, group, atau semua host), lalu klik _Muat dari server_. Seasible menjalankan playbook baca saja yang mengambil daftar user dan database dari setiap host. Tidak ada yang diubah.
2. Dari tabel, Anda bisa membuat user (sekaligus database miliknya), membuat database, memberi akses penuh atau hanya baca, mengganti password, dan menghapus user atau database.
3. Setiap operasi dijalankan sebagai run Ansible. Progres dan log tampil di panel samping, dan data dimuat ulang otomatis bila sukses.

Catatan keamanan:

- Password tidak disimpan di Seasible. Password hanya ditulis ke `vars/database.yml` di folder run sementara (izin 600, ditandai `!unsafe`), dipakai dengan `no_log: true`, lalu dihapus bersama folder run.
- User dan database bawaan sistem (`postgres`, `root`, `mysql`, `template0`, dan lain-lain) ditandai _sistem_ dan tidak bisa diubah atau dihapus dari aplikasi.
- PostgreSQL diakses sebagai user `postgres` lewat `become`. MySQL/MariaDB diakses sebagai root lewat unix socket (`/run/mysqld/mysqld.sock`), sesuai bawaan Ubuntu/Debian.
- Bila target berisi lebih dari satu host, operasi dijalankan ke **semua** host di target.

## Tampilan

- Gaya mengikuti shadcn/ui: palet netral zinc dengan primitif aksesibel dari [bits-ui](https://bits-ui.com) (dialog, select, dropdown, tooltip, command).
- Animasi buka-tutup memakai `tw-animate-css`, dan notifikasi memakai `svelte-sonner`. Animasi dimatikan bila Windows diatur untuk mengurangi gerakan.
- Sidebar otomatis menciut menjadi ikon bila jendela lebih sempit dari 1180 px. `Ctrl+B` menciutkan atau melebarkannya, dan `Ctrl+K` membuka pencarian perintah.
- Di Workflow tampilan Canvas, panel langkah dan panel pengaturan melayang di atas canvas. Di layar sempit hanya satu panel yang tampil.

## Menjalankan

```bash
npm install
npm run dev          # mode pengembangan dengan hot reload
npm run typecheck    # cek tipe main dan renderer
npm run lint
npm test             # unit test (Vitest)
npm run build:win    # buat installer Windows
```

## Struktur folder

```
src/
├── shared/                  # Dipakai main, preload, dan renderer. Tanpa Electron/Node.
│   ├── types.ts             # Model domain
│   ├── ipc.ts               # Nama channel + kontrak SeasibleApi
│   ├── validation.ts        # Aturan penamaan bersama
│   └── errors.ts
├── main/                    # Proses utama Electron (Node.js)
│   ├── index.ts             # Entry point
│   ├── app/                 # Rakitan dependency, window, path, event bus
│   ├── ipc/                 # Handler IPC per domain. Tipis, hanya meneruskan ke service
│   ├── services/            # Logika bisnis: inventory, playbook, run, settings, provisioning
│   ├── ansible/             # Executor (SSH, WSL), penyusun perintah, render inventory
│   ├── provisioning/        # Katalog resep dan composer playbook
│   │   └── recipes/         # Satu file per kategori resep
│   ├── workflow/            # Compiler graph canvas menjadi playbook
│   ├── database/            # Validasi, playbook, dan parser hasil baca user/database
│   ├── monitoring/          # Skrip pengumpul metrik dan parser-nya
│   ├── ai/                  # Asisten AI: prompt, tools (server, SQL, unggah, Cloudflare)
│   ├── files/               # Operasi file server, mesin unggah/unduh bertahap, arsip folder
│   ├── ssh/                 # ~/.ssh/config, private key (termasuk PuTTY .ppk), koneksi SSH, host key
│   ├── storage/             # JsonStore: file JSON dengan tulis atomik
│   └── security/            # Penyimpanan rahasia terenkripsi (safeStorage)
├── preload/                 # Mengekspos window.api sesuai kontrak SeasibleApi
└── renderer/src/            # Tampilan Svelte
    ├── App.svelte
    ├── pages/               # Satu file per halaman. Hanya menyusun komponen
    └── lib/
        ├── api/             # Akses tunggal ke window.api
        ├── stores/          # State global (runes Svelte 5)
        ├── utils/           # Format, parser ANSI, tracker status workflow, visual resep
        └── components/
            ├── ui/          # Komponen generik ala shadcn/ui (bits-ui), reusable
            ├── layout/      # Shell aplikasi, sidebar, command palette, kerangka halaman
            └── features/    # Komponen per domain
```

## Aturan arsitektur

1. **Komponen `ui/` itu generik.** Isinya hanya props, event, dan snippet. Tidak boleh mengimpor store domain atau `api`.
2. **Komponen `features/` menghubungkan UI dengan data.** Boleh memakai store dan komponen `ui/`.
3. **Halaman hanya menyusun.** Logika berat ditempatkan di store atau komponen feature.
4. **Renderer tidak memanggil `window.api` langsung.** Selalu lewat store, yang memakai `lib/api/client.ts`.
5. **Kirim state ke IPC dengan `$state.snapshot`.** Proxy Svelte tidak bisa dikirim lewat IPC.
6. **Nama channel IPC hanya ditulis di `shared/ipc.ts`.**
7. **Handler IPC tipis.** Validasi dan logika ada di service.
8. **Service bergantung pada interface.** Contohnya `Executor`, `SecretStore`, dan `EventBus`. Semua dirakit di `main/app/container.ts`.
9. **Validasi dilakukan di main process.** Validasi di form hanya untuk kenyamanan pengguna.

## Cara menambah

**Paket baru di katalog.** Buat objek `Recipe` di file kategori yang sesuai di `src/main/provisioning/recipes/`, lalu daftarkan di `recipes/index.ts`. Tampilan form-nya dibuat otomatis dari `meta.options`.

**Node workflow baru.** Setiap resep otomatis muncul di panel Workflow. Untuk aksi umum, tambahkan resep berkategori `actions` di `recipes/actions.ts`. Ikon dan warnanya diatur di `renderer/src/lib/utils/recipe-visuals.ts`.

**Executor baru,** misalnya Docker. Buat class turunan `ShellExecutor` di `src/main/ansible/`, lalu tambahkan cabangnya di `executor-factory.ts` dan tipe `ExecutorKind`.

**Endpoint IPC baru.**

1. Tambah nama channel dan method di `shared/ipc.ts`.
2. Tambah handler di `main/ipc/`.
3. Tambah pemanggilnya di `preload/index.ts`.
4. Pakai dari store di renderer.

## Lokasi data

Semua data disimpan di folder data aplikasi. Di Windows lokasinya `%APPDATA%\Seasible`, di macOS `~/Library/Application Support/Seasible`. Saat pertama dibuka, data dari nama lama (`%APPDATA%\gosible`) disalin otomatis ke sini. Folder lama tidak dihapus.

| Path                    | Isi                                           |
| ----------------------- | --------------------------------------------- |
| `data/inventory.json`   | Host dan group                                |
| `data/settings.json`    | Pengaturan executor dan aplikasi              |
| `data/secrets.json`     | Password atau passphrase SSH, terenkripsi     |
| `data/known-hosts.json` | Fingerprint host SSH yang sudah dikenal       |
| `data/workflows.json`   | Workflow canvas: node, sambungan, dan opsinya |
| `data/runs.json`        | Riwayat run, maksimal 200                     |
| `logs/runs/*.log`       | Output setiap run                             |
| `workspace/playbooks/`  | File playbook                                 |

## Rencana berikutnya

- Ansible Vault untuk password di resep database.
- Penjadwalan run.
