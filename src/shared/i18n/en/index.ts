import { AI } from './ai'
import { AUTOMATION } from './automation'
import { CLOUDFLARE } from './cloudflare'
import { CORE } from './core'
import { EDITOR } from './editor'
import { FILES } from './files'
import { HOSTS } from './hosts'
import { MAIN_SERVICES } from './main-services'
import { MAIN_SYSTEM } from './main-system'
import { MONITORING } from './monitoring'
import { PROVISIONING } from './provisioning'
import { SETTINGS } from './settings'

/**
 * Kamus bahasa Inggris per area. Kunci yang sama boleh muncul di lebih dari satu modul asalkan
 * terjemahannya sama; test `i18n.test.ts` memeriksa hal itu.
 */
export const EN_MODULES: Record<string, Record<string, string>> = {
  core: CORE,
  hosts: HOSTS,
  ai: AI,
  monitoring: MONITORING,
  cloudflare: CLOUDFLARE,
  automation: AUTOMATION,
  provisioning: PROVISIONING,
  settings: SETTINGS,
  files: FILES,
  editor: EDITOR,
  mainServices: MAIN_SERVICES,
  mainSystem: MAIN_SYSTEM
}

export const EN: Record<string, string> = Object.assign({}, ...Object.values(EN_MODULES))
