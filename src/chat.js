export const ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
export const IDLE_CLOSE_MS = 60_000;
const PEER_PREFIX = 'gh-4c-room-';
const CONNECTION_TIMEOUT_MS = 12_000;

export function normalizeCode(raw) {
  const value = String(raw ?? '').trim().toUpperCase();
  return /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(value) ? value : null;
}

export function random4CharCode() {
  return Array.from(crypto.getRandomValues(new Uint8Array(4)), byte => ALPHABET[byte % ALPHABET.length]).join('');
}

export async function deriveRoomKey(code) {
  const encoder = new TextEncoder();
  const material = await crypto.subtle.importKey('raw', encoder.encode(code), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({
    name: 'PBKDF2', salt: encoder.encode('fast-4char-room-salt'), iterations: 50_000, hash: 'SHA-256',
  }, material, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

export async function encryptPayload(key, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload)));
  return { iv: Array.from(iv), ciphertext: Array.from(new Uint8Array(ciphertext)) };
}

export async function decryptPayload(key, packet) {
  if (!key || !Array.isArray(packet?.iv) || packet.iv.length !== 12 || !Array.isArray(packet.ciphertext)
    || packet.ciphertext.length > 32_768) return null;
  try {
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(packet.iv) }, key, new Uint8Array(packet.ciphertext));
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch { return null; }
}

// No message history or identity is persisted. Each attempt owns its own peer and key.
export class RoomChat {
  constructor({ onChange = () => {}, peerFactory, idleMs = IDLE_CLOSE_MS, connectionTimeout = CONNECTION_TIMEOUT_MS, encrypt = encryptPayload } = {}) {
    this.onChange = onChange;
    this.peerFactory = peerFactory ?? (async id => {
      const [{ Peer }, { peerOptions }] = await Promise.all([import('peerjs'), import('./peer-config.js')]);
      return new Peer(id, peerOptions());
    });
    this.idleMs = idleMs;
    this.connectionTimeout = connectionTimeout;
    this.encrypt = encrypt;
    this.session = null;
  }

  emit(type, data = {}) { this.onChange({ type, ...data }); }
  active(session) { return this.session === session && !session.closed; }

  async open({ code, name, host = false }) {
    const acceptedAt = Date.now();
    if (!host && !normalizeCode(code)) {
      this.emit('error', { message: 'Enter four characters using 2 to 9 or A to Z, excluding I and O.', field: 'code' });
      return;
    }
    this.destroy();
    if (!globalThis.crypto?.subtle || !globalThis.crypto?.getRandomValues) {
      this.emit('error', { message: 'Open this page over HTTPS or localhost in a current browser to connect.' });
      return;
    }
    const session = {
      code: host ? random4CharCode() : normalizeCode(code), name: String(name ?? '').trim().slice(0, 32) || (host ? 'Host' : 'Guest'),
      host, key: null, peer: null, connections: new Map(), closed: false, entered: false, idleTimer: null, pendingSend: null,
    };
    this.session = session;
    this.emit('connecting', { host, code: session.code });
    session.connectTimer = setTimeout(() => this.fail(session, 'The connection took too long. Check your connection and try again.'), Math.max(0, this.connectionTimeout - (Date.now() - acceptedAt)));
    try {
      session.key = await deriveRoomKey(session.code);
      if (!this.active(session)) return;
      const transport = await this.peerFactory(host ? PEER_PREFIX + session.code : undefined);
      if (!this.active(session)) { transport.destroy(); return; }
      session.peer = transport;
      transport.on('error', error => {
        const messages = {
          'unavailable-id': 'That code is already in use. Create another room.',
          'peer-unavailable': 'That room is unavailable. Check the code and ask the host to keep the room open.',
          'network': 'The connection was interrupted. Check your network and try again.',
          'browser-incompatible': 'This browser does not support the connection. Try a current browser.',
        };
        this.fail(session, messages[error.type] ?? 'The room could not connect. Please try again.');
      });
      transport.on('disconnected', () => this.fail(session, 'The signaling connection was lost. Open a fresh room to reconnect.'));
      transport.on('open', () => {
        if (!this.active(session)) return;
        if (host) this.enter(session);
        else this.bind(session, transport.connect(PEER_PREFIX + session.code, { reliable: true }));
      });
      transport.on('connection', connection => {
        if (!this.active(session) || !host) { connection.close(); return; }
        this.bind(session, connection);
      });
    } catch {
      this.fail(session, 'The room could not open. Reload the page and try again.');
    }
  }

  enter(session) {
    if (!this.active(session) || session.entered) return;
    session.entered = true;
    clearTimeout(session.connectTimer);
    this.emit('entered', { code: session.code, host: session.host, name: session.name });
    this.count(session);
    this.touch(session);
  }

