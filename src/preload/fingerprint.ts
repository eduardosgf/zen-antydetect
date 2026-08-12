import { ipcRenderer } from 'electron'
import type { Profile } from '@shared/types'
import { mulberry32 } from '@shared/fingerprint-lib'

/**
 * Máscara anti-detect para janelas de perfil.
 *
 * Nota de arquitetura: esta preload roda com `contextIsolation: false`
 * (ver src/main/open-profile.ts), ou seja, no MESMO mundo da página. Por isso
 * patchear `navigator`/prototypes aqui afeta o que o site lê. Se a janela do
 * perfil rodar com contextIsolation:true, este código precisa ser injetado no
 * mundo main (webFrame.executeJavaScript) — mas perdemos a confiabilidade.
 */
const envelope = (() => {
  try {
    return ipcRenderer.sendSync('zen:config:for-me') as {
      profile: Profile | null
      isProfileWindow: boolean
      isMainWindow: boolean
    }
  } catch {
    return { profile: null, isProfileWindow: false, isMainWindow: true }
  }
})()

if (envelope.profile && envelope.isProfileWindow) {
  applyMask(envelope.profile)
}

function defineValue(obj: object, key: string, value: unknown): void {
  try {
    Object.defineProperty(obj, key, {
      get: () => value,
      set: () => {},
      configurable: true,
      enumerable: true
    })
  } catch {
    /* non-configurable — ignora */
  }
}

function applyMask(p: Profile): void {
  const cfg = p.fingerprint

  // guarda contra reaplicação em navegações internas
  try {
    if (window.__zenMasked) return
    Object.defineProperty(window, '__zenMasked', { value: true, configurable: false })
  } catch {
    /* ignore */
  }

  // ---------------- navigator
  const nav = window.navigator
  defineValue(nav, 'userAgent', cfg.ua.userAgent)
  defineValue(nav, 'appVersion', cfg.ua.appVersion ?? cfg.ua.userAgent)
  defineValue(nav, 'platform', cfg.ua.platform)
  defineValue(nav, 'language', cfg.locale.language)
  Object.defineProperty(nav, 'languages', {
    get: () => cfg.locale.languages.slice(),
    set: () => {},
    configurable: true,
    enumerable: true
  })
  defineValue(nav, 'hardwareConcurrency', cfg.navigator.hardwareConcurrency)
  defineValue(nav, 'deviceMemory', cfg.navigator.deviceMemory)
  defineValue(nav, 'maxTouchPoints', cfg.navigator.maxTouchPoints)
  defineValue(nav, 'vendor', cfg.ua.userAgent.includes('Firefox') ? 'Mozilla' : 'Google Inc.')

  // ---------------- timezone
  const TZ = cfg.timezone
  const tzOffset = (d: Date): number => {
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ,
        timeZoneName: 'shortOffset'
      }).formatToParts(d)
      const tzPart = parts.find((x) => x.type === 'timeZoneName')
      const m = tzPart ? /GMT([+-])([0-9]{1,2})(?::?([0-9]{2}))?/.exec(tzPart.value) : null
      if (!m) return new Date().getTimezoneOffset()
      let mins = parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0)
      return m[1] === '-' ? mins : -mins
    } catch {
      return new Date().getTimezoneOffset()
    }
  }
  Object.defineProperty(Date.prototype, 'getTimezoneOffset', {
    value: () => tzOffset(new Date()),
    configurable: true,
    writable: true
  })

  const origResolved = Intl.DateTimeFormat.prototype.resolvedOptions
  Intl.DateTimeFormat.prototype.resolvedOptions = function () {
    const r = origResolved.call(this)
    try {
      r.timeZone = TZ
    } catch {
      /* readonly */
    }
    return r
  }

  if (typeof Intl.supportedValuesOf === 'function') {
    const origSV = Intl.supportedValuesOf as (k: string) => string[]
    Intl.supportedValuesOf = function (key: string) {
      const base = origSV(key)
      if (key === 'timeZone') {
        const s = new Set<string>(base as string[])
        s.add(TZ)
        return [...s]
      }
      return base
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } as any
  }

  // ---------------- canvas (noise/block determinístico por seed)
  const seed = cfg.canvas.noiseSeed || 1
  if (cfg.canvas.mode === 'noise' || cfg.canvas.mode === 'block') {
    const proto = CanvasRenderingContext2D.prototype
    const origGet = proto.getImageData
    proto.getImageData = function (...a: [number, number, number, number]) {
      const out = origGet.apply(this, a)
      if (cfg.canvas.mode === 'noise') {
        const rnd = mulberry32(seed)
        for (let i = 0; i < out.data.length; i += 4) {
          out.data[i] = (out.data[i] + (rnd() * 8 - 4)) & 0xff
          out.data[i + 1] = (out.data[i + 1] + (rnd() * 8 - 4)) & 0xff
          out.data[i + 2] = (out.data[i + 2] + (rnd() * 8 - 4)) & 0xff
        }
      } else {
        out.data.fill(0)
      }
      return out
    }

    // toDataURL path: relê os pixels (via getImageData já ruidoso) e devolve.
    const origDataURL = HTMLCanvasElement.prototype.toDataURL
    HTMLCanvasElement.prototype.toDataURL = function (...a: unknown[]) {
      try {
        const ctx = this.getContext('2d') as CanvasRenderingContext2D | null
        if (ctx && this.width > 0 && this.height > 0) {
          const img = ctx.getImageData(0, 0, this.width, this.height)
          ctx.putImageData(img, 0, 0)
        }
      } catch {
        /* ignore */
      }
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      return origDataURL.apply(this, a as any)
    }
  }

  // ---------------- webgl
  const UNMASKED_VENDOR = 0x9245
  const UNMASKED_RENDERER = 0x9246
  const patchWebgl = (proto: object): void => {
    const gl = proto as unknown as {
      getParameter: (name: number) => unknown
      getExtension: (name: string) => unknown
    }
    const origP = gl.getParameter
    gl.getParameter = function (this: unknown, name: number) {
      if (name === UNMASKED_VENDOR) return cfg.webgl.vendor
      if (name === UNMASKED_RENDERER) return cfg.webgl.renderer
      // `this` é o contexto WebGL real — essencial p/ call interno do engine.
      return (origP as (n: number) => unknown).call(this as never, name)
    }
    const origE = gl.getExtension
    gl.getExtension = function (this: unknown, name: string) {
      const r = (origE as (n: string) => unknown).call(this as never, name)
      if (name === 'WEBGL_debug_renderer_info' && !r) {
        return {
          UNMASKED_VENDOR_WEBGL: UNMASKED_VENDOR,
          UNMASKED_RENDERER_WEBGL: UNMASKED_RENDERER
        }
      }
      return r
    }
  }
  patchWebgl(WebGLRenderingContext.prototype)
  if (typeof WebGL2RenderingContext !== 'undefined') {
    patchWebgl(WebGL2RenderingContext.prototype)
  }

  // marcador p/ diagnóstico
  try {
    Object.defineProperty(window, '__zenProfile', {
      value: {
        timezone: TZ,
        canvasMode: cfg.canvas.mode,
        noiseSeed: seed,
        webgl: cfg.webgl,
        contextIsolationOff: true
      },
      configurable: true
    })
  } catch {
    /* ignore */
  }
}

declare global {
  interface Window {
    __zenMasked?: boolean
    __zenProfile?: {
      timezone: string
      canvasMode: string
      noiseSeed: number
      webgl: { vendor: string; renderer: string }
      contextIsolationOff: boolean
    }
  }
}