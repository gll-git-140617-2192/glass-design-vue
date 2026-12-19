import { flushPromises, mount } from '@vue/test-utils'
import { beforeEach, describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick, withDirectives } from 'vue'
import glassDesign, { vGlass } from '../src/index'
import GlassCard from '../src/core/GlassCard.vue'
import type { GlassDirectiveValue } from '../src/directives/v-glass'
import { resetTierCache } from '../src/probes/tier'

function hostWith(style: Record<string, string>, value: GlassDirectiveValue) {
  return defineComponent({
    setup: () => () =>
      withDirectives(h('div', { class: 'mine', style: { padding: '30px', ...style } }, 'content'), [[vGlass, value]]),
  })
}

const Dynamic = defineComponent({
  props: { value: { type: Object, default: () => ({}) } },
  setup: (props) => () =>
    withDirectives(
      h('div', { class: 'mine', style: { background: 'rgb(255, 0, 0)', padding: '30px' } }, 'content'),
      [[vGlass, props.value as GlassDirectiveValue]],
    ),
})

/** The displacement map arrives through a dynamic import, one tick later. */
async function settle() {
  await flushPromises()
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('GlassCard', () => {
  beforeEach(() => resetTierCache())

  it('renders the layer stack without touching the slot content', () => {
    const wrapper = mount(GlassCard, { slots: { default: '<b>hi</b>' } })
    const root = wrapper.element as HTMLElement
    expect(root.classList.contains('gd-surface')).toBe(true)
    for (const layer of ['gd-glass', 'gd-warp', 'gd-rim', 'gd-sheen', 'gd-content']) {
      expect(root.querySelector(`.${layer}`)).not.toBeNull()
    }
    expect(root.querySelector('.gd-content b')?.textContent).toBe('hi')
    expect(document.documentElement.dataset.glassTier).toBe('1')
    wrapper.unmount()
  })

  /** The rings blend, so they may not share a group with the warp or the frost disappears. */
  it('keeps the blended rings out of the backdrop box', () => {
    const wrapper = mount(GlassCard)
    const root = wrapper.element as HTMLElement
    const box = root.querySelector(':scope > .gd-glass')!
    expect(box.querySelector('.gd-rim, .gd-sheen, .gd-hover')).toBeNull()
    expect(root.querySelectorAll(':scope > .gd-rim, :scope > .gd-sheen')).toHaveLength(2)
    wrapper.unmount()
  })

  it('paints the reference hover layers only for a clickable surface', () => {
    const plain = mount(GlassCard)
    const clickable = mount(GlassCard, { props: { interactive: true } })
    expect(plain.findAll('.gd-hover')).toHaveLength(0)
    expect(clickable.findAll('.gd-hover')).toHaveLength(3)
    plain.unmount()
    clickable.unmount()
  })

  /** The reference darkens a light backdrop with two shades painted under the glass. */
  it('puts the overLight shades before the glass box', () => {
    const plain = mount(GlassCard)
    const light = mount(GlassCard, { props: { overLight: true } })
    const lightRoot = light.element as HTMLElement
    expect(plain.findAll('.gd-shade')).toHaveLength(0)
    expect(lightRoot.querySelectorAll(':scope > .gd-shade')).toHaveLength(2)
    const kids = [...lightRoot.children]
    expect(kids.indexOf(lightRoot.querySelector('.gd-shade--deep')!)).toBeLessThan(kids.indexOf(lightRoot.querySelector('.gd-glass')!))
    plain.unmount()
    light.unmount()
  })

  it('halves the displacement when the glass sits over light', async () => {
    const wrapper = mount(GlassCard, { props: { displacementScale: 120 } })
    const light = mount(GlassCard, { props: { displacementScale: 120, overLight: true } })
    const root = wrapper.element as HTMLElement
    const lightRoot = light.element as HTMLElement
    expect(lightRoot.classList.contains('gd-surface--light')).toBe(true)
    await expect.poll(() => root.querySelector('filter')?.id).toMatch(/^gd\d+$/)
    await expect.poll(() => lightRoot.querySelector('filter')?.id).toMatch(/^gd\d+$/)
    const scale = (el: HTMLElement) => Number(el.querySelector('feDisplacementMap')?.getAttribute('scale'))
    expect(scale(lightRoot)).toBeCloseTo(scale(root) / 2)
    wrapper.unmount()
    light.unmount()
  })

  it('wires an instance-scoped filter once the displacement map resolves', async () => {
    const wrapper = mount(GlassCard, { props: { mode: 'standard' } })
    const root = wrapper.element as HTMLElement
    await expect.poll(() => root.querySelector('filter')?.id).toMatch(/^gd\d+$/)
    expect(root.style.getPropertyValue('--gd-refract')).toBe(`url(#${root.querySelector('filter')?.id})`)
    wrapper.unmount()
  })

  /** GlassCard does not re-declare these, so they arrive as fall-through attrs and must still bind. */
  it('forwards elasticity to the inner surface', async () => {
    const stiff = mount(GlassCard)
    const springy = mount(GlassCard, { props: { elasticity: 0.6 } })
    const pointer = (el: HTMLElement) =>
      el.dispatchEvent(new PointerEvent('pointermove', { clientX: 100, clientY: 180, pointerType: 'mouse', bubbles: true }))
    pointer(stiff.element as HTMLElement)
    pointer(springy.element as HTMLElement)
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)))
    const scale = (el: HTMLElement) => Number(el.style.getPropertyValue('--gd-sx'))
    expect(scale(springy.element as HTMLElement)).toBeGreaterThan(scale(stiff.element as HTMLElement) + 0.02)
    stiff.unmount()
    springy.unmount()
  })

  /** A unitless saturate is a multiplier, so 180 would mean 18 000 %. */
  it('turns a numeric saturate into a percentage', () => {
    const wrapper = mount(GlassCard, { props: { saturate: 180 } })
    expect((wrapper.element as HTMLElement).style.getPropertyValue('--gd-saturate')).toBe('180%')
    wrapper.unmount()
  })

  it('gives two cards two filters', async () => {    const a = mount(GlassCard)
    const b = mount(GlassCard)
    await expect.poll(() => a.element.querySelector('filter')?.id).toMatch(/^gd\d+$/)
    await expect.poll(() => b.element.querySelector('filter')?.id).toMatch(/^gd\d+$/)
    expect(a.element.querySelector('filter')?.id).not.toBe(b.element.querySelector('filter')?.id)
    a.unmount()
    b.unmount()
  })
})

