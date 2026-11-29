// One brokered address for every visitor. This protocol is separate from private rooms.
export const PUBLIC_CHAT_ID = 'noseygames-chat-public-v1';
export const PUBLIC_HISTORY_LIMIT = 50;
const VERSION = 1;
const SEND_INTERVAL = 1000;
const identity = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(value);
const packet = (type, data = {}) => ({ publicChat: VERSION, type, ...data });
const validMessage = value => value && identity(value.clientId) && typeof value.id === 'string'
  && value.id.startsWith(`${value.clientId}:`) && value.id.length <= 110
  && typeof value.sender === 'string' && value.sender.length <= 32
  && typeof value.text === 'string' && value.text.length <= 2000 && value.text.trim().length > 0
  && Number.isFinite(value.timestamp) && value.timestamp > 0 && value.timestamp <= 8.64e15;

export class PublicChat {
  constructor({ onChange = () => {}, peerFactory, connectionTimeout = 20_000, attemptTimeout = 5000,
    retryDelay = () => 150 + Math.random() * 350, now = Date.now } = {}) {
    this.onChange = onChange;
    this.peerFactory = peerFactory ?? (async id => {
      const [{ Peer }, { publicPeerOptions }] = await Promise.all([import('peerjs'), import('./public-peer-config.js')]);
      return new Peer(id, publicPeerOptions());
    });
    this.connectionTimeout = connectionTimeout;
    this.attemptTimeout = attemptTimeout;
    this.retryDelay = retryDelay;
    this.now = now;
    this.session = null;
  }

  emit(type, data = {}) { this.onChange({ type, public: true, ...data }); }
  active(session, attempt) {
    return this.session === session && !session.closed && (!attempt || session.attempt === attempt);
  }

  async open({ name = '' } = {}) {
    this.destroy();
    if (!globalThis.crypto?.randomUUID) {
      this.emit('error', { message: 'Open this page over HTTPS or localhost in a current browser to connect.' });
      return;
    }
    const session = {
      public: true, code: 'PUBLIC', name: String(name).trim().slice(0, 32) || 'Guest',
      clientId: crypto.randomUUID(), entered: false, ready: false, host: false, closed: false,
      peer: null, attempt: null, history: [], seen: new Set(), lastSentAt: -Infinity, pendingSend: null,
    };
    this.session = session;
    this.emit('connecting');
    this.deadline(session);
    // Claiming an empty address opens immediately; an occupied address falls
    // through to joining its relay. Avoid a missing-peer timeout for visitor one.
    await this.attempt(session, 'claim');
  }

  deadline(session) {
    if (session.deadline) return;
    session.deadline = setTimeout(() => {
      if (!this.active(session)) return;
      const entered = session.entered;
      this.destroy();
      this.emit(entered ? 'closed' : 'error', { message: 'Public Chat could not connect. Check your network and join again.' });
    }, this.connectionTimeout);
  }

  async attempt(session, mode) {
    if (!this.active(session)) return;
    const attempt = { mode, peer: null, connections: new Map(), joined: null };
    session.attempt = attempt;
    attempt.timer = setTimeout(() => this.retry(session, attempt, mode === 'join' ? 'claim' : 'join'), this.attemptTimeout);
    try {
      const peer = await this.peerFactory(mode === 'claim' ? PUBLIC_CHAT_ID : undefined);
      if (!this.active(session, attempt)) { peer.destroy(); return; }
      attempt.peer = peer; session.peer = peer;
      peer.on('open', () => {
        if (!this.active(session, attempt)) return;
        if (mode === 'claim') {
          session.host = true;
          this.ready(session, attempt);
          this.count(session, attempt);
        } else {
          this.bindGuest(session, attempt, peer.connect(PUBLIC_CHAT_ID, {
            reliable: true, metadata: { publicChat: VERSION, clientId: session.clientId, name: session.name },
          }));
        }
      });
      peer.on('connection', connection => {
        if (!this.active(session, attempt) || mode !== 'claim' || !session.ready) { connection.close(); return; }
        this.bindHost(session, attempt, connection);
      });
      peer.on('error', error => {
        if (!this.active(session, attempt)) return;
        if (['browser-incompatible', 'invalid-id', 'invalid-key', 'ssl-unavailable'].includes(error.type)) {
          this.destroy();
          this.emit(session.entered ? 'closed' : 'error', { message: 'Public Chat is unavailable in this browser or connection setup.' });
        } else this.retry(session, attempt, error.type === 'peer-unavailable' && mode === 'join' ? 'claim' : 'join');
      });
      // Losing the broker identity must also close the old relay's data channels.
      // Keeping them alive could divide visitors between an old and a new relay.
      peer.on('disconnected', () => this.retry(session, attempt, 'join'));
      peer.on('close', () => this.retry(session, attempt, 'join'));
    } catch { this.retry(session, attempt, 'join'); }
  }

