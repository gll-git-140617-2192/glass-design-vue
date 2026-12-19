/**
 * Pixel truth for the A/B lab: screenshot the reference React component and the
 * Vue port at the same anchor over the same backdrop, then measure the delta.
 *
 * Unit tests cannot answer "does it look like the original" — only this can.
 *
 *   npm run lab:diff
 *   npm run lab:diff
 *   npm run lab:diff -- --cases '[{"scenario":"button","mode":"polar","state":"hover"}]'
 *   npm run lab:diff -- --params '{"displacementScale":60}'
 */
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { freeCdpPort, freeHttpPort } from './free-port.mjs'

const PORT = await freeHttpPort(Number(process.env.GD_PORT ?? 5188))
const DEBUG_PORT = await freeCdpPort(Number(process.env.GD_CDP_PORT ?? 9344))
const ORIGIN = `http://localhost:${PORT}/`
const OUT = new URL('../lab/out/', import.meta.url).pathname

const argv = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`)
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback
}
const SHOT_WAIT = Number(arg('wait', 500))
/** Overrides applied to every case, e.g. --params '{"saturation":220}' */
const EXTRA = JSON.parse(arg('params', '{}'))

/**
 * A case is one screenshot pair: showcase tab, displacement mode, cursor state.
 * The reference only paints its hover layers when onClick exists, and only darkens
 * the frost when overLight is on, so resting-card alone would hide half the port.
 */
const CASES = JSON.parse(
  arg(
    'cases',
    JSON.stringify([
      { scenario: 'card', mode: 'standard', state: 'rest' },
      { scenario: 'card', mode: 'standard', state: 'hover' },
      { scenario: 'card', mode: 'standard', state: 'press' },
      { scenario: 'card', mode: 'standard', state: 'rest', overLight: true },
      { scenario: 'button', mode: 'standard', state: 'hover' },
      { scenario: 'button', mode: 'standard', state: 'press' },
      { scenario: 'card', mode: 'polar', state: 'rest' },
      { scenario: 'card', mode: 'prominent', state: 'rest' },
      { scenario: 'card', mode: 'shader', state: 'rest' },
    ]),
  ),
)

const children = []
const launch = (command, args) => {
  const child = spawn(command, args, { stdio: 'ignore' })
  child.on('error', () => {})
  children.push(child)
}
const shutdown = (code) => {
  for (const c of children) {
    try {
      c.kill('SIGKILL')
    } catch {
      /* already gone */
    }
  }
  process.exit(code)
}
const ready = async (probe, ms) => {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await probe().catch(() => false)) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms))

const CHROME =
  arg('chrome', '') ||
  [
    process.env.CHROME_PATH,
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ].filter(Boolean).find(existsSync)

if (!CHROME) {
  console.error('No Chromium found. Pass --chrome /path/to/chrome')
  shutdown(1)
}

launch(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'lab', '--port', String(PORT), '--strictPort'])
if (!(await ready(() => fetch(ORIGIN).then((r) => r.ok), 40000))) {
  console.error(`Lab never came up on ${ORIGIN}`)
  shutdown(1)
}

launch(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${process.env.TMPDIR ?? '/tmp'}/glass-lab-${DEBUG_PORT}`,
  '--no-first-run',
  '--force-device-scale-factor=1',
  '--hide-scrollbars',
  '--window-size=1280,620',
  'about:blank',
])
if (
  !(await ready(
    () =>
      fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`)
        .then((r) => r.json())
        .then((l) => l.some((t) => t.type === 'page')),
    20000,
  ))
) {
  console.error('CDP endpoint never opened.')
  shutdown(1)
}

const page = (await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json())).find((t) => t.type === 'page')
const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((res, rej) => {
  ws.addEventListener('open', res, { once: true })
  ws.addEventListener('error', rej, { once: true })
})

let seq = 0
const pending = new Map()
const errors = []
ws.addEventListener('message', (evt) => {
  const msg = JSON.parse(evt.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) reject(new Error(JSON.stringify(msg.error)))
    else resolve(msg.result)
  }
  if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.exception?.description ?? 'exception')
})
const send = (method, params = {}) => {
  const id = ++seq
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}
const evaluate = async (expression) => {
  const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? 'eval threw')
  return out.result.value
}
const frames = (n = 3) =>
  evaluate(
    `new Promise(r=>{let k=${n};const s=()=>{if(--k)requestAnimationFrame(s);else r(null)};requestAnimationFrame(s)})`,
  )

await send('Runtime.enable')
await send('Page.enable')
await send('Page.navigate', { url: ORIGIN })
await nap(1800)
await frames(2)

mkdirSync(OUT, { recursive: true })

/** Mean absolute channel delta over the glass box, split into flat middle vs rim band. */
await evaluate(`window.__diff = async (aUrl, bUrl, box) => {
  const load = (d) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = d })
  const A = await load(aUrl), B = await load(bUrl)
  const px = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0); return g.getImageData(0, 0, c.width, c.height).data }
  const a = px(A), b = px(B), w = A.width
  const RIM = 16
  const chroma = (D, i) => Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2])
  const pass = (sx, sy) => {
    const acc = { all: [0, 0], core: [0, 0], rim: [0, 0], chromaA: [0, 0], chromaB: [0, 0] }
    for (let y = box.y; y < box.y + box.height; y++) {
      for (let x = box.x; x < box.x + box.width; x++) {
        const i = (y * w + x) * 4
        const j = ((y + sy) * w + x + sx) * 4
        if (i + 3 >= a.length || j + 3 >= b.length) continue
        const d = (Math.abs(a[i] - b[j]) + Math.abs(a[i + 1] - b[j + 1]) + Math.abs(a[i + 2] - b[j + 2])) / 3
        const edge = Math.min(x - box.x, y - box.y, box.x + box.width - 1 - x, box.y + box.height - 1 - y)
        acc.all[0] += d; acc.all[1]++
        if (edge < RIM) { acc.rim[0] += d; acc.rim[1]++ } else { acc.core[0] += d; acc.core[1]++ }
        if (!sx && !sy) { acc.chromaA[0] += chroma(a, i); acc.chromaA[1]++; acc.chromaB[0] += chroma(b, i); acc.chromaB[1]++ }
      }
    }
    const avg = (t) => +(t[0] / Math.max(1, t[1])).toFixed(2)
    return { all: avg(acc.all), core: avg(acc.core), rim: avg(acc.rim), px: acc.all[1],
      chromaReact: avg(acc.chromaA), chromaVue: avg(acc.chromaB) }
  }
  // A sub-pixel box offset between the implementations shifts high-contrast text
  // without any effect being wrong, so report the best of the ±1 px passes too.
  const mid = pass(0, 0)
  let best = [0, 0, mid]
  for (const sx of [-1, 0, 1]) {
    for (const sy of [-1, 0, 1]) {
      const r = pass(sx, sy)
      if (r.core < best[2].core) best = [sx, sy, r]
    }
  }
  return { ...mid, coreShift: best[2].core, rimShift: best[2].rim, dxShift: best[0], dyShift: best[1] }
}`)

const rows = []
/** Debug hook: inject CSS so a single suspect rule can be toggled between runs. */
const css = arg('css', '')
if (css) await evaluate(`(() => { const s = document.createElement('style'); s.textContent = ${JSON.stringify(css)}; document.head.append(s) })()`)
const sceneBox = await evaluate(`(() => { const r = document.querySelector('.scene').getBoundingClientRect()
  return { x: Math.round(r.left + scrollX), y: Math.round(r.top + scrollY), width: Math.round(r.width), height: Math.round(r.height) } })()`)

await evaluate('window.__lab.freeze()')

const mouse = (type, x, y, button = 'none') =>
  send('Input.dispatchMouseEvent', { type, x, y, button, clickCount: type === 'mousePressed' || type === 'mouseReleased' ? 1 : 0 })

async function shoot(which, state) {
  await evaluate(`window.__lab.show('${which}')`)
  await frames(2)
  // Only the reference needs the nudge — it measures its box on mount and on
  // resize, so a scenario switch leaves its rings sized for the previous case.
  // Never fire it while it is hidden: it would measure 0x0 and its shader
  // generator throws on that. The port uses a ResizeObserver and needs nothing.
  if (which === 'react') await evaluate('window.dispatchEvent(new Event("resize"))')
  await frames(2)
  const at = await evaluate('window.__lab.point(0.82, 0.26)')
  // Park the cursor outside both mounts so :hover and the pointer offset reset.
  await mouse('mouseMoved', 6, 6)
  if (state !== 'rest') {
    await mouse('mouseMoved', at.x, at.y)
    if (state === 'press') await mouse('mousePressed', at.x, at.y)
  }
  await frames(3)
  await nap(SHOT_WAIT)
  await frames(2)
  const box = await evaluate('window.__lab.box()')
  // The stretch is the hover state's main visual, so report it next to the delta.
  const tf = await evaluate(
    `(() => { const el = document.querySelector(${JSON.stringify(which === 'vue' ? '#vue-mount .gd-glass' : '#react-mount .glass')})
      const m = el && getComputedStyle(el).transform
      return m && m !== 'none' ? m.replace(/^matrix\\(|\\)$/g, '').split(',').slice(0, 4).map((v) => (+v).toFixed(3)).join(' ') : 'none' })()`,
  )
  const data = (await send('Page.captureScreenshot', { format: 'png', clip: { ...sceneBox, scale: 1 } })).data
  if (state === 'press') await mouse('mouseReleased', at.x, at.y)
  await mouse('mouseMoved', 6, 6)
  return { box, data, tf }
}

for (const [i, c] of CASES.entries()) {
  const label = `${i}-${c.scenario}-${c.mode}-${c.state}${c.overLight ? '-light' : ''}`
  console.log('case', label)
  // Show both first: the reference generates its shader map from the box it can
  // measure right now, and a hidden mount measures 0x0, which throws inside it.
  await evaluate(`window.__lab.show('both')`)
  await evaluate(`window.__lab.set(${JSON.stringify({ ...EXTRA, ...c, overLight: Boolean(c.overLight) })})`)
  await frames(2)
  // The reference sizes its decoration layers on mount and on window resize only,
  // so without a nudge a scenario switch leaves the card's 352x168 rings painted
  // over the button. Same hook a real page would trigger.
  await evaluate('window.dispatchEvent(new Event("resize"))')
  await nap(c.mode === 'shader' ? 1600 : SHOT_WAIT)
  await frames(3)

  try {
    const react = await shoot('react', c.state)
    const vue = await shoot('vue', c.state)
    const delta = await evaluate(
      `window.__diff('data:image/png;base64,${react.data}','data:image/png;base64,${vue.data}',${JSON.stringify(react.box)})`,
    )
    writeFileSync(`${OUT}${label}.react.png`, Buffer.from(react.data, 'base64'))
    writeFileSync(`${OUT}${label}.vue.png`, Buffer.from(vue.data, 'base64'))
    // Same clip box for both shots, so an offset between the two boxes is a layout
    // bug and not a paint difference — say which before blaming the pixels.
    const off = { dx: vue.box.x - react.box.x, dy: vue.box.y - react.box.y, dw: vue.box.width - react.box.width, dh: vue.box.height - react.box.height }
    rows.push({ case: label, size: `${react.box.width}x${react.box.height}`, ...delta, ...off, tfReact: react.tf, tfVue: vue.tf })
  } catch (failure) {
    /* One broken case must not cost the whole matrix — say which side vanished instead. */
    const where = await evaluate(
      `({ react: !!document.querySelector('#react-mount .glass'), vue: !!document.querySelector('#vue-mount .gd-surface'), head: (document.querySelector('#react-mount') || {}).innerHTML?.slice(0, 160) })`,
    ).catch(() => null)
    rows.push({ case: label, error: String(failure.message).split('\n')[0], where: JSON.stringify(where) })
  }
}

console.table(rows)
console.log(errors.length ? `runtime errors: ${errors.slice(0, 4).join(' | ')}` : 'no runtime errors')
const worst = Math.max(...rows.map((r) => r.rim ?? 0))
const worstCore = Math.max(...rows.map((r) => r.coreShift ?? 0))
console.log(`\nworst rim delta = ${worst} · worst shifted core = ${worstCore}   (0 = indistinguishable · >8 = visibly different)`)
console.log(`images in ${OUT}`)
ws.close()
shutdown(0)
