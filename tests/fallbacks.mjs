import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from './launch.mjs';

const base = process.env.CHAT_URL || 'http://127.0.0.1:4400/';
const browser = await launch();
const checks = [];
const passed = name => { checks.push(name); console.log(`PASS ${name}`); };
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  await page.goto(base);
  for (const width of [320, 390, 768, 1024, 1440, 1920]) {
    await page.setViewportSize({ width, height: width < 760 ? 844 : 1000 });
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, `${width}px overflow`);
    if (width === 390) {
      const action = await page.locator('#public-btn').boundingBox();
      assert.ok(action.y + action.height <= 844, 'Public Chat should fit in the first mobile screen');
    }
  }
  passed('six widths from 320px to 1920px have no overflow; primary action fits at 390px');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('link', { name: 'Read the room guide' }).click();
  await page.waitForURL('**/how-it-works.html');
  await page.goBack();
  await page.locator('#hero-title').waitFor({ state: 'visible' });
  await page.locator('#scene canvas').waitFor();
  passed('guide navigation and back restoration return a visible, live lobby');

  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.waitForFunction(() => document.querySelectorAll('#scene canvas').length === 0);
  assert.equal(await page.locator('.scene-poster').evaluate(element => getComputedStyle(element).visibility), 'visible');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.locator('#scene canvas').waitFor();
  passed('changing reduced motion at runtime destroys and restores the optional scene');
  await page.locator('#scene canvas').evaluate(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
  await page.waitForFunction(() => !document.querySelector('#scene').classList.contains('has-webgl'));
  assert.equal(await page.locator('.scene-poster').evaluate(element => getComputedStyle(element).visibility), 'visible');
  assert.equal(await page.locator('#create-btn').isEnabled(), true);
  passed('WebGL context loss restores the static scene and leaves controls usable');

  const blocked = await browser.newContext({ viewport: { width: 390, height: 844 } });
  await blocked.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function(type, options) {
      return type.startsWith('webgl') ? null : original.call(this, type, options);
    };
  });
  const fallback = await blocked.newPage();
  await fallback.goto(base);
  await fallback.waitForTimeout(1000);
  assert.equal(await fallback.locator('#scene').evaluate(element => element.classList.contains('has-webgl')), false);
  assert.equal(await fallback.locator('#create-btn').isEnabled(), true);
  assert.equal(await fallback.locator('#hero-title').isVisible(), true);
  passed('a browser without WebGL keeps the complete static interface');

  const noFontContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  await noFontContext.route('**/*.woff2', route => route.abort());
  const noFont = await noFontContext.newPage();
  await noFont.goto(base);
  assert.equal(await noFont.locator('#hero-title').isVisible(), true);
  assert.equal(await noFont.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  passed('font-download failure keeps readable fallback type without overflow');

  const noCryptoContext = await browser.newContext({ reducedMotion: 'reduce' });
  await noCryptoContext.addInitScript(() => Object.defineProperty(window, 'crypto', { value: undefined, configurable: true }));
  const noCrypto = await noCryptoContext.newPage();
  const cryptoErrors = [];
  noCrypto.on('pageerror', error => cryptoErrors.push(error.message));
  await noCrypto.goto(base);
  await noCrypto.locator('#mode-private').click();
  await noCrypto.locator('#create-btn').click();
  assert.match(await noCrypto.locator('#status-text').textContent(), /HTTPS or localhost/);
  assert.equal(await noCrypto.locator('#create-btn').isEnabled(), true);
  assert.deepEqual(cryptoErrors, []);
  passed('missing browser cryptography shows an actionable error without a failed promise or stuck controls');

  const noJsContext = await browser.newContext({ javaScriptEnabled: false, viewport: { width: 390, height: 844 } });
  const noJs = await noJsContext.newPage();
  await noJs.goto(base);
  assert.equal(await noJs.locator('#hero-title').isVisible(), true);
  assert.equal(await noJs.locator('noscript .no-script').isVisible(), true);
  assert.equal(await noJs.locator('#create-btn').isDisabled(), true);
  passed('without JavaScript, the page remains readable and explains connection requirements');

  const missing = await page.goto(new URL('a/b/missing', base).href);
  assert.equal(missing.status(), 404);
  assert.equal(await page.locator('h1').isVisible(), true);
  assert.match(await page.locator('body').evaluate(element => getComputedStyle(element).fontFamily), /Space Grotesk/);
  await page.getByRole('link', { name: 'Back to the lobby' }).click();
  await page.locator('#hero-title').waitFor({ state: 'visible' });
  passed('deep missing paths retain a styled HTTP 404 and a working route to the lobby');
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/fallbacks.json', JSON.stringify({ checks, date: new Date().toISOString() }, null, 2));
} finally { await browser.close(); }
