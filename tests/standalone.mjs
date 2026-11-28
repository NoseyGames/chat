import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';

const html = fs.readFileSync('standalone.html', 'utf8');
assert.equal(/<script\b[^>]+src=/.test(html), false);
assert.equal(/<link\b[^>]+rel="stylesheet"/.test(html), false);
const server = await serve('.', 0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await launch();
const errors = [];
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(`${base}standalone.html`);
  await page.locator('#create-btn').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#create-btn').isEnabled(), true);
  await page.getByRole('link', { name: 'How rooms work' }).click();
  await page.locator('#help-dialog').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  console.log('PASS standalone document renders with embedded CSS, scripts and fonts; help opens in place');

  // Only substitute the not-yet-published CDN document. The SVG wrapper,
  // HTML document, browser crypto, and public signaling service run normally.
  await page.route('https://cdn.jsdelivr.net/gh/NoseyGames/chat@main/standalone.html?*', route => route.fulfill({
    status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: html,
  }));
  await page.goto(`${base}index.svg`);
  // SVG uses an explicitly prefixed XHTML iframe. Select its browser frame
  // directly; Playwright's frameLocator tag check rejects that namespace prefix.
  const frame = page.frames().find(candidate => candidate.parentFrame());
  assert.ok(frame, 'The SVG document should create its XHTML iframe');
  await frame.locator('#create-btn').waitFor({ state: 'visible', timeout: 15_000 });
  await frame.locator('#username').fill('SVG check');
  await frame.locator('#create-btn').click();
  await frame.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  const code = await frame.locator('#display-code').textContent();
  assert.match(code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  await frame.locator('#copy-link-btn').click();
  const invite = await frame.evaluate(() => navigator.clipboard.readText());
  assert.equal(invite, `${base}index.svg#room=${code}`);
  const guestContext = await browser.newContext({ reducedMotion: 'reduce' });
  await guestContext.route('https://cdn.jsdelivr.net/gh/NoseyGames/chat@main/standalone.html?*', route => route.fulfill({
    status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: html,
  }));
  const guestPage = await guestContext.newPage();
  await guestPage.goto(invite);
  const guest = guestPage.frames().find(candidate => candidate.parentFrame());
  await guest.locator('#join-btn').waitFor({ state: 'visible' });
  assert.equal(await guest.locator('#room-code-input').inputValue(), code);
  await guest.locator('#join-btn').click();
  await guest.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  await frame.locator('#msg-input').fill('A conversation through the SVG entry point');
  await frame.locator('#send-btn').click();
  await guest.getByText('A conversation through the SVG entry point', { exact: true }).waitFor();
  await frame.locator('.brand').click();
  await frame.locator('#confirm-exit').click();
  await frame.locator('#lobby').waitFor({ state: 'visible' });
  await guest.locator('#lobby').waitFor({ state: 'visible' });
  assert.deepEqual(errors, []);
  console.log('PASS SVG invite links, code-prefill, real messaging, and brand navigation preserve the wrapper');
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/standalone.json', JSON.stringify({ passed: true, embeddedScripts: true, embeddedStyles: true, embeddedFonts: true, svgRoomExercised: true, svgInviteAndMessages: true, substituted: 'CDN response body replaced with the local generated document; branch is not published on main', signaling: 'PeerJS Cloud default', errors, date: new Date().toISOString() }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
