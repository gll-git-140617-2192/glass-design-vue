/**
 * The harnesses boot their own Vite + headless Chrome. Attaching to whatever
 * already answers on the preferred port is worse than failing: a foreign
 * browser (Qoder's connector uses 9333) serves stale pages and the run hangs.
 */
const taken = (probe) => (port) =>
  probe(port)
    .then((res) => Boolean(res))
    .catch(() => false)

const httpTaken = taken((port) => fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(600) }))
const cdpTaken = taken((port) => fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(600) }))

export async function freeHttpPort(preferred, span = 40) {
  for (let port = preferred; port < preferred + span; port++) if (!(await httpTaken(port))) return port
  return preferred
}

export async function freeCdpPort(preferred, span = 40) {
  for (let port = preferred; port < preferred + span; port++) if (!(await cdpTaken(port))) return port
  return preferred
}
