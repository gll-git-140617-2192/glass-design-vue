import { beforeEach, describe, expect, it } from 'vitest'
import { computeTier, resetTierCache } from '../src/probes/tier'

function fakeWindow(userAgent: string, backdrop = true): Window {
  return {
    navigator: { userAgent },
    CSS: { supports: (_p: string, v: string) => backdrop && v.includes('blur') },
  } as unknown as Window
}

const CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15'
const FIREFOX = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:132.0) Gecko/20100101 Firefox/132.0'
const IOS_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.85 Mobile/15E148 Safari/604.1'

describe('computeTier', () => {
  beforeEach(() => resetTierCache())

  it('gives Chromium the full refraction tier', () => {
    expect(computeTier(fakeWindow(CHROME))).toBe(1)
  })

  it('drops Safari and Firefox to frost only', () => {
    expect(computeTier(fakeWindow(SAFARI))).toBe(2)
    expect(computeTier(fakeWindow(FIREFOX))).toBe(2)
  })

  it('does not mistake iOS Chrome for Safari', () => {
    expect(computeTier(fakeWindow(IOS_CHROME))).toBe(1)
  })

  it('falls to the flat slab when backdrop-filter is missing', () => {
    expect(computeTier(fakeWindow(CHROME, false))).toBe(3)
  })

  it('assumes the best tier when there is no DOM to probe', () => {
    expect(computeTier(undefined)).toBe(1)
  })
})
