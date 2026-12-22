import type {
  Group,
  GroupInput,
  Host,
  HostImportResult,
  HostInput,
  HostTestResult
} from '@shared/types'
import { api } from '../api/client'

class InventoryStore {
  hosts = $state<Host[]>([])
  groups = $state<Group[]>([])
  loading = $state(false)
  /** Host yang boleh dihubungi. Host nonaktif tetap tampil di Inventory saja. */
  activeHosts = $derived(this.hosts.filter((h) => !h.disabled))

  groupName(id: string): string | undefined {
    return this.groups.find((g) => g.id === id)?.name
  }

  async load(): Promise<void> {
    this.loading = true
    try {
      const [hosts, groups] = await Promise.all([
        api.inventory.listHosts(),
        api.inventory.listGroups()
      ])
      this.hosts = hosts
      this.groups = groups
    } finally {
      this.loading = false
    }
  }

  async saveHost(input: HostInput): Promise<Host> {
    const host = await api.inventory.saveHost($state.snapshot(input) as HostInput)
    await this.load()
    return host
  }

  testHost(input: HostInput): Promise<HostTestResult> {
    return api.inventory.testHost($state.snapshot(input) as HostInput)
  }

  async importHosts(inputs: HostInput[]): Promise<HostImportResult> {
    const result = await api.inventory.importHosts($state.snapshot(inputs) as HostInput[])
    await this.load()
    return result
  }

  async setHostDisabled(id: string, disabled: boolean): Promise<void> {
    // Optimis supaya switch langsung berpindah; dimuat ulang dari disk sesudahnya.
    this.hosts = this.hosts.map((h) => (h.id === id ? { ...h, disabled } : h))
    try {
      await api.inventory.setHostDisabled(id, disabled)
    } finally {
      await this.load()
    }
  }

  async deleteHost(id: string): Promise<void> {
    await api.inventory.deleteHost(id)
    await this.load()
  }

  async saveGroup(input: GroupInput): Promise<Group> {
    const group = await api.inventory.saveGroup($state.snapshot(input) as GroupInput)
    await this.load()
    return group
  }

  async deleteGroup(id: string): Promise<void> {
    await api.inventory.deleteGroup(id)
    await this.load()
  }

  exportIni(): Promise<string> {
    return api.inventory.exportIni()
  }
}

export const inventory = new InventoryStore()