  bind(session, connection) {
    let opened = false;
    const ready = () => {
      if (!this.active(session) || opened) return;
      opened = true;
      session.connections.set(connection.peer, connection);
      if (!session.host) this.enter(session);
      this.count(session);
      this.touch(session);
      if (session.host) {
        this.emit('system', { text: 'Someone joined the room' });
        void this.broadcast(session, { type: 'sys', text: 'Someone joined the room' }, connection.peer).catch(() => {});
        this.presence(session);
      }
    };
    connection.on('open', ready);
    if (connection.open) ready();
    connection.on('data', async packet => {
      if (!this.active(session)) return;
      const message = await decryptPayload(session.key, packet);
      if (!this.active(session) || !message || typeof message !== 'object') return;
      const isChat = message.type === 'chat' && typeof message.text === 'string' && typeof message.sender === 'string';
      const isSystem = message.type === 'sys' && typeof message.text === 'string';
      if (!isChat && !isSystem) return;
      this.touch(session);
      if (isSystem && Number.isInteger(message.roomCount) && message.roomCount >= 2) {
        if (!session.host) this.emit('count', { count: message.roomCount });
        return;
      }
      if (isChat && !message.text.trim()) return;
      if (session.host) {
        let failed = 0;
        for (const [id, other] of session.connections) {
          if (id !== connection.peer && other.open) {
            try { other.send(packet); } catch { failed++; }
          }
        }
        if (failed) this.emit('notice', { message: 'Connection issue: this message may not reach everyone.' });
      }
      if (isSystem) this.emit('system', { text: message.text.slice(0, 2000) });
      else this.emit('message', { sender: message.sender.slice(0, 32), text: message.text.slice(0, 2000), own: false });
    });
    connection.on('close', () => {
      if (!this.active(session)) return;
      session.connections.delete(connection.peer);
      if (session.host) {
        this.count(session);
        this.emit('system', { text: 'Someone left the room' });
        void this.broadcast(session, { type: 'sys', text: 'Someone left the room' }).catch(() => {});
        this.presence(session);
      } else this.close('The host closed the room. Messages have been cleared.');
    });
    connection.on('error', () => {
      if (!session.host) this.fail(session, 'The room is unreachable. Check the code or ask the host for a new link.');
      else if (this.active(session)) this.emit('notice', { message: 'A participant could not connect' });
    });
  }

  count(session) {
    const count = 1 + [...session.connections.values()].filter(connection => connection.open).length;
    this.emit('count', { count: session.host ? count : null });
    return count;
  }

  presence(session) {
    const count = 1 + [...session.connections.values()].filter(connection => connection.open).length;
    // Older clients render every non-system packet as chat. An extension on
    // a readable system packet preserves their display and the wire format.
    void this.broadcast(session, { type: 'sys', text: `${count} in room`, roomCount: count }).catch(() => {});
  }

  touch(session) {
    if (!this.active(session) || !session.entered) return;
    clearTimeout(session.idleTimer);
    session.expiresAt = Date.now() + this.idleMs;
    this.emit('activity', { expiresAt: session.expiresAt });
    session.idleTimer = setTimeout(() => {
      if (this.active(session)) this.close('The room closed after 60 seconds of inactivity. Messages have been cleared.');
    }, this.idleMs);
  }

  async broadcast(session, payload, except = null) {
    if (!this.active(session) || !session.key) return { stale: true, eligible: 0, accepted: 0, failed: 0 };
    const packet = await this.encrypt(session.key, payload);
    if (!this.active(session)) return { stale: true, eligible: 0, accepted: 0, failed: 0 };
    const eligible = [...session.connections.entries()].filter(([id, connection]) => id !== except && connection.open);
    let accepted = 0;
    let failed = 0;
    for (const [, connection] of eligible) {
      try { connection.send(packet); accepted++; } catch { failed++; }
    }
    return { stale: false, eligible: eligible.length, accepted, failed };
  }

  async send(rawText) {
    const session = this.session;
    const text = String(rawText ?? '').trim().slice(0, 2000);
    if (!session?.entered || !this.active(session) || !text) return { status: 'unavailable' };
    if (session.pendingSend) return { status: 'busy' };
    const submission = Symbol('send');
    session.pendingSend = submission;
    try {
      const result = await this.broadcast(session, { type: 'chat', sender: session.name, text });
      if (result.stale || !this.active(session) || session.pendingSend !== submission) return { status: 'stale' };
      const localOnly = session.host && result.eligible === 0;
      if (!localOnly && result.accepted === 0) {
        if (!session.host && result.eligible === 0) this.close('The host connection ended. Messages have been cleared.');
        else this.emit('notice', { message: 'Send failed; receipt is unconfirmed. Retrying may repeat the message.' });
        return { status: 'unconfirmed', ...result };
      }
      this.touch(session);
      this.emit('message', { sender: session.name, text, own: true, localOnly });
      if (result.failed) this.emit('notice', { message: 'Connection issue: this message may not reach everyone.' });
      return { status: localOnly ? 'local' : 'accepted', ...result };
    } catch {
      if (this.active(session) && session.pendingSend === submission) this.emit('notice', { message: 'Message was not sent. Try again.' });
      return { status: this.active(session) ? 'preparation-failed' : 'stale' };
    } finally {
      if (this.active(session) && session.pendingSend === submission) session.pendingSend = null;
    }
  }

  fail(session, message) {
    if (!this.active(session)) return;
    const entered = session.entered;
    this.destroy();
    this.emit(entered ? 'closed' : 'error', { message });
  }

  close(message = 'You left the room. Messages have been cleared.') {
    this.destroy();
    this.emit('closed', { message });
  }

  destroy() {
    const session = this.session;
    if (!session) return;
    session.closed = true;
    session.pendingSend = null;
    this.session = null;
    clearTimeout(session.idleTimer);
    clearTimeout(session.connectTimer);
    for (const connection of session.connections.values()) {
      try { connection.close(); } catch { /* already closed */ }
    }
    session.connections.clear();
    try { session.peer?.destroy(); } catch { /* already destroyed */ }
    session.key = null;
  }
}
