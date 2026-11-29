import './fonts.css';
import './style.css';
import './editorial.css';
import './key-surfaces.css';
import { RoomChat, normalizeCode } from './chat.js';
import { PublicChat } from './public-chat.js';
import { renderIcons } from './icons.js';
import { initMotion } from './room-motion.js';
import { initTransitions } from './transitions.js';
import { initCodeField } from './code-field.js';
import { initInvitationToken } from './invitation-token.js';

renderIcons();
initCodeField();
let motion = initMotion();
const $ = id => document.getElementById(id);
const privateChat = new RoomChat({ onChange: event => { if (chat === privateChat) handleChange(event); } });
const publicChat = new PublicChat({ onChange: event => { if (chat === publicChat) handleChange(event); } });
let chat = privateChat;
let busy = false;
let invitationError = false;
let pendingSubmission = null;
let submissionSequence = 0;
let draftRevision = 0;
let copySequence = 0;
let copyTimer;
let noticeSequence = 0;
let noticeTimer;
let expiresAt = 0;
let announcedDeadline = 0;
let countdown;
let pendingExit = null;
let exitDialog = $('exit-dialog');
let lastTrigger = $('create-btn');
let entryMode = 'public';
let keyExportSequence=0;

function setEntryMode(mode, focus = false, invited = false) {
  if (busy) return;
  if (entryMode !== mode) { setStatus(''); $('room-code-input').removeAttribute('aria-invalid'); invitationError = false; }
  entryMode = mode;
  document.body.dataset.entryMode = mode;
  for (const name of ['public','private']) {
    const selected = name === mode;
    $(`mode-${name}`).setAttribute('aria-selected', String(selected));
    $(`mode-${name}`).tabIndex = selected ? 0 : -1;
    $(`${name}-options`).hidden = !selected;
  }
  const statusArea = $('status-text').parentElement;
  if (mode === 'public') $('public-options').insertBefore(statusArea, document.querySelector('.entry-privacy'));
  else $('private-options').append(statusArea);
  invitationAppearance(mode === 'private' && (invited || document.body.classList.contains('invited') || Boolean(normalizeCode($('room-code-input').value))));
  motion.mode(mode, $('room-code-input').value);
  if (focus) $(`mode-${mode}`).focus();
}
for (const mode of ['public','private']) {
  $(`mode-${mode}`).addEventListener('click', () => setEntryMode(mode));
  $(`mode-${mode}`).addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    event.preventDefault();
    setEntryMode(event.key === 'Home' ? 'public' : event.key === 'End' ? 'private' : mode === 'public' ? 'private' : 'public', true);
  });
}

function setStatus(message, label = '') {
  const status = $('status-text');
  status.textContent = message;
  if (label && message) status.dataset.label = label;
  else delete status.dataset.label;
}

function updateViewport() {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale === 1) {
    const height = viewport?.height || innerHeight;
    document.documentElement.style.setProperty('--app-height', `${height}px`);
    document.body.classList.toggle('short-viewport', height < 560);
  }
}
updateViewport();
window.visualViewport?.addEventListener('resize', updateViewport);
window.addEventListener('resize', updateViewport);

function setBusy(value, host = true, code = '', isPublic = false) {
  busy = value;
  $('entry-panel').setAttribute('aria-busy', String(value));
  for (const id of ['mode-public','mode-private','quick-create','quick-public','quick-code','open-key-btn','invite-key-file','public-btn', 'create-btn', 'join-btn', 'username', 'room-code-input']) $(id).disabled = value;
  $('cancel-connect').hidden = !value;
  $('public-btn').querySelector('.button-label').textContent = value && isPublic ? 'Joining Public Chat…' : 'Join Public Chat';
  $('create-btn').querySelector('.button-label').textContent = value && host && !isPublic ? 'Creating room…' : 'Create 4-Char Room';
  $('join-btn').querySelector('.button-label').textContent = value && !host && !isPublic ? `Joining ${code}…` : 'Join Room';
}

