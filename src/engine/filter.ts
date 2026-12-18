import type { GlassMode } from '../types'

export interface GlassFilterSpec {
  /** Unique per surface — the upstream implementation hardcoded this id and collided across instances. */
  id: string
  href: string
  scale: number
  aberration: number
  mode: GlassMode
}

const RED_MASK = '1 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0'
const GREEN_MASK = '0 0 0 0 0 0 1 0 0 0 0 0 0 0 0 0 0 0 1 0'
const BLUE_MASK = '0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 0 0 1 0'

function channel(mask: string, scale: number, name: string): string {
  return (
    `<feDisplacementMap in="SourceGraphic" in2="DISPLACEMENT_MAP" scale="${scale}" xChannelSelector="R" yChannelSelector="B" result="${name}_DISPLACED" />` +
    `<feColorMatrix in="${name}_DISPLACED" type="matrix" values="${mask}" result="${name}_CHANNEL" />`
  )
}

/**
 * Edge-only chromatic displacement: three channels are displaced by slightly
 * different amounts, masked to the rim, then composited over an untouched
 * centre so the content stays sharp.
 *
 * The upstream radialGradient named `edge-mask` is never referenced by the
 * filter chain, so it is dropped here.
 */
export function buildFilterMarkup({ id, href, scale, aberration, mode }: GlassFilterSpec): string {
  const sign = mode === 'shader' ? 1 : -1
  return (
    `<filter id="${id}" x="-35%" y="-35%" width="170%" height="170%" color-interpolation-filters="sRGB">` +
    `<feImage id="${id}-map" x="0" y="0" width="100%" height="100%" result="DISPLACEMENT_MAP" href="${href}" preserveAspectRatio="xMidYMid slice" />` +
    `<feColorMatrix in="DISPLACEMENT_MAP" type="matrix" values="${'0.3 0.3 0.3 0 0 0.3 0.3 0.3 0 0 0.3 0.3 0.3 0 0 0 0 0 1 0'}" result="EDGE_INTENSITY" />` +
    `<feComponentTransfer in="EDGE_INTENSITY" result="EDGE_MASK"><feFuncA type="discrete" tableValues="0 ${(aberration * 0.05).toFixed(3)} 1" /></feComponentTransfer>` +
    '<feOffset in="SourceGraphic" dx="0" dy="0" result="CENTER_ORIGINAL" />' +
    channel(RED_MASK, scale * sign, 'RED') +
    channel(GREEN_MASK, scale * (sign - aberration * 0.05), 'GREEN') +
    channel(BLUE_MASK, scale * (sign - aberration * 0.1), 'BLUE') +
    '<feBlend in="GREEN_CHANNEL" in2="BLUE_CHANNEL" mode="screen" result="GB_COMBINED" />' +
    '<feBlend in="RED_CHANNEL" in2="GB_COMBINED" mode="screen" result="RGB_COMBINED" />' +
    `<feGaussianBlur in="RGB_COMBINED" stdDeviation="${Math.max(0.1, 0.5 - aberration * 0.1)}" result="ABERRATED_BLURRED" />` +
    '<feComposite in="ABERRATED_BLURRED" in2="EDGE_MASK" operator="in" result="EDGE_ABERRATION" />' +
    '<feComponentTransfer in="EDGE_MASK" result="INVERTED_MASK"><feFuncA type="table" tableValues="1 0" /></feComponentTransfer>' +
    '<feComposite in="CENTER_ORIGINAL" in2="INVERTED_MASK" operator="in" result="CENTER_CLEAN" />' +
    '<feComposite in="EDGE_ABERRATION" in2="CENTER_CLEAN" operator="over" />' +
    '</filter>'
  )
}

export function buildFilterSvg(spec: GlassFilterSpec): string {
  return `<defs>${buildFilterMarkup(spec)}</defs>`
}
