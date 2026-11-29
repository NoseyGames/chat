import { normalizeCode } from './chat.js';

// An address can be handed between websites without navigating away or joining.
export function readInvitation(text) {
  if(typeof text!=='string'||text.length>4096) return null;
  const value=text.trim(), code=normalizeCode(value);
  if(code) return {mode:'private',code};
  let hash;
  if(value.startsWith('#')) hash=value;
  else {
    try {const url=new URL(value);if(!['http:','https:'].includes(url.protocol)) return null;hash=url.hash;} catch {return null;}
  }
  if(hash==='#public') return {mode:'public'};
  const match=/^#room=([23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4})$/i.exec(hash);
  return match?{mode:'private',code:match[1].toUpperCase()}:null;
}

export function initInvitationToken({canReceive,receive,reject,getInvite}) {
  const field=document.getElementById('room-code-input'), zone=document.querySelector('.address-preview');
  const sources=[document.getElementById('copy-code-btn'),document.getElementById('copy-link-btn')];
  const clear=()=>zone.classList.remove('is-receiving');
  function start(event) {
    const invite=getInvite();
    if(!invite||!event.dataTransfer){event.preventDefault();return;}
    event.dataTransfer.effectAllowed='copy';
    event.dataTransfer.setData('text/uri-list',invite);
    event.dataTransfer.setData('text/plain',invite);
  }
  function over(event) {
    if(![...(event.dataTransfer?.types||[])].some(type=>['text/plain','text/uri-list'].includes(type))) return;
    event.preventDefault();
    if(!canReceive()){event.dataTransfer.dropEffect='none';clear();return;}
    event.dataTransfer.dropEffect='copy';zone.classList.add('is-receiving');
  }
  function drop(event) {
    clear();if(!canReceive()){event.preventDefault();return;}
    const text=event.dataTransfer?.getData('text/uri-list')?.split('\n').find(line=>line&&!line.startsWith('#'))||event.dataTransfer?.getData('text/plain')||'';
    if(!text) return;
    event.preventDefault();const invitation=readInvitation(text);invitation?receive(invitation):reject();
  }
  function paste(event) {
    if(!canReceive()) return;
    const text=event.clipboardData?.getData('text')||'', invitation=readInvitation(text);
    if(invitation){event.preventDefault();receive(invitation);}
    else if(text.trim().length>4){event.preventDefault();reject();}
  }
  const leave=event=>{if(!zone.contains(event.relatedTarget)) clear();};
  for(const source of sources){source.draggable=true;source.addEventListener('dragstart',start);source.addEventListener('dragend',clear);}
  zone.addEventListener('dragover',over);zone.addEventListener('dragleave',leave);zone.addEventListener('drop',drop);field.addEventListener('paste',paste);window.addEventListener('blur',clear);
  return ()=> {for(const source of sources){source.removeEventListener('dragstart',start);source.removeEventListener('dragend',clear);}zone.removeEventListener('dragover',over);zone.removeEventListener('dragleave',leave);zone.removeEventListener('drop',drop);field.removeEventListener('paste',paste);window.removeEventListener('blur',clear);};
}