function start(host) {
  if (busy) return;
  const statusArea=$('status-text').parentElement;
  if(host) $('private-options').append(statusArea); else document.querySelector('.address-preview').append(statusArea);
  invitationAppearance(!host);
  chat.destroy(); chat = privateChat;
  lastTrigger = $(host ? 'create-btn' : 'join-btn');
  void chat.open({ host, name: $('username').value, code: $('room-code-input').value });
}
function startPublic() {
  if (busy) return;
  chat.destroy(); chat = publicChat;
  invitationAppearance(false);
  lastTrigger = $('public-btn');
  void chat.open({ name: $('username').value });
}
$('public-form').addEventListener('submit', event => { event.preventDefault(); startPublic(); });
$('quick-create').addEventListener('click', () => { if (busy) return; setEntryMode('private'); start(true); });
$('quick-public').addEventListener('click', () => { if (busy) return; setEntryMode('public'); startPublic(); });
$('quick-code').addEventListener('click', () => { if (busy) return; setEntryMode('private'); invitationAppearance(true); $('room-code-input').focus(); $('room-code-input').scrollIntoView({block:'center'}); });
$('create-form').addEventListener('submit', event => { event.preventDefault(); start(true); });
$('join-form').addEventListener('submit', event => { event.preventDefault(); start(false); });
$('username').addEventListener('keydown', event => {
  if (event.key === 'Enter') { event.preventDefault(); if (entryMode === 'public') startPublic(); else start(!document.body.classList.contains('invited')); }
});
$('cancel-connect').addEventListener('click', () => chat.close('Connection cancelled. You can try again.'));
$('room-code-input').addEventListener('focus',()=> {
  if(entryMode==='private'&&!busy) invitationAppearance(true);
});
$('room-code-input').addEventListener('input', event => {
  const field = event.currentTarget;
  const position = field.selectionStart;
  field.value = field.value.toUpperCase();
  field.setSelectionRange(position, position);
  setStatus('');
  field.removeAttribute('aria-invalid'); invitationError = false;
  motion.address(field.value);
});
initInvitationToken({
  canReceive:()=>!busy&&!chat.session?.entered,
  getInvite:()=> {
    const owner=chat.session;if(!owner?.entered) return null;
    const url=new URL(location.href);url.hash=owner.public?'public':`room=${owner.code}`;return url.href;
  },
  receive:invitation=> {
    if(invitation.mode==='public') {
      setEntryMode('public');
      setStatus('This invitation opens the shared Public Chat. Choose Join Public Chat.','Invitation ready');
      $('public-btn').focus();
    } else {
      $('room-code-input').value=invitation.code;setEntryMode('private',false,true);
      $('room-code-input').removeAttribute('aria-invalid');invitationError=false;
      document.querySelector('.address-preview').append($('status-text').parentElement);
      setStatus('Choose Join Room when you are ready.','Invitation ready');
      $('room-code-input').focus();$('room-code-input').setSelectionRange(4,4);
    }
  },
  reject:()=>setStatus('Use a four-character room code or a link ending in #room=ABCD or #public.','Check the invitation'),
});
$('copy-code-btn').title='Copy the code, or drag this invitation to another tab';
$('copy-link-btn').title='Copy the link, or drag this invitation to another tab';

