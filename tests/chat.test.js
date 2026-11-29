import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { RoomChat, ALPHABET, normalizeCode, random4CharCode, deriveRoomKey, encryptPayload, decryptPayload } from '../src/chat.js';

class Connection extends EventEmitter {
  constructor(id) { super(); this.peer = id; this.open = true; this.sent = []; }
  send(packet) { this.sent.push(packet); }
  close() { this.open = false; this.emit('close'); }
}
class Transport extends EventEmitter {
  constructor() { super(); this.destroyed = false; }
  destroy() { this.destroyed = true; }
  connect(id) { this.connection = new Connection(id); return this.connection; }
}

test('room codes preserve the existing interoperable alphabet and validation', () => {
  assert.equal(normalizeCode(' a7k9 '), 'A7K9');
  for (const invalid of ['ABCD5', 'ABC', '<img', 'A0B2', 'A1B2', 'AOB2', 'AIB2']) assert.equal(normalizeCode(invalid), null);
  for (let i = 0; i < 100; i++) {
    const code = random4CharCode();
    assert.equal(code.length, 4);
    assert.ok([...code].every(letter => ALPHABET.includes(letter)));
  }
});

test('AES-GCM round trips existing protocol packets and rejects tampered or wrong-key data', async () => {
  const key = await deriveRoomKey('A7K9');
  const otherKey = await deriveRoomKey('B7K9');
  const data = { type: 'chat', sender: 'Casey', text: '<script>not markup</script>' };
  const packet = await encryptPayload(key, data);
  assert.deepEqual(await decryptPayload(key, packet), data);
  assert.equal(await decryptPayload(otherKey, packet), null);
  packet.ciphertext[0] ^= 1;
  assert.equal(await decryptPayload(key, packet), null);
  assert.equal(await decryptPayload(key, { iv: [], ciphertext: [] }), null);
  assert.equal(await decryptPayload(key, { iv: packet.iv, ciphertext: Array(33000).fill(0) }), null);
});

test('host relays valid chat, updates membership, and clears all ephemeral state on close', { timeout: 3000 }, async () => {
  const events = [];
  let received;
  const delivered = new Promise(resolve => { received = resolve; });
  const peer = new Transport();
  const chat = new RoomChat({ peerFactory: async () => peer, onChange: event => {
    events.push(event);
    if (event.type === 'message' && event.text === 'Hello') received();
  } });
  await chat.open({ host: true, name: 'Alex' });
  peer.emit('open');
  const session = chat.session;
  const guest1 = new Connection('guest-1');
  const guest2 = new Connection('guest-2');
  peer.emit('connection', guest1);
  peer.emit('connection', guest2);
  assert.equal(events.findLast(event => event.type === 'count').count, 3);
  const packet = await encryptPayload(session.key, { type: 'chat', sender: 'Mia', text: 'Hello' });
  guest1.emit('data', packet);
  await delivered;
  assert.ok(guest2.sent.includes(packet));
  assert.equal(events.findLast(event => event.type === 'message').text, 'Hello');
  assert.equal((await chat.send('Reply')).status, 'accepted');
  assert.equal(events.findLast(event => event.type === 'message').own, true);
  guest1.close();
  assert.equal(events.findLast(event => event.type === 'count').count, 2);
  chat.close();
  assert.equal(chat.session, null);
  assert.equal(session.key, null);
  assert.equal(peer.destroyed, true);
  assert.equal(guest2.open, false);
  assert.equal(events.findLast(event => event.type === 'closed').message, 'You left the room. Messages have been cleared.');
});

test('cancelled startup cannot bring a stale session back or leak a newly created peer', async () => {
  let release;
  let factoryStarted;
  const peer = new Transport();
  const pending = new Promise(resolve => { release = resolve; });
  const started = new Promise(resolve => { factoryStarted = resolve; });
  const chat = new RoomChat({ peerFactory: () => { factoryStarted(); return pending; } });
  const opening = chat.open({ host: true });
  await started;
  chat.close();
  release(peer);
  await opening;
  assert.equal(chat.session, null);
  assert.equal(peer.destroyed, true);
});

