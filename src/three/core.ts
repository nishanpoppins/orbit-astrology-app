/**
 * Orbit 3D core — shared Three.js renderer, glass material system,
 * spring physics, device tilt and adaptive quality.
 *
 * Glass uses an optimised custom GLSL shader (fresnel rim, two studio
 * lights, peach absorption gradient, subtle chromatic edge) instead of
 * MeshPhysicalMaterial transmission: transmission needs a full extra
 * render pass per frame and looks dark over a transparent page
 * background, while this shader stays at 60fps on mid-range phones and
 * blends seamlessly into the #FAF8F5 editorial background.
 */
import * as THREE from 'three';

export const reducedMotion = () =>
  reducedMotionOverride
  || (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches);

export function webglAvailable(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl')));
  } catch { return false; }
}

/* ---------- time-of-day glass palette (smoothly interpolated) ---------- */
export interface GlassPalette { deep: THREE.Color; mid: THREE.Color; light: THREE.Color; glow: THREE.Color }
const KEYFRAMES: { hour: number; deep: string; mid: string; light: string; glow: string }[] = [
  { hour: 0, deep: '#7E8FA0', mid: '#A9BCCB', light: '#E6EDF2', glow: '#B9CBD8' },   // night smoky
  { hour: 5.5, deep: '#6E5A52', mid: '#A98A76', light: '#E4CDB4', glow: '#D9B48F' }, // pre-dawn
  { hour: 7.5, deep: '#B94E12', mid: '#E8843C', light: '#F8D9AE', glow: '#F6C177' }, // morning peach/amber
  { hour: 12, deep: '#C45F16', mid: '#F0A04E', light: '#FBE3BC', glow: '#F8C98A' },  // afternoon golden
  { hour: 17.5, deep: '#96431F', mid: '#C96A44', light: '#EFC3A2', glow: '#E8A37C' },// evening terracotta
  { hour: 20.5, deep: '#8296A8', mid: '#AEC0CE', light: '#E2EAF0', glow: '#BCCEDA' },// dusk smoky
  { hour: 24, deep: '#7E8FA0', mid: '#A9BCCB', light: '#E6EDF2', glow: '#B9CBD8' },
];
export function paletteAt(date = new Date()): GlassPalette {
  const h = date.getHours() + date.getMinutes() / 60;
  let a = KEYFRAMES[0]; let b = KEYFRAMES[KEYFRAMES.length - 1];
  for (let i = 0; i < KEYFRAMES.length - 1; i++) {
    if (h >= KEYFRAMES[i].hour && h <= KEYFRAMES[i + 1].hour) { a = KEYFRAMES[i]; b = KEYFRAMES[i + 1]; break; }
  }
  const t = b.hour === a.hour ? 0 : (h - a.hour) / (b.hour - a.hour);
  const mix = (x: string, y: string) => new THREE.Color(x).lerp(new THREE.Color(y), t);
  return { deep: mix(a.deep, b.deep), mid: mix(a.mid, b.mid), light: mix(a.light, b.light), glow: mix(a.glow, b.glow) };
}
export const AMBER: GlassPalette = {
  deep: new THREE.Color('#B94E12'), mid: new THREE.Color('#E8843C'),
  light: new THREE.Color('#F8D9AE'), glow: new THREE.Color('#F6C177'),
};
export const SMOKY: GlassPalette = {
  deep: new THREE.Color('#8A7A68'), mid: new THREE.Color('#C9BBA9'),
  light: new THREE.Color('#F4EDE2'), glow: new THREE.Color('#E4D8C6'),
};
export const PEACH: GlassPalette = {
  deep: new THREE.Color('#DE8A4E'), mid: new THREE.Color('#F6BE8E'),
  light: new THREE.Color('#FFF0DC'), glow: new THREE.Color('#F8CFA4'),
};

/* ---------- theme + effect preferences (set from React) ---------- */
let threeDark = true;
let tiltEnabled = true;
let hapticsEnabled = true;
let reducedMotionOverride = false;
const darkUniformMaterials = new Set<THREE.ShaderMaterial>();
export function registerDarkMaterial(mat: THREE.ShaderMaterial) {
  if (mat.uniforms.uDark) {
    mat.uniforms.uDark.value = threeDark ? 1 : 0;
    darkUniformMaterials.add(mat);
  }
  return mat;
}
export function setThreeTheme(dark: boolean) {
  threeDark = dark;
  for (const mat of darkUniformMaterials) {
    if (mat.uniforms.uDark) mat.uniforms.uDark.value = dark ? 1 : 0;
  }
}
export function isThreeDark() { return threeDark; }
export function setTiltEnabled(v: boolean) { tiltEnabled = v; }
export function setHapticsEnabled(v: boolean) { hapticsEnabled = v; }
export function setReducedMotionOverride(v: boolean) { reducedMotionOverride = v; }