function entryHash() {
  let hash = location.hash;
  if (!hash && import.meta.env.MODE === 'standalone') {
    try { if (window.frameElement?.id === 'fm') hash = window.parent.location.hash; } catch { /* independent embedding */ }
  }
  return hash;
}
function invitationAppearance(active) {
  document.body.classList.toggle('invited', active);
  document.querySelector('.entry-divider>span').textContent=active?'or create your own':'or join';
  for (const [id, primary] of [['public-btn',entryMode === 'public'],['create-btn',entryMode === 'private' && !active],['join-btn',entryMode === 'private' && active]]) {
    $(id).classList.toggle('button-primary', primary);
    $(id).classList.toggle('button-secondary', !primary);
  }
}
function loadCode() {
  if (busy || chat.session) return;
  const hash = entryHash();
  if (hash === '#public') {
    setEntryMode('public');
    invitationAppearance(false); invitationError = false;
    $('room-code-input').removeAttribute('aria-invalid');
    setStatus('One shared conversation. Join Public Chat to meet everyone.');
    return;
  }
  if (!hash.startsWith('#room=')) {
    if (invitationError) { setStatus(''); $('room-code-input').removeAttribute('aria-invalid'); invitationError = false; invitationAppearance(false); }
    motion.address($('room-code-input').value);
    return;
  }
  const raw = hash.slice(6);
  const code = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/i.test(raw) ? raw.toUpperCase() : null;
  $('room-code-input').value=code||(raw.length<=4?raw.toUpperCase():'');
  setEntryMode('private',false,true);
  if (code) {
    invitationError = false;
    $('room-code-input').value = code;
    $('room-code-input').removeAttribute('aria-invalid');
    setStatus(`Room ${code} ready to join`);
  } else {
    invitationError = true;
    $('room-code-input').value = raw.length <= 4 ? raw.toUpperCase() : '';
    $('room-code-input').setAttribute('aria-invalid', 'true');
    setStatus('This invitation needs exactly four characters using 2 to 9 or A to Z, excluding I and O.', 'Invalid invitation');
  }
  motion.address($('room-code-input').value);
}
function updateRoomUrl(code = '') {
  const url = new URL(location.href);
  if (code) url.hash = code === 'public' ? 'public' : `room=${code}`;
  else if (url.hash.startsWith('#room=') || url.hash === '#public') url.hash = '';
  history.replaceState(null, '', url);
  if (import.meta.env.MODE === 'standalone') {
    try {
      if (window.frameElement?.id === 'fm') {
        const parentUrl = new URL(window.parent.location.href);
        if (code) parentUrl.hash = code === 'public' ? 'public' : `room=${code}`;
        else if (parentUrl.hash.startsWith('#room=') || parentUrl.hash === '#public') parentUrl.hash = '';
        window.parent.history.replaceState(null, '', parentUrl);
      }
    } catch { /* the current document still owns its address */ }
  }
}
window.addEventListener('hashchange', loadCode);
loadCode();

