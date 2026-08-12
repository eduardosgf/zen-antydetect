/**
 * Primitivas determinísticas de fingerprint compartilhadas entre preload (máscara)
 * e main/renderer (validação). Tudo aqui é puro e reexecutável nos dois lados.
 */

/** PRNG determinístico (mulberry32) — garante o mesmo "ruído" para a mesma seed. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Hash FNV-1a 32-bit simples para strings (usado p/ canvas hash). */
export function fnv1a(str: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return ('0000000' + (h >>> 0).toString(16)).slice(-8)
}

/** Assinatura compacta para exibir/identificar um canvas. */
export function fingerprintCanvas(
  canvas: HTMLCanvasElement,
  chip: number
): string {
  const ctx = canvas.getContext('2d')
  if (!ctx) return 'no-2d'
  return fnv1a(`${canvas.width}:${canvas.height}:${chip}`)
}

/** Timezone de um perfil consumido pela pré-máscara e validação. */
export interface TzLike {
  label: string
  offset: number
}