  ready(session, attempt) {
    if (!this.active(session, attempt)) return;
    clearTimeout(attempt.timer);
    clearTimeout(session.deadline); session.deadline = null;
    const reconnected = session.entered;
    session.entered = true; session.ready = true;
    this.emit(reconnected ? 'reconnected' : 'entered', { code: 'PUBLIC', host: session.host, name: session.name });
  }

  retry(session, attempt, mode) {
    if (!this.active(session, attempt)) return;
    this.teardown(session);
    session.ready = false;
    if (session.entered) this.emit('reconnecting');
    this.deadline(session);
    clearTimeout(session.retryTimer);
    session.retryTimer = setTimeout(() => {
      if (this.active(session)) void this.attempt(session, mode);
    }, this.retryDelay());
  }

  bindGuest(session, attempt, connection) {
    attempt.joined = connection;
    connection.on('data', data => {
      if (!this.active(session, attempt) || data?.publicChat !== VERSION) return;
      if (data.type === 'snapshot' && Array.isArray(data.messages) && data.messages.length <= PUBLIC_HISTORY_LIMIT
        && Number.isInteger(data.count) && data.count >= 1 && data.count <= 10000) {
        if (!session.ready) { session.host = false; this.ready(session, attempt); }
        for (const message of data.messages) this.remember(session, message);
        this.emit('count', { count: data.count });
      } else if (session.ready && data.type === 'message') {
        if (this.remember(session, data.message) && data.message.clientId === session.clientId
          && session.pendingSend?.id === data.message.id) session.pendingSend.finish('accepted');
      }
      else if (session.ready && data.type === 'presence' && Number.isInteger(data.count) && data.count >= 1 && data.count <= 10000) {
        this.emit('count', { count: data.count });
      } else if (session.ready && data.type === 'notice' && typeof data.text === 'string') {
        this.emit('notice', { message: data.text.slice(0, 200) });
      } else if (session.ready && data.type === 'rejected' && session.pendingSend?.id === data.id) {
        this.emit('notice', { message: 'Please wait a moment between messages.' });
        session.pendingSend.finish('preparation-failed');
      }
    });
    connection.on('close', () => this.retry(session, attempt, 'join'));
    connection.on('error', () => this.retry(session, attempt, 'join'));
  }

  bindHost(session, attempt, connection) {
    const metadata = connection.metadata;
    if (metadata?.publicChat !== VERSION || !identity(metadata.clientId) || metadata.clientId === session.clientId
      || typeof metadata.name !== 'string' || metadata.name.length > 32) { connection.close(); return; }
    const participant = { connection, clientId: metadata.clientId, name: metadata.name.trim().slice(0, 32) || 'Guest', lastSentAt: -Infinity };
    let registered = false;
    const ready = () => {
      if (!this.active(session, attempt) || registered) return;
      registered = true;
      const previous = attempt.connections.get(participant.clientId);
      attempt.connections.set(participant.clientId, participant);
      if (previous && previous !== participant) previous.connection.close();
      try { connection.send(packet('snapshot', { messages: session.history, count: 1 + attempt.connections.size })); }
      catch { connection.close(); return; }
      this.count(session, attempt);
    };
    connection.on('open', ready);
    connection.on('data', data => {
      if (!this.active(session, attempt) || attempt.connections.get(participant.clientId) !== participant
        || data?.publicChat !== VERSION || data.type !== 'submit') return;
      const message = data.message;
      if (!validMessage(message) || message.clientId !== participant.clientId || session.seen.has(message.id)) return;
      if (this.now() - participant.lastSentAt < SEND_INTERVAL) {
        try { connection.send(packet('rejected', { id: message.id })); } catch { /* disconnected */ }
        return;
      }
      participant.lastSentAt = this.now();
      const accepted = { id: message.id, clientId: participant.clientId, sender: participant.name, text: message.text, timestamp: this.now() };
      this.remember(session, accepted);
      this.broadcast(session, attempt, packet('message', { message: accepted }));
    });
    const departed = () => {
      if (!this.active(session, attempt) || attempt.connections.get(participant.clientId) !== participant) return;
      attempt.connections.delete(participant.clientId);
      this.count(session, attempt);
    };
    connection.on('close', departed);
    connection.on('error', () => { connection.close(); departed(); });
    if (connection.open) ready();
  }

