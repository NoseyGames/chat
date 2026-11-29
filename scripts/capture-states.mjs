import fs from 'node:fs';
import path from 'node:path';
import { launch } from '../tests/launch.mjs';

const base = process.env.CHAT_URL || 'http://127.0.0.1:4400/';
const output = process.argv[2] || '.jury/final/states';
fs.mkdirSync(output, { recursive: true });
const browser = await launch();
const errors = [];
const frames = [];
async function shot(page, name) { await page.screenshot({ path: path.join(output, name), fullPage: true }); }
try {
  const hostContext = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const guestContext = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const host = await hostContext.newPage();
  const guest = await guestContext.newPage();
  for (const page of [host, guest]) page.on('pageerror', error => errors.push(error.message));
  await host.goto(base);
  await host.locator('#mode-private').click();
  await host.locator('#room-code-input').fill('A7K9');
  await host.locator('#room-code-input').focus();
  await host.waitForTimeout(350);
  await shot(host, 'invitation-preview-desktop.png');
  await host.locator('#room-code-input').fill('');
  await host.locator('#username').fill('Alex');
  await shot(host, 'create-00-before.png');
  await host.locator('#create-btn').click();
  await host.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  const start = Date.now();
  for (const [index, delay] of [0, 180, 380, 600, 950].entries()) {
    const remaining = delay - (Date.now() - start);
    if (remaining > 0) await host.waitForTimeout(remaining);
    const filename = `create-${String(index + 1).padStart(2, '0')}-transition.png`;
    frames.push({ filename, elapsedMs: Date.now() - start });
    await shot(host, filename);
  }
  await shot(host, 'room-empty-desktop.png');
  const code = await host.locator('#display-code').textContent();
  await guest.goto(`${base}#room=${code}`);
  await guest.locator('#username').fill('Mia');
  await shot(guest, 'join-mobile.png');
  await guest.locator('#join-btn').click();
  await guest.locator('#room').waitFor({ state: 'visible', timeout: 25_000 });
  await host.locator('#msg-input').fill('Are you around for a quick chat?');
  await host.locator('#msg-input').press('Enter');
  await guest.getByText('Are you around for a quick chat?', { exact: true }).waitFor();
  await guest.locator('#msg-input').fill('Here. Good to have a little room.');
  await guest.locator('#send-btn').click();
  await host.getByText('Here. Good to have a little room.', { exact: true }).waitFor();
  const paragraph='We can leave this tab open while we plan the afternoon. I will send the address to the others, then we can decide on a place and a time together. A small room is enough for a proper conversation.';
  await host.locator('#msg-input').fill(paragraph);await host.locator('#send-btn').click();await guest.getByText(paragraph,{exact:true}).waitFor();
  await shot(host, 'conversation-desktop.png');
  await shot(guest, 'conversation-mobile.png');
  await host.getByRole('link', { name: 'How rooms work' }).click();
  await host.locator('#help-dialog').waitFor({ state: 'visible' });
  await shot(host, 'help-desktop.png');
  await host.keyboard.press('Tab');
  await shot(host, 'help-keyboard.png');
  await host.keyboard.press('Escape');
  await host.locator('#leave-btn').click();
  await host.locator('#confirm-exit').click();
  await guest.locator('#lobby').waitFor({ state: 'visible' });
  await shot(guest, 'host-closed-mobile.png');
  await guest.locator('#room-code-input').fill('A0I1');
  await guest.locator('#join-btn').click();
  await shot(guest, 'invalid-code-mobile.png');
  fs.writeFileSync(path.join(output, 'report.json'), JSON.stringify({
    base, date: new Date().toISOString(), transport: 'real WebRTC, public PeerJS Cloud signaling',
    participants: 'two isolated contexts on this PC, named Alex and Mia for the test',
    frames, errors,
    observations: { guestReceivedHostMessage: true, hostReceivedGuestMessage: true, guestReturnedOnHostClose: true },
  }, null, 2));
  if (errors.length) throw new Error(errors.join('\n'));
  console.log(`Captured real interactive states in ${output}`);
} finally { await browser.close(); }