/* ---------- glass shader material ---------- */
const VERT = /* glsl */`
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vLocal = position;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const FRAG = /* glsl */`
  uniform vec3 uDeep; uniform vec3 uMid; uniform vec3 uLight; uniform vec3 uGlow;
  uniform float uOpacity; uniform float uPulse; uniform float uDim; uniform float uTime; uniform float uDark;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vec3 N = normalize(vNormal); vec3 V = normalize(vView);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.4);
    // vertical absorption gradient: light through the top, deep at the base
    float g = clamp(N.y * 0.5 + 0.62, 0.0, 1.0);
    vec3 col = mix(uDeep, uMid, smoothstep(0.05, 0.72, g));
    col = mix(col, uLight, smoothstep(0.72, 1.05, g) * 0.85);
    // soft internal glow, strongest facing the viewer
    col += uGlow * pow(ndv, 2.0) * 0.22;
    // two studio lights: large soft key (upper left) + rim fill (right)
    vec3 L1 = normalize(vec3(-0.55, 0.8, 0.75));
    vec3 L2 = normalize(vec3(0.85, -0.15, 0.45));
    float spec1 = pow(max(dot(reflect(-L1, N), V), 0.0), 90.0);
    float spec2 = pow(max(dot(reflect(-L2, N), V), 0.0), 40.0);
    col += vec3(1.0, 0.98, 0.94) * spec1 * 0.85;
    col += uGlow * spec2 * 0.35;
    // fresnel rim with a whisper of chromatic dispersion
    vec3 rim = vec3(
      pow(1.0 - ndv, 2.1),
      pow(1.0 - ndv, 2.4),
      pow(1.0 - ndv, 2.8)) * mix(uLight, vec3(1.0), 0.45);
    col = mix(col, rim, fresnel * 0.55);
    // dark studio: deeper absorption, golden rim, stronger key light
    col = mix(col, col * vec3(0.82, 0.74, 0.68) + uGlow * 0.10, uDark * 0.65);
    col += vec3(1.0, 0.72, 0.42) * fresnel * 0.34 * uDark;
    col += vec3(1.0, 0.96, 0.90) * spec1 * 0.45 * uDark;
    col += uGlow * uPulse * 0.55;
    col = mix(col, col * 0.72 + vec3(0.10), uDim);
    float alpha = uOpacity * (0.86 + 0.14 * fresnel);
    gl_FragColor = vec4(col, alpha);
  }`;

export interface GlassUniforms {
  uDeep: { value: THREE.Color }; uMid: { value: THREE.Color };
  uLight: { value: THREE.Color }; uGlow: { value: THREE.Color };
  uOpacity: { value: number }; uPulse: { value: number };
  uDim: { value: number }; uTime: { value: number };
}
export function glassMaterial(palette: GlassPalette, opacity = 0.96): THREE.ShaderMaterial {
  return registerDarkMaterial(new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true,
    uniforms: {
      uDeep: { value: palette.deep.clone() }, uMid: { value: palette.mid.clone() },
      uLight: { value: palette.light.clone() }, uGlow: { value: palette.glow.clone() },
      uOpacity: { value: opacity }, uPulse: { value: 0 }, uDim: { value: 0 }, uTime: { value: 0 }, uDark: { value: 1 },
    } as unknown as Record<string, THREE.IUniform>,
  }));
}
export function setPalette(mat: THREE.ShaderMaterial, p: GlassPalette, lerp = 1) {
  const u = mat.uniforms as unknown as GlassUniforms;
  u.uDeep.value.lerp(p.deep, lerp); u.uMid.value.lerp(p.mid, lerp);
  u.uLight.value.lerp(p.light, lerp); u.uGlow.value.lerp(p.glow, lerp);
}

/** Vertically ribbed glass panel (procedural ribs, fades at the base). */
export function ribbedGlassMaterial(tint: THREE.Color): THREE.ShaderMaterial {
  return registerDarkMaterial(new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTint: { value: tint.clone() }, uTime: { value: 0 }, uDark: { value: 1 } },
    vertexShader: /* glsl */`
      varying vec2 vUv;
      void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
    fragmentShader: /* glsl */`
      uniform vec3 uTint; uniform float uTime; uniform float uDark; varying vec2 vUv;
      void main(){
        float rib = sin(vUv.x * 460.0) * 0.5 + 0.5;
        float ribShade = smoothstep(0.15, 0.95, rib);
        vec3 col = mix(uTint * 0.92, vec3(1.0, 0.99, 0.97), ribShade * 0.75);
        col = mix(col, mix(vec3(0.10,0.095,0.09), vec3(0.98,0.72,0.45), ribShade * 0.38), uDark);
        float vertical = smoothstep(0.0, 0.55, vUv.y);
        float alpha = (0.16 + ribShade * 0.34) * vertical;
        alpha += smoothstep(0.985, 1.0, vUv.y) * 0.5; // bright top edge line
        gl_FragColor = vec4(col, alpha);
      }`,
  }));
}

