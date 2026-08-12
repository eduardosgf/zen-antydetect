/** Síntese de um perfil a partir da imagem de fingerprint — o que a preload aplica ao mundo JS-visible. */
export interface FingerprintConfig {
  // User-Agent + Platform
  ua: {
    userAgent: string
    platform: string
    appVersion?: string
  }
  // Locale / idioma
  locale: {
    language: string
    languages: string[]
    acceptLanguage: string
  }
  // Fuso horário (IANA, ex.: America/Sao_Paulo)
  timezone: string
  // Canvas
  canvas: {
    mode: 'real' | 'noise' | 'block'
    noiseSeed: number
  }
  // WebGL
  webgl: {
    vendor: string
    renderer: string
  }
  // Consistência de navigator (núcleos/memória) para não "denunciar"
  navigator: {
    hardwareConcurrency: number
    deviceMemory: number
    maxTouchPoints: number
  }
  webrtcPolicy: 'disable_non_proxied_udp' | 'force_proxy'
}

export type PresetKind = 'windows-chrome' | 'macos-safari' | 'linux-chrome'

export interface ProfileCreateInput {
  name: string
  color?: string
  preset: PresetKind
  startUrl?: string
}

export interface ProxyConfig {
  scheme: 'http' | 'socks5'
  host: string
  port: number
  user?: string
  pass?: string
}

export interface Profile {
  id: string
  name: string
  color: string
  createdAt: number
  updatedAt: number
  proxy?: ProxyConfig
  /** URL de entrada da janela de navegação. */
  startUrl: string
  fingerprint: FingerprintConfig
}

/** Payload enviado do main para a preload da janela de um perfil. */
export interface ProfileWindowConfig {
  profile: Profile
}

/** Resultado da inspeção que o renderer mostra ao usuário (Fase 5). */
export interface FingerprintSnapshot {
  userAgent: string
  platform: string
  language: string
  languages: string[]
  timezone: string
  timezoneOffset: number
  canvasHash: string
  webglVendor: string
  webglRenderer: string
  hardwareConcurrency: number
  deviceMemory: number
  maxTouchPoints: number
  webrtcLocalIp: string
  proxyIp: string
  /** Diagnóstico: se a máscara foi aplicada no mundo main da página. */
  maskApplied?: boolean
  debugContext?: string
}

/** Canais de IPC expostos via contextBridge. */
export const IpcChannels = {
  profilesList: 'zen:profiles:list',
  profileGet: 'zen:profiles:get',
  profileCreate: 'zen:profiles:create',
  profileUpdate: 'zen:profiles:update',
  profileDelete: 'zen:profiles:delete',
  profileOpen: 'zen:profiles:open',
  profileClose: 'zen:profiles:close',
  buildPresets: 'zen:presets:build',
  fingerprintSnapshot: 'zen:fingerprint:snapshot'
} as const

export type IpcChannel = (typeof IpcChannels)[keyof typeof IpcChannels]

/** Tipagem do objeto exposto pela preload (o `window.zen` no renderer). */
export interface ZenApi {
  profiles: {
    list(): Promise<Profile[]>
    get(id: string): Promise<Profile | undefined>
    create(data: ProfileCreateInput): Promise<Profile>
    update(id: string, patch: Partial<Profile>): Promise<Profile>
    remove(id: string): Promise<void>
    open(id: string): Promise<void>
    close(id: string): Promise<void>
  }
  presets: {
    build(kind: PresetKind): Promise<FingerprintConfig>
  }
  fingerprint: {
    snapshot(profileId: string): Promise<FingerprintSnapshot | undefined>
  }
  onProfilesChanged(cb: () => void): () => void
}