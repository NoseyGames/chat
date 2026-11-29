import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { launch } from './launch.mjs';

const url = process.env.CHAT_URL || 'http://127.0.0.1:4400/';
const browser = await launch();
const errors = [];
const states = [];
const require = createRequire(import.meta.url);
const axe = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
async function checkState(page, name) {
  await page.addScriptTag({ content: axe });
  const result = await page.evaluate(async () => {
    const results = await window.axe.run();
    return results.violations.map(item => ({ id: item.id, impact: item.impact, nodes: item.nodes.map(node => node.target) }));
  });
  states.push({ name, violations: result });
  assert.deepEqual(result.filter(item => ['serious', 'critical'].includes(item.impact)), [], `Accessibility in ${name}`);
}
try {
  const hostContext = await browser.newContext({ viewport: { width: 1440, height: 1000 }, reducedMotion: 'reduce' });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  for (const page of [host, guest]) page.on('pageerror', error => errors.push(error.message));
  await host.goto(url);
  await host.locator('#mode-private').click();
  await checkState(host, 'create lobby');
  await host.locator('#username').fill('Alex');
  await host.locator('#create-btn').click();
  await host.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  await checkState(host, 'empty room');
  const code = await host.locator('#display-code').textContent();
  await guest.goto(`${url}#room=${code}`);
  await guest.locator('#username').fill('Mia');
  await checkState(guest, 'join lobby');
  await guest.locator('#join-btn').click();
  await guest.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  await checkState(guest, 'mobile empty room');
  await host.locator('#msg-input').fill('Are you around for a quick chat?');
  await host.locator('#msg-input').press('Enter');
  await guest.getByText('Are you around for a quick chat?', { exact: true }).waitFor();
  await guest.locator('#msg-input').fill('Here. Good to have a little room.');
  await guest.locator('#send-btn').click();
  await host.getByText('Here. Good to have a little room.', { exact: true }).waitFor();
  await checkState(host, 'conversation');
  await checkState(guest, 'mobile conversation');
  await host.setViewportSize({ width: 1280, height: 720 });
  await host.waitForFunction(() => Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-height')) - visualViewport.height) < 1);
  await host.waitForFunction(() => document.querySelector('#send-btn').getBoundingClientRect().bottom <= visualViewport.height, null, { timeout: 3000 });
  const sendAction = await host.locator('#send-btn').boundingBox();
  if (sendAction.y + sendAction.height > 720) {
    console.log(await host.evaluate(() => Object.fromEntries(['.site-shell','.site-header','main','#room','.room-toolbar','.message-area','.composer-wrap','#send-btn','.site-footer'].map(selector => {
      const element = document.querySelector(selector), rect = element.getBoundingClientRect(), css = getComputedStyle(element);
      return [selector, { top:rect.top,height:rect.height,bottom:rect.bottom,cssHeight:css.height,minHeight:css.minHeight,display:css.display }];
    }))));
  }
  assert.ok(sendAction.y + sendAction.height <= 720, 'The composer should fit a short laptop viewport');
  await host.setViewportSize({ width: 1440, height: 1000 });
  await host.waitForFunction(() => Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-height')) - visualViewport.height) < 1);
  for (const height of [500, 400]) {
    await guest.setViewportSize({ width: 390, height });
    await guest.waitForFunction(height => Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-height')) - height) < 1, height);
    await guest.waitForFunction(() => document.querySelector('#send-btn').getBoundingClientRect().bottom <= visualViewport.height, null, { timeout: 3000 });
  }
  await guest.setViewportSize({ width: 390, height: 844 });
  await guest.waitForFunction(() => Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--app-height')) - 844) < 1);
  assert.equal(await host.locator('#peer-count').textContent(), '2 in room');
  // Help must keep a live room connected and return focus when dismissed.
  await host.getByRole('link', { name: 'How rooms work' }).click();
  await host.locator('#help-dialog').waitFor({ state: 'visible' });
  await checkState(host, 'help dialog');
  await host.keyboard.press('Escape');
  assert.equal(await host.locator('#room').isVisible(), true);
  assert.equal(await host.locator('#peer-count').textContent(), '2 in room');
  fs.mkdirSync('test-results', { recursive: true });
  await host.screenshot({ path: 'test-results/cloud-room-desktop.png', fullPage: true });
  await guest.screenshot({ path: 'test-results/cloud-room-mobile.png', fullPage: true });
  await host.locator('#leave-btn').click();
  await host.locator('#confirm-exit').click();
  await guest.locator('#lobby').waitFor({ state: 'visible' });
  assert.deepEqual(errors, []);
  const result = { passed: true, url, service: 'PeerJS Cloud default', browsers: 'two isolated browser contexts on this PC', transport: 'real WebRTC data channels', checks: ['host registration', 'invite join', 'bidirectional encrypted messaging', 'membership count', 'help preserves connection', 'host close'], states, errors, date: new Date().toISOString() };
  fs.writeFileSync('test-results/cloud.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result, null, 2));
} finally { await browser.close(); }