test('join errors and timeouts release busy state instead of leaving a stalled room', async () => {
  const events = [];
  const peer = new Transport();
  const chat = new RoomChat({ peerFactory: async () => peer, onChange: event => events.push(event), connectionTimeout: 1000 });
  await chat.open({ code: 'ABC0' });
  assert.equal(events.at(-1).field, 'code');
  await chat.open({ code: 'A7K9' });
  peer.emit('error', { type: 'peer-unavailable' });
  assert.equal(chat.session, null);
  assert.match(events.at(-1).message, /unavailable/);
  await chat.open({ code: 'A7K9' });
  await new Promise(resolve => setTimeout(resolve, 1100));
  assert.equal(chat.session, null);
  assert.equal(events.at(-1).type, 'error');
  assert.match(events.at(-1).message, /too long/);
});

test('only a live room can send and inactivity clears the key and transport', async () => {
  const peer = new Transport();
  const events = [];
  const chat = new RoomChat({ peerFactory: async () => peer, onChange: event => events.push(event), idleMs: 40 });
  assert.equal((await chat.send('No room')).status, 'unavailable');
  await chat.open({ host: true });
  peer.emit('open');
  assert.equal((await chat.send('   ')).status, 'unavailable');
  await new Promise(resolve => setTimeout(resolve, 65));
  assert.equal(chat.session, null);
  assert.equal(peer.destroyed, true);
  assert.equal(events.at(-1).type, 'closed');
});

test('partial broadcasts attempt every recipient in either failure order and append once', async t => {
  for (const badFirst of [true, false]) {
    const events = [];
    const peer = new Transport();
    const chat = new RoomChat({ peerFactory: async () => peer, onChange: event => events.push(event) });
    t.after(() => chat.destroy());
    await chat.open({ host: true }); peer.emit('open');
    const bad = new Connection('bad'), good = new Connection('good');
    for (const connection of badFirst ? [bad, good] : [good, bad]) peer.emit('connection', connection);
    await new Promise(resolve => setTimeout(resolve, 20));
    let badCalls = 0, goodCalls = 0;
    bad.send = () => { badCalls++; throw new Error('connection failure'); };
    good.send = () => { goodCalls++; };
    const result = await chat.send('One submission');
    assert.equal(result.status, 'accepted');
    assert.equal(result.accepted, 1); assert.equal(result.failed, 1);
    assert.equal(badCalls, 1); assert.equal(goodCalls, 1);
    assert.equal(events.filter(event => event.type === 'message' && event.own).length, 1);
    assert.match(events.findLast(event => event.type === 'notice').message, /may not reach everyone/);
    chat.destroy();
  }
});

test('pending send ownership rejects duplicate submits and stale encryption after exit', async t => {
  const peer = new Transport();
  const events = [];
  let release;
  const chat = new RoomChat({ peerFactory: async () => peer, onChange: event => events.push(event), encrypt: async (key, payload) => {
    if (payload.type === 'chat') await new Promise(resolve => { release = resolve; });
    return encryptPayload(key, payload);
  } });
  t.after(() => chat.destroy());
  await chat.open({ host: true }); peer.emit('open');
  const pending = chat.send('First');
  assert.equal((await chat.send('Duplicate')).status, 'busy');
  chat.close(); release();
  assert.equal((await pending).status, 'stale');
  assert.equal(events.filter(event => event.type === 'message').length, 0);
  assert.equal(chat.session, null);
});

test('preparation failure, uncertain handoff, and host-only entries have distinct outcomes', async t => {
  const peer = new Transport(); const events = [];
  const chat = new RoomChat({ peerFactory: async () => peer, onChange: event => events.push(event) });
  t.after(() => chat.destroy());
  await chat.open({ host: true }); peer.emit('open');
  assert.equal((await chat.send('Local')).status, 'local');
  assert.equal(events.findLast(event => event.type === 'message').localOnly, true);
  const guest = new Connection('guest'); peer.emit('connection', guest);
  await new Promise(resolve => setTimeout(resolve, 20));
  let invoked = 0; guest.send = () => { invoked++; throw new Error('uncertain'); };
  assert.equal((await chat.send('Uncertain')).status, 'unconfirmed');
  assert.equal(invoked, 1);
  chat.encrypt = async () => { throw new Error('crypto failure'); };
  assert.equal((await chat.send('Preparation')).status, 'preparation-failed');
  assert.equal(invoked, 1);
  assert.equal(events.filter(event => event.type === 'message').length, 1);
  assert.equal(chat.session.pendingSend, null);
});
