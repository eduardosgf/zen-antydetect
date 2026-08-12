import type { FingerprintConfig } from '@shared/types'

export type PresetKind = 'windows-chrome' | 'macos-safari' | 'linux-chrome'

interface PresetBase {
  ua: string
  appVersion: string
  platform: string
  language: string
  languages: string[]
  acceptLanguage: string
  cores: number
  memory: number
  maxTouchPoints: number
  webglVendor: string
  webglRenderer: string
}

/** Conjuntos de fingerprint realistas, com strings de UA coerentes. */
const BASES: Record<PresetKind, PresetBase> = {
  'windows-chrome': {
    ua: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    appVersion:
      '5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    platform: 'Win32',
    language: 'pt-BR',
    languages: ['pt-BR', 'pt', 'en-US', 'en'],
    acceptLanguage: 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    cores: 8,
    memory: 8,
    maxTouchPoints: 0,
    webglVendor: 'Google Inc. (NVIDIA)',
    webglRenderer:
      'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'
  },
  'macos-safari': {
    ua: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    appVersion:
      '5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
    platform: 'MacIntel',
    language: 'pt-BR',
    languages: ['pt-BR', 'pt', 'en-US', 'en'],
    acceptLanguage: 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    cores: 8,
    memory: 8,
    maxTouchPoints: 0,
    webglVendor: 'Apple Inc.',
    webglRenderer: 'Apple GPU (0x00001E1A) Metal'
  },
  'linux-chrome': {
    ua: 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    appVersion:
      '5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    platform: 'Linux x86_64',
    language: 'pt-BR',
    languages: ['pt-BR', 'pt', 'en-US', 'en'],
    acceptLanguage: 'pt-BR,pt;q=0.9,en-US;q=0.8,en;q=0.7',
    cores: 4,
    memory: 4,
    maxTouchPoints: 0,
    webglVendor: 'Google Inc. (Intel)',
    webglRenderer:
      'ANGLE (Intel, Intel(R) UHD Graphics 630 (0x00004A59), OpenGL 4.5)'
  }
}

export const PRESET_KINDS = Object.keys(BASES) as PresetKind[]

export function buildPreset(
  kind: PresetKind,
  salt = 0
): FingerprintConfig {
  const b = BASES[kind]
  return {
    ua: { userAgent: b.ua, platform: b.platform, appVersion: b.appVersion },
    locale: {
      language: b.language,
      languages: b.languages,
      acceptLanguage: b.acceptLanguage
    },
    timezone: 'America/Sao_Paulo',
    canvas: { mode: 'noise', noiseSeed: (Date.now() % 100000) + salt },
    webgl: { vendor: b.webglVendor, renderer: b.webglRenderer },
    navigator: {
      hardwareConcurrency: b.cores,
      deviceMemory: b.memory,
      maxTouchPoints: b.maxTouchPoints
    },
    webrtcPolicy: 'disable_non_proxied_udp'
  }
}