function resetCopies() {
  copySequence++;
  clearTimeout(copyTimer);
  document.querySelectorAll('[data-copy-label]').forEach(label => { label.textContent = 'Copy Link'; });
}
function handleChange(event) {
  switch (event.type) {
    case 'connecting':
      setBusy(true, event.host, event.code, event.public);
      setStatus(event.public ? 'Finding the public conversation…' : event.host ? 'Opening your room…' : `Connecting to ${event.code}…`);
      if (!event.public) motion.address(event.code);
      $('cancel-connect').focus({ preventScroll: true });
      break;
    case 'entered':
      motion.capturePanel();
      resetCopies();
      setBusy(false);
      pendingSubmission = null;
      draftRevision++;
      $('chat-box').replaceChildren();
      $('empty-room').hidden = false;
      $('new-messages').hidden = true;
      $('room-notice').textContent = '';
      $('msg-input').value = '';
      $('msg-input').style.height = '';
      $('display-code').replaceChildren(...[...(event.public ? '' : event.code)].map(letter => {
        const cell = document.createElement('span'); cell.className = 'room-code-cell'; cell.textContent = letter; return cell;
      }));
      $('copy-code-btn').setAttribute('aria-label', `Copy room code ${event.code}`);
      $('copy-code-btn').hidden = Boolean(event.public);
      $('public-wordmark').hidden = !event.public;
      $('room-title').textContent = event.public ? 'Public Chat' : `Room ${event.code}`;
      $('room-role').textContent = event.public ? 'Open to everyone' : event.host ? 'Hosted by you' : 'Connected to host';
      $('leave-btn').querySelector('[data-exit-label]').textContent = event.public ? 'Leave chat' : event.host ? 'Close Room' : 'Leave room';
      $('room-scope').textContent = event.public ? 'One shared conversation' : 'Temporary by design';
      $('idle-countdown').textContent = event.public ? 'No idle limit' : 'Closes after 60s idle';
      $('idle-countdown').classList.remove('idle-soon');
      $('empty-room').querySelector('h3').textContent = event.public ? 'You’re in the public chat.' : 'Room open';
      $('empty-room').querySelector('p').textContent = event.public ? 'Say hello. Everyone joins this same conversation.' : 'Copy the link to invite someone.';
      $('history-caption').textContent = event.public ? 'Public messages · Recent history only' : 'Your local history clears when you leave.';
      $('lobby').hidden = true;
      $('how-rooms-work').hidden = true;
      $('room').hidden = false;
      document.body.dataset.view = 'room';
      document.body.dataset.mode = event.public ? 'public' : 'private';
      document.title = event.public ? 'Public Chat · 4-Char Fast Room Chat' : `Room ${event.code} · 4-Char Fast Room Chat`;
      updateRoomUrl(event.public ? 'public' : event.code);
      window.scrollTo(0, 0);
      $('room-announcement').textContent = event.public ? 'You joined Public Chat. Messages are public.' : `Room ${event.code} is open.`;
      motion.enterRoom(Boolean(event.public));
      $('room-title').focus({ preventScroll: true });
      updateComposer();
      clearInterval(countdown);
      if (!event.public) countdown = setInterval(updateCountdown, 1000);
      break;
    case 'reconnecting':
      $('room-role').textContent = 'Reconnecting…';
      $('peer-count').textContent = 'Count unavailable';
      notice('Reconnecting to Public Chat. Your current view stays here.', true);
      updateComposer(); break;
    case 'reconnected':
      $('room-role').textContent = 'Open to everyone';
      $('room-notice').textContent = ''; noticeSequence++; clearTimeout(noticeTimer);
      $('room-announcement').textContent = 'Public Chat reconnected.';
      updateComposer(); break;
    case 'count': $('peer-count').textContent = event.count == null ? 'Count unavailable' : `${event.count}${event.public ? ' online' : ' in room'}`; break;
    case 'activity': expiresAt = event.expiresAt; announcedDeadline = 0; updateCountdown(); break;
    case 'message': addMessage(event); break;
    case 'system': addSystem(event.text); break;
    case 'error':
      setBusy(false);
      setStatus(event.message, event.field === 'code' ? 'Invalid code' : 'Connection issue');
      motion.address($('room-code-input').value);
      if (event.field === 'code') { $('room-code-input').setAttribute('aria-invalid', 'true'); $('room-code-input').focus(); $('room-code-input').scrollIntoView({block:'center'}); }
      else lastTrigger?.focus({ preventScroll: true });
      break;
    case 'closed': returnToLobby(event.message); break;
    case 'notice': notice(event.message); break;
  }
}
function updateCountdown() {
  if (!expiresAt || !chat.session?.entered) return;
  const seconds = Math.max(0, Math.ceil((expiresAt - Date.now()) / 1000));
  $('idle-countdown').textContent = seconds > 10 ? 'Closes after 60s idle' : `${seconds}s until idle close`;
  $('idle-countdown').classList.toggle('idle-soon', seconds <= 10);
  if (seconds <= 10 && announcedDeadline !== expiresAt) {
    announcedDeadline = expiresAt;
    $('room-announcement').textContent = 'This room closes in ten seconds without new activity.';
  }
}

