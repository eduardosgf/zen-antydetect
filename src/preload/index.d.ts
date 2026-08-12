import type { ZenApi } from '@shared/types'

declare global {
  interface Window {
    /** API exposta pela preload da janela da UI. */
    zen: ZenApi
  }
}

export {}