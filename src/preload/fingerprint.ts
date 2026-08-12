import { ipcRenderer } from 'electron'
import type { Profile } from '@shared/types'
import { mulberry32 } from '@shared/fingerprint-lib'

/** Carrega a máscara de forma síncrona, ANTES de qualquer script da página. */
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

// Nunca mascarar a janela da UI. Só janelas de perfil.
if (envelope.profile && envelope.isProfileWindow) {
  applyMask(envelope.profile)
}

function applyMask(p: Profile): void {
  const cfg = p.fingerprint

  // ---------------------------------------------------------------- navigator
  const nav = window.navigator
  defineNavigator(nav, 'userAgent', cfg.ua.userAgent)
  defineNavigator(nav, 'appVersion', cfg.ua.appVersion ?? cfg.ua.userAgent)
  defineNavigator(nav, 'platform', cfg.ua.platform)
  defineNavigator(nav, 'language', cfg.locale.language)
  defineNavigator(nav, 'languages', cfg.locale.languages, (v) => v.slice())
  defineNavigator(nav, 'hardwareConcurrency', cfg.navigator.hardwareConcurrency)
  defineNavigator(nav, 'deviceMemory', cfg.navigator.deviceMemory)
  defineNavigator(nav, 'maxTouchPoints', cfg.navigator.maxTouchPoints)
  // vendor costuma acompanhar a UA
  defineNavigator(nav, 'vendor', detectVendor(cfg.ua.userAgent))

  // ----------------------------------------------------------------- timezone
  const TZ = cfg.timezone
  const tzOffset = (d: Date): number => {
    // Offset em minutos para o fuso alvo: formato "GMT-03:00" / "+02".
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: TZ,
        timeZoneName: 'shortOffset'
      }).formatToParts(d)
      const tzPart = parts.find((x) => x.type === 'timeZoneName')
      const m = tzPart ? /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(tzPart.value) : null
      if (!m) return new Date().getTimezoneOffset()
      let mins = parseInt(m[2], 10) * 60 + (m[3] ? parseInt(m[3], 10) : 0)
      return m[1] === '-' ? mins : -mins
    } catch {
      return new Date().getTimezoneOffset()
    }
  }

  patchDateTimezoneClone(TZ)
  Object.defineProperty(Date.prototype, 'getTimezoneOffset', {
    value: function () {
      return tzOffset(new Date())
    },
    configurable: true,
    writable: true
  })

  // Intl.DateTimeFormat.resolvedOptions -> timeZone falso
  const origResolved = Intl.DateTimeFormat.prototype.resolvedOptions
  Intl.DateTimeFormat.prototype.resolvedOptions = function (this: Intl.DateTimeFormat) {
    const r = origResolved.call(this)
    try {
      r.timeZone = TZ
    } catch {
      /* readonly em alguns engine */
    }
    return r
  }

  // Intl.supportedValuesOf('timeZone')
  const origSupported = Intl.supportedValuesOf
  Intl.supportedValuesOf = function (key: string) {
    const base = origSupported(key)
    if (key === 'timeZone') {
      const set = new Set<string>(base as string[])
      set.add(TZ)
      return [...set]
    }
    return base
  }

  // ------------------------------------------------------------------- canvas
  const seed = cfg.canvas.noiseSeed || 1
  const noisify = (img: Uint8ClampedArray, seedN: number): void => {
    const rnd = mulberry32(seedN)
    for (let i = 0; i < img.length; i += 4) {
      img[i] = (img[i] + (rnd() * 8 - 4)) & 0xff
      img[i + 1] = (img[i + 1] + (rnd() * 8 - 4)) & 0xff
      img[i + 2] = (img[i + 2] + (rnd() * 8 - 4)) & 0xff
    }
  }
  const applyGetImageData = () => {
    const proto = CanvasRenderingContext2D.prototype
    const origGet = proto.getImageData
    if (cfg.canvas.mode === 'noise') {
      proto.getImageData = function (...a: unknown[]) {
        const out = origGet.apply(this, a as Parameters<typeof origGet>)
        noisify(out.data, seed)
        return out
      }
    } else if (cfg.canvas.mode === 'block') {
      proto.getImageData = function (...a: unknown[]) {
        const out = origGet.apply(this, a as Parameters<typeof origGet>)
        out.data.fill(0)
        return out
      }
    }
    // 'real' => não mexe
  }
  applyGetImageData()

  // --------------------------------------------------------------------- webgl
  const patchWebgl = (proto: object, vendor: string, renderer: string): void => {
    const gl = proto as WebGLRenderingContext
    const origP = gl.getParameter
    gl.getParameter = function (name: number) {
      if (name === gl.UNMASKED_VENDOR_WEBGL || name === 0x9245) return vendor
      if (name === gl.UNMASKED_RENDERER_WEBGL || name === 0x9246) return renderer
      return (origP as (...a: unknown[]) => unknown).apply(this, [name] as never)
    }
    const origE = gl.getExtension
    gl.getExtension = function (name: string) {
      const r = (origE as (...a: unknown[]) => unknown).apply(this, [name] as never)
      if (name === 'WEBGL_debug_renderer_info') {
        return (
          r ?? ({ UNMASKED_VENDOR_WEBGL: 0x9245, UNMASKED_RENDERER_WEBGL: 0x9246 } as never)
        )
      }
      return r
    }
  }
  patchWebgl(WebGLRenderingContext.prototype, cfg.webgl.vendor, cfg.webgl.renderer)
  if (typeof WebGL2RenderingContext !== 'undefined') {
    patchWebgl(WebGL2RenderingContext.prototype, cfg.webgl.vendor, cfg.webgl.renderer)
  }

  // Expor config p/ a página inspecionar (debug da Fase 5)
  try {
    Object.defineProperty(window, '__zenProfile', {
      value: {
        timezone: TZ,
        canvasMode: cfg.canvas.mode,
        noiseSeed: seed,
        webgl: cfg.webgl
      },
      configurable: true
    })
  } catch {
    /* ignore */
  }
}

// ---------------------------------------------------------------- helpers preload
function defineNavigator(
  nav: Navigator,
  key: string,
  value: string | number | string[],
  transform?: (v: string[]) => string[]
): void {
  try {
    Object.defineProperty(nav, key, {
      get: () => (transform ? transform(value as string[]) : value),
      set: () => {},
      configurable: true,
      enumerable: true
    })
  } catch {
    /* ignore */
  }
}

function detectVendor(ua: string): string {
  return ua.includes('Firefox') ? 'Mozilla' : 'Google Inc.'
}

void mulberry32