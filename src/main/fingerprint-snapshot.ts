import { BrowserWindow } from 'electron'
import type { FingerprintSnapshot } from '@shared/types'
import { getProfileWindow } from './open-profile'

/** Encontra a janela de navegação aberta de um perfil. */
export function findProfileWindow(profileId: string): BrowserWindow | undefined {
  return getProfileWindow(profileId)
}

/**
 * Código executado no "mundo da página" (já mascarado pela preload).
 * Lê o que um site real enxergaria e devolve um snapshot em JSON.
 */
const SNAPSHOT_SRC = `
(async () => {
  const out = {}

  out.userAgent = navigator.userAgent
  out.maskApplied = !!(window.__zenMasked || (window.__zenProfile && window.__zenProfile.contextIsolationOff))
  out.debugContext = window.__zenMasked ? 'main-world' : 'nao-aplicada'
  out.platform = navigator.platform
  out.language = navigator.language
  out.languages = navigator.languages
  out.hardwareConcurrency = navigator.hardwareConcurrency
  out.deviceMemory = navigator.deviceMemory
  out.maxTouchPoints = navigator.maxTouchPoints
  out.timezone = Intl.DateTimeFormat().resolvedOptions().timeZone
  out.timezoneOffset = new Date().getTimezoneOffset()

  // Canvas hash (passa pelo filtro de ruído da preload, se ativo)
  try {
    const c = document.createElement('canvas')
    c.width = 250; c.height = 40
    const g = c.getContext('2d')
    g.textBaseline = 'top'
    g.font = '14px Arial'
    g.fillStyle = '#f60'
    g.fillRect(125, 1, 62, 20)
    g.fillStyle = '#069'
    g.fillText('Zen Antydetect fingerprint', 2, 15)
    g.fillStyle = 'rgba(102, 204, 0, 0.7)'
    g.fillText('ader'.repeat(300), 4, 40)
    // Hash sobre o buffer de pixels (getImageData) — é o que fingerprint.js/site lê.
    const data = g.getImageData(0, 0, 250, 40).data
    let h = 0x811c9dc5
    for (let i = 0; i < data.length; i += 4) {
      let b = data[i] | (data[i+1] << 8) | (data[i+2] << 16)
      h ^= b; h = Math.imul(h, 0x01000193)
    }
    out.canvasHash = ('00000000' + (h >>> 0).toString(16)).slice(-8)
  } catch (e) { out.canvasHash = 'err:' + e.message }

  // WebGL vendor/renderer (via spoof da preload)
  try {
    const gl = document.createElement('canvas').getContext('webgl')
    if (gl) {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info')
      out.webglVendor = gl.getParameter(dbg ? dbg.UNMASKED_VENDOR_WEBGL : 0x9245) || ''
      out.webglRenderer = gl.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : 0x9246) || ''
    } else {
      out.webglVendor = 'no-webgl'
      out.webglRenderer = 'no-webgl'
    }
  } catch (e) { out.webglVendor = out.webglRenderer = 'err:' + e.message }

  // WebRTC IP de candidato local (informativo; política pode ocultar)
  out.webrtcLocalIp = await new Promise((resolve) => {
    try {
      const pc = new RTCPeerConnection({ iceServers: [] })
      let done = false
      const finish = (ip) => { if (!done) { done = true; try{pc.close()}catch{}; resolve(ip) } }
      pc.createDataChannel('x')
      pc.onicecandidate = (e) => {
        if (!e.candidate) return finish('') // gathering completo
        const ip = e.candidate.address || e.candidate.ip
        if (ip && !/^[a-f0-9]{8}-/i.test(String(ip))) finish(ip)
      }
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => finish(''))
      setTimeout(() => finish(''), 1500)
    } catch { resolve('') }
  })

  // IP visto pelo proxy (via request real)
  try {
    const t = setTimeout(() => { out.proxyIp = '' }, 5000)
    const r = await fetch('https://api.ipify.org?format=json')
    const j = await r.json()
    clearTimeout(t)
    out.proxyIp = j.ip
  } catch { out.proxyIp = '' }

  return out
})()
`

/** Coleta o snapshot executando dentro da janela já mascarada do perfil. */
export async function collectFingerprintSnapshot(
  win: BrowserWindow
): Promise<FingerprintSnapshot | undefined> {
  if (win.isDestroyed()) return undefined
  try {
    const snapshot = (await win.webContents.executeJavaScript(
      SNAPSHOT_SRC,
      true
    )) as FingerprintSnapshot
    return snapshot
  } catch {
    return undefined
  }
}