function nearBottom() { const area = $('message-area'); return area.scrollHeight - area.scrollTop - area.clientHeight <= 64; }
function followMessages() { const area = $('message-area'); area.scrollTop = area.scrollHeight; $('new-messages').hidden = true; }
$('new-messages').addEventListener('click', followMessages);
$('message-area').addEventListener('scroll', () => { if (nearBottom()) $('new-messages').hidden = true; }, { passive: true });
function addMessage({ sender, text, own, localOnly, timestamp }) {
  const follow = nearBottom() || own;
  $('empty-room').hidden = true;
  const article = document.createElement('article'); article.className = `message${own ? ' message-own' : ''}`;
  const meta = document.createElement('div'); meta.className = 'message-meta';
  const name = document.createElement('bdi'); name.textContent = own ? 'You' : sender;
  const date = new Date(timestamp || Date.now());
  const time = document.createElement('time'); time.dateTime = date.toISOString();
  time.textContent = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' }).format(date);
  meta.append(name, time);
  const body = document.createElement('p'); body.className = 'message-body'; body.textContent = text;
  article.append(meta, body);
  if (localOnly) { const state = document.createElement('p'); state.className = 'message-state'; state.textContent = 'Only in this tab. No other participants connected.'; article.append(state); }
  $('chat-box').append(article);
  if (chat.session?.public && $('chat-box').children.length > 200) $('chat-box').firstElementChild.remove();
  if (follow) followMessages(); else $('new-messages').hidden = false;
  motion.message(article);
}
function addSystem(text) {
  const follow = nearBottom();
  const item = document.createElement('p'); item.className = 'system-message'; item.textContent = text;
  $('chat-box').append(item);
  if (follow) followMessages();
}
function notice(text, persistent = false, duration = 8000) {
  const owner = chat.session;
  if (!owner?.entered) return;
  const sequence = ++noticeSequence;
  clearTimeout(noticeTimer);
  $('room-notice').textContent = text;
  if (!persistent) noticeTimer = setTimeout(() => {
    if (chat.session === owner && noticeSequence === sequence) $('room-notice').textContent = '';
  }, duration);
}

async function copyValue(button, kind = 'invite') {
  const owner = chat.session;
  if (!owner?.entered) return;
  const sequence = ++copySequence;
  clearTimeout(copyTimer);
  document.querySelectorAll('[data-copy-label]').forEach(label => { label.textContent = 'Copy Link'; });
  const url = new URL(location.href); url.hash = owner.public ? 'public' : `room=${owner.code}`;
  const value = kind === 'code' ? owner.code : url.href;
  const current = () => chat.session === owner && copySequence === sequence;
  try {
    await navigator.clipboard.writeText(value);
    if (!current()) return;
    const label = button.querySelector('[data-copy-label]');
    if (label) label.textContent = 'Copied';
    notice(kind === 'code' ? 'Room code copied' : 'Copied', false, 2000);
    copyTimer = setTimeout(() => { if (current() && label) label.textContent = 'Copy Link'; }, 2000);
  } catch {
    if (current()) notice(kind === 'code' ? `Room code: ${value}` : `Copy this invite: ${value}`, true);
  }
}
for (const id of ['copy-link-btn', 'empty-copy-link']) $(id).addEventListener('click', event => { void copyValue(event.currentTarget); });
$('copy-code-btn').addEventListener('click', event => { void copyValue(event.currentTarget, 'code'); });
$('save-key-btn').addEventListener('click',async()=> {
  const owner=chat.session;if(!owner?.entered) return;
  const sequence=++keyExportSequence,button=$('save-key-btn'),label=button.querySelector('[data-key-label]');
  const invite=new URL(location.href);invite.hash=owner.public?'public':`room=${owner.code}`;
  const current=()=>chat.session===owner&&owner.entered&&keyExportSequence===sequence;
  button.disabled=true;button.setAttribute('aria-busy','true');label.textContent='Making…';
  try {
    const {roomKeySVG}=await import('./key-file.js');if(!current()) return;
    const source=roomKeySVG({mode:owner.public?'public':'private',code:owner.code,inviteUrl:invite.href});
    if(!current()) return;
    const href=URL.createObjectURL(new Blob([source],{type:'image/svg+xml'})),link=document.createElement('a');
    link.href=href;link.download=owner.public?'4-char-public.svg':`4-char-${owner.code}.svg`;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),1000);notice('Room key download started.',false,2000);
  } catch {if(current()) notice('The room key could not be prepared. Copy the link instead.',true);}
  finally {if(current()){button.disabled=false;button.setAttribute('aria-busy','false');label.textContent='Save key';}}
});

