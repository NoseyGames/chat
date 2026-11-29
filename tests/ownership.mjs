import assert from 'node:assert/strict';
import fs from 'node:fs';
import { launch } from './launch.mjs';

const browser = await launch();
const checks = [];
const pass = text => { checks.push(text); console.log(`PASS ${text}`); };
try {
  const context = await browser.newContext({ reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  await context.addInitScript(() => {
    const original = crypto.subtle.encrypt.bind(crypto.subtle);
    window.testEncryption = { hold: false, pending: [] };
    crypto.subtle.encrypt = (...args) => {
      let payload;
      try { payload = JSON.parse(new TextDecoder().decode(args[2])); } catch { return original(...args); }
      if (payload.type !== 'chat' || !window.testEncryption.hold) return original(...args);
      return new Promise((resolve, reject) => window.testEncryption.pending.push({
        resolve: () => original(...args).then(resolve, reject), reject: () => reject(new Error('Controlled preparation failure')),
      }));
    };
    const write = navigator.clipboard.writeText.bind(navigator.clipboard);
    window.testClipboard = { hold: false, pending: [] };
    navigator.clipboard.writeText = value => window.testClipboard.hold
      ? new Promise((resolve, reject) => window.testClipboard.pending.push({ value, resolve, reject: () => reject(new Error('Controlled clipboard denial')) }))
      : write(value);
  });
  const page = await context.newPage();
  const errors = []; page.on('pageerror', error => errors.push(error.message));
  await page.goto('http://127.0.0.1:4400/?probe=1');
  const open = async () => { await page.locator('#mode-private').click(); await page.locator('#create-btn').click(); await page.locator('#room').waitFor({ state: 'visible', timeout: 20_000 }); return page.locator('#display-code').textContent(); };
  const leave = async () => { await page.locator('#leave-btn').click(); await page.locator('#confirm-exit').click(); await page.locator('#lobby').waitFor({ state: 'visible' }); };
  const holdSend = async text => {
    await page.evaluate(() => { window.testEncryption.hold = true; });
    await page.locator('#msg-input').fill(text);
    await page.locator('#msg-form').evaluate(form => form.requestSubmit());
    await page.waitForFunction(() => window.testEncryption.pending.length > 0);
  };
  const releaseSend = async reject => page.evaluate(reject => { const operation = window.testEncryption.pending.shift(); reject ? operation.reject() : operation.resolve(); }, reject);
  await open();
  await holdSend('first');
  await page.locator('#msg-form').evaluate(form => { form.requestSubmit(); form.requestSubmit(); });
  assert.equal(await page.evaluate(() => window.testEncryption.pending.length), 1);
  assert.equal(await page.locator('#send-btn').isDisabled(), true);
  await page.locator('#msg-input').fill('second');
  await releaseSend(false);
  await page.waitForFunction(() => document.querySelectorAll('.message').length === 1 && document.querySelector('#msg-form').getAttribute('aria-busy') === 'false');
  assert.equal(await page.locator('#msg-input').inputValue(), 'second');
  assert.match(await page.locator('.message-state').textContent(), /Only in this tab/);
  pass('one pending submit appends once and preserves a newer draft');

  await holdSend('same');
  await page.locator('#msg-input').fill('changed');
  await page.locator('#msg-input').fill('same');
  await releaseSend(false);
  await page.waitForFunction(() => document.querySelectorAll('.message').length === 2 && document.querySelector('#msg-form').getAttribute('aria-busy') === 'false');
  assert.equal(await page.locator('#msg-input').inputValue(), 'same');
  pass('editing back to identical text still preserves the revised draft');

  await holdSend('keep on failure'); await releaseSend(true);
  await page.waitForFunction(() => document.querySelector('#msg-form').getAttribute('aria-busy') === 'false');
  assert.equal(await page.locator('#msg-input').inputValue(), 'keep on failure');
  assert.equal(await page.locator('.message').count(), 2);
  assert.match(await page.locator('#room-notice').textContent(), /not sent/);
  pass('preparation rejection preserves the draft and appends nothing');

  await holdSend('old room'); await leave(); await open();
  await holdSend('new room');
  await releaseSend(false);
  await page.waitForTimeout(100);
  assert.equal(await page.locator('.message').count(), 0);
  assert.equal(await page.locator('#send-btn').isDisabled(), true);
  await releaseSend(false);
  await page.waitForFunction(() => document.querySelectorAll('.message').length === 1 && document.querySelector('#msg-form').getAttribute('aria-busy') === 'false');
  assert.equal(await page.locator('.message-body').textContent(), 'new room');
  pass('old encryption cannot append to or unlock a later room');

  await page.evaluate(() => { window.testClipboard.hold = true; });
  await page.locator('#copy-link-btn').click(); await leave(); const newCode = await open();
  await page.locator('#copy-link-btn').click();
  await page.evaluate(() => window.testClipboard.pending.shift().resolve());
  await page.waitForTimeout(50);
  assert.equal(await page.locator('#room-notice').textContent(), '');
  assert.equal(await page.locator('#copy-link-btn [data-copy-label]').textContent(), 'Copy Link');
  await page.evaluate(() => window.testClipboard.pending.shift().reject());
  await page.waitForFunction(() => document.querySelector('#room-notice').textContent.startsWith('Copy this invite:'));
  assert.ok((await page.locator('#room-notice').textContent()).includes(`#room=${newCode}`));
  pass('stale clipboard success is ignored while the current denial exposes its own URL');

  await page.locator('#copy-link-btn').click(); await leave(); await open();
  await page.locator('#copy-link-btn').click();
  await page.evaluate(() => window.testClipboard.pending.shift().reject());
  await page.waitForTimeout(50);
  assert.equal(await page.locator('#room-notice').textContent(), '');
  await page.evaluate(() => window.testClipboard.pending.shift().resolve());
  await page.waitForFunction(() => document.querySelector('#copy-link-btn [data-copy-label]').textContent === 'Copied');
  await leave(); const currentCode = await open();
  await page.waitForTimeout(2100);
  assert.equal(await page.locator('#room-notice').textContent(), '');
  assert.equal(await page.locator('#copy-link-btn [data-copy-label]').textContent(), 'Copy Link');
  pass('stale clipboard rejection and old feedback timers cannot affect a later room');

  await page.locator('#leave-btn').click();
  await page.evaluate(() => { window.oldConfirm = document.querySelector('#confirm-exit'); window.oldExit = document.querySelector('#exit-dialog'); });
  await page.keyboard.press('Escape');
  assert.equal(await page.locator('#leave-btn').evaluate(element => element === document.activeElement), true);
  await page.locator('#leave-btn').click();
  await page.evaluate(() => { window.oldConfirm.click(); window.oldExit.dispatchEvent(new Event('close')); });
  assert.equal(await page.locator('#exit-dialog').evaluate(element => element.open), true);
  assert.equal(await page.locator('#room').isVisible(), true);
  await page.locator('#cancel-exit').click();
  pass('Escape restores focus and detached confirmation callbacks cannot act on a new dialog');

  await page.evaluate(() => { window.testClipboard.hold = false; location.hash = 'how-rooms-work'; });
  await page.locator('#copy-link-btn').click();
  const link = await page.evaluate(() => navigator.clipboard.readText());
  const copied = new URL(link);
  assert.equal(copied.hash, `#room=${currentCode}`); assert.equal(copied.search, '?probe=1');
  assert.equal(await page.locator('#display-code').textContent(), currentCode);
  await leave();
  assert.equal(new URL(page.url()).hash, '#how-rooms-work');
  pass('active-session invite links retain query parameters and section navigation survives exit');
  await page.goto('http://127.0.0.1:4400/#room=A7K9EXTRA');
  assert.match(await page.locator('#status-text').textContent(), /exactly four/);
  assert.equal(await page.locator('#room').isVisible(), false);
  await page.goto('http://127.0.0.1:4400/#how-rooms-work');
  assert.equal(await page.locator('#room-code-input').getAttribute('aria-invalid'), null);
  pass('malformed invitations are rejected and ordinary section fragments remain ordinary');
  assert.deepEqual(errors, []);
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/ownership.json', JSON.stringify({ checks, errors, simulated: ['encryption scheduling/rejection', 'clipboard promise timing/rejection'], encryption: 'the held successful operations use real Web Crypto', signaling: 'PeerJS Cloud default', date: new Date().toISOString() }, null, 2));
} finally { await browser.close(); }
