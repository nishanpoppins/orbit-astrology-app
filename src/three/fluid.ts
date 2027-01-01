/**
 * Orbit Live fluid light field — original GLSL waves of warm light
 * rising from the bottom of the screen, driven by real audio amplitude.
 */
import * as THREE from 'three';

export type LiveState =
  | 'idle' | 'connecting' | 'listening' | 'thinking' | 'calculating'
  | 'speaking' | 'interrupted' | 'muted' | 'onHold' | 'reconnecting'
  | 'ended' | 'error';

export interface FluidHandle {
  dispose: () => void;
  setState: (s: LiveState) => void;
  setAmplitude: (a: number) => void;
  setDark: (dark: boolean) => void;
}

const VERT = `
  varying vec2 vUv;
  void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
const FRAG = `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uAmp;      // smoothed audio amplitude 0..1
  uniform float uEnergy;   // state energy 0..1
  uniform float uDark;
  uniform float uCollapse; // ending collapse 0..1
  uniform vec2 uRes;

  float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7))) * 43758.5453); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p);
    vec2 u = f*f*(3.0-2.0*f);
    return mix(mix(hash(i), hash(i+vec2(1,0)), u.x),
               mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), u.x), u.y);
  }
  float fbm(vec2 p){
    float v = 0.0, a = 0.5;
    for(int i=0;i<4;i++){ v += a*noise(p); p = p*2.03 + vec2(1.7,9.2); a *= 0.5; }
    return v;
  }

  void main(){
    vec2 uv = vUv;
    float t = uTime;
    // wave surface height: layered flowing noise, lifted by audio
    float flow = fbm(vec2(uv.x*2.6 + t*0.07, t*0.11));
    float flow2 = fbm(vec2(uv.x*5.2 - t*0.13, 3.7 + t*0.09));
    float lift = 0.10 + uEnergy*0.30 + uAmp*0.34;
    float surface = lift * (0.55 + flow*0.75) + flow2*0.05*uEnergy;
    surface *= (1.0 - uCollapse);
    float d = surface - uv.y;               // >0 inside the light
    float body = smoothstep(-0.22, 0.05, d);
    float crest = smoothstep(0.10, 0.0, abs(d)) * (0.55 + uAmp*0.9);
    float inner = fbm(vec2(uv.x*3.4 - t*0.16, uv.y*2.2 + t*0.12));

    vec3 copper = vec3(0.165,0.310,0.780);
    vec3 amber  = vec3(0.263,0.522,0.957);
    vec3 gold   = vec3(0.608,0.447,0.796);
    vec3 peach  = vec3(0.851,0.396,0.439);
    vec3 ivory  = vec3(0.950,0.820,0.780);
    vec3 col = mix(copper, amber, smoothstep(0.0,0.45,inner + uv.y));
    col = mix(col, gold, smoothstep(0.45,0.8,inner));
    col = mix(col, peach, crest*0.7);
    col = mix(col, ivory, pow(crest,2.2)*0.85);

    float alpha = body * (0.34 + uEnergy*0.5 + inner*0.28);
    alpha += crest * 0.55;
    // soft diffusion glow above the surface
    alpha += smoothstep(0.35,0.0,uv.y-surface) * step(surface, uv.y) * 0.10 * (0.4+uEnergy);
    if(uDark < 0.5){ col = mix(col, peach, 0.35); alpha *= 0.72; }
    gl_FragColor = vec4(col, clamp(alpha,0.0,1.0) * (1.0-uCollapse*0.6));
  }
`;

export function createFluidField(canvas: HTMLCanvasElement): FluidHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const uniforms = {
    uTime: { value: 0 },
    uAmp: { value: 0 },
    uEnergy: { value: 0.15 },
    uDark: { value: 1 },
    uCollapse: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  };
  const mat = new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, uniforms,
    transparent: true, depthWrite: false,
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));

  let state: LiveState = 'idle';
  let amp = 0;
  let ampSmooth = 0;
  let energy = 0.15;
  let collapse = 0;
  let raf = 0;
  let disposed = false;
  const start = performance.now();

  const resize = () => {
    const w = canvas.clientWidth || 393;
    const h = canvas.clientHeight || 340;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setSize(w, h, false);
    renderer.setPixelRatio(dpr);
    uniforms.uRes.value.set(w, h);
  };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(canvas);

  const ENERGY: Record<LiveState, number> = {
    idle: 0.16, connecting: 0.3, listening: 0.45, thinking: 0.62,
    calculating: 0.72, speaking: 0.85, interrupted: 0.4, muted: 0.08,
    onHold: 0.12, reconnecting: 0.3, ended: 0.05, error: 0.1,
  };
  const tick = () => {
    if (disposed) return;
    raf = requestAnimationFrame(tick);
    const t = (performance.now() - start) / 1000;
    ampSmooth += (amp - ampSmooth) * 0.18;
    amp *= 0.94;
    energy += (ENERGY[state] - energy) * 0.045;
    collapse += ((state === 'ended' ? 1 : 0) - collapse) * 0.06;
    uniforms.uTime.value = t;
    uniforms.uAmp.value = ampSmooth;
    uniforms.uEnergy.value = energy;
    uniforms.uCollapse.value = collapse;
    renderer.render(scene, camera);
  };
  tick();

  return {
    dispose: () => { disposed = true; cancelAnimationFrame(raf); ro.disconnect(); renderer.dispose(); },
    setState: (s) => { state = s; },
    setAmplitude: (a) => { amp = Math.max(amp, Math.min(1, a)); },
    setDark: (dark) => { uniforms.uDark.value = dark ? 1 : 0; },
  };
}
