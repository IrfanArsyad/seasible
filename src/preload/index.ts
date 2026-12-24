import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IpcChannels, type SeasibleApi, type IpcResult, type Unsubscribe } from '@shared/ipc'

async function invoke<T>(channel: string, ...args: unknown[]): Promise<T> {
  let result: IpcResult<T>
  try {
    result = (await ipcRenderer.invoke(channel, ...args)) as IpcResult<T>
  } catch (error) {
    // Tampilan lebih baru daripada main process (misalnya setelah update saat aplikasi terbuka).
    if (/No handler registered/i.test(String(error))) {
      throw new Error('Fitur ini butuh Seasible dimulai ulang. Tutup aplikasi lalu buka lagi.', {
        cause: error
      })
    }
    throw error
  }
  if (!result.ok) throw new Error(result.error)
  return result.data
}

function subscribe<T>(channel: string, listener: (payload: T) => void): Unsubscribe {
  const handler = (_event: IpcRendererEvent, payload: T): void => listener(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const {
  inventory,
  playbooks,
  runs,
  provisioning,
  workflows,
  database,
  ssh,
  settings,
  monitoring,
  commands,
  terminal,
  files,
  ai,
  app,
  cloudflare,
  clone,
  documents
} = IpcChannels

const api: SeasibleApi = {
  documents: {
    create: (input) => invoke(documents.create, input),
    exists: (id) => invoke(documents.exists, id),
    open: (id) => invoke(documents.open, id),
    reveal: (id) => invoke(documents.reveal, id),
    saveAs: (id) => invoke(documents.saveAs, id),
    share: (id, target) => invoke(documents.share, id, target),
    remove: (id) => invoke(documents.remove, id),
    startDrag: (id) => ipcRenderer.send(documents.startDrag, id),
    onRemoved: (listener) => subscribe(documents.removed, listener)
  },
  clone: {
    scan: (hostId) => invoke(clone.scan, hostId),
    checkTarget: (hostId) => invoke(clone.checkTarget, hostId),
    start: (request) => invoke(clone.start, request),
    cancel: () => invoke(clone.cancel),
    current: () => invoke(clone.current),
    agents: () => invoke(clone.agents),
    plan: (request) => invoke(clone.plan, request),
    cancelPlan: () => invoke(clone.cancelPlan),
    approve: (approvalId, allowed) => invoke(clone.approve, approvalId, allowed),
    retryStep: (stepId) => invoke(clone.retryStep, stepId),
    repairAccess: (sourceId, targetId) => invoke(clone.repairAccess, sourceId, targetId),
    onProgress: (listener) => subscribe(clone.progress, listener),
    onPlanText: (listener) => subscribe(clone.planText, listener)
  },
  cloudflare: {
    status: () => invoke(cloudflare.status),
    connect: (token) => invoke(cloudflare.connect, token),
    disconnect: () => invoke(cloudflare.disconnect),
    selectAccount: (id) => invoke(cloudflare.selectAccount, id),
    zones: () => invoke(cloudflare.zones),
    tunnels: () => invoke(cloudflare.tunnels),
    createTunnel: (name) => invoke(cloudflare.createTunnel, name),
    deleteTunnel: (id) => invoke(cloudflare.deleteTunnel, id),
    routes: (id) => invoke(cloudflare.routes, id),
    addRoute: (input) => invoke(cloudflare.addRoute, input),
    removeRoute: (id, hostname, path) => invoke(cloudflare.removeRoute, id, hostname, path),
    install: (request) => invoke(cloudflare.install, request),
    zone: (id) => invoke(cloudflare.zone, id),
    listDns: (id) => invoke(cloudflare.listDns, id),
    tunnelInsight: () => invoke(cloudflare.tunnelInsight),
    saveDns: (input) => invoke(cloudflare.saveDns, input),
    deleteDns: (zoneId, recordId) => invoke(cloudflare.deleteDns, zoneId, recordId),
    zoneSettings: (id) => invoke(cloudflare.zoneSettings, id),
    setZoneSetting: (id, key, value) => invoke(cloudflare.setZoneSetting, id, key, value),
    purgeCache: (id) => invoke(cloudflare.purgeCache, id)
  },
  inventory: {
    listHosts: () => invoke(inventory.listHosts),
    saveHost: (input) => invoke(inventory.saveHost, input),
    testHost: (input) => invoke(inventory.testHost, input),
    deleteHost: (id) => invoke(inventory.deleteHost, id),
    setHostDisabled: (id, disabled) => invoke(inventory.setHostDisabled, id, disabled),
    importHosts: (inputs) => invoke(inventory.importHosts, inputs),
    listGroups: () => invoke(inventory.listGroups),
    saveGroup: (input) => invoke(inventory.saveGroup, input),
    deleteGroup: (id) => invoke(inventory.deleteGroup, id),
    exportIni: () => invoke(inventory.exportIni)
  },
  playbooks: {
    list: () => invoke(playbooks.list),
    read: (name) => invoke(playbooks.read, name),
    save: (file, originalName) => invoke(playbooks.save, file, originalName),
    remove: (name) => invoke(playbooks.remove, name),
    openFolder: () => invoke(playbooks.openFolder),
    environments: () => invoke(playbooks.environments),
    saveEnvironment: (input) => invoke(playbooks.saveEnvironment, input),
    removeEnvironment: (id) => invoke(playbooks.removeEnvironment, id)
  },
  runs: {
    list: () => invoke(runs.list),
    start: (request) => invoke(runs.start, request),
    cancel: (id) => invoke(runs.cancel, id),
    rerun: (id) => invoke(runs.rerun, id),
    remove: (id) => invoke(runs.remove, id),
    clear: () => invoke(runs.clear),
    log: (id) => invoke(runs.log, id),
    onOutput: (listener) => subscribe(runs.output, listener),
    onStatus: (listener) => subscribe(runs.status, listener)
  },
  provisioning: {
    catalog: () => invoke(provisioning.catalog),
    preview: (request) => invoke(provisioning.preview, request),
    run: (request) => invoke(provisioning.run, request),
    saveAsPlaybook: (request, name) => invoke(provisioning.saveAsPlaybook, request, name)
  },
  workflows: {
    list: () => invoke(workflows.list),
    get: (id) => invoke(workflows.get, id),
    save: (input) => invoke(workflows.save, input),
    remove: (id) => invoke(workflows.remove, id),
    preview: (input) => invoke(workflows.preview, input),
    check: (input) => invoke(workflows.check, input),
    run: (request) => invoke(workflows.run, request)
  },
  database: {
    inspect: (limit) => invoke(database.inspect, limit),
    result: (runId) => invoke(database.result, runId),
    apply: (request) => invoke(database.apply, request)
  },
  ssh: {
    listKeys: () => invoke(ssh.listKeys),
    browseKey: () => invoke(ssh.browseKey),
    readConfig: () => invoke(ssh.readConfig)
  },
  settings: {
    get: () => invoke(settings.get),
    save: (input) => invoke(settings.save, input),
    testConnection: () => invoke(settings.testConnection),
    installAnsible: () => invoke(settings.installAnsible),
    listWslDistros: () => invoke(settings.listWslDistros)
  },
  monitoring: {
    snapshot: (hostIds) => invoke(monitoring.snapshot, hostIds),
    stop: () => invoke(monitoring.stop),
    forgetHostKey: (hostId) => invoke(monitoring.forgetHostKey, hostId),
    serviceAction: (hostId, unit, action) => invoke(monitoring.serviceAction, hostId, unit, action),
    inspect: (hostId, section) => invoke(monitoring.inspect, hostId, section),
    diskBrowse: (hostId, path) => invoke(monitoring.diskBrowse, hostId, path),
    diskAnalyze: (hostId, mount) => invoke(monitoring.diskAnalyze, hostId, mount),
    diskCleanup: (hostId, mount, action) => invoke(monitoring.diskCleanup, hostId, mount, action),
    processAction: (hostId, pid, force) => invoke(monitoring.processAction, hostId, pid, force),
    containerAction: (hostId, id, action) => invoke(monitoring.containerAction, hostId, id, action),
    fixes: () => invoke(monitoring.fixes),
    startFix: (hostId, ids) => invoke(monitoring.startFix, hostId, ids),
    resumeFix: (hostId) => invoke(monitoring.resumeFix, hostId),
    dismissFix: (hostId) => invoke(monitoring.dismissFix, hostId),
    onFix: (listener) => subscribe(monitoring.fix, listener)
  },
  commands: {
    run: (request) => invoke(commands.run, request)
  },
  ai: {
    chat: (chatId, messages, context, mode) => invoke(ai.chat, chatId, messages, context, mode),
    cancel: (chatId) => invoke(ai.cancel, chatId),
    approve: (approvalId, allowed, autoAfter) => invoke(ai.approve, approvalId, allowed, autoAfter),
    test: () => invoke(ai.test),
    models: () => invoke(ai.models),
    historyList: () => invoke(ai.historyList),
    historyGet: (id) => invoke(ai.historyGet, id),
    historySave: (record) => invoke(ai.historySave, record),
    historyRemove: (id) => invoke(ai.historyRemove, id),
    skillsList: () => invoke(ai.skillsList),
    skillsGet: (name) => invoke(ai.skillsGet, name),
    skillsSave: (skill) => invoke(ai.skillsSave, skill),
    skillsRemove: (name) => invoke(ai.skillsRemove, name),
    memoryList: () => invoke(ai.memoryList),
    memorySave: (note) => invoke(ai.memorySave, note),
    memoryRemove: (id) => invoke(ai.memoryRemove, id),
    memoryForgetFacts: (host) => invoke(ai.memoryForgetFacts, host),
    actionsList: (host) => invoke(ai.actionsList, host),
    actionsClear: () => invoke(ai.actionsClear),
    onEvent: (listener) => subscribe(ai.event, listener)
  },
  files: {
    list: (hostId, path, orHome) => invoke(files.list, hostId, path, orHome),
    mkdir: (hostId, dir, name) => invoke(files.mkdir, hostId, dir, name),
    rename: (hostId, path, name) => invoke(files.rename, hostId, path, name),
    remove: (hostId, paths) => invoke(files.remove, hostId, paths),
    readText: (hostId, path) => invoke(files.readText, hostId, path),
    writeText: (hostId, path, content, expectedMtime) =>
      invoke(files.writeText, hostId, path, content, expectedMtime),
    upload: (request) => invoke(files.upload, request),
    download: (request) => invoke(files.download, request),
    transfers: () => invoke(files.transfers),
    cancel: (id) => invoke(files.cancel, id),
    retry: (id, overwrite) => invoke(files.retry, id, overwrite),
    clearFinished: () => invoke(files.clearFinished),
    pickUpload: (kind) => invoke(files.pickUpload, kind),
    pickFolder: (current) => invoke(files.pickFolder, current),
    defaultDownloadDir: () => invoke(files.defaultDownloadDir),
    reveal: (path) => invoke(files.reveal, path),
    openLocal: (path) => invoke(files.openLocal, path),
    reset: (hostId) => invoke(files.reset, hostId),
    pathForFile: (file) => webUtils.getPathForFile(file),
    onTransfer: (listener) => subscribe(files.transfer, listener),
    onTransfersCleared: (listener) => subscribe(files.transfersCleared, listener)
  },
  terminal: {
    open: (hostId, size) => invoke(terminal.open, hostId, size),
    list: () => invoke(terminal.list),
    write: (id, data) => invoke(terminal.write, id, data),
    resize: (id, size) => invoke(terminal.resize, id, size),
    close: (id) => invoke(terminal.close, id),
    becomeRoot: (id) => invoke(terminal.becomeRoot, id),
    openTunnel: (hostId, port) => invoke(terminal.openTunnel, hostId, port),
    listTunnels: () => invoke(terminal.listTunnels),
    closeTunnel: (id) => invoke(terminal.closeTunnel, id),
    onData: (listener) => subscribe(terminal.data, listener),
    onExit: (listener) => subscribe(terminal.exit, listener),
    onTunnelClosed: (listener) => subscribe(terminal.tunnelClosed, listener),
    readClipboard: () => invoke(terminal.readClipboard),
    writeClipboard: (text) => invoke(terminal.writeClipboard, text)
  },
  app: {
    onError: (listener) => subscribe(app.error, listener),
    logError: (detail) => invoke(app.logError, detail),
    setTheme: (theme) => invoke(app.setTheme, theme),
    setLocale: (locale) => invoke(app.setLocale, locale),
    updateStatus: () => invoke(app.updateStatus),
    checkUpdate: () => invoke(app.checkUpdate),
    downloadUpdate: () => invoke(app.downloadUpdate),
    installUpdate: () => invoke(app.installUpdate),
    onUpdate: (listener) => subscribe(app.updateChanged, listener),
    alerts: () => invoke(app.alertsList),
    checkAlerts: () => invoke(app.alertsCheck),
    onAlert: (listener) => subscribe(app.alert, listener),
    onAlertsChanged: (listener) => subscribe(app.alertsChanged, listener),
    onAlertOpen: (listener) => subscribe(app.alertOpen, listener),
    exportConfig: () => invoke(app.configExport),
    previewConfig: () => invoke(app.configPreview),
    importConfig: (path) => invoke(app.configImport, path),
    testTelegram: (chatId, token) => invoke(app.telegramTest, chatId, token),
    telegramChats: (token) => invoke(app.telegramChats, token)
  }
}

contextBridge.exposeInMainWorld('api', api)
