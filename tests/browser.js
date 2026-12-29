// Run against the self-contained production HTML in a clean Chrome context.
// The optional URL also allows a second pass against the Vite development server.
import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { chromium } from 'playwright-core'

const target = process.argv[2] || pathToFileURL(resolve('dist/index.html')).href
const browser = await chromium.launch({ channel: 'chrome', headless: true })
const errors = []
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } })
  page.setDefaultTimeout(6000)
  page.on('pageerror', e => errors.push(e.message))
  page.on('console', m => { if (['warning', 'error'].includes(m.type())) errors.push(m.text().slice(0, 240)) })
  // Inspect an actual output tap, including the transport fade. No mock synth.
  await page.addInitScript(() => {
    window.AudioContext = class extends AudioContext {
      constructor(options) { super(options); window.ctx = this }
      createGain() {
        const gain = super.createGain()
        const meter = this.createAnalyser()
        gain.connect(meter)
        const buffer = new Float32Array(meter.fftSize)
        window.peak = () => {
          meter.getFloatTimeDomainData(buffer)
          return Math.max(...buffer.map(Math.abs))
        }
        return gain
      }
    }
    window.AudioWorkletNode = class extends AudioWorkletNode {
      constructor(...args) {
        super(...args)
        this.port.addEventListener('message', e => { window.frame = e.data })
      }
    }
  })
  await page.goto(target)
  await page.locator('h1').waitFor()
  await page.evaluate(() => document.fonts.ready)
  const button = name => page.getByRole('button', { name, exact: true })
  const click = name => button(name).click()
  const label = name => page.getByLabel(name, { exact: true })
  const time = () => page.evaluate(() => window.frame.seconds)
  const wait = ms => page.waitForTimeout(ms)
  const escape = () => page.keyboard.press('Escape')
  const state = (name, pressed) => button(name).getAttribute('aria-pressed').then(v => assert.equal(v, String(pressed)))
  const menu = 'Выбрать партии AUTO'
  const octaves = 'Октавы по партиям'

  assert.equal(await page.evaluate(() => Boolean(window.ctx)), false)
  await click('Reset')
  await click('Pause')
  assert.equal(await page.evaluate(() => Boolean(window.ctx)), false)
  await click('Play')
  await page.waitForFunction(() => window.frame?.seconds > .25 && window.peak() > .01)
  await state('Play', true)
  await click('Pause')
  await page.waitForFunction(() => window.ctx.state === 'suspended')
  await wait(100)
  const paused = await time()
  await wait(190)
  assert.equal(await time(), paused)
  await click('Play')
  await page.waitForFunction(t => window.frame.seconds > t + .15, paused)
  assert.ok(await time() < paused + .8)
  await click('Mute All')
  const muted = await time()
  await page.waitForFunction(t => window.frame.seconds > t + .25 && window.peak() < .00001, muted)
  await click('Mute All')
  await page.waitForFunction(() => window.peak() > .01)
  console.log('Transport, worklet, output signal and mute OK')

  const sliders = page.locator('input[type=range]')
  assert.equal(await sliders.count(), 9)
  for (const range of await sliders.all()) {
    await range.press('End')
    assert.equal(await range.inputValue(), '100')
    await range.press('Home')
    assert.equal(await range.inputValue(), '0')
    const box = await range.boundingBox()
    await range.click({ position: { x: box.width * .61, y: box.height * .5 } })
    assert.ok(Math.abs(62 - Number(await range.inputValue())) <= 3)
  }
  for (const select of await page.locator('select').all()) {
    for (const value of await select.locator('option').evaluateAll(nodes => nodes.map(n => n.value))) {
      await select.selectOption(value)
      assert.equal(await select.inputValue(), value)
    }
  }
  const knobs = page.locator('.knob')
  assert.equal(await knobs.count(), 7)
  for (const knob of await knobs.all()) {
    await knob.press('ArrowUp')
    assert.ok(+await knob.getAttribute('aria-valuenow') > 0)
    await knob.press('0')
    assert.equal(await knob.getAttribute('aria-valuenow'), '0')
  }
  const dial = label('Surface Synth Detune')
  const rect = await dial.boundingBox()
  await page.mouse.move(rect.x + rect.width / 2, rect.y + 20)
  await page.mouse.down()
  await page.mouse.move(rect.x + rect.width / 2, rect.y - 40, { steps: 4 })
  await page.mouse.up()
  assert.ok(+await dial.getAttribute('aria-valuenow') > 25)
  await dial.dblclick()
  assert.equal(await dial.getAttribute('aria-valuenow'), '0')
  console.log('Faders, knobs, pointer drag and waveform choices OK')

  for (const name of ['Orbit', 'Nebula', 'Supernova']) {
    await click(name)
    await state(name, true)
  }
  await click('Random')
  await state('Supernova', false)
  await click('Octave up')
  await click('Octave up')
  assert.ok(await button('Octave up').isDisabled())
  for (let n = 0; n < 4; n++) await click('Octave down')
  assert.ok(await button('Octave down').isDisabled())
  await click(octaves)
  await click('Deep Synth octave up')
  assert.deepEqual(await page.locator('output').allTextContents(), ['-2', '-1', '-2'])
  await escape()
  await click(menu)
  const checkboxes = page.getByRole('checkbox')
  assert.equal(await checkboxes.count(), 5)
  for (const input of await checkboxes.all()) {
    assert.ok(await input.isChecked())
    await input.uncheck()
    assert.ok(!await input.isChecked())
    await input.check()
  }
  await checkboxes.nth(1).uncheck()
  await escape()
  await click('Auto')
  assert.equal(await page.locator('.mod').count(), 4)
  await click('Auto')
  await click('Auto')
  await click(menu)
  assert.equal(await checkboxes.nth(1).isChecked(), false)
  await escape()
  await label('Deep Synth Volume').press('Home')
  await label('Deep Synth Volume').press('PageUp')
  await page.waitForFunction(() => Math.abs(window.frame.modulation[1].volume - 10) < .01)
  assert.equal(await label('Deep Synth Volume').inputValue(), '10')
  await click('Reset')
  await page.waitForFunction(() => window.ctx.state === 'closed')
  await state('Auto', false)
  await state('Play', false)
  await state('Mute All', false)
  assert.equal(await page.locator('.clock').count(), 0)
  assert.deepEqual(await sliders.evaluateAll(items => items.map(item => +item.value)),
    [46, 46, 46, 46, 46, 46, 36, 46, 36])
  await click('Play')
  await wait(190)
  await click('Reset')
  await click('Play')
  await page.waitForFunction(() => window.frame?.seconds > .1 && window.peak() > .01)
  assert.ok(await time() < 1.5)
  await click('Reset')
  console.log('Presets, RANDOM, AUTO, octaves, manual edits and restart OK')

  for (const [width, height] of [[320,568], [375,667], [390,844], [430,932], [600,800], [671,800],
    [768,1024], [844,390], [970,880], [971,720], [1024,662], [1366,768], [1440,900], [1920,1080]]) {
    await page.setViewportSize({ width, height })
    await page.evaluate(() => window.scrollTo(0, 0))
    await wait(45)
    const issues = await page.evaluate(() => {
      const failures = []
      if (document.body.scrollWidth > innerWidth + 1) failures.push('horizontal scroll')
      for (const img of document.images) {
        if (!img.complete || img.naturalWidth <= 0) failures.push('image missing')
      }
      for (const el of document.querySelectorAll('.key,.knob,.wave,.brand,.layer-header,.range,.fx-item,.rail,.utility,.volume,.octave-keys')) {
        const bounds = el.getBoundingClientRect()
        if (bounds.width <= 0 || bounds.height <= 0 || bounds.left < -1 || bounds.right > innerWidth + 1)
          failures.push('hidden control: ' + el.className)
        const label = el.querySelector(':scope > .mono,:scope > .dial-title,:scope > h2 .mono,:scope > h1')
        if (label) {
          const t = label.getBoundingClientRect()
          if (t.left < bounds.left - 2 || t.right > bounds.right + 2 || t.bottom > bounds.bottom + 2)
            failures.push('clipped: ' + label.textContent)
        }
      }
      return failures
    })
    assert.deepEqual(issues, [], width + 'px — ' + issues.join(', '))
    for (const opener of [menu, octaves]) {
      await click(opener)
      const box = await page.locator('.popover').boundingBox()
      assert.ok(box.x >= 0 && box.x + box.width <= width + 1, opener + ' spills at ' + width)
      assert.ok(box.y >= -1 && box.y + box.height <= height + 1, opener + ' cut vertically at ' + width)
      await escape()
    }
  }
  assert.deepEqual(errors, [])
  console.log('14 viewport sizes, assets, labels and menus OK')
} finally {
  if (errors.length) console.error(errors)
  await browser.close()
}
