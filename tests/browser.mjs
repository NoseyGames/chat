import assert from 'node:assert/strict';
import fs from 'node:fs';
import { build } from 'vite';
import { PeerServer } from 'peer';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';

fs.mkdirSync('test-results', { recursive: true });
const signal = await new Promise(resolve => PeerServer({ host: '127.0.0.1', port: 0 }, resolve));
process.env.VITE_PEER_HOST = '127.0.0.1';
process.env.VITE_PEER_PORT = String(signal.address().port);
process.env.VITE_PEER_SECURE = 'false';
await build({ build: { outDir: 'test-results/local-build', emptyOutDir: true }, logLevel: 'error' });
const server = await serve('test-results/local-build', 0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await launch();
const checks = [];
const errors = [];
const contexts = [];
let failure;
const ok = name => { checks.push(name); console.log(`PASS ${name}`); };
async function waitFor(page, callback, argument, timeout = 12_000) {
  await page.waitForFunction(callback, argument, { timeout });
}
async function pageFor(viewport, reducedMotion = 'no-preference') {
  const context = await browser.newContext({ viewport, reducedMotion, permissions: ['clipboard-read', 'clipboard-write'] });
  contexts.push(context);
  const page = await context.newPage();
  page.on('pageerror', error => errors.push(error.message));
  return page;
}

try {
  const host = await pageFor({ width: 1440, height: 1000 });
  const guest = await pageFor({ width: 390, height: 844 }, 'reduce');
  const third = await pageFor({ width: 1024, height: 900 });
  await host.goto(base);
  await host.locator('#mode-private').click();
  await host.locator('#room-code-input').fill('A0I1');
  await host.locator('#join-btn').click();
  assert.equal(await host.locator('#room-code-input').getAttribute('aria-invalid'), 'true');
  assert.match(await host.locator('#status-text').textContent(), /four characters/);
  ok('native code editing and invalid-code feedback');

  await host.locator('#username').fill('Alex');
  await host.locator('#create-btn').click();
  await host.locator('#room').waitFor({ state: 'visible', timeout: 20_000 });
  const code = await host.locator('#display-code').textContent();
  assert.match(code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  assert.equal(await host.locator('#peer-count').textContent(), '1 in room');
  assert.equal(await host.locator('#room-title').evaluate(element => element === document.activeElement), true);
  ok('host creates a real room and focuses its heading');

  await guest.goto(`${base}#room=${code}`);
  assert.equal(await guest.locator('#room-code-input').inputValue(), code);
  assert.equal(await guest.locator('#join-btn').evaluate(element => element.classList.contains('button-primary')), true);
  await guest.locator('#username').fill('Mia');
  await guest.locator('#join-btn').click();
  await guest.locator('#room').waitFor({ state: 'visible', timeout: 20_000 });
  await third.goto(base);
  await third.locator('#mode-private').click();
  await third.locator('#room-code-input').fill(code.toLowerCase());
  await third.locator('#username').fill('Jules <b>');
  await third.locator('#join-btn').click();
  await third.locator('#room').waitFor({ state: 'visible', timeout: 20_000 });
  for (const page of [host, guest, third]) await waitFor(page, () => document.querySelector('#peer-count').textContent === '3 in room');
  ok('two guests join via real WebRTC and all three membership counts agree');

  await host.locator('#msg-input').fill('A room for a quick conversation');
  await host.locator('#msg-input').press('Enter');
  for (const page of [host, guest, third]) await page.getByText('A room for a quick conversation', { exact: true }).waitFor();
  await guest.locator('#msg-input').fill('No account needed. I am in.');
  await guest.locator('#send-btn').click();
  await third.getByText('No account needed. I am in.', { exact: true }).waitFor();
  ok('encrypted host and guest messages reach every browser through host relaying');

  const literal = '<img src=x onerror=alert(1)>\nStill plain text';
  await third.locator('#msg-input').fill(literal);
  await third.locator('#send-btn').click();
  await waitFor(host, text => [...document.querySelectorAll('.message-body')].some(element => element.textContent === text), literal);
  assert.equal(await host.locator('#chat-box img, #chat-box b').count(), 0);
  assert.ok((await host.locator('#chat-box').textContent()).includes('Jules <b>'));
  ok('multiline text and sender markup render as text without HTML injection');

  await host.locator('#copy-code-btn').click();
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), code);
  await host.locator('#copy-link-btn').click();
  assert.equal(await host.evaluate(() => navigator.clipboard.readText()), `${base}#room=${code}`);
  ok('room-code and invite-link clipboard controls copy the actual values');

  await guest.evaluate(() => Object.defineProperty(navigator.clipboard, 'writeText', { value: async () => { throw new Error('Permission denied'); }, configurable: true }));
  await guest.locator('#copy-link-btn').click();
  assert.match(await guest.locator('#room-notice').textContent(), /Copy this invite: http/);
  ok('denied clipboard access exposes a selectable invite instead of false success');

  for (const page of [host, guest, third]) {
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false);
  }
  assert.equal(await guest.locator('#scene canvas').count(), 0);
  ok('desktop, tablet and 390px room layouts have no overflow; reduced motion loads no WebGL');
  await host.screenshot({ path: 'test-results/room-desktop.png', fullPage: true });
  await guest.screenshot({ path: 'test-results/room-mobile.png', fullPage: true });

  await guest.locator('#leave-btn').click();
  await guest.locator('#confirm-exit').click();
  await guest.locator('#lobby').waitFor({ state: 'visible' });
  assert.equal(await guest.locator('#chat-box').textContent(), '');
  assert.equal(await guest.locator('#join-btn').evaluate(element => element === document.activeElement), true);
  for (const page of [host, third]) await waitFor(page, () => document.querySelector('#peer-count').textContent === '2 in room');
  ok('guest leave clears its history, restores focus, and updates remaining membership');

  await third.locator('#leave-btn').click();
  await third.locator('#exit-dialog').waitFor({ state: 'visible' });
  await host.locator('#leave-btn').click();
  await host.locator('#confirm-exit').click();
  await third.locator('#lobby').waitFor({ state: 'visible' });
  assert.match(await third.locator('#status-text').textContent(), /host closed/);
  assert.equal(await third.locator('#chat-box').textContent(), '');
  assert.equal(new URL(third.url()).hash, '');
  assert.equal(await third.locator('#exit-dialog').evaluate(element => element.open), false);
  ok('host close disconnects guests and clears message DOM and room URLs');

  await guest.locator('#room-code-input').fill(code);
  await guest.locator('#join-btn').click();
  await waitFor(guest, () => !document.querySelector('#join-btn').disabled, null, 25_000);
  assert.match(await guest.locator('#status-text').textContent(), /unavailable|unreachable|too long/);
  assert.equal(await guest.locator('#join-btn').evaluate(element => element === document.activeElement), true);
  ok('a missing room returns an actionable error and releases the join controls');

  await host.locator('#create-btn').click();
  await host.locator('#room').waitFor({ state: 'visible', timeout: 20_000 });
  console.log('Checking the real 60-second idle timeout…');
  await host.waitForTimeout(59_000);
  await host.locator('#leave-btn').click();
  await host.locator('#exit-dialog').waitFor({ state: 'visible' });
  await host.locator('#lobby').waitFor({ state: 'visible', timeout: 6000 });
  assert.equal(await host.locator('#exit-dialog').evaluate(element => element.open), false);
  assert.match(await host.locator('#status-text').textContent(), /60 seconds/);
  assert.equal(await host.locator('#chat-box').textContent(), '');
  ok('the real 60-second browser idle deadline closes and clears the room');

  assert.deepEqual(errors, []);
  ok('zero uncaught browser errors');
  fs.writeFileSync('test-results/browser.json', JSON.stringify({ checks, errors, signaling: 'local PeerServer', transport: 'real WebRTC data channels', simulated: ['clipboard permission denial'], date: new Date().toISOString() }, null, 2));
} catch (error) {
  failure = error;
  console.error(error);
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
  signal.closeAllConnections();
  await new Promise(resolve => signal.close(resolve));
  // PeerServer's housekeeping timers are process-owned and expose no stop API.
  // All browser and HTTP resources are closed above; terminate those timers.
  process.exit(failure ? 1 : 0);
}
