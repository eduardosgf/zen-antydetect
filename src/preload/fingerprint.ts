import { ipcRenderer, webFrame } from 'electron'
import type { FingerprintConfig, Profile } from '@shared/types'

/**
 * Carrega a máscara de forma síncrona ANTES de qualquer script da página.
 *
 * IMPORTANTE (bug nº1 corrigido): com `contextIsolation`, este preload roda num
 * isolated world cujos objetos/prototypes NÃO são os mesmos da página — por isso
 * a máscara é INJETADA no mundo da página via `webFrame.executeJavaScript`, onde
 * o site realmente lê os valores (navigator, WebGL, Intl, canvas, ...).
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
  try {
    webFrame.executeJavaScript(buildMaskSource(envelope.profile.fingerprint), true)
  } catch {
    /* fallback silencioso: mantém o isolated world sem máscara */
  }
}

/** Constrói a string da máscara embutindo o config como JSON. */
export function buildMaskSource(cfg: FingerprintConfig): string {
  return MASK_TEMPLATE.replace('__ZEN_CFG__', JSON.stringify(cfg))
}

/**
 * Corpo da máscara — SELF-CONTAINED (não referencia módulos externos) porque roda
 * como string no mundo main da página. PRNG mulberry32 embutido.
 * Não usar template-literal nem `${` dentro desta constante.
 */
const MASK_TEMPLATE = `
(function(){
  if (window.__zenMasked) return;
  Object.defineProperty(window, '__zenMasked', { value: true, configurable: false });
  const cfg = __ZEN_CFG__;

  function m32(seed){ let a = seed >>> 0; return function(){ a|=0; a=(a+0x6D2B79F5)|0; let t=Math.imul(a^(a>>>15),1|a); t=(t+Math.imul(t^(t>>>7),61|t))^t; return ((t^(t>>>14))>>>0)/4294967296; }; }
  function defineOwn(obj, key, getter){
    try { Object.defineProperty(obj, key, { get:getter, set:function(){}, configurable:true, enumerable:true }); } catch(e){}
  }

  // ---------------- navigator
  const nav = window.navigator;
  defineOwn(nav, 'userAgent', function(){ return cfg.ua.userAgent; });
  defineOwn(nav, 'appVersion', function(){ return cfg.ua.appVersion || cfg.ua.userAgent; });
  defineOwn(nav, 'platform', function(){ return cfg.ua.platform; });
  defineOwn(nav, 'language', function(){ return cfg.locale.language; });
  defineOwn(nav, 'languages', function(){ return cfg.locale.languages.slice(); });
  defineOwn(nav, 'hardwareConcurrency', function(){ return cfg.navigator.hardwareConcurrency; });
  defineOwn(nav, 'deviceMemory', function(){ return cfg.navigator.deviceMemory; });
  defineOwn(nav, 'maxTouchPoints', function(){ return cfg.navigator.maxTouchPoints; });
  defineOwn(nav, 'vendor', function(){ return (cfg.ua.userAgent.indexOf('Firefox')>=0) ? 'Mozilla' : 'Google Inc.'; });

  // ---------------- timezone
  const TZ = cfg.timezone;
  function tzOffset(d){
    try {
      const parts = new Intl.DateTimeFormat('en-US', { timeZone:TZ, timeZoneName:'shortOffset' }).formatToParts(d);
      let tzPart = null;
      for (var i=0;i<parts.length;i++){ if (parts[i].type==='timeZoneName'){ tzPart=parts[i].value; break; } }
      const m = tzPart ? /GMT([+-])([0-9]{1,2})(?::?([0-9]{2}))?/.exec(tzPart) : null;
      if (!m) return new Date().getTimezoneOffset();
      let mins = parseInt(m[2],10)*60 + (m[3]?parseInt(m[3],10):0);
      return m[1]==='-' ? mins : -mins;
    } catch(e){ return new Date().getTimezoneOffset(); }
  }
  defineOwn(Date.prototype, 'getTimezoneOffset', function(){ return tzOffset(new Date()); });

  const origResolved = Intl.DateTimeFormat.prototype.resolvedOptions;
  Intl.DateTimeFormat.prototype.resolvedOptions = function(){
    const r = origResolved.call(this);
    try { r.timeZone = TZ; } catch(e){}
    return r;
  };

  if (typeof Intl.supportedValuesOf === 'function') {
    const origSV = Intl.supportedValuesOf;
    Intl.supportedValuesOf = function(key){
      const base = origSV.call(Intl, key);
      if (key === 'timeZone') { const s = new Set(base); s.add(TZ); return Array.from(s); }
      return base;
    };
  }

  // ---------------- canvas
  const rndSeed = cfg.canvas.noiseSeed || 1;
  function noisify(img, seed){
    const rnd = m32(seed);
    for (var i=0;i<img.length;i+=4){
      img[i]   = (img[i]   + (rnd()*8-4)) & 255;
      img[i+1] = (img[i+1] + (rnd()*8-4)) & 255;
      img[i+2] = (img[i+2] + (rnd()*8-4)) & 255;
    }
  }
  if (cfg.canvas.mode === 'noise' || cfg.canvas.mode === 'block') {
    const proto = CanvasRenderingContext2D.prototype;
    const origGet = proto.getImageData;
    proto.getImageData = function(){
      const out = origGet.apply(this, arguments);
      if (cfg.canvas.mode === 'noise') noisify(out.data, rndSeed);
      else out.data.fill(0);
      return out;
    };
  }

  // ---------------- webgl
  const UNMASKED_VENDOR = 0x9245, UNMASKED_RENDERER = 0x9246;
  function patchWebgl(proto){
    const origP = proto.getParameter;
    proto.getParameter = function(name){
      if (name === UNMASKED_VENDOR) return cfg.webgl.vendor;
      if (name === UNMASKED_RENDERER) return cfg.webgl.renderer;
      return origP.call(this, name);
    };
    const origE = proto.getExtension;
    proto.getExtension = function(name){
      const r = origE.call(this, name);
      if (name === 'WEBGL_debug_renderer_info' && !r){
        return { UNMASKED_VENDOR_WEBGL: UNMASKED_VENDOR, UNMASKED_RENDERER_WEBGL: UNMASKED_RENDERER };
      }
      return r;
    };
  }
  patchWebgl(WebGLRenderingContext.prototype);
  if (typeof WebGL2RenderingContext !== 'undefined') patchWebgl(WebGL2RenderingContext.prototype);

  // debug
  try { Object.defineProperty(window, '__zenProfile', { value:{ timezone:TZ, canvasMode:cfg.canvas.mode, noiseSeed:rndSeed, webgl:cfg.webgl }, configurable:true }); } catch(e){}
})();
`