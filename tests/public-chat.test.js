import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { PublicChat, PUBLIC_CHAT_ID, PUBLIC_HISTORY_LIMIT } from '../src/public-chat.js';
import { PUBLIC_BROKER, publicPeerOptions } from '../src/public-peer-config.js';

test('public broker settings are shared, explicit and independent of private deployment configuration', () => {
  const original = process.env.VITE_PEER_HOST;
  try {
    process.env.VITE_PEER_HOST = 'different-private-broker.invalid';
    const options = publicPeerOptions();
    assert.deepEqual(options, { host: '0.peerjs.com', port: 443, path: '/', secure: true, key: 'peerjs' });
    assert.ok(Object.isFrozen(PUBLIC_BROKER));
    options.host = 'mutated.invalid';
    assert.equal(publicPeerOptions().host, '0.peerjs.com');
    assert.notEqual(publicPeerOptions(), publicPeerOptions());
  } finally {
    if (original === undefined) delete process.env.VITE_PEER_HOST;
    else process.env.VITE_PEER_HOST = original;
  }
});

const until = async predicate => {
  const end = Date.now() + 2000;
  while (!predicate()) { if (Date.now() > end) throw new Error('Public chat did not settle'); await new Promise(resolve => setTimeout(resolve, 5)); }
};
function broker() {
  const peers = new Map();
  class Connection extends EventEmitter {
    constructor(peer, metadata) { super(); this.peer = peer; this.metadata = metadata; this.open = false; }
    send(data) { if (!this.open) throw new Error('closed'); const copy = structuredClone(data); queueMicrotask(() => { if (this.other.open) this.other.emit('data', copy); }); }
    close() {
      if (!this.open) return;
      this.open = false; this.other.open = false;
      queueMicrotask(() => { this.emit('close'); this.other.emit('close'); });
    }
  }
  class Peer extends EventEmitter {
    constructor(id = crypto.randomUUID()) {
      super(); this.id = id; this.connections = [];
      setImmediate(() => {
        if (this.destroyed) return;
        if (peers.has(id)) this.emit('error', { type: 'unavailable-id' });
        else { peers.set(id, this); this.emit('open', id); }
      });
    }
    connect(id, options) {
      const source = new Connection(id, options.metadata);
      this.connections.push(source);
      queueMicrotask(() => {
        const destination = peers.get(id);
        if (!destination) { this.emit('error', { type: 'peer-unavailable' }); return; }
        const target = new Connection(this.id, options.metadata);
        source.other = target; target.other = source;
        destination.connections.push(target); destination.emit('connection', target);
        source.open = target.open = true;
        source.emit('open'); target.emit('open');
      });
      return source;
    }
    destroy() {
      this.destroyed = true;
      if (peers.get(this.id) === this) peers.delete(this.id);
      for (const connection of this.connections) connection.close();
      this.emit('close');
    }
  }
  const create = name => {
    const events = [];
    const chat = new PublicChat({ peerFactory: async id => new Peer(id), retryDelay: () => 5,
      connectionTimeout: 1000, attemptTimeout: 200, onChange: event => events.push(event) });
    chat.testEvents = events;
    void chat.open({ name });
    return chat;
  };
  return { create, peers };
}

test('simultaneous public visitors converge on one shared destination and actual membership', async t => {
  const network = broker();
  const visitors = ['One', 'Two', 'Three', 'Four'].map(network.create);
  t.after(() => visitors.forEach(chat => chat.destroy()));
  await until(() => visitors.every(chat => chat.session?.ready && chat.testEvents.findLast(event => event.type === 'count')?.count === 4));
  assert.equal(visitors.filter(chat => chat.session.host).length, 1);
  assert.equal(network.peers.get(PUBLIC_CHAT_ID).id, PUBLIC_CHAT_ID);
  const guest = visitors.find(chat => !chat.session.host);
  assert.equal((await guest.send('<b>Hello everyone</b>')).status, 'accepted');
  await until(() => visitors.every(chat => chat.testEvents.some(event => event.type === 'message' && event.text === '<b>Hello everyone</b>')));
  assert.equal(guest.testEvents.filter(event => event.type === 'message')[0].own, true);
  for (const chat of visitors) assert.equal(chat.testEvents.filter(event => event.type === 'message').length, 1);
});

