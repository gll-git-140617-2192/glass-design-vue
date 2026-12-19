/* A/B lab: the vendored React original and the Vue port, same anchor, same
   backdrop, same props. Only one is visible at a time so the two screenshots
   differ only by the implementation under test. */
import { StrictMode, createElement, useSyncExternalStore } from 'react'
import { createRoot } from 'react-dom/client'
import { createApp, h, reactive } from 'vue'
import LiquidGlassReact from '../reference/LiquidGlass.reference'
import GlassSurface from '../src/core/GlassSurface.vue'
import '../styles/glass.css'
import './scene.css'

type Mode = 'standard' | 'polar' | 'prominent' | 'shader'
type Scenario = 'card' | 'button'

interface Params {
  scenario: Scenario
  displacementScale: number
  blurAmount: number
  saturation: number
  aberrationIntensity: number
  elasticity: number
  cornerRadius: number
  overLight: boolean
  mode: Mode
}

/* The showcase ships two presets, and only the button carries onClick — which is
   what makes the reference render its three hover layers at all. */
const SCENARIOS: Record<Scenario, Omit<Params, 'scenario' | 'mode' | 'overLight'>> = {
  card: { displacementScale: 100, blurAmount: 0.5, saturation: 140, aberrationIntensity: 2, elasticity: 0, cornerRadius: 32 },
  button: { displacementScale: 64, blurAmount: 0.1, saturation: 130, aberrationIntensity: 2, elasticity: 0.35, cornerRadius: 100 },
}

const PADDING: Record<Scenario, string> = { card: '24px 32px', button: '8px 16px' }

/* Demo page defaults for the "User Info Card" tab, so the numbers line up with
   what the reference showcase actually renders. */
const state = reactive<Params>({
  scenario: 'card',
  mode: 'standard',
  overLight: false,
  ...SCENARIOS.card,
})

const listeners = new Set<() => void>()
let version = 0

function commit(): void {
  version++
  for (const fn of listeners) fn()
}

function subscribe(fn: () => void): () => void {
  listeners.add(fn)
  return () => listeners.delete(fn)
}

const CONTENT: Record<Scenario, string> = {
  card: `
  <div style="width:288px">
    <div style="font-size:20px;font-weight:600;margin-bottom:16px">User Info</div>
    <div style="display:flex;gap:12px;align-items:center">
      <div style="width:48px;height:48px;border-radius:50%;background:rgba(0,0,0,.1);display:flex;align-items:center;justify-content:center;font-weight:600">JD</div>
      <div>
        <div style="font-weight:500">John Doe</div>
        <div style="font-size:14px">Software Engineer</div>
      </div>
    </div>
    <div style="margin-top:8px;font-size:14px">john.doe@example.com &middot; San Francisco, CA</div>
  </div>`,
  button: `<div style="font-weight:500">Log Out</div>`,
}

/* Upstream's own content layer applies `500 20px/1 system-ui` + text-shadow; the
   port has to land on the same glyphs for a pixel diff to mean anything, so the
   React node mirrors it and the Vue side repeats the font only. */
function content(scenario: Scenario): ReturnType<typeof createElement> {
  return createElement('div', { dangerouslySetInnerHTML: { __html: CONTENT[scenario] } })
}

function ReactSide(): ReturnType<typeof createElement> {
  useSyncExternalStore(subscribe, () => version)
  return createElement(LiquidGlassReact, {
    ...state,
    padding: PADDING[state.scenario],
    onClick: state.scenario === 'button' ? () => {} : undefined,
    style: { position: 'absolute', top: 0, left: 0 },
  } as never, content(state.scenario))
}

function VueSide() {
  const app = createApp({
    setup: () => () =>
      h(
        // A zero-size grid anchored on the scene point centres the glass without a
        // transform: a transformed ancestor would become the group the blended rings
        // isolate in, and the frost inside it would sample an empty backdrop.
        'div',
        { style: 'position:absolute;top:0;left:0;width:0;height:0;display:grid;grid-template:0/0;place-items:center' },
        [
          h(
            GlassSurface,
            {
              mode: state.mode,
              radius: state.cornerRadius,
              padding: PADDING[state.scenario],
              // The component adds the overLight increment itself; pass the base.
              blur: `${4 + state.blurAmount * 32}px`,
              saturate: `${state.saturation}%`,
              displacementScale: state.displacementScale,
              aberration: state.aberrationIntensity,
              elasticity: state.elasticity,
              interactive: state.scenario === 'button',
              overLight: state.overLight,
            },
            {
              default: () => h('div', { style: 'font:500 20px/1 system-ui', innerHTML: CONTENT[state.scenario] }),
            },
          ),
        ],
      ),
  })
  app.mount(document.getElementById('vue-mount')!)
  return app
}

createRoot(document.getElementById('react-mount')!).render(
  createElement(StrictMode, null, createElement(ReactSide)),
)
const vueApp = VueSide()

/* ------------------------------- controls ------------------------------- */

const panel = document.getElementById('panel')!

/** Switching scenario also loads that showcase tab's own defaults. */
function set(patch: Partial<Params>): void {
  if (patch.scenario && patch.scenario !== state.scenario) Object.assign(state, SCENARIOS[patch.scenario])
  Object.assign(state, patch)
  for (const input of panel.querySelectorAll<HTMLInputElement>('input[type=range]')) {
    input.value = String(state[input.dataset.key as keyof Params])
    input.closest('.ctrl')!.querySelector('.ctrl__value')!.textContent = input.value
  }
  for (const el of panel.querySelectorAll('button[data-scenario]')) {
    el.setAttribute('aria-pressed', String(el.dataset.scenario === state.scenario))
  }
  commit()
}

