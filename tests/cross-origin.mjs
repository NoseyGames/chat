import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { PeerServer } from 'peer';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';
import { PUBLIC_BROKER } from '../src/public-peer-config.js';

const cloud = process.argv.includes('--cloud');
const sharedId = `noseygames-chat-origin-test-${crypto.randomUUID()}`;
const output = `test-results/cross-origin${cloud ? '-cloud' : ''}`;
fs.mkdirSync(output, { recursive: true });
const checks = [], errors = [], sockets = [], contexts = [], servers = [];
let signal, browser, failure;
const pass = text => { checks.push(text); console.log(`PASS ${text}`); };
async function ready(page, count) {
  await page.locator('#room').waitFor({ state: 'visible', timeout: 25000 });
  await page.waitForFunction(count => document.getElementById('room-role').textContent === 'Open to everyone'
    && document.getElementById('peer-count').textContent === `${count} online`, count, { timeout: 25000 });
}
try {
  if (!cloud) {
    signal = await new Promise(resolve => PeerServer({ host: '127.0.0.1', port: 0 }, resolve));
    process.env.VITE_TEST_PUBLIC_PORT = String(signal.address().port);
  }
  for (const site of ['a','b']) {
    // Distinct private settings must not partition the shared public conversation.
    process.env.VITE_PEER_HOST = `private-${site}.invalid`;
    process.env.VITE_PEER_PORT = site === 'a' ? '1111' : '2222';
    process.env.VITE_PEER_PATH = `/${site}`;
    process.env.VITE_PEER_SECURE = 'false';
    process.env.SITE_URL = `https://website-${site}.invalid/`;
    await build({
      base: '/',
      resolve: cloud ? {} : { alias: [{ find: /^\.\/public-peer-config\.js$/,
        replacement: fileURLToPath(new URL('./fixtures/public-peer-config.js', import.meta.url)) }] },
      plugins: [{ name: 'isolate-cross-origin-test-room', transform(code, id) {
        if (!id.replaceAll('\\','/').endsWith('/src/public-chat.js')) return;
        const changed = code.replace(/export const PUBLIC_CHAT_ID = '[^']+';/, `export const PUBLIC_CHAT_ID = ${JSON.stringify(sharedId)};`);
        assert.notEqual(changed, code, 'Test isolation must replace only the public destination');
        return changed;
      } }],
      build: { outDir: `${output}/${site}`, emptyOutDir: true }, logLevel: 'error',
    });
    servers.push(await serve(`${output}/${site}`, 0));
  }
  const urls = [`http://north.localhost:${servers[0].address().port}/?site=first#public`, `http://south.localhost:${servers[1].address().port}/index.html?site=second#public`];
  assert.notEqual(new URL(urls[0]).origin,new URL(urls[1]).origin);
  assert.notEqual(new URL(urls[0]).hostname,new URL(urls[1]).hostname);
  browser = await launch();
  async function visitor(url, name, invitation, keyFile) {
    const context = await browser.newContext({ viewport: { width: 1024, height: 900 }, reducedMotion: 'reduce',
      permissions: ['clipboard-read','clipboard-write'] });
    contexts.push(context);
    const page = await context.newPage();
    const ownedSockets=[];
    page.once('close',()=> {for(const record of ownedSockets) record.closed=true;});
    page.on('pageerror',error=>errors.push(error.message));
    page.on('websocket',socket=> {
      const url = new URL(socket.url());
      const record = { broker: url.origin, id: url.searchParams.get('id'), closed: false };
      sockets.push(record); ownedSockets.push(record); socket.on('close',()=> {record.closed=true;});
    });
    await page.goto(url);
    assert.equal(await page.evaluate(()=>isSecureContext),true);
    if(invitation) {
      await page.locator('#mode-private').click();await page.locator('#room-code-input').focus();
      await page.evaluate(text=>navigator.clipboard.writeText(text),invitation);
      await page.locator('#room-code-input').press('ControlOrMeta+V');
      await page.waitForFunction(()=>document.getElementById('mode-public').getAttribute('aria-selected')==='true');
      assert.equal(new URL(page.url()).origin,new URL(url).origin);assert.equal(await page.locator('#room').isVisible(),false);
      await page.screenshot({path:`${output}/invitation-accepted-b.png`});
      pass('a public invitation copied from one origin and pasted with the native keyboard selects the shared chat on the other origin without navigating or autojoining');
    }
    if(keyFile) {
      await page.locator('#mode-private').click();
      const chooser=page.waitForEvent('filechooser');await page.locator('#open-key-btn').click();await (await chooser).setFiles(keyFile);
      await page.waitForFunction(()=>document.getElementById('mode-public').getAttribute('aria-selected')==='true');
      assert.equal(new URL(page.url()).origin,new URL(url).origin);assert.equal(await page.locator('#room').isVisible(),false);
      await page.screenshot({path:`${output}/key-file-accepted-b.png`});
      pass('an actual public SVG key saved on the first origin opens the same destination on the other origin while preserving its website and explicit Join');
    }
    await page.locator('#username').fill(name);
    await page.locator('#public-btn').click();
    return page;
  }
  const first = await visitor(urls[0],'Origin A');
  await ready(first,1);
  await first.locator('#msg-input').fill('Message from the first origin');
  await first.locator('#send-btn').click();
  await first.getByText('Message from the first origin',{exact:true}).waitFor();
  await first.locator('#copy-link-btn').click();
  const publicInvitation=await first.evaluate(()=>navigator.clipboard.readText());
  const keyDownload=first.waitForEvent('download');await first.locator('#save-key-btn').click();
  const keyPath=`${output}/public-key.svg`;await (await keyDownload).saveAs(keyPath);
  const second = await visitor(urls[1],'Origin B',publicInvitation,keyPath);
  await Promise.all([ready(first,2),ready(second,2)]);
  assert.notEqual(await first.evaluate(()=>location.origin),await second.evaluate(()=>location.origin));
  await second.getByText('Message from the first origin',{exact:true}).waitFor();
  pass('different hostnames, ports, builds and private-broker settings share one public conversation and recent history');
  await second.locator('#msg-input').fill('Reply from the second origin');
  await second.locator('#send-btn').click();
  await first.getByText('Reply from the second origin',{exact:true}).waitFor();
  pass('messages sync in both directions across the two website origins');
  const expectedBroker = cloud ? `wss://${PUBLIC_BROKER.host}` : `ws://127.0.0.1:${signal.address().port}`;
  assert.ok(sockets.length > 0);
  assert.ok(sockets.every(socket=>socket.broker===expectedBroker));
  assert.equal(sockets.filter(socket=>socket.id===sharedId&&!socket.closed).length,1);
  pass('both websites use exactly the same public broker and relay identity without contacting either private broker');
  for (const [index,page] of [first,second].entries()) {
    await page.locator('#copy-link-btn').click();
    const copied = new URL(await page.evaluate(()=>navigator.clipboard.readText()));
    assert.equal(copied.origin,new URL(urls[index]).origin);
    assert.equal(copied.pathname,new URL(urls[index]).pathname);
    assert.equal(copied.search,new URL(urls[index]).search);
    assert.equal(copied.hash,'#public');
  }
  pass('public share links keep each website’s own origin while identifying the same public chat');
  await second.reload(); await second.locator('#username').fill('Origin B'); await second.locator('#public-btn').click();
  await Promise.all([ready(first,2),ready(second,2)]);
  assert.equal(await second.getByText('Message from the first origin',{exact:true}).count(),1);
  assert.equal(await second.getByText('Reply from the second origin',{exact:true}).count(),1);
  pass('reloading the other website restores recent messages without duplicate entries');
  await first.close(); await ready(second,1);
  const third = await visitor(urls[0],'Origin A again');
  await Promise.all([ready(second,2),ready(third,2)]);
  await third.getByText('Reply from the second origin',{exact:true}).waitFor();
  await second.locator('#msg-input').fill('Still shared after the relay changed domains');
  await second.locator('#send-btn').click();
  await third.getByText('Still shared after the relay changed domains',{exact:true}).waitFor();
  assert.equal(sockets.filter(socket=>socket.id===sharedId&&!socket.closed).length,1);
  pass('relay replacement across domains preserves history and continues syncing with a returning website');
  assert.deepEqual(errors,[]);
  await second.screenshot({path:`${output}/origin-b.png`}); await third.screenshot({path:`${output}/origin-a.png`});
  fs.writeFileSync(`${output}/report.json`,JSON.stringify({checks,errors,origins:urls.map(url=>new URL(url).origin),
    signaling:cloud?'actual pinned PeerJS Cloud':'isolated local PeerServer',transport:'real WebRTC',
    substitutions:cloud?['public destination replaced with a unique test ID to isolate other public visitors']:
      ['public broker module aliased to an isolated local PeerServer','public destination replaced with a unique test ID'],
    privateBrokerSettings:['private-a.invalid:1111/a','private-b.invalid:2222/b'],
    publicBroker:expectedBroker,invitationSource:publicInvitation,date:new Date().toISOString()},null,2));
} catch(error) {failure=error; console.error(error);}
finally {
  await Promise.all(contexts.map(context=>context.close().catch(()=>{})));
  await browser?.close();
  for (const server of servers) {server.closeAllConnections(); await new Promise(resolve=>server.close(resolve));}
  if (signal) {signal.closeAllConnections(); await new Promise(resolve=>signal.close(resolve));}
  // The isolated PeerServer's housekeeping timers have no public stop API.
  process.exit(failure?1:0);
}
