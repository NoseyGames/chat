import { gsap, roomEase } from './motion-timing.js';

export function initTransitions() {
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  let layer=document.querySelector('.page-curtain');
  if(!layer) {
    layer=document.createElement('div'); layer.className='page-curtain'; layer.setAttribute('aria-hidden','true');
    for(const letter of 'CHAT') {const panel=document.createElement('i'); panel.dataset.letter=letter; layer.append(panel);}
    document.body.append(layer);
  }
  const panels=[...layer.children]; let timeline, navigating=false;
  function reveal() {
    if(reduced.matches) {document.documentElement.classList.remove('is-arriving'); gsap.set(panels,{scaleY:0}); return;}
    if(document.documentElement.classList.contains('is-arriving')) {
      gsap.set(panels,{scaleY:1,transformOrigin:'top'});
      document.documentElement.classList.remove('is-arriving');
      timeline=gsap.to(panels,{scaleY:0,stagger:.02,duration:.28,delay:.01,ease:roomEase});
    }
  }
  const click=event=> {
    const link=event.target.closest('a[href]');
    if(!link||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey||link.target||link.hasAttribute('download')) return;
    const url=new URL(link.href,location.href);
    if(url.origin!==location.origin||url.pathname===location.pathname||!/^https?:$/.test(url.protocol)||reduced.matches) return;
    if(navigating) {event.preventDefault(); return;}
    try {sessionStorage.setItem('4char-navigation',String(Date.now()));} catch {return;}
    event.preventDefault(); navigating=true; timeline?.kill();
    gsap.set(panels,{scaleY:0,transformOrigin:'bottom'});
    timeline=gsap.to(panels,{scaleY:1,stagger:.02,duration:.18,ease:roomEase,onComplete(){location.assign(url.href);}});
  };
  const reset=()=> {timeline?.kill(); navigating=false; document.documentElement.classList.remove('is-arriving'); gsap.set(panels,{scaleY:0});};
  const pageshow=event=> {if(event.persisted) reset();};
  const change=()=> {if(reduced.matches&&!navigating) reset();};
  document.addEventListener('click',click); window.addEventListener('pageshow',pageshow); window.addEventListener('pagehide',reset);
  reduced.addEventListener('change',change); reveal();
  return ()=> {reset(); document.removeEventListener('click',click); window.removeEventListener('pageshow',pageshow); window.removeEventListener('pagehide',reset); reduced.removeEventListener('change',change); layer.remove();};
}