describe('v-glass', () => {
  beforeEach(() => resetTierCache())

  it('decorates existing markup and cleans up after itself', async () => {
    const wrapper = mount(hostWith({ background: 'rgb(255, 0, 0)' }, { mode: 'standard' }), {
      global: { plugins: [glassDesign] },
    })
    const el = wrapper.element as HTMLElement

    expect(el.classList.contains('gd-host')).toBe(true)
    expect(el.querySelector(':scope > .gd-warp')).not.toBeNull()
    // The author's own hooks survive.
    expect(el.classList.contains('mine')).toBe(true)
    expect(el.style.padding).toBe('30px')
    // An opaque background would hide the glass body, so it is taken over.
    expect(el.style.backgroundColor).toBe('transparent')
    expect(el.style.position).toBe('relative')

    await settle()
    expect(document.querySelector('.gd-defs--shared filter')).not.toBeNull()

    wrapper.unmount()
    expect(el.querySelector(':scope > .gd-warp')).toBeNull()
    expect(el.classList.contains('gd-host')).toBe(false)
    expect(el.style.backgroundColor).toBe('rgb(255, 0, 0)')
    expect(document.querySelector('.gd-defs--shared filter')).toBeNull()
  })

  /** A transform turns the author's element into a containing block, so the directive never implies one. */
  it('only squishes a host that asked for elasticity', () => {
    const still = mount(hostWith({}, {}))
    const elastic = mount(hostWith({}, { elasticity: 0.3 }))
    expect((still.element as HTMLElement).classList.contains('gd-host--elastic')).toBe(false)
    expect((elastic.element as HTMLElement).classList.contains('gd-host--elastic')).toBe(true)
    still.unmount()
    elastic.unmount()
    expect((elastic.element as HTMLElement).classList.contains('gd-host--elastic')).toBe(false)
  })

  it('leaves a translucent background alone', () => {
    const wrapper = mount(hostWith({ background: 'rgba(0, 0, 0, 0.2)' }, {}))
    const el = wrapper.element as HTMLElement
    expect(el.style.backgroundColor).not.toBe('transparent')
    wrapper.unmount()
  })

  it('reacts to a changed mode without rebuilding the layers', async () => {
    const wrapper = mount(Dynamic, { props: { value: { mode: 'standard' } } })
    const before = wrapper.element.querySelector('.gd-rim')
    await wrapper.setProps({ value: { mode: 'shader' } })
    await nextTick()
    expect(wrapper.element.querySelector('.gd-rim')).toBe(before)
    expect((wrapper.element as HTMLElement).dataset.glassMode).toBe('shader')
    wrapper.unmount()
  })

  it('keeps a radius override in sync and restores it on unmount', async () => {
    const wrapper = mount(Dynamic, { props: { value: { radius: 24 } } })
    const el = wrapper.element as HTMLElement
    expect(el.style.borderRadius).toBe('24px')
    await wrapper.setProps({ value: { radius: 8 } })
    expect(el.style.borderRadius).toBe('8px')
    wrapper.unmount()
    expect(el.style.borderRadius).toBe('')
  })
})