const RANGES: Array<[keyof Params, string, number, number, number]> = [
  ['displacementScale', 'Displacement', 0, 200, 1],
  ['blurAmount', 'Blur', 0, 1, 0.01],
  ['saturation', 'Saturate', 100, 300, 10],
  ['aberrationIntensity', 'Aberration', 0, 20, 1],
  ['elasticity', 'Elasticity', 0, 1, 0.05],
  ['cornerRadius', 'Radius', 0, 100, 1],
]

panel.innerHTML = `<h1>Params</h1>`

for (const [key, label, min, max, step] of RANGES) {
  const row = document.createElement('div')
  row.className = 'ctrl'
  row.innerHTML = `<div class="ctrl__row"><span>${label}</span><span class="ctrl__value"></span></div>`
  const input = document.createElement('input')
  input.type = 'range'
  input.min = String(min)
  input.max = String(max)
  input.step = String(step)
  input.value = String(state[key])
  input.dataset.key = key
  const out = row.querySelector('.ctrl__value')!
  out.textContent = String(state[key])
  input.addEventListener('input', () => {
    state[key] = Number(input.value) as never
    out.textContent = input.value
    commit()
  })
  row.append(input)
  panel.append(row)
}

const modes = document.createElement('div')
modes.className = 'modes'
for (const mode of ['standard', 'polar', 'prominent', 'shader'] satisfies Mode[]) {
  const b = document.createElement('button')
  b.textContent = mode
  b.dataset.mode = b.textContent
  b.setAttribute('aria-pressed', String(state.mode === mode))
  b.addEventListener('click', () => {
    state.mode = mode
    for (const el of modes.querySelectorAll('button')) el.setAttribute('aria-pressed', String(el.textContent === mode))
    commit()
  })
  modes.append(b)
}
panel.append(document.createElement('br'), modes)

const scenarios = document.createElement('div')
scenarios.className = 'modes'
for (const scenario of ['card', 'button'] satisfies Scenario[]) {
  const b = document.createElement('button')
  b.textContent = scenario
  b.dataset.scenario = scenario
  b.setAttribute('aria-pressed', String(state.scenario === scenario))
  b.addEventListener('click', () => {
    set({ scenario })
  })
  scenarios.append(b)
}
panel.append(scenarios)

const light = document.createElement('label')
light.innerHTML = `<input type="checkbox"> overLight`
light.querySelector('input')!.addEventListener('change', (e) => {
  state.overLight = (e.target as HTMLInputElement).checked
  commit()
})
panel.append(light)

const verdict = document.createElement('div')
verdict.id = 'verdict'
verdict.textContent = 'waiting for diff run…'
panel.append(verdict)

/* ----------------------------- measurement API ---------------------------- */
/* The CDP driver toggles visibility by attribute so it can screenshot the same
   rect twice with nothing else on the page changing. */
const reactMount = document.getElementById('react-mount')!
const vueMount = document.getElementById('vue-mount')!

let visible: 'react' | 'vue' | 'both' = 'both'

function show(which: 'react' | 'vue' | 'both'): void {
  visible = which
  // The `hidden` attribute, not `visibility`: a `visibility: hidden` subtree keeps
  // its composited backdrop-filter layers, and the other implementation's frost
  // then paints over the capture. Unlaid-out is what the screenshot needs.
  reactMount.toggleAttribute('hidden', which !== 'react' && which !== 'both')
  vueMount.toggleAttribute('hidden', which !== 'vue' && which !== 'both')
}

/** The box of whichever implementation is on screen — measurement anchors use it. */
function glassEl(): Element {
  // `.gd-glass` is the port's counterpart of `.glass`: the transformed box the
  // elastic stretch scales, not the untransformed surface root.
  const selector = visible === 'vue' ? '#vue-mount .gd-glass' : '#react-mount .glass'
  return document.querySelector(selector) ?? document.querySelector('#react-mount .glass')!
}

declare global {
  interface Window {
    __lab: {
      show: typeof show
      set: (patch: Partial<Params>) => void
      get: () => Params
      freeze: () => void
      verdict: (text: string, bad?: boolean) => void
      box: () => { x: number; y: number; width: number; height: number }
      point: (fx: number, fy: number) => { x: number; y: number }
    }
  }
}

window.__lab = {
  show,
  set,
  get: () => ({ ...state }),
  /** Transitions would let the two shots drift apart in time. */
  freeze() {
    const s = document.createElement('style')
    s.textContent = '*,*::before,*::after{transition:none !important;animation:none !important}'
    document.head.append(s)
  },
  verdict(text, bad = false) {
    verdict.textContent = text
    verdict.classList.toggle('bad', bad)
  },
  box() {
    const r = glassEl().getBoundingClientRect()
    const scene = document.querySelector('.scene')!.getBoundingClientRect()
    return {
      x: Math.round(r.left - scene.left),
      y: Math.round(r.top - scene.top),
      width: Math.round(r.width),
      height: Math.round(r.height),
    }
  },
  /** Viewport coordinates for Input.dispatchMouseEvent, which has to land on the visible impl. */
  point(fx: number, fy: number) {
    const r = glassEl().getBoundingClientRect()
    return { x: Math.round(r.left + r.width * fx), y: Math.round(r.top + r.height * fy) }
  },
}

show('both')

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    vueApp.unmount()
  })
}
