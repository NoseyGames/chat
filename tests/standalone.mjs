import assert from 'node:assert/strict';
import fs from 'node:fs';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';

const html = fs.readFileSync('standalone.html', 'utf8');
let servedHtml = html;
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
  await page.locator('#mode-private').click();
  await page.locator('#create-btn').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#create-btn').isEnabled(), true);
  await page.getByRole('link', { name: 'How rooms work' }).click();
  await page.locator('#help-dialog').waitFor({ state: 'visible' });
  await page.keyboard.press('Escape');
  console.log('PASS standalone document renders with embedded CSS, scripts and fonts; help opens in place');

  // Only substitute the not-yet-published CDN document. The SVG wrapper,
  // HTML document, browser crypto, and public signaling service run normally.
  await page.route('https://cdn.jsdelivr.net/gh/NoseyGames/chat@main/standalone.html?*', route => route.fulfill({
    status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: servedHtml,
  }));
  await page.goto(`${base}index.svg`);
  // SVG uses an explicitly prefixed XHTML iframe. Select its browser frame
  // directly; Playwright's frameLocator tag check rejects that namespace prefix.
  const frame = page.frames().find(candidate => candidate.parentFrame());
  assert.ok(frame, 'The SVG document should create its XHTML iframe');
  await frame.locator('#mode-private').click();
  await frame.locator('#create-btn').waitFor({ state: 'visible', timeout: 15_000 });
  await frame.locator('#username').fill('SVG check');
  await frame.locator('#create-btn').click();
  await frame.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  const code = await frame.locator('#display-code').textContent();
  assert.match(code, /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/);
  await frame.locator('#copy-link-btn').click();
  const invite = await frame.evaluate(() => navigator.clipboard.readText());
  assert.equal(invite, `${base}index.svg#room=${code}`);
  const keyDownload=page.waitForEvent('download');await frame.locator('#save-key-btn').click();
  const exportedKey=await keyDownload;fs.mkdirSync('test-results',{recursive:true});await exportedKey.saveAs('test-results/standalone-room-key.svg');
  const keySource=fs.readFileSync('test-results/standalone-room-key.svg','utf8');
  assert.ok(keySource.includes(`${base}index.svg#room=${code}`));assert.doesNotMatch(keySource,/<script\b|<foreignObject\b/i);
  const guestContext = await browser.newContext({ reducedMotion: 'reduce' });
  await guestContext.route('https://cdn.jsdelivr.net/gh/NoseyGames/chat@main/standalone.html?*', route => route.fulfill({
    status: 200, contentType: 'text/html', headers: { 'access-control-allow-origin': '*' }, body: servedHtml,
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
  // Keep live cloud verification separate from people using the actual public chat.
  servedHtml = html.replaceAll('noseygames-chat-public-v1', `noseygames-chat-svg-test-${crypto.randomUUID()}`);
  assert.notEqual(servedHtml, html);
  const publicSvgUrl = `${base}index.svg?public-test=${crypto.randomUUID()}#public`;
  await page.goto(publicSvgUrl);
  const publicHost = page.frames().find(candidate => candidate.parentFrame());
  await publicHost.locator('#public-btn').waitFor({state:'visible'});
  await publicHost.locator('#public-btn').click();
  await publicHost.locator('#room').waitFor({state:'visible',timeout:25000});
  assert.equal(await publicHost.locator('#peer-count').textContent(),'1 online','The isolated public test destination should start with one participant');
  await publicHost.locator('#copy-link-btn').click();
  const publicInvite=await publicHost.evaluate(()=>navigator.clipboard.readText());
  assert.equal(publicInvite,publicSvgUrl);
  await guestPage.goto(publicInvite);
  const publicGuest=guestPage.frames().find(candidate=>candidate.parentFrame());
  await publicGuest.locator('#public-btn').waitFor({state:'visible'});
  await publicGuest.locator('#public-btn').click();
  await publicGuest.locator('#room').waitFor({state:'visible',timeout:25000});
  await publicHost.waitForFunction(()=>document.getElementById('peer-count').textContent==='2 online');
  await publicHost.locator('#msg-input').fill('Public chat check through the SVG');
  await publicHost.locator('#send-btn').click();
  await publicGuest.getByText('Public chat check through the SVG',{exact:true}).waitFor();
  await publicHost.locator('#leave-btn').click(); await publicHost.locator('#confirm-exit').click();
  await publicGuest.waitForFunction(()=>document.getElementById('room-role').textContent==='Open to everyone'&&document.getElementById('peer-count').textContent==='1 online',null,{timeout:25000});
  await publicGuest.locator('#msg-input').fill('The public chat stays open');
  await publicGuest.locator('#send-btn').click();
  await publicGuest.getByText('The public chat stays open',{exact:true}).waitFor();
  console.log('PASS shared Public Chat, SVG #public links, live cloud messages, and relay departure');
  fs.mkdirSync('test-results', { recursive: true });
  fs.writeFileSync('test-results/standalone.json', JSON.stringify({ passed: true, embeddedScripts: true, embeddedStyles: true, embeddedFonts: true, svgRoomExercised: true, svgInviteAndMessages: true, publicCloudExercised: true, publicRelayDeparture: true, substituted: 'CDN response body replaced with the local generated document, using an isolated public test ID; branch is not published on main', signaling: 'PeerJS Cloud default', errors, date: new Date().toISOString() }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
