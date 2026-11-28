import * as THREE from 'three';

const vertexShader = `varying float distanceToCamera; void main(){ vec4 p=modelViewMatrix*vec4(position,1.); distanceToCamera=length(p.xyz); gl_Position=projectionMatrix*p; }`;
const fragmentShader = `uniform float opacity; varying float distanceToCamera; void main(){ float a=opacity*(1.-smoothstep(8.,45.,distanceToCamera)); gl_FragColor=vec4(vec3(.64),a); }`;
export function createGrid(container) {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ alpha: true, antialias: false, powerPreference: 'low-power' }); } catch { return null; }
  const canvas = renderer.domElement;
  canvas.setAttribute('aria-hidden', 'true');
  renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? 1 : 1.5));
  renderer.setClearColor(0x0b0b0b, 0);
  container.append(canvas);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.5, 80);
  const grid = new THREE.GridHelper(48, 24);
  grid.material.dispose();
  grid.material = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { opacity: { value: 0.12 } }, vertexShader, fragmentShader });
  grid.position.z = -12;
  scene.add(grid);
  const pathGeometry = new THREE.BufferGeometry();
  pathGeometry.setAttribute('position', new THREE.Float32BufferAttribute([-3, .01, -36, -3, .01, 12, -1, .01, -36, -1, .01, 12, 1, .01, -36, 1, .01, 12, 3, .01, -36, 3, .01, 12], 3));
  const pathMaterial = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { opacity: { value: .12 } }, vertexShader, fragmentShader });
  const paths = new THREE.LineSegments(pathGeometry, pathMaterial); scene.add(paths);
  const positions = new Float32Array(40 * 3);
  for (let i = 0; i < 40; i++) { positions[i * 3] = Math.sin(i * 127.1) * 20; positions[i * 3 + 1] = Math.abs(Math.sin(i * 311.7)) * 8; positions[i * 3 + 2] = -Math.abs(Math.sin(i * 73.3)) * 36; }
  const geometry = new THREE.BufferGeometry(); geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const material = new THREE.PointsMaterial({ color: 0xb6b6b6, size: 0.035, transparent: true, opacity: 0.08, depthWrite: false });
  const dust = new THREE.Points(geometry, material); scene.add(dust);
  let lost = false, lastFrame = 0;
  const fps = matchMedia('(pointer: coarse)').matches ? 24 : 40;
  const resize = () => { const w = container.clientWidth, h = container.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); };
  const observer = new ResizeObserver(resize); observer.observe(container); resize();
  const onLost = event => { event.preventDefault(); lost = true; canvas.style.visibility = 'hidden'; container.classList.remove('has-webgl'); document.documentElement.classList.remove('gl-on'); };
  canvas.addEventListener('webglcontextlost', onLost);
  container.classList.add('has-webgl'); document.documentElement.classList.add('gl-on');
  return {
    update(time, x, y, focused) {
      if (lost || time - lastFrame < 1 / fps) return;
      lastFrame = time;
      grid.position.z = -12 + (time * .05) % 2;
      camera.position.set(x * .1, 5.5 - y * .1, 13); camera.lookAt(0, 0, -7);
      pathMaterial.uniforms.opacity.value += ((focused ? .22 : .12) - pathMaterial.uniforms.opacity.value) * .12;
      dust.position.y = Math.sin(time * .12) * .05;
      renderer.render(scene, camera);
    },
    destroy() {
      observer.disconnect(); canvas.removeEventListener('webglcontextlost', onLost);
      grid.geometry.dispose(); grid.material.dispose(); pathGeometry.dispose(); pathMaterial.dispose(); geometry.dispose(); material.dispose();
      renderer.dispose(); renderer.forceContextLoss(); canvas.remove(); container.classList.remove('has-webgl'); document.documentElement.classList.remove('gl-on');
    },
  };
}
