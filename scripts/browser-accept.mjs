/**
 * Real-browser acceptance. Unit tests run in jsdom, which cannot composite a
 * backdrop-filter or apply a tier selector, so the CSS contract is asserted
 * here instead: headless Chromium + CDP, no screenshots, DOM/CSSOM only.
 *
 *   npm run accept        # boots the playground and Chrome itself
 *   GD_CDP_PORT=9400 npm run accept
 */
import { spawn } from 'node:child_process'
import { freeCdpPort, freeHttpPort } from './free-port.mjs'

const PORT = await freeHttpPort(Number(process.env.GD_PORT ?? 5183))
const DEBUG_PORT = await freeCdpPort(Number(process.env.GD_CDP_PORT ?? 9333))
const ORIGIN = `http://localhost:${PORT}/`
const PAGE_TIMEOUT_MS = 2500

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  'google-chrome',
  'chromium',
  'chromium-browser',
].filter(Boolean)

const children = []

function launch(command, args) {
  const child = spawn(command, args, { stdio: 'ignore' })
  child.on('error', () => {})
  children.push(child)
  return child
}

function shutdown(code) {
  for (const child of children) {
    try {
      child.kill('SIGKILL')
    } catch {
      /* already gone */
    }
  }
  process.exit(code)
}

async function ready(probe, timeoutMs) {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    if (await probe().catch(() => false)) return true
    await new Promise((r) => setTimeout(r, 250))
  }
  return false
}

async function findChrome() {
  for (const candidate of CHROME_CANDIDATES) {
    if (candidate.startsWith('/') && !(await import('node:fs').then((fs) => fs.existsSync(candidate)))) continue
    const ok = await new Promise((resolve) => {
      const probe = spawn(candidate, ['--version'], { stdio: 'ignore' })
      probe.on('error', () => resolve(false))
      probe.on('close', (code) => resolve(code === 0))
    })
    if (ok) return candidate
  }
  return null
}

const chrome = await findChrome()
if (!chrome) {
  console.error('No Chromium-family browser found. Set CHROME_PATH and retry.')
  shutdown(1)
}

launch(process.execPath, [
  'node_modules/vite/bin/vite.js',
  '--mode',
  'playground',
  '--port',
  String(PORT),
  '--strictPort',
])
if (!(await ready(() => fetch(ORIGIN).then((r) => r.ok), 30000))) {
  console.error(`Playground never came up on ${ORIGIN}`)
  shutdown(1)
}

