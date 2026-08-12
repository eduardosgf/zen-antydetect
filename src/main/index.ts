import { app, BrowserWindow, shell } from 'electron'
import { join } from 'node:path'
import { registerIpc, trackUiWindow } from './ipc'
import { registerProfileConfigIpc } from './open-profile'

const isDev = !app.isPackaged

function createMainWindow(): void {
  const win = new BrowserWindow({
    width: 1180,
    height: 760,
    minWidth: 900,
    minHeight: 600,
    show: false,
    autoHideMenuBar: true,
    title: 'Zen Antydetect',
    backgroundColor: '#0f1117',
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  trackUiWindow(win.webContents.id)

  win.on('ready-to-show', () => win.show())
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url)
    return { action: 'deny' }
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    win.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// WebRTC: esconde IP local mesmo sem proxy. Definitivo por sessão do processo
// (a política é global); via proxy por perfil faz o tráfego real sair pelo proxy.
app.commandLine.appendSwitch(
  'force-webrtc-ip-handling-policy',
  'disable_non_proxied_udp'
)

app.whenReady().then(() => {
  registerIpc()
  registerProfileConfigIpc()
  createMainWindow()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})