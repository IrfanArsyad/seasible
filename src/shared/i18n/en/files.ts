/** Terjemahan bahasa Inggris: File Manager (halaman File dan mesin transfer). Lihat `core.ts` untuk aturan kunci. */
export const FILES: Record<string, string> = {
  /* ---------- Menu dan halaman ---------- */
  File: 'Files',
  'Unggah dan unduh file server': 'Upload and download server files',
  'Jelajahi file server, unggah dari komputer ini, dan unduh ke komputer ini.':
    'Browse server files, upload from this computer, and download to it.',
  'Tambahkan server di Inventory dulu, lalu kelola filenya di sini.':
    'Add a server in Inventory first, then manage its files here.',
  'Folder induk (Backspace)': 'Parent folder (Backspace)',
  'Saring folder ini': 'Filter this folder',
  'Folder baru': 'New folder',
  Unggah: 'Upload',
  'Unggah file…': 'Upload files…',
  'Unggah folder…': 'Upload folder…',
  Unduh: 'Download',
  'Unduh folder': 'Download folder',
  Sunting: 'Edit',
  'Ganti nama': 'Rename',
  'Salin path': 'Copy path',
  'Path disalin': 'Path copied',
  'Batal pilih': 'Clear selection',
  'Sembunyikan file tersembunyi': 'Hide hidden files',
  'Tampilkan file tersembunyi': 'Show hidden files',
  'Ke folder home': 'Go to home folder',
  'Salin path folder ini': "Copy this folder's path",
  'Menjelajah sebagai {user} tanpa akses root: file milik user lain tidak bisa dibuka atau diubah.':
    "Browsing as {user} without root access: other users' files cannot be opened or changed.",
  'Simpan password sudo': 'Save sudo password',
  'Folder ini berisi sangat banyak item; hanya 5000 pertama yang ditampilkan.':
    'This folder has a lot of items; only the first 5000 are shown.',
  'Menghubungkan ke {host}…': 'Connecting to {host}…',
  'Belum terhubung ke {host}': 'Not connected to {host}',
  'Tekan Hubungkan untuk membuka file di server ini.':
    'Press Connect to open the files on this server.',
  'Pilih server di kanan atas, lalu tekan Hubungkan untuk membuka filenya.':
    'Choose a server at the top right, then press Connect to open its files.',
  'Folder kosong': 'Empty folder',
  'Tidak ada item yang namanya mengandung “{query}”.': 'No items with “{query}” in their name.',
  'Seret file atau folder dari Explorer ke sini untuk mengunggah.':
    'Drag files or folders here from Explorer to upload them.',
  '{n} item': 'Items: {n}',
  'Sebagai {user}': 'As {user}',
  'Lepas untuk mengunggah ke {path}': 'Drop to upload to {path}',
  'Dikirim per potongan 8 MB dengan cek SHA-256; lanjut sendiri bila koneksi putus.':
    'Sent in 8 MB chunks with SHA-256 checks; resumes on its own if the connection drops.',
  'Dibuat di {path}': 'Created in {path}',
  'Nama folder': 'Folder name',
  'Buat folder': 'Create folder',
  'Nama baru': 'New name',
  'Timpa {n} item yang sudah ada?': 'Replace {n} existing item(s)?',
  '{names} sudah ada di {path}. File lama diganti dengan yang baru; isi folder digabung.':
    '{names} already exist in {path}. Old files are replaced with the new ones; folder contents are merged.',
  Timpa: 'Replace',
  'Hapus {name}?': 'Delete {name}?',
  'Hapus {n} item?': 'Delete {n} item(s)?',
  'Folder {path} beserta seluruh isinya dihapus permanen dari server.':
    'Folder {path} and everything in it is permanently deleted from the server.',
  '{path} dihapus permanen dari server. Tidak ada tempat sampah.':
    '{path} is permanently deleted from the server. There is no recycle bin.',
  '{names} dihapus permanen dari server, termasuk seluruh isi folder.':
    '{names} will be permanently deleted from the server, including everything inside folders.',
  '{name} dihapus': '{name} deleted',
  '{n} item dihapus': 'Items deleted: {n}',

  /* ---------- Tabel, path, nama ---------- */
  Diubah: 'Modified',
  'Izin & pemilik': 'Permissions & owner',
  'Path folder': 'Folder path',
  'Nama bukan UTF-8, kelola lewat Terminal': 'Name is not UTF-8, manage it from the Terminal',
  'Ketik path': 'Type a path',
  'Nama wajib diisi.': 'Name is required.',
  'Nama tidak boleh berisi /.': 'Name cannot contain /.',
  'Nama tidak valid.': 'Invalid name.',

  /* ---------- Editor teks ---------- */
  'Tersimpan di server': 'Saved on the server',
  'Gagal menyimpan': 'Failed to save',
  'Perubahan di file ini belum disimpan ke server.':
    'Changes to this file have not been saved to the server.',
  'File ini sudah diubah di server sejak dibuka. Perubahanmu belum disimpan.':
    'This file has changed on the server since you opened it. Your changes are not saved yet.',
  'Muat versi server': 'Load server version',
  'Timpa dengan versiku': 'Overwrite with mine',
  'Simpan ke server': 'Save to server',

  /* ---------- Panel transfer ---------- */
  Transfer: 'Transfers',
  '{n} berjalan': '{n} active',
  'Unduhan disimpan ke {folder}': 'Downloads are saved to {folder}',
  'Belum ada transfer': 'No transfers yet',
  'Seret file ke daftar untuk mengunggah. Transfer dipotong per 8 MB dan dicek SHA-256, jadi tetap utuh walau koneksi putus.':
    'Drag files onto the list to upload. Transfers are split into 8 MB chunks and checked with SHA-256, so they stay intact even if the connection drops.',
  'ke {host}:{path}': 'to {host}:{path}',
  'dari {host}': 'from {host}',
  Gabungkan: 'Merge',
  'Hapus dari daftar, termasuk sisa transfer yang belum tuntas':
    'Remove from the list, including leftovers of unfinished transfers',
  'Batalkan transfer': 'Cancel transfer',
  'Lanjutkan dari potongan terakhir': 'Resume from the last chunk',
  'Tampilkan di folder': 'Show in folder',
  'Buka file': 'Open file',
  'Potongan yang sudah ada dari transfer sebelumnya dipakai lagi.':
    'Chunks already transferred earlier are reused.',
  dilanjutkan: 'resumed',
  'sisa {s} dtk': '{s}s left',
  'sisa {m} mnt': '{m} min left',
  'sisa {h} jam {m} mnt': '{h} h {m} min left',
  'Menunggu giliran': 'Queued',
  Menyiapkan: 'Preparing',
  Mengunggah: 'Uploading',
  Mengunduh: 'Downloading',

  /* ---------- Pesan main process ---------- */
  'Koneksi ke {host} terus putus ({max} kali percobaan).':
    'The connection to {host} keeps dropping ({max} attempts).',
  'koneksi putus, menyambung ulang {n}/{max} dalam {s} detik':
    'connection lost, reconnecting {n}/{max} in {s} seconds',
  'Potongan {n} terus rusak setelah {max} kali dikirim ulang.':
    'Chunk {n} is still corrupted after being resent {max} times.',
  '{path} tidak ada lagi atau tidak bisa dibaca di server.':
    '{path} no longer exists or cannot be read on the server.',
  'Server menolak: {error}': 'The server refused: {error}',
  'Potongan {n} gagal (kode {code}).': 'Chunk {n} failed (code {code}).',
  '{path} berubah di server selama diunduh. Unduh ulang.':
    '{path} changed on the server during the download. Download it again.',
  'Hasil unduhan tidak cocok dengan file di server, jadi dibuang. Unduh ulang.':
    'The downloaded file does not match the file on the server, so it was discarded. Download it again.',
  'Pilih sebuah folder, bukan seluruh drive.': 'Choose a folder, not a whole drive.',
  'Gagal mengemas folder: {error}': 'Failed to pack the folder: {error}',
  'Path harus absolut, misalnya /home/app.': 'The path must be absolute, for example /home/app.',
  'Nama tidak valid. Jangan pakai / atau baris baru.': 'Invalid name. Do not use / or line breaks.',
  'Nama terlalu panjang (maksimal 255 karakter).': 'Name is too long (255 characters max).',
  '{name} sudah ada.': '{name} already exists.',
  'Folder tidak bisa dibuat.': 'The folder could not be created.',
  '{path} adalah folder sistem dan tidak boleh diganti nama.':
    '{path} is a system folder and cannot be renamed.',
  'Gagal mengganti nama.': 'Rename failed.',
  '{path} adalah folder sistem dan tidak boleh dihapus.':
    '{path} is a system folder and cannot be deleted.',
  'Gagal menghapus.': 'Delete failed.',
  'koneksi terputus': 'connection lost',
  'Ruang kosong di /tmp server tidak cukup untuk mengemas folder ini. Unduh per bagian.':
    'Not enough free space in /tmp on the server to pack this folder. Download it in parts.',
  'Disk komputer ini penuh saat membuka folder. Kosongkan lalu lanjutkan.':
    'The disk on this computer filled up while unpacking the folder. Free up space, then resume.',
  'Nama ini tidak memakai UTF-8, jadi belum bisa diolah di sini. Pakai Terminal.':
    'This name is not UTF-8, so it cannot be handled here yet. Use the Terminal.',
  '{path} tidak ditemukan di server.': '{path} was not found on the server.',
  'Koneksi terputus sebelum penghapusan dimulai. Coba lagi.':
    'The connection dropped before the deletion started. Try again.',
  'Koneksi terputus saat menghapus. Penghapusan mungkin masih berjalan di server; muat ulang folder ini sebentar lagi.':
    'The connection dropped while deleting. The deletion may still be running on the server; reload this folder in a moment.',
  'Nama berisi baris baru; ganti namanya dulu sebelum menyunting.':
    'The name contains a line break; rename it before editing.',
  '{path} bukan file biasa.': '{path} is not a regular file.',
  'Tidak punya izin membaca {path}.': 'No permission to read {path}.',
  'Koneksi terputus saat membaca folder. Coba lagi.':
    'The connection dropped while reading the folder. Try again.',
  'Server ini tidak punya GNU find, jadi isinya tidak bisa ditampilkan. Pasang findutils.':
    'This server does not have GNU find, so the contents cannot be shown. Install findutils.',
  'File ini tidak memakai UTF-8, jadi menyuntingnya di sini bisa merusaknya. Unduh saja.':
    'This file is not UTF-8, so editing it here could corrupt it. Download it instead.',
  'Gagal membaca file.': 'Failed to read the file.',
  'File terlalu besar untuk disunting di sini (maksimal 1 MB). Unduh untuk membukanya.':
    'The file is too large to edit here (1 MB max). Download it to open it.',
  'Ini file biner, bukan teks. Unduh untuk membukanya.':
    'This is a binary file, not text. Download it to open it.',
  'File ini sudah diubah di server sejak dibuka. Muat ulang dulu supaya perubahan itu tidak tertimpa.':
    'This file has changed on the server since you opened it. Reload it first so those changes are not overwritten.',
  'Gagal menyimpan file.': 'Failed to save the file.',
  'Gagal membaca tujuan di server.': 'Failed to read the destination on the server.',
  'Server menolak menulis: {error}': 'The server refused to write: {error}',
  '{name} berubah di komputer ini selama diunggah. Unggah ulang.':
    '{name} changed on this computer during the upload. Upload it again.',
  'Hasil gabungan di server tidak cocok dengan file asli, jadi dibuang. Unggah ulang (akan mulai dari awal).':
    'The assembled file on the server does not match the original, so it was discarded. Upload again (it will start over).',
  'Gagal menyelesaikan unggahan: {error}': 'Failed to finish the upload: {error}',
  '{path} tidak ada di komputer ini.': '{path} does not exist on this computer.',
  'Pilih folder untuk diunggah': 'Choose folders to upload',
  'Pilih file untuk diunggah': 'Choose files to upload',
  'Pilih folder untuk menyimpan unduhan': 'Choose a folder to save downloads',
  'Folder {path} tidak ada di {host}.': 'Folder {path} does not exist on {host}.',
  '{path} bukan folder.': '{path} is not a folder.',
  'Folder {path} tidak bisa dibuka.': 'Folder {path} cannot be opened.',
  'Tidak punya izin membuka {path} sebagai {user}. Simpan password sudo di Edit host supaya bisa menjelajah sebagai root.':
    'No permission to open {path} as {user}. Save the sudo password in Edit host to browse as root.',
  'Folder {path} tidak ada di komputer ini.': 'Folder {path} does not exist on this computer.',
  'memeriksa SHA-256 seluruh file': 'checking the SHA-256 of the whole file',
  'mengemas folder': 'packing folder',
  'memeriksa tujuan': 'checking destination',
  'Di {dir} sudah ada file bernama {name}.': 'There is already a file named {name} in {dir}.',
  'Folder {name} sudah ada di {dir}. Pilih Gabungkan untuk menggabungkan isinya.':
    'Folder {name} already exists in {dir}. Choose Merge to combine its contents.',
  'Di {dir} sudah ada folder bernama {name}.': 'There is already a folder named {name} in {dir}.',
  '{name} sudah ada di {dir}. Pilih Timpa untuk menggantinya.':
    '{name} already exists in {dir}. Choose Replace to overwrite it.',
  'Disk {host} tidak cukup: perlu {need} MB lagi, tersedia {free} MB.':
    'Not enough disk space on {host}: {need} MB more needed, {free} MB available.',
  'membuka folder di server': 'unpacking folder on the server',
  'Folder terkirim, tetapi gagal dibuka di server: {error}':
    'The folder was sent but could not be unpacked on the server: {error}',
  'memeriksa file di server': 'checking file on the server',
  '{path} tidak ada di {host}.': '{path} does not exist on {host}.',
  '{path} bukan file biasa atau folder.': '{path} is not a regular file or folder.',
  'mengemas folder di server': 'packing folder on the server',
  'Gagal mengemas folder di server: {error}': 'Failed to pack the folder on the server: {error}',
  'Disk komputer ini tidak cukup: perlu {need} MB lagi, tersedia {free} MB.':
    'Not enough disk space on this computer: {need} MB more needed, {free} MB available.',
  'Arsip folder kosong.': 'The folder archive is empty.',
  'Sebagian isi dilewati: {error}': 'Some items were skipped: {error}',
  'membuka folder': 'unpacking folder',
  'Sebagian isi tidak bisa dibuat di Windows: {error}':
    'Some items could not be created on Windows: {error}'
}
