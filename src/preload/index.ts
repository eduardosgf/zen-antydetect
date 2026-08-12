import { contextBridge, ipcRenderer } from 'electron'
import type { Profile, ZenApi } from '@shared/types'

const api: ZenApi = {
  profiles: {
    list: () => ipcRenderer.invoke('zen:profiles:list'),
    get: (id) => ipcRenderer.invoke('zen:profiles:get', id),
    create: (data) => ipcRenderer.invoke('zen:profiles:create', data),
    update: (id, patch) => ipcRenderer.invoke('zen:profiles:update', id, patch),
    remove: (id) => ipcRenderer.invoke('zen:profiles:delete', id),
    open: (id) => ipcRenderer.invoke('zen:profiles:open', id),
    close: (id) => ipcRenderer.invoke('zen:profiles:close', id)
  },
  presets: {
    build: (kind) => ipcRenderer.invoke('zen:presets:build', kind)
  },
  fingerprint: {
    snapshot: (profileId) => ipcRenderer.invoke('zen:fingerprint:snapshot', profileId)
  },
  onProfilesChanged: (cb) => {
    const handler = (_e: Electron.IpcRendererEvent, list: Profile[]) => cb(list)
    ipcRenderer.on('zen:profiles:changed', handler)
    return () => ipcRenderer.removeListener('zen:profiles:changed', handler)
  }
}

contextBridge.exposeInMainWorld('zen', api)