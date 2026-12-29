// Optional full-length, real-time smoke test. Takes about 130 seconds.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import { DURATION, STEP, sections } from '../src/music/arrangement.js'

const browser = await chromium.launch({channel: 'chrome', headless: true})
const page = await browser.newPage()
const errors = []
page.on('pageerror', e => errors.push(e.message))
page.on('console', m => { if (['warning', 'error'].includes(m.type())) errors.push(m.text().slice(0, 256)) })
try {
  await page.goto(pathToFileURL(resolve('dist/index.html')).href)
  await page.getByLabel('Auto', { exact: true }).click()
  await page.getByLabel('Play', { exact: true }).click()
  const started = Date.now()
  await page.locator('.mod').first().waitFor({ timeout: 5000 })
  for (const [name, position] of [...sections.map(s => [s.name, s.start * 16 * STEP]), ['LAUNCH', DURATION]]) {
    await page.waitForFunction(name => document.querySelector('.clock span')?.textContent === name,
      name, {timeout: 46000})
    const elapsed = (Date.now() - started) / 1000
    console.log(name, 'at', elapsed, 'seconds')
    assert.ok(Math.abs(elapsed - position) < 3)
    assert.equal(await page.locator('.mod').count(), 5)
  }
  await page.waitForTimeout(1150)
  assert.match(await page.locator('.clock').innerText(), /00:01/)
  assert.deepEqual(errors, [])
  console.log('Full AUTO loop OK')
} finally {
  await browser.close()
}
