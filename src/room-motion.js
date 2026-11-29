import { gsap, roomEase } from './motion-timing.js';

export function initMotion() {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const host = document.getElementById('scene');
  const field = document.getElementById('room-code-input');
  const context = gsap.context(() => {});
  let grid, clock, timer, transition;
  let sourceTiles = [], roomTiles = [], clones = [];
  let active = true, visible = true, disposed = false, phase = 0, mode = 'public';
  const pointer = { x:0, y:0, targetX:0, targetY:0 };
  const liveCells = () => [...document.querySelectorAll(document.body.dataset.mode === 'public' ? '.public-wordmark>span' : '.room-code-cell')];
  const heroCells = () => [...document.querySelectorAll('.address-motif:not([hidden])>[data-tile]')];
  function capture(elements) {
    return elements.map(element => {
      const box=element.getBoundingClientRect(), style=getComputedStyle(element.querySelector('.tile-letter')||element), surface=getComputedStyle(element);
      return {left:box.left,top:box.top,width:box.width,height:box.height,text:(element.querySelector('.tile-letter')||element).textContent,
        font:style.fontFamily,size:parseFloat(style.fontSize),weight:style.fontWeight,background:surface.backgroundColor,color:style.color};
    }).filter(box=>box.width>0&&box.height>0);
  }
  function stopTransition() {
    transition?.kill(); transition=null;
    for (const clone of clones) clone.remove(); clones=[];
    const cells=[...heroCells(),...liveCells()]; if(cells.length) gsap.set(cells,{clearProps:'opacity,transform'});
    const title=document.querySelector('.hero-copy h2'); if(title) gsap.set([title,document.querySelector('.hero-description')],{clearProps:'opacity'});
  }
  function carry(from, targets) {
    if (reduced.matches || disposed || from.length!==4 || targets.length!==4) return;
    context.add(()=> {
      transition=gsap.timeline({onComplete(){for(const clone of clones) clone.remove(); clones=[];}});
      targets.forEach((target,index)=> {
        const start=from[index], end=target.getBoundingClientRect(), style=getComputedStyle(target.querySelector('.tile-letter')||target);
        if(!end.width||!end.height) return;
        const tile=document.createElement('span'), glyph=document.createElement('span');
        tile.className='opening-token'; tile.setAttribute('aria-hidden','true'); glyph.textContent=(target.querySelector('.tile-letter')||target).textContent; tile.append(glyph);
        Object.assign(tile.style,{width:`${start.width}px`,height:`${start.height}px`,fontFamily:start.font,fontSize:`${start.size}px`,fontWeight:start.weight,
          color:start.color,background:start.background,borderColor:start.background});
        document.body.append(tile); clones.push(tile);
        gsap.set(tile,{x:start.left,y:start.top,transformOrigin:'top left'}); gsap.set(glyph,{transformOrigin:'center'}); gsap.set(target,{opacity:0});
        const sx=end.width/start.width, sy=end.height/start.height, ratio=parseFloat(style.fontSize)/start.size, delay=index*.02;
        transition.to(tile,{x:end.left,y:end.top,scaleX:sx,scaleY:sy,duration:.44,ease:roomEase},delay)
          .to(glyph,{scaleX:ratio/sx,scaleY:ratio/sy,duration:.44,ease:roomEase},delay)
          .to(tile,{opacity:0,duration:.1},delay+.34)
          .to(target,{opacity:1,duration:.1,clearProps:'opacity'},delay+.34);
      });
    });
  }
  function address(value='') {
    const motif=document.getElementById('private-address'); if(!motif) return;
    const valid=/^[23456789ABCDEFGHJKLMNPQRSTUVWXYZ]{4}$/.test(value), isPrivate=mode==='private';
    motif.classList.toggle('is-live',isPrivate&&valid);
    motif.classList.toggle('needs-check',isPrivate&&Boolean(value)&&!valid);
    document.getElementById('address-label').textContent=isPrivate?'Room code':'Four characters. A little room.';
    document.getElementById('code-hint').hidden=!isPrivate;
    document.getElementById('address-caption').textContent=isPrivate?(value?(valid?'Your invitation':value.length===4?'Check the code':'Enter four characters'):'Type your invitation'):'Make yourself at home';
    document.getElementById('address-note').textContent=isPrivate?'Type or paste an invitation. Then choose Join Room.':'Drop an invitation here, or choose a key.';
    document.getElementById('public-shortcuts').hidden=isPrivate; motif.hidden=!isPrivate;
    const letters=isPrivate?(value||''):'CHAT';
    motif.querySelectorAll('i>span').forEach((glyph,index)=> {
      const next=letters[index]||'·'; if(glyph.textContent===next) return;
      glyph.textContent=next;
      if(!motif.classList.contains('address-input')&&!reduced.matches&&!disposed) context.add(()=>gsap.fromTo(glyph,{y:12,opacity:0},{y:0,opacity:1,duration:.28,ease:roomEase,clearProps:'transform,opacity',overwrite:true}));
    });
  }
  function stopGrid() {
    clearTimeout(timer); if(clock) gsap.ticker.remove(clock);
    clock=null; grid?.destroy(); grid=null;
  }
  function startGrid() {
    if(reduced.matches||disposed||!host) return;
    clock=(_,delta)=> {
      if(!active||!visible||document.hidden) return;
      const dt=Math.min(delta,50), damping=1-Math.exp(-dt/180);
      pointer.x+=(pointer.targetX-pointer.x)*damping; pointer.y+=(pointer.targetY-pointer.y)*damping;
      phase+=dt/1000; grid?.update(phase,pointer.x,pointer.y,document.activeElement===field);
    };
    gsap.ticker.add(clock);
    timer=setTimeout(async()=> {
      try {const {createGrid}=await import('./perspective-grid.js'); if(!reduced.matches&&!disposed) grid=createGrid(host);} catch { /* static grid remains */ }
    },600);
  }
  const move=event=> {if(event.pointerType!=='mouse'||!matchMedia('(pointer:fine)').matches) return; pointer.targetX=(event.clientX/innerWidth-.5)*2; pointer.targetY=(event.clientY/innerHeight-.5)*2;};
  const reset=()=> {pointer.targetX=pointer.targetY=0;};
  const preference=()=> {stopTransition(); context.revert(); stopGrid(); startGrid();};
  const observer=host&&new IntersectionObserver(entries=> {visible=entries[0].isIntersecting;});
  if(host) observer.observe(host);
  window.addEventListener('pointermove',move,{passive:true}); window.addEventListener('blur',reset);
  document.addEventListener('pointerleave',reset); window.addEventListener('resize',stopTransition);
  reduced.addEventListener('change',preference); startGrid();
  return {
    mode(value,code) {mode=value; stopTransition(); address(code);},
    address,
    capturePanel() {
      sourceTiles=capture(heroCells());
      if(sourceTiles.length!==4||sourceTiles[0].top<0) {
        const box=field?.getBoundingClientRect();
        if(box?.width) sourceTiles=[0,1,2,3].map(index=>({left:box.left+index*44,top:box.top+8,width:36,height:44,font:'IBM Plex Mono',size:32,weight:'400',background:'#f2f2f2',color:'#0b0b0b'}));
      }
    },
    enterRoom() {active=false; stopTransition(); carry(sourceTiles,liveCells());},
    captureRoom() {roomTiles=capture(liveCells());},
    panel() {
      active=true; stopTransition(); context.revert(); context.clear(); carry(roomTiles,heroCells()); roomTiles=[];
      // Keep a clear route for the address: the headline returns after landing.
      if(transition&&!reduced.matches) {
        const copy=[document.querySelector('.hero-copy h2'),document.querySelector('.hero-description')].filter(Boolean);
        gsap.set(copy,{opacity:0}); transition.to(copy,{opacity:1,duration:.2,clearProps:'opacity'},.4);
      }
    },
    message(element) {if(!reduced.matches&&!disposed) context.add(()=>gsap.fromTo(element,{opacity:.75},{opacity:1,duration:.16,clearProps:'opacity'}));},
    destroy() {
      disposed=true; stopTransition(); stopGrid(); context.revert(); observer?.disconnect();
      window.removeEventListener('pointermove',move); window.removeEventListener('blur',reset); document.removeEventListener('pointerleave',reset);
      window.removeEventListener('resize',stopTransition); reduced.removeEventListener('change',preference);
    },
  };
}
