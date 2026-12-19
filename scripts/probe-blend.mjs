/**
 * Runs lab/probe.html and reports, per layer arrangement, whether the glass
 * body paints anything and whether the SVG refraction contributes.
 *
 *   npm run probe
 */
import { spawn } from 'node:child_process'
import { existsSync } from 'node:fs'

const PORT = Number(process.env.GD_PORT ?? 5188)
const DEBUG_PORT = Number(process.env.GD_CDP_PORT ?? 9355)
const ORIGIN = `http://localhost:${PORT}/probe.html`

const CHROME = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
]
  .filter(Boolean)
  .find((p) => existsSync(p))

const children = []
const launch = (command, args) => {
  const c = spawn(command, args, { stdio: 'ignore' })
  c.on('error', () => {})
  children.push(c)
}
const shutdown = (code) => {
  for (const c of children) {
    try {
      c.kill('SIGKILL')
    } catch {
      /* gone */
    }
  }
  process.exit(code)
}
const ready = async (probe, ms) => {
  const deadline = Date.now() + ms
  while (Date.now() < deadline) {
    if (await probe().catch(() => false)) return true
    await new Promise((r) => setTimeout(r, 200))
  }
  return false
}
const nap = (ms) => new Promise((r) => setTimeout(r, ms))

if (!CHROME) {
  console.error('no chrome')
  shutdown(1)
}

launch(process.execPath, ['node_modules/vite/bin/vite.js', '--mode', 'lab', '--port', String(PORT), '--strictPort'])
if (!(await ready(() => fetch(ORIGIN).then((r) => r.ok), 40000))) {
  console.error(`probe never came up on ${ORIGIN}`)
  shutdown(1)
}
launch(CHROME, [
  '--headless=new',
  `--remote-debugging-port=${DEBUG_PORT}`,
  `--user-data-dir=${process.env.TMPDIR ?? '/tmp'}/glass-probe-${DEBUG_PORT}`,
  '--no-first-run',
  '--force-device-scale-factor=1',
  '--window-size=1280,1120',
  'about:blank',
])
if (!(await ready(() => fetch(`http://127.0.0.1:${DEBUG_PORT}/json/list`).then((r) => r.json()).then((l) => l.some((t) => t.type === 'page')), 20000))) {
  console.error('no CDP')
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
ws.addEventListener('message', (evt) => {
  const m = JSON.parse(evt.data)
  if (m.id && pending.has(m.id)) {
    const { resolve, reject } = pending.get(m.id)
    pending.delete(m.id)
    m.error ? reject(new Error(JSON.stringify(m.error))) : resolve(m.result)
  }
})
const send = (method, params = {}) => {
  const id = ++seq
  ws.send(JSON.stringify({ id, method, params }))
  return new Promise((res, rej) => pending.set(id, { resolve: res, reject: rej }))
}
const evaluate = async (expression) => {
  const out = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true })
  if (out.exceptionDetails) throw new Error(out.exceptionDetails.exception?.description ?? 'eval threw')
  return out.result.value
}
const frames = (n = 3) => evaluate(`new Promise(r=>{let k=${n};const s=()=>{if(--k)requestAnimationFrame(s);else r(null)};requestAnimationFrame(s)})`)

await send('Runtime.enable')
await send('Page.enable')
await send('Page.navigate', { url: ORIGIN })
await nap(1500)
await frames(3)

await evaluate(`window.__d = async (aUrl,bUrl,box) => {
  const load=(d)=>new Promise(res=>{const i=new Image();i.onload=()=>res(i);i.src=d})
  const A=await load(aUrl),B=await load(bUrl)
  const px=(img)=>{const c=document.createElement('canvas');c.width=img.width;c.height=img.height
    const g=c.getContext('2d',{willReadFrequently:true});g.drawImage(img,0,0);return g.getImageData(0,0,c.width,c.height).data}
  const a=px(A),b=px(B),w=A.width;let s=0,n=0
  for(let y=box.y;y<box.y+box.height;y++)for(let x=box.x;x<box.x+box.width;x++){
    const i=(y*w+x)*4; if(i+3>=a.length||i+3>=b.length) continue
    s+=(Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]))/3;n++}
  return +(s/Math.max(1,n)).toFixed(2)
}`)

async function shot() {
  await frames(2)
  await nap(150)
  return (await send('Page.captureScreenshot', { format: 'png' })).data
}

const rows = []
for (let n = 1; n <= 5; n++) {
  const box = await evaluate(`window.__probe.box(${n})`)
  const grab = async (mode) => {
    await evaluate(`window.__probe.set(${n},'${mode}')`)
    return { mode, data: await shot() }
  }
  const full = await grab('full')
  const hidden = await grab('hidden')
  const nofilter = await grab('nofilter')
  const norings = await grab('norings')
  await evaluate(`window.__probe.set(${n},'full')`)
  const label = await evaluate(`document.querySelectorAll('.tag')[${n - 1}].textContent`)
  const between = async (other) =>
    evaluate(`window.__d('data:image/png;base64,${full.data}','data:image/png;base64,${other.data}',${JSON.stringify(box)})`)
  rows.push({ case: label, glassPaints: await between(hidden), refraction: await between(nofilter), rings: await between(norings) })
}

console.table(rows)
ws.close()
shutdown(0)
