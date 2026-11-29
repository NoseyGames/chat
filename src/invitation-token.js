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

export function readSVGInvitation(text) {
  if(typeof text!=='string'||text.length>131072||/<!DOCTYPE|<!ENTITY/i.test(text)) return null;
  if(!/^\s*(?:<\?xml[^?]*\?>\s*)?<svg\b[^>]*\bxmlns=["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(text)) return null;
  const value=/<metadata\b[^>]*\bid=["']room-invitation["'][^>]*>([^<]*)<\/metadata\s*>/i.exec(text)?.[1];
  if(!value) return null;
  // Decode only the metadata's text. Never parse the uploaded graphic, scripts,
  // styles or external resources into a document, even an inert one.
  const document=new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg"><metadata id="room-invitation">${value}</metadata></svg>`,'image/svg+xml');
  if(document.querySelector('parsererror')) return null;
  return readInvitation(document.querySelector('metadata#room-invitation')?.textContent||'');
}

export function initInvitationToken({canReceive,receive,reject,getInvite}) {
  const field=document.getElementById('room-code-input'), zone=document.querySelector('.address-preview');
  const fileInput=document.getElementById('invite-key-file'),openButton=document.getElementById('open-key-btn');let importSequence=0;
  const invalidate=()=>{importSequence++;};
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
    if(![...(event.dataTransfer?.types||[])].some(type=>['text/plain','text/uri-list','Files'].includes(type))) return;
    event.preventDefault();
    if(!canReceive()){event.dataTransfer.dropEffect='none';clear();return;}
    event.dataTransfer.dropEffect='copy';zone.classList.add('is-receiving');
  }
  async function importFile(file) {
    const sequence=++importSequence,value=field.value,mode=document.body.dataset.entryMode;
    const current=()=>sequence===importSequence&&canReceive()&&field.value===value&&document.body.dataset.entryMode===mode;
    if(!canReceive()) return;
    if(!file||file.size>131072||!file.name.toLowerCase().endsWith('.svg')){reject();return;}
    try {
      const text=await file.text();
      if(!current()) return;
      const invitation=readSVGInvitation(text);invitation?receive(invitation):reject();
    }catch {if(current()) reject();}
  }
  function drop(event) {
    clear();if(!canReceive()){event.preventDefault();return;}
    if(event.dataTransfer?.files.length){event.preventDefault();void importFile(event.dataTransfer.files[0]);return;}
    const text=event.dataTransfer?.getData('text/uri-list')?.split('\n').find(line=>line&&!line.startsWith('#'))||event.dataTransfer?.getData('text/plain')||'';
    if(!text) return;
    event.preventDefault();invalidate();const invitation=readInvitation(text);invitation?receive(invitation):reject();
  }
  function paste(event) {
    if(!canReceive()) return;
    invalidate();
    const text=event.clipboardData?.getData('text')||'', invitation=readInvitation(text);
    if(invitation){event.preventDefault();receive(invitation);}
    else if(text.trim().length>4){event.preventDefault();reject();}
  }
  const leave=event=>{if(!zone.contains(event.relatedTarget)) clear();};
  const open=()=>{invalidate();fileInput.click();},fileChange=()=>{const file=fileInput.files[0];fileInput.value='';if(file) void importFile(file);};
  openButton.addEventListener('click',open);fileInput.addEventListener('change',fileChange);field.addEventListener('input',invalidate);
  const modes=[...document.querySelectorAll('.entry-modes button')];for(const mode of modes) mode.addEventListener('click',invalidate);
  for(const source of sources){source.draggable=true;source.addEventListener('dragstart',start);source.addEventListener('dragend',clear);}
  zone.addEventListener('dragover',over);zone.addEventListener('dragleave',leave);zone.addEventListener('drop',drop);field.addEventListener('paste',paste);window.addEventListener('blur',clear);
  return ()=> {invalidate();openButton.removeEventListener('click',open);fileInput.removeEventListener('change',fileChange);field.removeEventListener('input',invalidate);for(const mode of modes) mode.removeEventListener('click',invalidate);for(const source of sources){source.removeEventListener('dragstart',start);source.removeEventListener('dragend',clear);}zone.removeEventListener('dragover',over);zone.removeEventListener('dragleave',leave);zone.removeEventListener('drop',drop);field.removeEventListener('paste',paste);window.removeEventListener('blur',clear);};
}
