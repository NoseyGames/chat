import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { PeerServer } from 'peer';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';
import { PUBLIC_CHAT_ID } from '../src/public-chat.js';

fs.mkdirSync('test-results', { recursive: true });
const signal = await new Promise(resolve => PeerServer({ host: '127.0.0.1', port: 0 }, resolve));
process.env.VITE_PEER_HOST = '127.0.0.1';
process.env.VITE_PEER_PORT = String(signal.address().port);
process.env.VITE_PEER_SECURE = 'false';
process.env.VITE_TEST_PUBLIC_PORT = String(signal.address().port);
await build({ resolve: { alias: [{ find: /^\.\/public-peer-config\.js$/, replacement: fileURLToPath(new URL('./fixtures/public-peer-config.js', import.meta.url)) }] },
  build: { outDir: 'test-results/public-build', emptyOutDir: true }, logLevel: 'error' });
const server = await serve('test-results/public-build', 0);
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await launch();
const errors = [], checks = [], states = [], pages = [], contexts = [];
const sockets = new Map();
let failure;
const quick = process.argv.includes('--quick');
const axe = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const pass = text => { checks.push(text); console.log(`PASS ${text}`); };
const until = async predicate => {
  const end = Date.now() + 25000;
  while (!await predicate()) { if (Date.now() > end) throw new Error('Public browser check did not settle'); await new Promise(resolve => setTimeout(resolve, 100)); }
};
async function visitor(name, width = 1440) {
  const context = await browser.newContext({ viewport: { width, height: width < 600 ? 844 : 1000 },
    reducedMotion: 'reduce', permissions: ['clipboard-read', 'clipboard-write'] });
  contexts.push(context);
  const page = await context.newPage(); pages.push(page); sockets.set(page, []);
  page.on('pageerror', error => errors.push(error.message));
  page.on('websocket', socket => {
    const record = { id: new URL(socket.url()).searchParams.get('id'), closed: false };
    sockets.get(page).push(record); socket.on('close', () => { record.closed = true; });
  });
  await page.goto(`${base}?source=public-test#public`);
  await page.locator('#username').fill(name);
  return page;
}
async function ready(page, count) {
  await page.locator('#room').waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForFunction(count => document.getElementById('room-role').textContent === 'Open to everyone'
    && document.getElementById('peer-count').textContent === `${count} online`, count, { timeout: 25000 });
}
async function accessibility(page, name) {
  await page.addScriptTag({ content: axe });
  const violations = await page.evaluate(async () => (await window.axe.run()).violations.map(item => ({ id: item.id, impact: item.impact })));
  states.push({ name, violations }); assert.deepEqual(violations, []);
}
try {
  const visitors = await Promise.all([visitor('Alex'), visitor('Mia',390), visitor('Sam',1024)]);
  await accessibility(visitors[1], 'public lobby mobile');
  const primary = await visitors[1].locator('#public-btn').boundingBox();
  assert.ok(primary.y + primary.height <= 844);
  await Promise.all(visitors.map(page => page.locator('#public-btn').click()));
  await Promise.all(visitors.map(page => ready(page,3)));
  pass('simultaneous visitors join the same Public Chat with three actual members');
  assert.equal(visitors.filter(page => sockets.get(page).some(record => record.id === PUBLIC_CHAT_ID && !record.closed)).length,1);
  assert.equal(await visitors[0].locator('#idle-countdown').textContent(),'No idle limit');
  assert.equal(await visitors[0].locator('#copy-code-btn').isVisible(),false);
  pass('one shared relay, public identity, and no private-code or idle controls');
  await visitors[0].locator('#msg-input').fill('Hello to the public chat.');
  await visitors[0].locator('#send-btn').click();
  await Promise.all(visitors.map(page => page.getByText('Hello to the public chat.',{exact:true}).waitFor()));
  await visitors[1].locator('#msg-input').fill('<img src=x onerror=alert(1)> Public text');
  await visitors[1].locator('#send-btn').click();
  await Promise.all(visitors.map(page => page.getByText('<img src=x onerror=alert(1)> Public text',{exact:true}).waitFor()));
  assert.equal(await visitors[0].locator('#chat-box img').count(),0);
  pass('bidirectional public messages reach everyone and markup stays literal text');
  const late = await visitor('Casey',390); visitors.push(late);
  await late.locator('#public-btn').click();
  await Promise.all(visitors.map(page => ready(page,4)));
  await late.getByText('Hello to the public chat.',{exact:true}).waitFor();
  await late.getByText('<img src=x onerror=alert(1)> Public text',{exact:true}).waitFor();
  pass('a later visitor receives the current recent conversation');
  await visitors[0].getByRole('link',{name:'How rooms work'}).click();
  await visitors[0].locator('#public-help').waitFor({state:'visible'});
  await accessibility(visitors[0],'public help');
  await visitors[0].keyboard.press('Escape');
  await visitors[0].locator('#copy-link-btn').click();
  const link=await visitors[0].evaluate(()=>navigator.clipboard.readText());
  assert.equal(new URL(link).hash,'#public');
  assert.equal(new URL(link).search,'?source=public-test');
  pass('public help preserves the session and copied links always point to the one public destination');
  await accessibility(visitors[0],'public conversation desktop');
  await accessibility(visitors[1],'public conversation mobile');
  for(const page of visitors) assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);
  await visitors[0].screenshot({path:'test-results/public-desktop.png',fullPage:true});
  await visitors[1].screenshot({path:'test-results/public-mobile.png',fullPage:true});
  pass('public desktop and phone states have no overflow or axe violations');
  const relay=visitors.find(page=>sockets.get(page).some(record=>record.id===PUBLIC_CHAT_ID&&!record.closed));
  const remaining=visitors.filter(page=>page!==relay);
  const drafted=remaining[0]; await drafted.locator('#msg-input').fill('A draft during reconnection');
  await relay.close();
  await Promise.all(remaining.map(page=>ready(page,3)));
  assert.equal(await drafted.locator('#msg-input').inputValue(),'A draft during reconnection');
  assert.equal(remaining.filter(page=>sockets.get(page).some(record=>record.id===PUBLIC_CHAT_ID&&!record.closed)).length,1);
  for(const page of remaining) assert.equal(await page.getByText('Hello to the public chat.',{exact:true}).count(),1);
  await drafted.locator('#send-btn').click();
  await Promise.all(remaining.map(page=>page.getByText('A draft during reconnection',{exact:true}).waitFor()));
  pass('closing the relay elects one replacement, preserves drafts/history, and messaging resumes');
  const privatePage=await visitor('Private');
  await privatePage.locator('#mode-private').click();
  await privatePage.locator('#create-btn').click();
  await privatePage.locator('#room').waitFor({state:'visible'});
  await privatePage.locator('#msg-input').fill('This stays in the private room.');
  await privatePage.locator('#send-btn').click();
  await privatePage.getByText('This stays in the private room.',{exact:true}).waitFor();
  for(const page of remaining) assert.equal(await page.getByText('This stays in the private room.',{exact:true}).count(),0);
  pass('private conversations remain separate from Public Chat');
  // This is wall-clock time: no accelerated timers or replaced transport.
  if (!quick) {
    await remaining[0].waitForTimeout(65000);
    await Promise.all(remaining.map(page=>ready(page,3)));
    await remaining[0].locator('#msg-input').fill('Still here after the idle minute.');
    await remaining[0].locator('#send-btn').click();
    await Promise.all(remaining.map(page=>page.getByText('Still here after the idle minute.',{exact:true}).waitFor()));
    pass('Public Chat remains connected and usable beyond the real 60-second private idle deadline');
  }
  await remaining[1].locator('#leave-btn').click();
  assert.equal(await remaining[1].locator('#exit-title').textContent(),'Leave Public Chat?');
  await remaining[1].locator('#confirm-exit').click();
  await remaining[1].locator('#lobby').waitFor({state:'visible'});
  assert.equal(await remaining[1].locator('#chat-box').textContent(),'');
  await Promise.all([remaining[0],remaining[2]].map(page=>ready(page,2)));
  pass('leaving clears only that visitor’s view while the public conversation continues');
  assert.deepEqual(errors,[]);
  fs.writeFileSync(`test-results/public${quick?'-quick':''}.json`,JSON.stringify({checks,states,errors,transport:'real WebRTC',signaling:'isolated local PeerServer',idle:quick?'not repeated in quick pass':'65 seconds wall-clock',date:new Date().toISOString()},null,2));
} catch (error) {
  failure = error; console.error(error);
} finally {
  await Promise.all(contexts.map(context=>context.close().catch(()=>{})));
  await browser.close();
  server.closeAllConnections();
  await new Promise(resolve=>server.close(resolve));
  signal.closeAllConnections();
  await new Promise(resolve=>signal.close(resolve));
  // PeerServer 1.x exposes no stop API for its process-owned housekeeping timers.
  process.exit(failure ? 1 : 0);
}
