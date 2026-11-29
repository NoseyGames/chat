import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { serve } from '../scripts/serve.mjs';
import { launch } from './launch.mjs';

const base = process.env.CHAT_URL || 'http://127.0.0.1:4400/';
const originalCommit = '47211f8';
const original = execFileSync('git', ['show', `${originalCommit}:index.html`], { encoding: 'utf8' });
const directory = 'test-results/original-client';
fs.mkdirSync(directory, { recursive: true });
fs.writeFileSync(path.join(directory, 'index.html'), original);
const server = await serve(directory, 0);
const oldUrl = `http://127.0.0.1:${server.address().port}/`;
const browser = await launch();
try {
  const oldContext = await browser.newContext({ reducedMotion: 'reduce' });
  await oldContext.route('https://unpkg.com/peerjs@1.5.5/dist/peerjs.min.js', route => route.fulfill({
    status: 200, contentType: 'text/javascript', body: fs.readFileSync('node_modules/peerjs/dist/peerjs.min.js'),
  }));
  const freshContext = await browser.newContext({ reducedMotion: 'reduce' });
  const updated = await freshContext.newPage();
  const legacy = await oldContext.newPage();
  await updated.goto(base);
  await updated.locator('#mode-private').click();
  await updated.locator('#username').fill('Alex');
  await updated.locator('#create-btn').click();
  await updated.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  const code = await updated.locator('#display-code').textContent();
  await legacy.goto(`${oldUrl}#room=${code}`);
  await legacy.locator('#username').fill('Legacy');
  await legacy.locator('#join-btn').click();
  await legacy.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  await updated.locator('#msg-input').fill('From the updated room');
  await updated.locator('#send-btn').click();
  await legacy.getByText('Alex: From the updated room', { exact: true }).waitFor();
  await legacy.locator('#msg-input').fill('From the original client');
  await legacy.locator('#msg-form').evaluate(form => form.requestSubmit());
  await updated.getByText('From the original client', { exact: true }).waitFor();
  assert.equal((await legacy.locator('#chat-box').textContent()).includes('undefined'), false);
  console.log('PASS updated host and original guest exchange real encrypted messages without unknown-packet text');
  await updated.locator('#leave-btn').click();
  await updated.locator('#confirm-exit').click();
  await legacy.locator('#lobby').waitFor({ state: 'visible' });

  await legacy.locator('#create-btn').click();
  await legacy.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  const oldCode = await legacy.locator('#display-code').textContent();
  await updated.goto(`${base}#room=${oldCode}`);
  await updated.locator('#join-btn').click();
  await updated.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  await legacy.locator('#msg-input').fill('From the original host');
  await legacy.locator('#msg-form').evaluate(form => form.requestSubmit());
  await updated.getByText('From the original host', { exact: true }).waitFor();
  await legacy.locator('#leave-btn').click();
  await updated.locator('#lobby').waitFor({ state: 'visible' });
  console.log('PASS original host and updated guest connect, decrypt, and close cleanly');
  fs.writeFileSync('test-results/compatibility.json', JSON.stringify({
    passed: true, originalCommit, signaling: 'PeerJS Cloud default',
    exercised: ['updated host with original guest', 'original host with updated guest'],
    substituted: 'The original PeerJS 1.5.5 CDN script is served from the same installed package version; original app logic is unchanged',
    date: new Date().toISOString(),
  }, null, 2));
} finally {
  await browser.close();
  await new Promise(resolve => server.close(resolve));
}