  remember(session, message) {
    if (!this.active(session) || !validMessage(message) || session.seen.has(message.id)) return false;
    // Copy only protocol fields, not arbitrary properties from another browser.
    const value = { id: message.id, clientId: message.clientId, sender: message.sender, text: message.text, timestamp: message.timestamp };
    session.seen.add(value.id);
    if (session.seen.size > 500) session.seen.delete(session.seen.values().next().value);
    session.history.push(value);
    if (session.history.length > PUBLIC_HISTORY_LIMIT) session.history.shift();
    this.emit('message', { ...value, own: value.clientId === session.clientId });
    return true;
  }

  broadcast(session, attempt, data) {
    let accepted = 0, failed = 0;
    for (const { connection } of attempt.connections.values()) {
      if (!connection.open) continue;
      try { connection.send(data); accepted++; } catch { failed++; }
    }
    if (failed) this.emit('notice', { message: 'Connection issue: this message may not reach everyone.' });
    return { accepted, failed };
  }

  count(session, attempt) {
    const count = 1 + attempt.connections.size;
    this.emit('count', { count });
    this.broadcast(session, attempt, packet('presence', { count }));
  }

  async send(rawText) {
    const session = this.session;
    const text = String(rawText ?? '').trim().slice(0, 2000);
    if (!session?.entered || !session.ready || !text) return { status: 'unavailable' };
    if (session.pendingSend) return { status: 'busy' };
    if (this.now() - session.lastSentAt < SEND_INTERVAL) {
      this.emit('notice', { message: 'Please wait a moment between messages.' });
      return { status: 'preparation-failed' };
    }
    const message = { id: `${session.clientId}:${crypto.randomUUID()}`, clientId: session.clientId,
      sender: session.name, text, timestamp: this.now() };
    const attempt = session.attempt;
    if (session.host) {
      session.lastSentAt = this.now();
      this.remember(session, message);
      return { status: 'accepted', ...this.broadcast(session, attempt, packet('message', { message })) };
    }
    if (!attempt.joined?.open) { this.retry(session, attempt, 'join'); return { status: 'unavailable' }; }
    return new Promise(resolve => {
      const submission = { id: message.id, finish: status => {
        clearTimeout(submission.timer);
        if (session.pendingSend !== submission) return;
        session.pendingSend = null;
        resolve({ status: this.active(session) ? status : 'stale' });
      } };
      session.pendingSend = submission;
      submission.timer = setTimeout(() => {
        if (this.active(session) && session.pendingSend === submission) {
          this.emit('notice', { message: 'Send is unconfirmed. Retrying may repeat the message.' });
        }
        submission.finish('unconfirmed');
      }, 5000);
      try {
        attempt.joined.send(packet('submit', { message }));
        session.lastSentAt = this.now();
      } catch {
        this.emit('notice', { message: 'Send failed; receipt is unconfirmed. Retrying may repeat the message.' });
        submission.finish('unconfirmed');
      }
    });
  }

  teardown(session) {
    session.pendingSend?.finish('unconfirmed');
    const attempt = session.attempt;
    session.attempt = null; session.peer = null;
    if (!attempt) return;
    clearTimeout(attempt.timer);
    try { attempt.joined?.close(); } catch { /* already closed */ }
    for (const { connection } of attempt.connections.values()) {
      try { connection.close(); } catch { /* already closed */ }
    }
    attempt.connections.clear();
    try { attempt.peer?.destroy(); } catch { /* already destroyed */ }
  }

  close(message = 'You left Public Chat. Your local messages have been cleared.') {
    this.destroy(); this.emit('closed', { message });
  }

  destroy() {
    const session = this.session;
    if (!session) return;
    this.session = null; session.closed = true; session.ready = false;
    clearTimeout(session.retryTimer); clearTimeout(session.deadline);
    this.teardown(session);
    session.history.length = 0; session.seen.clear();
  }
}
