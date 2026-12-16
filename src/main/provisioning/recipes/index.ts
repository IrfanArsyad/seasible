import type { Recipe } from '../recipe'
import {
  commandRecipe,
  fileRecipe,
  gitRecipe,
  packagesRecipe,
  rebootRecipe,
  serviceRecipe
} from './actions'
import {
  autoUpdatesRecipe,
  caddyRecipe,
  cleanupRecipe,
  cloudflaredRecipe,
  goRecipe,
  javaRecipe,
  netdataRecipe,
  nginxSiteRecipe,
  pm2Recipe,
  portainerRecipe,
  sshHardeningRecipe,
  sudoUserRecipe,
  tailscaleRecipe,
  uptimeKumaRecipe
} from './apps'
import { mariadbRecipe, postgresqlRecipe, redisRecipe } from './database'
import { stalwartRecipe } from './mail'
import { nodejsRecipe, nvmRecipe, phpRecipe, pythonRecipe } from './runtime'
import { fail2banRecipe, firewallRecipe } from './security'
import { baseRecipe, swapRecipe } from './system'
import { dockerRecipe } from './tools'
import { wgEasyRecipe, wireguardRecipe } from './vpn'
import { certbotRecipe, nginxRecipe } from './webserver'

/**
 * Katalog resep. Urutan di sini adalah urutan task di playbook yang dihasilkan.
 * Untuk menambah paket baru: buat satu objek `Recipe`, lalu daftarkan di sini.
 */
export const recipes: Recipe[] = [
  baseRecipe,
  swapRecipe,
  autoUpdatesRecipe,
  // User admin dibuat sebelum SSH diamankan, supaya key-nya sudah ada.
  sudoUserRecipe,
  sshHardeningRecipe,
  firewallRecipe,
  fail2banRecipe,
  nginxRecipe,
  nginxSiteRecipe,
  caddyRecipe,
  nodejsRecipe,
  nvmRecipe,
  pm2Recipe,
  phpRecipe,
  pythonRecipe,
  goRecipe,
  javaRecipe,
  postgresqlRecipe,
  mariadbRecipe,
  redisRecipe,
  dockerRecipe,
  portainerRecipe,
  uptimeKumaRecipe,
  netdataRecipe,
  wireguardRecipe,
  // wg-easy memakai Docker, jadi setelah resep Docker.
  wgEasyRecipe,
  tailscaleRecipe,
  cloudflaredRecipe,
  // Mail server memakai Docker.
  stalwartRecipe,
  // Certbot butuh Nginx yang sudah berjalan, jadi diletakkan di akhir.
  certbotRecipe,
  cleanupRecipe,
  // Aksi umum, dipakai terutama di canvas Workflow.
  packagesRecipe,
  commandRecipe,
  fileRecipe,
  gitRecipe,
  serviceRecipe,
  rebootRecipe
]