launch(chrome, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${process.env.TMPDIR ?? '/tmp'}/glass-design-accept-${DEBUG_PORT}`,
  '--no-first-run',
  // The pixel check compares a screenshot against CSS pixel coordinates.
  '--force-device-scale-factor=1',
  '--window-size=1280,900',
  'about:blank',
])
if (
  !(await ready(
    () => fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json()).then((list) => list.some((t) => t.type === 'page')),
    20000,
  ))
) {
  console.error('Chrome DevTools endpoint never opened.')
  shutdown(1)
}

const targets = await fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json())
const page = targets.find((t) => t.type === 'page')
if (!page) {
  console.error('Chrome exposed no page target over CDP.')
  shutdown(1)
}

const ws = new WebSocket(page.webSocketDebuggerUrl)
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true })
  ws.addEventListener('error', reject, { once: true })
})

let seq = 0
const pending = new Map()
const consoleErrors = []
ws.addEventListener('message', (evt) => {
  const msg = JSON.parse(evt.data)
  if (msg.id && pending.has(msg.id)) {
    const { resolve, reject } = pending.get(msg.id)
    pending.delete(msg.id)
    if (msg.error) reject(new Error(JSON.stringify(msg.error)))
    else resolve(msg.result)
  }
  if (msg.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(msg.params.exceptionDetails.exception?.description ?? 'exception')
  }
  if (msg.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(msg.params.type)) {
    consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '))
  }
})

function send(method, params = {}) {
  const id = ++seq
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((resolve, reject) => pending.set(id, { resolve, reject }))
}

async function evaluate(expression) {
  const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? 'eval threw')
  return out.result.value
}

const frames = (count = 2) =>
  evaluate(`new Promise(r => { let n = ${count}; const step = () => (--n ? requestAnimationFrame(step) : r(null)) ; requestAnimationFrame(step) })`)
const nap = (ms) => evaluate(`new Promise(r => setTimeout(r, ${ms}))`)

const results = []
function check(name, actual, predicate) {
  const ok = predicate(actual)
  results.push({ name, ok, actual })
}
const isMap = (v) => typeof v === 'string' && /^data:image\/(png|jpeg);base64,/.test(v)

await send('Runtime.enable')
await send('Page.enable')
await send('Page.navigate', { url: ORIGIN })
await nap(PAGE_TIMEOUT_MS)
await frames(1)
await nap(600)

const surface = `document.querySelector('.gd-surface')`
const directiveHost = `[...document.querySelectorAll('.gd-host')].find(h => h.textContent.includes('v-glass'))`
const track = (selector, xRatio, yRatio) =>
  evaluate(`(() => { const el = ${selector}; const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent('pointermove', { clientX: r.left + r.width * ${xRatio}, clientY: r.top + r.height * ${yRatio}, pointerType: 'mouse', bubbles: true })) })()`)

// ---- the contract Chromium is supposed to get in full ----
check('tier tag on <html> is 1 in Chromium', await evaluate('document.documentElement.dataset.glassTier'), (v) => v === '1')
check(
  'surface layer stack renders',
  await evaluate(
    `(() => { const s = ${surface}; if (!s) return 'missing'
      const around = ['gd-defs', 'gd-glass', 'gd-rim', 'gd-sheen'].every((k) => !!s.querySelector(':scope > .' + k))
      const inside = ['gd-warp', 'gd-content'].every((k) => !!s.querySelector(':scope > .gd-glass > .' + k))
      return around && inside })()`,
  ),
  (v) => v === true,
)
check(
  '.gd-warp carries backdrop blur+saturate',
  await evaluate(
    `(() => { const cs = getComputedStyle(document.querySelector('.gd-surface .gd-warp')); return cs.backdropFilter || cs.webkitBackdropFilter })()`,
  ),
  // Chrome reports saturate(140%) as saturate(1.4); 140 here would be 14 000 %.
  (v) => typeof v === 'string' && /blur\(\d/.test(v) && /saturate\((?:0?\.\d+|[12](?:\.\d+)?)\)/.test(v),
)
check(
  'tier 1 wires the SVG refraction filter onto .gd-warp',
  await evaluate(`getComputedStyle(document.querySelector('.gd-surface .gd-warp')).filter`),
  (v) => /^url\(["']?#gd\d+/.test(v ?? ''),
)
check(
  'feImage resolved to a baked displacement map',
  await evaluate(`document.querySelector('.gd-surface filter feImage')?.getAttribute('href')?.slice(0, 40)`),
  isMap,
)
check(
  'every filter id is unique per instance',
  await evaluate(
    `(() => { const ids = [...document.querySelectorAll('filter')].map(f => f.id); return { total: ids.length, unique: new Set(ids).size } })()`,
  ),
  (v) => v.total > 0 && v.total === v.unique,
)
check(
  'engine writes live custom properties',
  await evaluate(
    `(() => { const s = ${surface}; const g = (n) => s.style.getPropertyValue(n); return { w: g('--gd-w'), ox: g('--gd-ox'), sheen: g('--gd-sheen').slice(0, 16) } })()`,
  ),
  (v) => /px$/.test(v.w) && v.w !== '0.00px' && v.ox === '0.00' && v.sheen.includes('linear-gradient'),
)

await track(surface, 0.9, 0.15)
await frames()
check(
  'pointer position reaches the CSS variables',
  await evaluate(`${surface}.style.getPropertyValue('--gd-ox')`),
  (v) => Number(v) > 20,
)
check(
  'elastic response reaches the transform',
  await evaluate(`(() => { const s = ${surface}; const b = s.querySelector(':scope > .gd-glass')
    return { tf: getComputedStyle(b).transform, rootTf: getComputedStyle(s).transform, sx: s.style.getPropertyValue('--gd-sx'), tx: s.style.getPropertyValue('--gd-tx') } })()`),
  // The stretch lives on the box, never on the root: a transformed root would be
  // the group the blended rings isolate in and the frost would sample nothing.
  (v) => v.tf.startsWith('matrix') && v.rootTf === 'none' && (Number(v.sx) !== 1 || v.tx !== '0.00px'),
)

// ---- the directive must not steal the author's box model ----
check(
  'v-glass host keeps its own padding + positioning',
  await evaluate(`(() => { const cs = getComputedStyle(${directiveHost}); return { padding: cs.padding, position: cs.position, background: cs.backgroundColor } })()`),
  (v) => v.padding === '26px 30px' && v.position === 'relative' && v.background === 'rgba(0, 0, 0, 0)',
)
check(
  'v-glass host gets its own layers + filter',
  await evaluate(`(() => { const h = ${directiveHost}; return { warp: !!h.querySelector(':scope > .gd-warp'), rim: !!h.querySelector(':scope > .gd-rim'), filter: getComputedStyle(h.querySelector(':scope > .gd-warp')).filter } })()`),
  (v) => v.warp && v.rim && /url\(["']?#/.test(v.filter),
)
// A transform turns the host into a containing block, so it is opt-in only.
await track(directiveHost, 0.92, 0.1)
await frames()
check(
  'elasticity squishes only the host that asked for it',
  await evaluate(`(() => {
    const host = ${directiveHost}; const chip = document.querySelector('span.gd-host');
    return { elastic: host.classList.contains('gd-host--elastic'), hostTransform: getComputedStyle(host).transform, chipTransform: getComputedStyle(chip).transform, chipClass: chip.classList.contains('gd-host--elastic') }
  })()`),
  (v) => v.elastic && v.hostTransform.startsWith('matrix') && v.chipTransform === 'none' && v.chipClass === false,
)

// The rings blend, and a blended layer may not share a group with the frost. The
// group is only neutral while the root stays out of the stacking order, so check
// both halves: the blend modes the reference uses, and a root that forms no group.
check(
  'edge light blends while the root stays out of the stacking order',
  await evaluate(`(() => {
    const root = document.querySelector('.gd-card');
    const cs = (el) => getComputedStyle(el);
    return {
      rim: cs(root.querySelector(':scope > .gd-rim')).mixBlendMode,
      sheen: cs(root.querySelector(':scope > .gd-sheen')).mixBlendMode,
      isolation: cs(root).isolation, transform: cs(root).transform, filter: cs(root).filter, opacity: cs(root).opacity,
    }
  })()`),
  (v) => v.rim === 'screen' && v.sheen === 'overlay' && v.isolation === 'auto' && v.transform === 'none' && v.filter === 'none' && v.opacity === '1',
)

// ---- pixels, not CSSOM: does the glass survive its own layer stack? ----
/* A blended decoration layer forces the surface into an offscreen group, and
   Chromium then resolves the warp's backdrop inside that group — every computed
   style still reads correct while the frost paints nothing. Caught by pixels. */
await evaluate(
  `(() => { const s = document.createElement('style'); s.textContent = '*,*::before,*::after{animation-play-state:paused !important;transition:none !important}'; document.head.append(s) })()`,
)
const card = await evaluate(
  `(() => { const r = document.querySelector('.gd-card').getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y + scrollY), width: Math.round(r.width), height: Math.round(r.height) } })()`,
)
const setRule = (css) =>
  evaluate(`(() => {
    let s = document.getElementById('gd-accept-rule')
    if (!s) { s = document.createElement('style'); s.id = 'gd-accept-rule'; document.head.append(s) }
    s.textContent = ${JSON.stringify(css)}
  })()`)
const shotCard = async () => (await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true })).data

await setRule('')
await nap(300)
const shown = await shotCard()
await setRule('.gd-warp,.gd-rim,.gd-sheen,.gd-hover{display:none !important}')
await nap(300)
const hidden = await shotCard()
await setRule('')
if (process.env.GD_DUMP) {
  const { writeFileSync } = await import('node:fs')
  writeFileSync('/tmp/accept-shown.png', Buffer.from(shown, 'base64'))
  writeFileSync('/tmp/accept-hidden.png', Buffer.from(hidden, 'base64'))
}

const frost = await evaluate(`window.__frost = async (offData, onData, box) => {
  const load = (d) => new Promise((res) => { const i = new Image(); i.onload = () => res(i); i.src = 'data:image/png;base64,' + d })
  const grab = (img) => { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; c.getContext('2d').drawImage(img, 0, 0); return c.getContext('2d').getImageData(0, 0, img.width, img.height).data }
  const off = await load(offData), on = await load(onData)
  const A = grab(off), B = grab(on)
  const wA = off.width, wB = on.width, pad = 10
  const chroma = (D, i) => Math.max(D[i], D[i + 1], D[i + 2]) - Math.min(D[i], D[i + 1], D[i + 2])
  let n = 0, sum = 0, cA = 0, cB = 0
  for (let y = box.y + pad; y < box.y + box.height - pad; y++) {
    for (let x = box.x + pad; x < box.x + box.width - pad; x++) {
      const ia = (y * wA + x) * 4
      const ib = (y * wB + x) * 4
      if (ia + 2 >= A.length || ib + 2 >= B.length) continue
      n++
      sum += (Math.abs(A[ia] - B[ib]) + Math.abs(A[ia + 1] - B[ib + 1]) + Math.abs(A[ia + 2] - B[ib + 2])) / 3
      cA += chroma(A, ia)
      cB += chroma(B, ib)
    }
  }
  return { px: n, shot: wA + 'x' + off.height + '/' + wB + 'x' + on.height, delta: +(sum / n).toFixed(1), chroma: +((cB / n) / Math.max(1, cA / n)).toFixed(2) }
}; window.__frost(${JSON.stringify(hidden)}, ${JSON.stringify(shown)}, ${JSON.stringify(card)})`)
check(
  'glass body really samples and saturates the backdrop',
  frost,
  (v) => v.px > 5000 && v.delta > 8 && v.chroma > 1.05,
)

// ---- controls ----
await evaluate(`(() => { const s = document.querySelector('select'); s.value = 'shader'; s.dispatchEvent(new Event('change')) })()`)
await nap(700)
check(
  'mode switch reaches every surface',
  await evaluate(`[...document.querySelectorAll('.gd-surface')].every(s => s.dataset.glassMode === 'shader')`),
  (v) => v === true,
)
check(
  'shader mode still resolves a displacement map',
  await evaluate(`document.querySelector('.gd-surface filter feImage')?.getAttribute('href')?.slice(0, 40)`),
  isMap,
)
await evaluate(`(() => { const b = [...document.querySelectorAll('button.gd-button')].find(x => x.textContent.includes('浅色')); b.click() })()`)
await nap(300)
check(
  'light variant switches the token layer',
  await evaluate(`(() => { const s = document.querySelector('.scene'); return { attr: s.dataset.glassVariant, tint: getComputedStyle(s).getPropertyValue('--glass-tint').trim() } })()`),
  (v) => v.attr === 'light' && v.tint.length > 0,
)

// ---- reduced motion: movement stops, the look does not ----
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] })
await track(surface, 0.9, 0.15)
await frames()
check(
  'prefers-reduced-motion freezes the transform but keeps refraction',
  await evaluate(`(() => { const s = ${surface}; return { tx: s.style.getPropertyValue('--gd-tx'), sx: s.style.getPropertyValue('--gd-sx'), ox: s.style.getPropertyValue('--gd-ox'), filter: getComputedStyle(s.querySelector('.gd-warp')).filter } })()`),
  (v) => v.tx === '0.00px' && v.sx === '1.0000' && Number(v.ox) !== 0 && /^url\(["']?#gd/.test(v.filter),
)
await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] })

// ---- degradation matrix: the tier lives in CSS, so fake the engine signals ----
await send('Network.enable')
const probe = () =>
  evaluate(`(() => {
    const s = ${surface}; if (!s) return 'no surface'
    const cs = getComputedStyle(s.querySelector('.gd-warp'))
    return {
      tier: document.documentElement.dataset.glassTier,
      backdrop: cs.backdropFilter || cs.webkitBackdropFilter,
      filter: cs.filter,
      warpBg: cs.backgroundColor,
      emittedFilters: document.querySelectorAll('filter').length,
      rimOpacity: getComputedStyle(s.querySelector('.gd-rim')).opacity,
    }
  })()`)

async function reload() {
  consoleErrors.length = 0
  await send('Page.navigate', { url: ORIGIN })
  await nap(PAGE_TIMEOUT_MS)
  await frames(1)
  return probe()
}

const SAFARI_UA =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15'
await send('Network.setUserAgentOverride', { userAgent: SAFARI_UA })
const t2 = await reload()
check('Safari UA probes as tier 2', t2, (v) => v.tier === '2')
check('tier 2 keeps the frost', t2, (v) => v.backdrop.includes('blur(') && v.backdrop.includes('saturate('))
check('tier 2 drops refraction and never downloads a map', t2, (v) => v.filter === 'none' && v.emittedFilters === 0)
check('tier 2 keeps the edge light', t2, (v) => v.rimOpacity !== '0')
await send('Network.setUserAgentOverride', { userAgent: '' })

const { identifier } = await send('Page.addScriptToEvaluateOnNewDocument', {
  source: `(() => { const orig = CSS.supports.bind(CSS); CSS.supports = (p, v) => (p.includes('backdrop-filter') ? false : orig(p, v)) })()`,
})
const t3 = await reload()
check('no backdrop support probes as tier 3', t3, (v) => v.tier === '3')
check('tier 3 removes the backdrop and paints a flat slab', t3, (v) => v.backdrop === 'none' && v.warpBg !== 'rgba(0, 0, 0, 0)')
check('tier 3 hides the edge light so the slab reads flat', t3, (v) => v.rimOpacity === '0' && v.emittedFilters === 0)
await send('Page.removeScriptToEvaluateOnNewDocument', { identifier })

check('no console errors or exceptions', consoleErrors, (v) => v.length === 0)

let failed = 0
for (const r of results) {
  if (!r.ok) failed++
  console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}${r.ok ? '' : '  ' + JSON.stringify(r.actual)}`)
}
if (consoleErrors.length) console.log('console noise:', consoleErrors.slice(0, 6))
console.log(`\n${results.length - failed}/${results.length} browser checks passed`)
ws.close()
shutdown(failed ? 1 : 0)