function updateComposer() {
  const input = $('msg-input'); input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 112)}px`;
  $('send-btn').disabled = Boolean(pendingSubmission) || !chat.session?.entered || chat.session?.ready === false || !input.value.trim();
  $('msg-form').setAttribute('aria-busy', String(Boolean(pendingSubmission)));
  $('send-btn').querySelector('[data-send-label]').textContent = pendingSubmission ? 'Sending…' : 'Send';
}
$('msg-input').addEventListener('input', () => { draftRevision++; updateComposer(); });
$('msg-input').addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); $('msg-form').requestSubmit(); }
});
$('msg-form').addEventListener('submit', async event => {
  event.preventDefault();
  const owner = chat.session;
  const text = $('msg-input').value;
  if (pendingSubmission || !owner?.entered || owner.ready === false || !text.trim()) return;
  const submission = { id: ++submissionSequence, owner, revision: draftRevision, text };
  pendingSubmission = submission;
  updateComposer();
  try {
    const result = await chat.send(submission.text);
    if (chat.session !== owner || pendingSubmission !== submission) return;
    if (['accepted', 'local'].includes(result.status) && draftRevision === submission.revision) {
      $('msg-input').value = ''; draftRevision++;
    }
  } finally {
    if (chat.session === owner && pendingSubmission === submission) { pendingSubmission = null; updateComposer(); }
  }
});

function requestExit() {
  const owner = chat.session;
  if (!owner?.entered || $('exit-dialog').open) return;
  pendingExit = owner;
  $('exit-title').textContent = owner.public ? 'Leave Public Chat?' : owner.host ? 'Close this room?' : 'Leave this room?';
  $('exit-description').textContent = owner.public ? 'Your local view will be cleared. The public conversation stays open for others.' : owner.host ? 'Everyone will be disconnected and your local messages will be cleared.' : 'Your local messages will be cleared. The room stays open for the others.';
  $('confirm-exit').textContent = owner.public ? 'Leave chat' : owner.host ? 'Close Room' : 'Leave room';
  $('exit-dialog').returnValue = '';
  $('exit-dialog').showModal();
  $('cancel-exit').focus();
}
function cancelExit() {
  const owner = pendingExit; pendingExit = null;
  $('exit-dialog').returnValue = '';
  if ($('exit-dialog').open) $('exit-dialog').close();
  renewExitDialog();
  if (owner && chat.session === owner) $('leave-btn').focus();
}
$('leave-btn').addEventListener('click', requestExit);
function confirmExit() {
  const owner = pendingExit;
  if (!$('exit-dialog').open || !owner || chat.session !== owner) return;
  pendingExit = null;
  $('exit-dialog').returnValue = '';
  $('exit-dialog').close();
  chat.close(owner.public ? 'You left Public Chat. Your local messages have been cleared.' : owner.host ? 'You closed the room. Messages have been cleared.' : 'You left the room. Messages have been cleared.');
}
function bindExitDialog(dialog) {
  dialog.querySelector('#cancel-exit').addEventListener('click', () => { if (dialog === exitDialog) cancelExit(); });
  dialog.querySelector('#confirm-exit').addEventListener('click', () => { if (dialog === exitDialog) confirmExit(); });
  dialog.addEventListener('cancel', event => { event.preventDefault(); if (dialog === exitDialog) cancelExit(); });
  dialog.addEventListener('close', () => {
    if (dialog !== exitDialog || dialog.open) return;
    const owner = pendingExit; pendingExit = null;
    if (owner && chat.session === owner) $('leave-btn').focus();
  });
}
function renewExitDialog() {
  const previous = exitDialog;
  previous.returnValue = '';
  if (previous.open) previous.close();
  const next = previous.cloneNode(true);
  next.removeAttribute('open'); next.returnValue = '';
  previous.replaceWith(next); exitDialog = next;
  bindExitDialog(next);
}
bindExitDialog(exitDialog);
function closeDialogs() {
  pendingExit = null;
  renewExitDialog();
  $('help-dialog').returnValue = ''; if ($('help-dialog').open) $('help-dialog').close();
}
function returnToLobby(message) {
  const retiredPrivate=document.body.dataset.view==='room'&&document.body.dataset.mode!=='public'&&!/^You left the room/.test(message);
  motion.captureRoom();
  closeDialogs();
  pendingSubmission = null; draftRevision++;
  keyExportSequence++;$('save-key-btn').disabled=false;$('save-key-btn').setAttribute('aria-busy','false');$('save-key-btn').querySelector('[data-key-label]').textContent='Save key';
  resetCopies(); noticeSequence++;
  clearInterval(countdown); clearTimeout(noticeTimer); expiresAt = 0;
  setBusy(false);
  $('room').hidden = true; $('lobby').hidden = false; $('how-rooms-work').hidden = false;
  $('chat-box').replaceChildren(); $('msg-input').value = ''; $('display-code').replaceChildren();
  $('msg-form').setAttribute('aria-busy', 'false'); $('send-btn').disabled = true; $('send-btn').querySelector('[data-send-label]').textContent = 'Send';
  $('room-announcement').textContent = ''; $('room-notice').textContent = '';
  document.body.dataset.view = 'lobby';
  document.title = '4-Char Fast Room Chat · A room you can share';
  updateRoomUrl();
  if(retiredPrivate) {
    $('room-code-input').value='';$('room-code-input').removeAttribute('aria-invalid');invitationError=false;
    invitationAppearance(false);lastTrigger=$('create-btn');
    $('private-options').insertBefore($('status-text').parentElement,$('create-form'));
  }
  const outcome = /cancelled/i.test(message) ? 'Connection cancelled' : /^You left/.test(message) ? 'Room left' : 'Room closed';
  setStatus(retiredPrivate?`${message} Create a new room or enter another invitation.`:message, message ? outcome : '');
  motion.address($('room-code-input').value);
  lastTrigger?.focus({ preventScroll: !retiredPrivate });
  motion.panel();
}
$('how-link').addEventListener('click', event => {
  if (!chat.session?.entered && import.meta.env.MODE !== 'standalone') return;
  event.preventDefault();
  const url = new URL(location.href); url.hash = 'how-rooms-work'; history.replaceState(null, '', url);
  $('help-done').querySelector('span').textContent = chat.session?.entered ? 'Back to the room' : 'Back to the lobby';
  $('help-title').replaceChildren(chat.session?.public ? 'One public chat.' : 'A little room.', document.createElement('br'), chat.session?.public ? 'Everyone is welcome.' : 'A few things to know.');
  $('private-help').hidden = Boolean(chat.session?.public);
  $('public-help').hidden = !chat.session?.public;
  $('private-help').querySelector('p').textContent='Use Copy Link or share the four-character address. Save key gives you an SVG invitation file; Open key reads that file in the lobby.';
  $('public-help').querySelector('p').textContent='There is one Public Chat. Anyone can join and read its messages. You can save a Public Chat key and open it on another website running 4-char.';
  $('help-dialog').showModal();
});
if (import.meta.env.MODE === 'standalone') document.querySelectorAll('.guide-link,.quick-guide').forEach(link => link.addEventListener('click', event => { event.preventDefault(); $('how-link').click(); }));
$('close-help').addEventListener('click', () => $('help-dialog').close());
$('help-done').addEventListener('click', () => $('help-dialog').close());
$('help-dialog').addEventListener('click', event => { if (event.target === $('help-dialog')) $('help-dialog').close(); });
document.querySelector('.brand').addEventListener('click', event => {
  if (chat.session?.entered) { event.preventDefault(); requestExit(); }
  else if (import.meta.env.MODE === 'standalone') { event.preventDefault(); chat.close(''); }
});
window.addEventListener('pagehide', () => { if (chat.session) chat.close('The previous connection ended. Open a new room to continue.'); motion.destroy(); });
window.addEventListener('pageshow', event => { if (event.persisted) { motion = initMotion(); motion.mode(entryMode,$('room-code-input').value); } });
setBusy(false);
setEntryMode(entryMode);
initTransitions();
