/* Does a mix-blend-mode decoration layer kill the backdrop-filter of the glass
   next to it? The afternoon's conclusion was "yes", which forced every ring to
   lose its blend mode. This probe tests where the layer sits, not whether. */
import { buildFilterMarkup } from '../src/engine/filter'
import { displacementMap } from '../reference/displacement-maps'

const CASES = [
  ['1 control — no blend layer at all', 'flat', ''],
  ['2 rings INSIDE glass, glass isolated', 'flat-iso', 'child'],
  ['3 rings sibling of glass, wrapper isolated', 'iso', 'sibling'],
  ['4 rings sibling of glass, wrapper transformed', 'transform', 'sibling'],
  ['5 rings sibling of glass, plain wrapper', 'flat', 'sibling'],
] as const

const style = document.createElement('style')
style.textContent = `
  [data-m="hidden"] .warp{display:none !important}
  [data-m="nofilter"] .warp{filter:none !important}
  [data-m="norings"] .ring{display:none !important}
`
document.head.append(style)

const rows = document.getElementById('rows')!

CASES.forEach(([label, wrapClass, where], i) => {
  const n = i + 1
  const id = `probe-f${n}`
  const defs = `<svg class="defs"><defs>${buildFilterMarkup({ id, href: displacementMap, scale: 100, aberration: 2, mode: 'standard' })}</defs></svg>`
  const warp = `${defs}<span class="warp" style="filter:url(#${id})"></span>`
  const rings = `<span class="ring"></span><span class="ring overlay"></span>`
  const glass = `<div class="glass">${where === 'child' ? rings : ''}${warp}<span class="content">Case ${n}</span></div>`
  const wrapper = document.createElement('div')
  wrapper.className = `row`
  wrapper.innerHTML = `<div class="wrap-${wrapClass}" id="case-${n}" style="${wrapClass === 'flat-iso' ? 'position:absolute;isolation:isolate' : ''}">${where === 'sibling' ? `${glass}${rings}` : glass}</div><span class="tag">${label}</span>`
  // Case 5 wants a wrapper with no stacking context at all.
  if (wrapClass === 'flat') wrapper.querySelector(`#case-${n}`)!.setAttribute('style', 'position:absolute')
  if (wrapClass === 'flat-iso') wrapper.querySelector('.glass')!.style.isolation = 'isolate'
  rows.append(wrapper)
})

declare global {
  interface Window {
    __probe: { box: (n: number) => { x: number; y: number; width: number; height: number }; set: (n: number, m: string) => void }
  }
}

window.__probe = {
  box(n) {
    const el = document.querySelector(`#case-${n} .glass`)!
    const r = el.getBoundingClientRect()
    return { x: Math.round(r.left), y: Math.round(r.top + scrollY), width: Math.round(r.width), height: Math.round(r.height) }
  },
  set(n, m) {
    document.querySelector(`#case-${n}`)!.setAttribute('data-m', m)
  },
}
