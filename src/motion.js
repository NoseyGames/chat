import gsap from 'gsap';

export function initMotion() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const host = document.getElementById('scene');
  const code = document.getElementById('room-code-input');
  const context = gsap.context(() => {});
  let grid, clock, timer;
  let sourceTokens = [], opening;
  let openingTokens = [];
  let active = true, visible = true, disposed = false, phase = 0;
  const pointer = { x: 0, y: 0, targetX: 0, targetY: 0 };
  function animate(targets) {
    const elements = gsap.utils.toArray(targets);
    if (elements.length && !reduced.matches && !disposed) context.add(() => gsap.fromTo(elements, { opacity: 0.8 }, { opacity: 1, duration: 0.2, ease: 'power3.out', clearProps: 'opacity' }));
  }
  function stop() {
    clearTimeout(timer);
    if (clock) gsap.ticker.remove(clock);
    clock = null; grid?.destroy(); grid = null;
  }
  function stopOpening() {
    opening?.kill(); opening = null;
    for (const token of openingTokens) token.remove(); openingTokens = [];
    gsap.set('.room-code-cell', { clearProps: 'transform,opacity' });
  }
  function start() {
    if (reduced.matches || disposed || !host) return;
    clock = (_, delta) => {
      if (!active || !visible || document.hidden) return;
      const dt = Math.min(delta, 50);
      const damping = 1 - Math.exp(-dt / 180);
      pointer.x += (pointer.targetX - pointer.x) * damping;
      pointer.y += (pointer.targetY - pointer.y) * damping;
      phase += dt / 1000;
      grid?.update(phase, pointer.x, pointer.y, document.activeElement === code);
    };
    gsap.ticker.add(clock);
    timer = setTimeout(async () => {
      try {
        const { createGrid } = await import('./grid.js');
        if (!reduced.matches && !disposed) grid = createGrid(host);
      } catch { /* the static perspective surface remains complete */ }
    }, 600);
  }
  const move = event => {
    if (event.pointerType !== 'mouse' || !matchMedia('(pointer: fine)').matches) return;
    pointer.targetX = (event.clientX / innerWidth - 0.5) * 2;
    pointer.targetY = (event.clientY / innerHeight - 0.5) * 2;
  };
  const reset = () => { pointer.targetX = 0; pointer.targetY = 0; };
  const change = () => { stopOpening(); context.revert(); stop(); start(); };
  const observer = host && new IntersectionObserver(entries => { visible = entries[0].isIntersecting; });
  if (host) observer.observe(host);
  window.addEventListener('pointermove', move, { passive: true });
  window.addEventListener('blur', reset);
  document.addEventListener('pointerleave', reset);
  reduced.addEventListener('change', change);
  start();
  animate('.lobby');
  return {
    panel() { active = true; stopOpening(); animate('.lobby'); },
    address(value) {
      const valid = /^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(value);
      const motif = document.querySelector('.address-motif');
      motif.classList.toggle('is-live', valid);
      motif.classList.toggle('needs-check', Boolean(value) && !valid);
      document.getElementById('address-caption').textContent = value ? (valid ? 'Your invitation' : 'Check the code') : 'Example';
      motif.querySelectorAll('i>span').forEach((glyph,index) => {
        const next = value ? (value[index] || '·') : 'A7K9'[index];
        if (glyph.textContent === next) return;
        glyph.textContent = next;
        if (!reduced.matches && !disposed) context.add(() => gsap.fromTo(glyph,{y:10,opacity:0},{y:0,opacity:1,duration:.22,ease:'power2.out',clearProps:'transform,opacity',overwrite:true}));
      });
    },
    capturePanel() {
      sourceTokens = [...document.querySelectorAll('.address-motif i')].map(element => element.getBoundingClientRect());
      if (!sourceTokens[0]?.width) {
        const field = document.getElementById('room-code-input').getBoundingClientRect();
        sourceTokens = [0,1,2,3].map(index => ({ left:field.left + 16 + index * 36, top:field.top + 8, width:28, height:44 }));
      }
    },
    enterRoom() {
      active = false; stopOpening(); animate('#room');
      if (reduced.matches || disposed || sourceTokens.length !== 4) return;
      context.add(() => {
        opening = gsap.timeline({ onComplete() { for (const token of openingTokens) token.remove(); openingTokens = []; } });
        document.querySelectorAll('.room-code-cell').forEach((cell,index) => {
          const from = sourceTokens[index], to = cell.getBoundingClientRect();
          const token = document.createElement('span'); token.className = 'opening-token'; token.setAttribute('aria-hidden','true'); token.textContent = cell.textContent;
          token.style.width = `${from.width}px`; token.style.height = `${from.height}px`;
          token.style.fontSize = `${parseFloat(getComputedStyle(cell).fontSize) * from.width / to.width}px`;
          document.body.append(token); openingTokens.push(token);
          gsap.set(token,{x:from.left,y:from.top,transformOrigin:'top left'}); gsap.set(cell,{opacity:0});
          const delay = index * .03;
          opening.to(token,{x:to.left,y:to.top,scaleX:to.width/from.width,scaleY:to.height/from.height,duration:.75,ease:'power2.inOut'},delay)
            .to(token,{opacity:0,duration:.15},delay+.6)
            .to(cell,{opacity:1,duration:.15,clearProps:'opacity'},delay+.6);
        });
      });
    },
    message(element) { animate(element); },
    destroy() {
      disposed = true; stopOpening(); stop(); context.revert(); observer?.disconnect();
      window.removeEventListener('pointermove', move); window.removeEventListener('blur', reset);
      document.removeEventListener('pointerleave', reset); reduced.removeEventListener('change', change);
    },
  };
}
