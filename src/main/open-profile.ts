import { app, BrowserWindow, ipcMain, session, type Session } from 'electron'
import { join } from 'node:path'
import type { Profile } from '@shared/types'
import { getProfile } from './profile-store'

/** webContentsId -> Profile. Usado pela preload via sendSync para obter a máscara. */
const activeProfiles = new Map<number, Profile>()

/** webContentsId -> BrowserWindow (do perfil). */
const profileWindows = new Map<number, BrowserWindow>()

function proxyRules(p: Profile): string | undefined {
  if (!p.proxy?.host || !p.proxy.port) return undefined
  const creds = p.proxy.user
    ? `${p.proxy.user}:${encodeURIComponent(p.proxy.pass ?? '')}@`
    : ''
  return `${p.proxy.scheme}://${creds}${p.proxy.host}:${p.proxy.port}`
}

async function configureSession(profile: Profile): Promise<Session> {
  const ses = session.fromPartition(`persist:zen-profile-${profile.id}`)

  // User-Agent
  ses.setUserAgent(profile.fingerprint.ua.userAgent)

  // Accept-Language a nível de header (o que o servidor realmente vê)
  ses.webRequest.onBeforeSendHeaders(
    { urls: ['http://*/*', 'https://*/*'] },
    (details, callback) => {
      details.requestHeaders['Accept-Language'] =
        profile.fingerprint.locale.acceptLanguage
      callback({ requestHeaders: details.requestHeaders })
    }
  )

  // Proxy por perfil
  const rules = proxyRules(profile)
  if (rules) {
    await ses.setProxy({ mode: 'fixed_servers', proxyRules: rules })
  } else {
    ses.setProxy({ mode: 'direct' })
  }

  return ses
}

export function isProfileOpen(profileId: string): boolean {
  for (const p of activeProfiles.values()) if (p.id === profileId) return true
  return false
}

/** Janela de navegação atualmente aberta de um perfil (se houver). */
export function getProfileWindow(profileId: string): BrowserWindow | undefined {
  for (const [id, win] of profileWindows) {
    if (activeProfiles.get(id)?.id === profileId && !win.isDestroyed()) {
      return win
    }
  }
  return undefined
}

export async function openProfile(profileId: string): Promise<void> {
  const profile = getProfile(profileId)
  if (!profile) throw new Error(`Perfil não encontrado: ${profileId}`)

  await configureSession(profile)

  // WebRTC: política é processo-global; o último perfil aberto define. Fica documentado.
  if (profile.fingerprint.webrtcPolicy) {
    app.commandLine.appendSwitch(
      'force-webrtc-ip-handling-policy',
      profile.fingerprint.webrtcPolicy
    )
  }

  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 720,
    minHeight: 480,
    show: false,
    title: profile.name,
    webPreferences: {
      partition: `persist:zen-profile-${profile.id}`,
      preload: join(__dirname, '../preload/fingerprint.js'),
      // contextIsolation desligado AQUI de propósito: a máscara precisa rodar no mesmo
      // mundo da página para o site ler os valores falsos. nodeIntegration segue OFF,
      // e a preload não expõe privilégios à página => risco baixo. A janela da UI
      // continua com contextIsolation: true.
      contextIsolation: false,
      nodeIntegration: false,
      webviewTag: false
    }
  })

  activeProfiles.set(win.webContents.id, profile)
  profileWindows.set(win.webContents.id, win)

  win.webContents.setUserAgent(profile.fingerprint.ua.userAgent)

  win.on('ready-to-show', () => win.show())
  win.on('closed', () => {
    activeProfiles.delete(win.webContents.id)
    profileWindows.delete(win.webContents.id)
  })

  win.loadURL(profile.startUrl)

  // DevTools para debugging do anti-detect
  win.webContents.on('before-input-event', (_e, input) => {
    if (process.env.ZEN_DEVTOOLS_DISABLED) return
    // Ctrl+Shift+I abre o DevTools da própria janela
    if (input.type === 'keyDown' && input.key === 'I' && input.control && input.shift) {
      win.webContents.toggleDevTools()
    }
  })
}

export function closeProfile(profileId: string): void {
  for (const [id, win] of profileWindows) {
    if (activeProfiles.get(id)?.id === profileId) {
      win.close()
    }
  }
}

export function registerProfileConfigIpc(): void {
  // sendSync: a preload precisa do config antes do JS da página rodar.
  ipcMain.on('zen:config:for-me', (event) => {
    const profile = activeProfiles.get(event.sender.id)
    const win = profileWindows.get(event.sender.id)
    event.returnValue = {
      profile: profile ?? null,
      isProfileWindow: win !== undefined,
      isMainWindow: !win
    }
  })

  ipcMain.handle('zen:profiles:open', (_e, id: string) => openProfile(id))
  ipcMain.handle('zen:profiles:close', (_e, id: string) => closeProfile(id))
}

export function getActiveProfiles(): Profile[] {
  return [...activeProfiles.values()]
}