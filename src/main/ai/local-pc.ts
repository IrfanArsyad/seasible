interface LocalPc {
  os: string
  /** Tempat yang biasa disebut pengguna. */
  places: string
  root: string
  roots: string
  homes: string
  folder: string
  file: string
  dump: string
}

/**
 * Sebutan dan contoh path komputer pengguna untuk deskripsi tool, prompt, dan pesan kesalahan.
 * Harus sesuai sistemnya, karena asisten meniru contoh path ini saat memanggil tool.
 */
export function localPc(platform: NodeJS.Platform = process.platform): LocalPc {
  if (platform === 'win32') {
    return {
      os: 'Windows',
      places: '"file di disk D", Downloads, Desktop',
      root: 'drive',
      roots: 'drive (C:\\, D:\\, ...)',
      homes: '"~", "~\\Downloads", "~\\Desktop"',
      folder: 'D:\\lokasi-backup',
      file: 'D:\\backup\\db.sql.gz',
      dump: 'D:\\lokasi-backup\\db_new.sql.gz'
    }
  }
  const mac = platform === 'darwin'
  const downloads = mac ? '/Users/nama/Downloads' : '/home/nama/Downloads'
  return {
    os: mac ? 'macOS' : 'Linux',
    places: mac ? 'Downloads, Desktop, flash disk di /Volumes' : 'Downloads, Desktop',
    root: 'disk',
    roots: mac ? 'disk (/ dan /Volumes/...)' : 'disk (/)',
    homes: '"~", "~/Downloads", "~/Desktop"',
    folder: downloads,
    file: `${downloads}/db.sql.gz`,
    dump: `${downloads}/db_new.sql.gz`
  }
}

export const LOCAL_PC = localPc()
