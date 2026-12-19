import { buildFilterMarkup } from '../engine/filter'
import { createGlassSurface, type GlassSurfaceHandle } from '../core/surface'
import { saturateVar } from '../tokens'
import type { GlassMode } from '../types'
import type { Directive } from 'vue'

export interface GlassDirectiveValue {
  mode?: GlassMode
  /** Only overrides the element's own background when it is fully opaque. */
  tint?: string
  rim?: string
  blur?: string
  saturate?: string | number
  radius?: number
  elasticity?: number
  displacementScale?: number
  aberration?: number
  interactive?: boolean
  /** Heavy dark frost for light backdrops, as in the reference showcase. */
  overLight?: boolean
  mouseContainer?: HTMLElement | null
}

interface Entry {
  surface: GlassSurfaceHandle
  layers: HTMLElement[]
  filterGroup: SVGGElement
  href: string
  value: GlassDirectiveValue
  restored: Array<[property: string, value: string]>
}

const SVG_NS = 'http://www.w3.org/2000/svg'
const registry = new WeakMap<HTMLElement, Entry>()

/** Inline overrides that live on the element rather than in a wrapper. */
const VARS: Array<[keyof GlassDirectiveValue, string, (v: never) => string]> = [
  ['tint', '--gd-tint', String],
  ['rim', '--gd-rim', String],
  ['blur', '--gd-blur', String],
  ['saturate', '--gd-saturate', saturateVar],
  ['radius', '--gd-radius', (v: number) => `${v}px`],
]

let sharedDefs: SVGSVGElement | null = null

function defsHost(): SVGSVGElement {
  if (sharedDefs?.isConnected) return sharedDefs
  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('class', 'gd-defs--shared')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden'
  document.body.appendChild(svg)
  sharedDefs = svg
  return svg
}

function isOpaque(el: HTMLElement): boolean {
  const { backgroundColor, backgroundImage } = getComputedStyle(el)
  // jsdom and older engines report an empty string rather than "none".
  if (backgroundImage && backgroundImage !== 'none') return false
  if (backgroundColor === 'transparent') return false
  const channels = backgroundColor.match(/rgba?\(([^)]+)\)/)?.[1]
  if (!channels) return true
  const parts = channels.split(/[\s,/]+/).filter(Boolean)
  return parts.length < 4 || Number(parts[3]) > 0.95
}

function layer(className: string): HTMLSpanElement {
  const span = document.createElement('span')
  span.className = className
  span.setAttribute('aria-hidden', 'true')
  span.dataset.glassLayer = ''
  return span
}

function own(el: HTMLElement, entry: Entry, property: string, value: string): void {
  if (!entry.restored.some(([saved]) => saved === property)) {
    entry.restored.push([property, el.style.getPropertyValue(property)])
  }
  el.style.setProperty(property, value)
}

function keyOf(value: GlassDirectiveValue): string {
  return VARS.map(([key, , wrap]) => {
    const raw = value[key]
    return raw == null ? '' : wrap(raw as never)
  }).join('|')
}

function paintFilter(el: HTMLElement, entry: Entry): void {
  const value = entry.value
  // A light backdrop washes the displacement out, so the reference halves it.
  const scale = (value.displacementScale ?? 70) * (value.overLight ? 0.5 : 1)
  const aberration = value.aberration ?? 2
  entry.filterGroup.innerHTML = entry.href
    ? buildFilterMarkup({
        id: entry.surface.id,
        href: entry.href,
        scale,
        aberration,
        mode: value.mode ?? 'standard',
      })
    : ''
  el.style.setProperty('--gd-refract', entry.href && entry.surface.tier === 1 ? `url(#${entry.surface.id})` : 'none')
}

function syncVars(el: HTMLElement, entry: Entry): void {
  for (const [prop, variable, wrap] of VARS) {
    const value = entry.value[prop]
    if (value == null) continue
    own(el, entry, variable, wrap(value as never))
  }
  if (entry.value.radius != null) {
    own(el, entry, 'border-radius', `${entry.value.radius}px`)
  }
  el.classList.toggle('gd-host--interactive', Boolean(entry.value.interactive))
  el.classList.toggle('gd-host--elastic', entry.value.elasticity != null)
  el.classList.toggle('gd-host--light', Boolean(entry.value.overLight))
}

function apply(el: HTMLElement, value: GlassDirectiveValue): void {
  const entry = registry.get(el)

  if (entry) {
    const structureChanged = keyOf(value) !== keyOf(entry.value)
    const modeChanged = value.mode !== entry.value.mode
    const elasticityChanged = value.elasticity !== entry.value.elasticity
    const lightChanged = value.overLight !== entry.value.overLight
    entry.value = value
    if (elasticityChanged && value.elasticity !== undefined) entry.surface.setElasticity(value.elasticity)
    if (structureChanged || lightChanged) syncVars(el, entry)
    if (modeChanged) {
      el.dataset.glassMode = value.mode ?? 'standard'
      entry.surface.setMode(value.mode ?? 'standard')
    }
    if (structureChanged || modeChanged || lightChanged) paintFilter(el, entry)
    return
  }

  const created: Entry = {
    surface: null as unknown as GlassSurfaceHandle,
    layers: [],
    filterGroup: document.createElementNS(SVG_NS, 'g'),
    href: '',
    value,
    restored: [],
  }
  registry.set(el, created)

  created.surface = createGlassSurface(el, {
    mode: value.mode,
    mouseContainer: value.mouseContainer ?? null,
    elasticity: value.elasticity,
    onHref: (href) => {
      created.href = href
      paintFilter(el, created)
    },
  })

  defsHost().appendChild(created.filterGroup)

  const position = getComputedStyle(el).position
  // Partial cascade implementations report an empty string for unset positions.
  if (!position || position === 'static') {
    own(el, created, 'position', 'relative')
  }
  if (isOpaque(el)) {
    own(el, created, 'background-color', 'transparent')
  }
  syncVars(el, created)

  const classNames = [
    'gd-warp',
    'gd-rim',
    'gd-sheen',
    ...(value.interactive ? ['gd-hover gd-hover--top', 'gd-hover gd-hover--press', 'gd-hover gd-hover--bloom'] : []),
  ]
  // Reverse prepend so the decoration layers land in paint order. The host is
  // already the glass box, so unlike the component there is no wrapper between
  // it and the frost — which is why its rings cannot blend here.
  for (const className of [...classNames].reverse()) {
    const node = layer(className)
    el.prepend(node)
    created.layers.push(node)
  }

  el.classList.add('gd-host')
  el.dataset.glassMode = value.mode ?? 'standard'
  paintFilter(el, created)
}

function release(el: HTMLElement): void {
  const entry = registry.get(el)
  if (!entry) return
  entry.surface.destroy()
  entry.layers.forEach((node) => node.remove())
  entry.filterGroup.remove()
  for (const [property, value] of entry.restored) {
    if (value) el.style.setProperty(property, value)
    else el.style.removeProperty(property)
  }
  el.style.removeProperty('--gd-refract')
  el.classList.remove('gd-host', 'gd-host--interactive', 'gd-host--elastic', 'gd-host--light')
  delete el.dataset.glassMode
  registry.delete(el)
}

/**
 * Puts liquid glass on markup you already own — no wrapper element, so the
 * author's box model and scoped selectors survive.
 */
export const vGlass: Directive<HTMLElement, GlassDirectiveValue | undefined> = {
  mounted(el, binding) {
    apply(el, binding.value ?? {})
  },
  updated(el, binding) {
    apply(el, binding.value ?? {})
  },
  unmounted(el) {
    release(el)
  },
}
