// A single analytic ground plane: no scene graph, textures or rendering dependency.
export function createGrid(container) {
  const canvas=document.createElement('canvas');
  const options={alpha:true,antialias:false,depth:false,premultipliedAlpha:false,powerPreference:'low-power'};
  const gl=canvas.getContext('webgl2',options)||canvas.getContext('webgl',options);
  if(!gl) return null;
  const modern=typeof WebGL2RenderingContext!=='undefined'&&gl instanceof WebGL2RenderingContext;
  const vertex=`${modern?'#version 300 es\nin':'attribute'} vec2 position; void main(){gl_Position=vec4(position,0.,1.);}`;
  const fragment=`${modern?'#version 300 es\n':''}precision highp float;
    uniform vec2 resolution; uniform vec2 pointer; uniform float time; uniform float focus;
    ${modern?'out vec4 pixel;':''}
    float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
    void main(){
      vec2 uv=gl_FragCoord.xy/resolution;
      vec2 screen=uv*2.-1.; screen.x*=resolution.x/resolution.y;
      vec3 ray=normalize(vec3(screen.x*.7,screen.y*.64-.55,-1.));
      float distance=5.5/max(.02,-ray.y);
      vec2 ground=vec2(pointer.x*.1,13.)+ray.xz*distance;
      ground.y+=mod(time*.05,2.);
      vec2 cell=abs(fract(ground*.5-.5)-.5);
      float width=clamp(distance*.0015,.012,.18);
      float lines=1.-smoothstep(0.,width,min(cell.x,cell.y));
      float fade=exp(-distance*.065)*smoothstep(.0,.3,1.-uv.y);
      float paths=min(min(abs(ground.x+3.),abs(ground.x+1.)),min(abs(ground.x-1.),abs(ground.x-3.)));
      float address=(1.-smoothstep(0.,width*2.,paths))*(.04+focus*.12);
      float dust=step(.9975,hash(floor(ground*2.)))*.035;
      float alpha=(lines*.2+address+dust)*fade;
      if(ray.y>=0.) alpha=0.;
      ${modern?'pixel':'gl_FragColor'}=vec4(vec3(.7),alpha);
    }`;
  const shaders=[]; let program,buffer,observer,lost=false,lastFrame=-1,width=1,height=1;
  try {
    for(const [type,source] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]) {
      const shader=gl.createShader(type); shaders.push(shader); gl.shaderSource(shader,source); gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) throw new Error('Grid shader unavailable');
    }
    program=gl.createProgram(); for(const shader of shaders) gl.attachShader(program,shader); gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw new Error('Grid program unavailable');
    gl.useProgram(program); buffer=gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,-1,1,1,-1,1,1]),gl.STATIC_DRAW);
    const position=gl.getAttribLocation(program,'position'); gl.enableVertexAttribArray(position); gl.vertexAttribPointer(position,2,gl.FLOAT,false,0,0);
  } catch {
    for(const shader of shaders) gl.deleteShader(shader); if(program) gl.deleteProgram(program); if(buffer) gl.deleteBuffer(buffer);
    gl.getExtension('WEBGL_lose_context')?.loseContext(); return null;
  }
  const uniforms=Object.fromEntries(['resolution','pointer','time','focus'].map(name=>[name,gl.getUniformLocation(program,name)]));
  const coarse=matchMedia('(pointer:coarse)').matches, fps=coarse?24:40, dpr=Math.min(devicePixelRatio,coarse?1:1.5);
  function resize() {
    width=Math.max(1,Math.round(container.clientWidth*dpr)); height=Math.max(1,Math.round(container.clientHeight*dpr));
    canvas.width=width; canvas.height=height; gl.viewport(0,0,width,height);
  }
  const onLost=event=> {event.preventDefault(); lost=true; canvas.style.visibility='hidden'; container.classList.remove('has-webgl'); document.documentElement.classList.remove('gl-on');};
  canvas.setAttribute('aria-hidden','true'); canvas.addEventListener('webglcontextlost',onLost); container.append(canvas);
  observer=new ResizeObserver(resize); observer.observe(container); resize();
  container.classList.add('has-webgl'); document.documentElement.classList.add('gl-on');
  let emphasis=0;
  return {
    update(time,x,y,focused) {
      if(lost||time-lastFrame<1/fps) return; lastFrame=time; emphasis+=((focused?1:0)-emphasis)*.12;
      gl.useProgram(program); gl.uniform2f(uniforms.resolution,width,height); gl.uniform2f(uniforms.pointer,x,y);
      gl.uniform1f(uniforms.time,time); gl.uniform1f(uniforms.focus,emphasis); gl.drawArrays(gl.TRIANGLES,0,6);
    },
    destroy() {
      observer.disconnect(); canvas.removeEventListener('webglcontextlost',onLost);
      gl.deleteBuffer(buffer); gl.deleteProgram(program); for(const shader of shaders) gl.deleteShader(shader);
      gl.getExtension('WEBGL_lose_context')?.loseContext(); canvas.remove();
      container.classList.remove('has-webgl'); document.documentElement.classList.remove('gl-on');
    },
  };
}
