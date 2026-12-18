import type { GlassMode } from '../types'
import { fragmentShaders, ShaderDisplacementGenerator } from './shader'

type BakedKey = 'displacementMap' | 'polarDisplacementMap' | 'prominentDisplacementMap'

const BAKED_KEYS: Partial<Record<GlassMode, BakedKey>> = {
  standard: 'displacementMap',
  polar: 'polarDisplacementMap',
  prominent: 'prominentDisplacementMap',
}

type BakedMaps = Record<BakedKey, string>

let bakedLoader: Promise<BakedMaps> | null = null

/** 41 KB of data URIs — only pulled in when a surface actually asks for a baked map. */
function loadBaked(): Promise<BakedMaps> {
  bakedLoader ??= import('./displacement-maps').then((m) => ({
    displacementMap: m.displacementMap,
    polarDisplacementMap: m.polarDisplacementMap,
    prominentDisplacementMap: m.prominentDisplacementMap,
  }))
  return bakedLoader
}

/** Generation is a per-pixel CPU loop, so results are reused across same-sized surfaces. */
const shaderCache = new Map<string, string>()
const SHADER_CACHE_LIMIT = 12
/** Sizes snap to this grid so sub-pixel resize churn misses the cache. */
const SIZE_QUANTUM = 4

export function generateShaderMap(width: number, height: number): string | null {
  const w = Math.max(1, Math.round(width / SIZE_QUANTUM) * SIZE_QUANTUM)
  const h = Math.max(1, Math.round(height / SIZE_QUANTUM) * SIZE_QUANTUM)
  const key = `${w}x${h}`

  const hit = shaderCache.get(key)
  if (hit) {
    shaderCache.delete(key)
    shaderCache.set(key, hit)
    return hit
  }

  try {
    const generator = new ShaderDisplacementGenerator({
      width: w,
      height: h,
      fragment: fragmentShaders.liquidGlass,
    })
    const url = generator.updateShader()
    generator.destroy()

    shaderCache.set(key, url)
    if (shaderCache.size > SHADER_CACHE_LIMIT) {
      const oldest = shaderCache.keys().next()
      if (!oldest.done) shaderCache.delete(oldest.value)
    }
    return url
  } catch {
    // A blocked 2D canvas made the upstream implementation throw here.
    return null
  }
}

export async function resolveDisplacementHref(mode: GlassMode, width: number, height: number): Promise<string> {
  if (mode === 'shader') {
    const generated = generateShaderMap(width, height)
    if (generated) return generated
  }
  const baked = await loadBaked()
  return baked[BAKED_KEYS[mode] ?? 'displacementMap']
}

export function clearDisplacementCache(): void {
  shaderCache.clear()
  bakedLoader = null
}