/** Soft elliptical contact shadow (canvas radial gradient texture). */
let shadowTex: THREE.Texture | null = null;
export function contactShadow(w: number, opacity = 0.32): THREE.Mesh {
  if (!shadowTex) {
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const ctx = c.getContext('2d')!;
    const g = ctx.createRadialGradient(128, 128, 8, 128, 128, 128);
    g.addColorStop(0, 'rgba(120,62,20,0.85)');
    g.addColorStop(0.55, 'rgba(140,80,35,0.38)');
    g.addColorStop(1, 'rgba(140,80,35,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, 256, 256);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, w * 0.34),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity, depthWrite: false }),
  );
  m.renderOrder = -1;
  return m;
}

/* ---------- spring physics (stiffness 90, damping 18, mass 1) ---------- */
export class Spring2 {
  pos = new THREE.Vector2(); vel = new THREE.Vector2(); target = new THREE.Vector2();
  constructor(private stiffness = 90, private damping = 18) {}
  step(dt: number) {
    const d = Math.min(dt, 0.033);
    const ax = (this.target.x - this.pos.x) * this.stiffness - this.vel.x * this.damping;
    const ay = (this.target.y - this.pos.y) * this.stiffness - this.vel.y * this.damping;
    this.vel.x += ax * d; this.vel.y += ay * d;
    this.pos.x += this.vel.x * d; this.pos.y += this.vel.y * d;
  }
  snap(x: number, y: number) { this.pos.set(x, y); this.target.set(x, y); this.vel.set(0, 0); }
}
export const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3);
export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/* ---------- device tilt (permission-aware, shared singleton) ---------- */
export const tilt = { x: 0, y: 0, enabled: false };
let tiltListening = false;
function startTilt() {
  if (tiltListening) return;
  tiltListening = true;
  window.addEventListener('deviceorientation', (e) => {
    if (!tiltEnabled || e.gamma === null || e.beta === null) return;
    tilt.enabled = true;
    // ±24° of physical tilt maps to full deflection; scenes clamp to ~6° visual
    tilt.x = clamp(e.gamma / 24, -1, 1);
    tilt.y = clamp((e.beta - 42) / 24, -1, 1);
  });
}
/** Must be called from a user gesture on iOS. Safe no-op elsewhere. */
export async function requestTiltPermission(): Promise<boolean> {
  const DOE = window.DeviceOrientationEvent as unknown as
    { requestPermission?: () => Promise<string> } | undefined;
  try {
    if (DOE?.requestPermission) {
      const r = await DOE.requestPermission();
      if (r !== 'granted') return false;
    }
    startTilt();
    return true;
  } catch { return false; }
}
if (typeof window !== 'undefined' && !('ontouchstart' in window)) startTilt();

export const haptic = (ms = 12) => { if (!hapticsEnabled) return; try { navigator.vibrate?.(ms); } catch { /* unsupported */ } };

/* ---------- renderer / scene base with adaptive quality ---------- */
export interface SceneHandle {
  dispose: () => void;
  setSelected?: (name: string | null) => void;
  setMood?: (mood: string) => void;
  setPerson?: (key: string, harmony: number) => void;
  setPlace?: (lat: number, lon: number) => void;
  setHour?: (hour: number) => void;
  setDate?: (dateKey: string) => void;
}

