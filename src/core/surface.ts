import { resolveDisplacementHref } from '../engine/registry'
import { applyTier, detectTier, prefersReducedMotion } from '../probes/tier'
import type { GlassMode, GlassTier } from '../types'

export interface GlassOptions {
  mode?: GlassMode
  /** Track the pointer across a larger area than the surface itself. */
  mouseContainer?: HTMLElement | null
  elasticity?: number
  /** Fired when a displacement map becomes available (tier 1 only). */
  onHref?: (href: string) => void
}

const ACTIVATION_ZONE = 200
const STRETCH_TRAVEL = 300
const QUANTUM = 4

let instances = 0

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function roundSize(value: number): number {
  return Math.max(1, Math.round(value / QUANTUM) * QUANTUM)
}

/**
 * Owns everything that has to run per frame — measurement, pointer tracking,
 * elastic response — and writes the result as CSS custom properties.
 * Nothing here touches the render queue, so a moving cursor costs no re-render.
 */
export function createGlassSurface(el: HTMLElement, options: GlassOptions = {}) {
  const id = `gd${++instances}`
  const tier: GlassTier = detectTier()
  let elasticity = options.elasticity ?? 0.15
  const motion = { allowed: !prefersReducedMotion() }

  let width = 0
  let height = 0
  let rect: DOMRect | null = null
  let trackRect: DOMRect | null = null
  let pointer = { x: 0, y: 0 }
  let offset = { x: 0, y: 0 }
  let frame = 0
  let destroyed = false
  let quantized = ''
  let pointerTarget: HTMLElement | null = null

  applyTier(tier)

  const measure = () => {
    if (destroyed) return
    rect = el.getBoundingClientRect()
    const area = options.mouseContainer ?? el
    trackRect = area === el ? rect : (area?.getBoundingClientRect() ?? rect)
    trackPointer(area)
    width = rect.width
    height = rect.height
    paint()
    requestHref()
  }

  /** Tracking the container, not the surface, is what lets the glass react before the cursor arrives. */
  const trackPointer = (area: HTMLElement) => {
    if (pointerTarget === area) return
    untrackPointer()
    pointerTarget = area
    area.addEventListener('pointermove', onPointerMove)
    area.addEventListener('pointerleave', onPointerLeave)
  }

  const untrackPointer = () => {
    if (!pointerTarget) return
    pointerTarget.removeEventListener('pointermove', onPointerMove)
    pointerTarget.removeEventListener('pointerleave', onPointerLeave)
    pointerTarget = null
  }

  const scheduleMeasure = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      measure()
    })
  }

  const requestHref = () => {
    // Outside Chromium the displacement pass paints nothing, so never load it.
    if (tier !== 1) return options.onHref?.('')
    if (!width || !height) return
    const key = `${roundSize(width)}x${roundSize(height)}:${options.mode ?? 'standard'}`
    if (key === quantized) return
    quantized = key
    void resolveDisplacementHref(options.mode ?? 'standard', width, height).then((href) => {
      if (!destroyed) options.onHref?.(href)
    })
  }

  const paintLater = () => {
    if (frame) return
    frame = requestAnimationFrame(() => {
      frame = 0
      paint()
    })
  }

  const onPointerMove = (event: PointerEvent) => {
    if (event.pointerType === 'touch' || !trackRect || !trackRect.width) return
    pointer = { x: event.clientX, y: event.clientY }
    offset = {
      x: clamp(((event.clientX - (trackRect.left + trackRect.width / 2)) / trackRect.width) * 100, -50, 50),
      y: clamp(((event.clientY - (trackRect.top + trackRect.height / 2)) / trackRect.height) * 100, -50, 50),
    }
    paintLater()
  }

  const onPointerLeave = () => {
    offset = { x: 0, y: 0 }
    paintLater()
  }

  const onMotionChange = (event: MediaQueryListEvent) => {
    motion.allowed = !event.matches
    paint()
  }

  const write = (name: string, value: string) => el.style.setProperty(name, value)

  function paint() {
    const elastic = rect && motion.allowed && elasticity > 0 ? elasticResponse() : null
    write('--gd-w', `${width.toFixed(2)}px`)
    write('--gd-h', `${height.toFixed(2)}px`)
    write('--gd-ox', offset.x.toFixed(2))
    write('--gd-oy', offset.y.toFixed(2))
    write('--gd-tx', `${(elastic?.tx ?? 0).toFixed(2)}px`)
    write('--gd-ty', `${(elastic?.ty ?? 0).toFixed(2)}px`)
    write('--gd-sx', (elastic?.sx ?? 1).toFixed(4))
    write('--gd-sy', (elastic?.sy ?? 1).toFixed(4))
    const [soft, strong] = sheenPair()
    write('--gd-sheen', soft)
    write('--gd-sheen-strong', strong)
  }

  /** Ported from liquid-glass-react's directional stretch. */
  function elasticResponse() {
    if (!rect) return null
    const dx = pointer.x - (rect.left + rect.width / 2)
    const dy = pointer.y - (rect.top + rect.height / 2)
    const edgeDistance = Math.hypot(Math.max(0, Math.abs(dx) - width / 2), Math.max(0, Math.abs(dy) - height / 2))
    if (edgeDistance > ACTIVATION_ZONE) return null

    const travel = Math.hypot(dx, dy)
    if (travel === 0) return null

    const fade = 1 - edgeDistance / ACTIVATION_ZONE
    const intensity = Math.min(travel / STRETCH_TRAVEL, 1) * elasticity * fade
    const nx = Math.abs(dx) / travel
    const ny = Math.abs(dy) / travel

    return {
      sx: clamp(1 + nx * intensity * 0.3 - ny * intensity * 0.15, 0.8, 2),
      sy: clamp(1 + ny * intensity * 0.3 - nx * intensity * 0.15, 0.8, 2),
      tx: dx * elasticity * 0.1 * fade,
      ty: dy * elasticity * 0.1 * fade,
    }
  }

  /**
   * The rim highlight sweeps with the cursor. The reference paints the same
   * gradient twice with different alphas — a screen ring and an overlay ring —
   * and stops are clamped on one side only (max 10 / min 90).
   */
  function sheenPair(): [string, string] {
    const angle = (135 + offset.x * 1.2).toFixed(1)
    const stopA = Math.max(10, 33 + offset.y * 0.3).toFixed(1)
    const stopB = Math.min(90, 66 + offset.y * 0.4).toFixed(1)
    const soft = Math.abs(offset.x)
    const build = (base: number, peak: number) =>
      `linear-gradient(${angle}deg, rgba(255,255,255,0) 0%, rgba(255,255,255,${(base + soft * 0.008).toFixed(3)}) ${stopA}%, rgba(255,255,255,${(peak + soft * 0.012).toFixed(3)}) ${stopB}%, rgba(255,255,255,0) 100%)`
    return [build(0.12, 0.4), build(0.32, 0.6)]
  }

  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(scheduleMeasure) : null
  observer?.observe(el)
  window.addEventListener('scroll', scheduleMeasure, { passive: true })
  const media = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null
  media?.addEventListener('change', onMotionChange)
  measure()

  return {
    id,
    tier,
    el,
    /** Sizes lag one frame behind layout, so callers that emit SVG need them refreshed. */
    refresh: measure,
    setMode(mode: GlassMode) {
      if (options.mode === mode) return
      options.mode = mode
      quantized = ''
      requestHref()
    },
    setElasticity(value: number) {
      if (elasticity === value) return
      elasticity = value
      paint()
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      if (frame) cancelAnimationFrame(frame)
      observer?.disconnect()
      untrackPointer()
      window.removeEventListener('scroll', scheduleMeasure)
      media?.removeEventListener('change', onMotionChange)
    },
  }
}

export type GlassSurfaceHandle = ReturnType<typeof createGlassSurface>
