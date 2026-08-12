import { BrowserWindow, ipcMain } from 'electron'
import type { Profile } from '@shared/types'
import {
  createProfile,
  deleteProfile,
  getProfile,
  listProfiles,
  updateProfile
} from './profile-store'
import { buildPreset, type PresetKind } from './presets'
import { collectFingerprintSnapshot, findProfileWindow } from './fingerprint-snapshot'

type CreateInput = {
  name: string
  color?: string
  preset: PresetKind
  startUrl?: string
}

/** Notifica todas as janelas da UI principal sobre mudanças de perfis. */
const uiWindows = new Set<number>()

export function trackUiWindow(webContentsId: number): void {
  uiWindows.add(webContentsId)
}

export function notifyProfilesChanged(): void {
  const list = listProfiles()
  for (const id of uiWindows) {
    const win = BrowserWindow.getAllWindows().find((w) => w.webContents.id === id)
    if (win && !win.isDestroyed()) {
      win.webContents.send('zen:profiles:changed', list)
    }
  }
}

export function registerIpc(): void {
  ipcMain.handle('zen:profiles:list', () => listProfiles())
  ipcMain.handle('zen:profiles:get', (_e, id: string) => getProfile(id))
  ipcMain.handle('zen:profiles:create', (_e, input: CreateInput) => {
    const p = createProfile(input)
    notifyProfilesChanged()
    return p
  })
  ipcMain.handle('zen:profiles:update', (_e, id: string, patch: Partial<Profile>) => {
    const p = updateProfile(id, patch)
    if (p) notifyProfilesChanged()
    return p
  })
  ipcMain.handle('zen:profiles:delete', (_e, id: string) => {
    const ok = deleteProfile(id)
    if (ok) notifyProfilesChanged()
    return ok
  })
  ipcMain.handle('zen:presets:build', (_e, kind: PresetKind, salt?: number) =>
    buildPreset(kind, salt)
  )
  ipcMain.handle('zen:fingerprint:snapshot', async (_e, profileId: string) => {
    const win = findProfileWindow(profileId)
    if (!win) return undefined
    return collectFingerprintSnapshot(win)
  })
}