export abstract class OrbitScene {
  protected renderer: THREE.WebGLRenderer;
  protected scene = new THREE.Scene();
  protected camera: THREE.PerspectiveCamera;
  private lastNow = performance.now();
  private elapsed = 0;
  protected raf = 0;
  protected disposed = false;
  protected visible = true;
  protected motion: boolean;
  private resizeObs: ResizeObserver;
  private frameEma = 16;
  private dpr: number;
  private maxDpr: number;
  private qualityTimer = 0;
  protected tiltSmooth = { x: 0, y: 0 };
  onContextLost?: () => void;

  constructor(protected canvas: HTMLCanvasElement, motion = true, fov = 34) {
    this.motion = motion && !reducedMotion();
    this.renderer = new THREE.WebGLRenderer({
      canvas, alpha: true, antialias: true, powerPreference: 'high-performance',
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.maxDpr = Math.min(window.devicePixelRatio || 1, 2);
    this.dpr = this.maxDpr;
    this.camera = new THREE.PerspectiveCamera(fov, 1, 0.1, 60);
    this.camera.position.set(0, 0, 7.4);
    // virtual studio: large soft key + fill + rim (for any standard materials)
    const key = new THREE.DirectionalLight(0xfff2e0, 2.4); key.position.set(-3, 4, 5);
    const fill = new THREE.DirectionalLight(0xffe4c4, 0.7); fill.position.set(4, -1, 3);
    const rim = new THREE.DirectionalLight(0xffffff, 1.1); rim.position.set(2, 3, -4);
    this.scene.add(key, fill, rim, new THREE.AmbientLight(0xfaf3e8, 0.85));

    const parent = canvas.parentElement ?? canvas;
    const resize = () => {
      const w = parent.clientWidth || 360; const h = parent.clientHeight || 280;
      this.renderer.setPixelRatio(this.dpr);
      this.renderer.setSize(w, h, false);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
    };
    resize();
    this.resizeObs = new ResizeObserver(resize);
    this.resizeObs.observe(parent);

    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.onContextLost?.();
    });
    document.addEventListener('visibilitychange', this.onVis);
    const io = new IntersectionObserver((es) => { this.visible = es[0]?.isIntersecting ?? true; });
    io.observe(canvas);
    this.io = io;
    // first frame on next tick: subclass fields are not yet initialised
    // while this base constructor runs
    this.raf = requestAnimationFrame(this.loop);
  }
  private io: IntersectionObserver;
  private onVis = () => { this.lastNow = performance.now(); };

  protected abstract update(dt: number, t: number): void;

  private loop = () => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.loop);
    if (document.hidden || !this.visible) return;
    const now = performance.now();
    const dt = Math.min((now - this.lastNow) / 1000, 0.05);
    this.lastNow = now;
    this.elapsed += dt;
    const t = this.elapsed;
    // adaptive quality: step pixel ratio down if frames run long
    this.frameEma = this.frameEma * 0.92 + dt * 1000 * 0.08;
    this.qualityTimer += dt;
    if (this.qualityTimer > 1.2) {
      this.qualityTimer = 0;
      if (this.frameEma > 26 && this.dpr > 1) {
        this.dpr = Math.max(1, this.dpr - 0.5);
        const p = this.canvas.parentElement;
        if (p) { this.renderer.setPixelRatio(this.dpr); this.renderer.setSize(p.clientWidth, p.clientHeight, false); }
      }
    }
    // smooth device tilt toward the shared reading
    const k = 1 - Math.pow(0.0018, dt);
    this.tiltSmooth.x = lerp(this.tiltSmooth.x, this.motion ? tilt.x : 0, k);
    this.tiltSmooth.y = lerp(this.tiltSmooth.y, this.motion ? tilt.y : 0, k);
    this.update(dt, t);
    this.renderer.render(this.scene, this.camera);
  };

  /** Convert a pointer event to world units on the z=0 plane. */
  protected pointerWorld(e: PointerEvent): THREE.Vector2 {
    const r = this.canvas.getBoundingClientRect();
    const nx = ((e.clientX - r.left) / r.width) * 2 - 1;
    const ny = -(((e.clientY - r.top) / r.height) * 2 - 1);
    const v = new THREE.Vector3(nx, ny, 0.5).unproject(this.camera);
    const dir = v.sub(this.camera.position).normalize();
    const dist = -this.camera.position.z / dir.z;
    const p = this.camera.position.clone().add(dir.multiplyScalar(dist));
    return new THREE.Vector2(p.x, p.y);
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.resizeObs.disconnect();
    this.io.disconnect();
    document.removeEventListener('visibilitychange', this.onVis);
    this.scene.traverse((o) => {
      const mesh = o as THREE.Mesh;
      mesh.geometry?.dispose?.();
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose?.();
    });
    this.renderer.dispose();
  }
}