test('public relay departure elects one replacement, preserves view and supports later visitors', async t => {
  const network = broker();
  const visitors = ['One', 'Two', 'Three'].map(network.create);
  t.after(() => visitors.forEach(chat => chat.destroy()));
  await until(() => visitors.every(chat => chat.session?.ready));
  const relay = visitors.find(chat => chat.session.host);
  await relay.send('Before departure');
  await until(() => visitors.every(chat => chat.session.history.length === 1));
  relay.close();
  const remaining = visitors.filter(chat => chat !== relay);
  await until(() => remaining.every(chat => chat.session?.ready && chat.testEvents.findLast(event => event.type === 'count')?.count === 2));
  assert.equal(remaining.filter(chat => chat.session.host).length, 1);
  assert.ok(remaining.every(chat => chat.testEvents.filter(event => event.type === 'entered').length === 1));
  assert.ok(remaining.every(chat => chat.session.history[0].text === 'Before departure'));
  const late = network.create('Late'); visitors.push(late);
  await until(() => late.session?.ready && late.session.history.length === 1);
  await late.send('After departure');
  await until(() => remaining.every(chat => chat.session.history.length === 2));
});

test('losing the broker identity closes old channels and all public visitors converge again', async t => {
  const network = broker();
  const visitors = ['One', 'Two', 'Three'].map(network.create);
  t.after(() => visitors.forEach(chat => chat.destroy()));
  await until(() => visitors.every(chat => chat.session?.ready));
  const relay = visitors.find(chat => chat.session.host);
  const oldPeer = relay.session.peer;
  oldPeer.emit('disconnected');
  assert.equal(oldPeer.destroyed, true);
  assert.ok(oldPeer.connections.every(connection => !connection.open));
  await until(() => visitors.every(chat => chat.session?.ready && chat.testEvents.findLast(event => event.type === 'count')?.count === 3));
  assert.equal(visitors.filter(chat => chat.session.host).length, 1);
  assert.notEqual(network.peers.get(PUBLIC_CHAT_ID), oldPeer);
});

test('public recent history is bounded, deduplicated and rate-limited without an idle deadline', async t => {
  const network = broker();
  const host = network.create('One');
  t.after(() => host.destroy());
  await until(() => host.session?.ready);
  let now = Date.now(); host.now = () => now;
  assert.equal((await host.send('First')).status, 'accepted');
  assert.equal((await host.send('Too fast')).status, 'preparation-failed');
  for (let index = 0; index < 60; index++) { now += 1001; await host.send(`Message ${index}`); }
  assert.equal(host.session.history.length, PUBLIC_HISTORY_LIMIT);
  const last = host.session.history.at(-1);
  assert.equal(host.remember(host.session, last), false);
  assert.equal(host.remember(host.session, { ...last, id: 'bad', text: 'forged' }), false);
  assert.equal(host.remember(host.session, { ...last, id: `${last.clientId}:invalid-time`, timestamp: 1e30 }), false);
  now += 65_000;
  assert.equal((await host.send('Still open')).status, 'accepted');
  assert.equal(host.session.ready, true);
  assert.equal(host.session.idleTimer, undefined);
});

test('cancelled public startup destroys a late transport and cannot reopen the view', async () => {
  let release;
  const events = [];
  let destroyed = false;
  const chat = new PublicChat({ peerFactory: () => new Promise(resolve => { release = resolve; }), onChange: event => events.push(event) });
  const opening = chat.open({ name: 'One' });
  chat.close(); release({ destroy() { destroyed = true; } });
  await opening;
  assert.equal(chat.session, null);
  assert.equal(destroyed, true);
  assert.equal(events.some(event => event.type === 'entered'), false);
});

test('public submits wait for relay echo, reject duplicates, and report relay rate rejection', async t => {
  const network = broker();
  const visitors = ['One','Two'].map(network.create);
  t.after(() => visitors.forEach(chat=>chat.destroy()));
  await until(()=>visitors.every(chat=>chat.session?.ready));
  const host=visitors.find(chat=>chat.session.host), guest=visitors.find(chat=>!chat.session.host);
  let now=Date.now(); host.now=()=>now; guest.now=()=>now;
  const first=guest.send('One handoff');
  assert.equal((await guest.send('Duplicate click')).status,'busy');
  assert.equal((await first).status,'accepted');
  assert.equal(guest.testEvents.filter(event=>event.type==='message').length,1);
  guest.now=()=>now+1100;
  assert.equal((await guest.send('Relay says wait')).status,'preparation-failed');
  assert.equal(guest.testEvents.filter(event=>event.type==='message').length,1);
  const connection=guest.session.attempt.joined;
  connection.send=()=>{};
  guest.now=()=>now+2200;
  const pending=guest.send('Held without an echo');
  guest.close();
  assert.equal((await pending).status,'stale');
  assert.equal(guest.session,null);
});

test('unreachable public startup has a finite deadline and releases its transport', async () => {
  let destroyed = false;
  const peer = new EventEmitter(); peer.destroy = () => { destroyed = true; };
  const events = [];
  const chat = new PublicChat({ peerFactory: async () => peer, connectionTimeout: 30, attemptTimeout: 100, onChange: event => events.push(event) });
  await chat.open();
  await new Promise(resolve => setTimeout(resolve, 60));
  assert.equal(chat.session, null);
  assert.equal(destroyed, true);
  assert.equal(events.at(-1).type, 'error');
});