/** Pointer gesture helper: tap / long-press / drag / pinch, scroll-friendly. */
export interface GestureHandlers {
  onDragStart?: (p: THREE.Vector2) => boolean; // return true to capture the drag
  onDrag?: (p: THREE.Vector2, delta: THREE.Vector2) => void;
  onDragEnd?: (velocity: THREE.Vector2) => void;
  onTap?: (p: THREE.Vector2) => void;
  onLongPress?: (p: THREE.Vector2) => void;
  onPinch?: (scale: number) => void;
  onDoubleTap?: (p: THREE.Vector2) => void;
}
export function attachGestures(
  canvas: HTMLCanvasElement,
  toWorld: (e: PointerEvent) => THREE.Vector2,
  h: GestureHandlers,
): () => void {
  const pointers = new Map<number, { x: number; y: number }>();
  let start: { x: number; y: number; t: number; world: THREE.Vector2 } | null = null;
  let last: THREE.Vector2 | null = null;
  let dragging = false;
  let longTimer: ReturnType<typeof setTimeout> | null = null;
  let longFired = false;
  let pinchDist = 0;
  let lastTap = 0;

  const down = (e: PointerEvent) => {
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
      dragging = false;
      if (longTimer) clearTimeout(longTimer);
      return;
    }
    const world = toWorld(e);
    start = { x: e.clientX, y: e.clientY, t: performance.now(), world };
    last = world;
    longFired = false;
    dragging = h.onDragStart?.(world) ?? false;
    if (h.onLongPress) {
      longTimer = setTimeout(() => {
        if (start && Math.hypot(e.clientX - start.x, e.clientY - start.y) < 14) {
          longFired = true;
          h.onLongPress?.(start.world);
        }
      }, 480);
    }
  };
  const move = (e: PointerEvent) => {
    if (!pointers.has(e.pointerId)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && h.onPinch) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist > 0) h.onPinch(d / pinchDist);
      pinchDist = d;
      return;
    }
    if (!start || !dragging) return;
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > 14 && longTimer) {
      clearTimeout(longTimer); longTimer = null;
    }
    const world = toWorld(e);
    const delta = world.clone().sub(last ?? world);
    last = world;
    h.onDrag?.(world, delta);
  };
  const up = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (longTimer) { clearTimeout(longTimer); longTimer = null; }
    if (!start) return;
    const moved = Math.hypot(e.clientX - start.x, e.clientY - start.y);
    const dt = performance.now() - start.t;
    if (dragging) h.onDragEnd?.(new THREE.Vector2());
    if (!longFired && moved < 12 && dt < 350) {
      const now = performance.now();
      if (now - lastTap < 320 && h.onDoubleTap) { h.onDoubleTap(start.world); lastTap = 0; }
      else { h.onTap?.(start.world); lastTap = now; }
    }
    start = null; dragging = false;
  };
  const cancel = (e: PointerEvent) => {
    pointers.delete(e.pointerId);
    if (longTimer) clearTimeout(longTimer);
    if (dragging) h.onDragEnd?.(new THREE.Vector2());
    start = null; dragging = false;
  };
  canvas.addEventListener('pointerdown', down);
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', cancel);
  return () => {
    canvas.removeEventListener('pointerdown', down);
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', cancel);
  };
}

/** Small floating text label sprite (sign names, planet glyphs). */
export function textSprite(text: string, color = '#77736E', size = 0.34, weight = 500): THREE.Sprite {
  const scale = 4;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d')!;
  const font = `${weight} ${44 * scale / 2}px Inter, sans-serif`;
  ctx.font = font;
  c.width = Math.ceil(ctx.measureText(text).width) + 24;
  c.height = 64;
  const ctx2 = c.getContext('2d')!;
  ctx2.font = font;
  ctx2.fillStyle = color;
  ctx2.textAlign = 'center'; ctx2.textBaseline = 'middle';
  ctx2.fillText(text, c.width / 2, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({
    map: tex, transparent: true, depthWrite: false, opacity: 0,
  }));
  sp.scale.set(size * (c.width / c.height), size, 1);
  return sp;
}
