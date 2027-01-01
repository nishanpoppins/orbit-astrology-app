/**
 * SolarSystemSplash scene — cinematic launch journey:
 * solar system (0–1.2s) → camera finds Earth (1.2–2.5s) →
 * Earth + birth-location marker (2.5–3.3s) → morph into the amber
 * dashboard glass sphere (3.3–4s). Short mode starts at the Earth
 * phase for resume-from-background.
 *
 * Earth continents/clouds are a procedural GLSL shader (no network
 * textures), in Orbit's muted blue / sage / amber palette.
 */
import * as THREE from 'three';
import { KERALA_OUTLINE } from '../services/kerala';
import {
  AMBER, OrbitScene, clamp, easeOut, glassMaterial, isThreeDark, lerp, registerDarkMaterial,
  ribbedGlassMaterial, type GlassPalette, type SceneHandle,
} from './core';

export interface SplashOptions {
  mode: 'full' | 'short';
  /** Saved birth coordinates; null for new users (no marker). */
  birth: { lat: number; lon: number } | null;
  /** Morph target: dashboard hero sphere or onboarding welcome sphere. */
  target: 'today' | 'welcome';
  onDone: () => void;
  onReady?: () => void;
}

const pal = (deep: string, mid: string, light: string): GlassPalette => ({
  deep: new THREE.Color(deep), mid: new THREE.Color(mid),
  light: new THREE.Color(light), glow: new THREE.Color(mid),
});

interface PlanetDef {
  name: string; orbit: number; size: number; speed: number; phase: number;
  palette: GlassPalette; ring?: boolean;
}
// Artistic compression of distances/sizes for mobile readability;
// relative orbital speeds stay physically informed (Kepler-ish falloff).
const PLANETS: PlanetDef[] = [
  { name: 'Mercury', orbit: 0.95, size: 0.085, speed: 0.55, phase: 2.4, palette: pal('#8A7A68', '#C9BBA9', '#F0E7D8') },
  { name: 'Venus', orbit: 1.3, size: 0.145, speed: 0.4, phase: 4.1, palette: pal('#DE9A7C', '#F2C4AC', '#FFF0E6') },
  { name: 'Earth', orbit: 1.68, size: 0.16, speed: 0.32, phase: 0.65, palette: pal('#5E7E8C', '#9DB8A4', '#E8F0E9') },
  { name: 'Mars', orbit: 2.08, size: 0.115, speed: 0.26, phase: 5.3, palette: pal('#C2502A', '#E8843C', '#FBE3BC') },
  { name: 'Jupiter', orbit: 2.72, size: 0.34, speed: 0.14, phase: 1.7, palette: pal('#C99A5B', '#EBD3A8', '#FBF0D8') },
  { name: 'Saturn', orbit: 3.48, size: 0.29, speed: 0.105, phase: 3.6, palette: pal('#B8A284', '#E4D6BC', '#FAF2E0'), ring: true },
  { name: 'Uranus', orbit: 4.08, size: 0.2, speed: 0.075, phase: 0.2, palette: pal('#7FA3A0', '#BFD8D2', '#EAF4F0') },
  { name: 'Neptune', orbit: 4.58, size: 0.19, speed: 0.06, phase: 2.9, palette: pal('#6E86A0', '#A9BFD2', '#E4EDF4') },
];
const TILT = 0.52;
const GROUP_SCALE = 0.48;

const EARTH_VERT = /* glsl */`
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  void main() {
    vLocal = normalize(position);
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vNormal = normalize(normalMatrix * normal);
    vView = normalize(-mv.xyz);
    gl_Position = projectionMatrix * mv;
  }`;
const EARTH_FRAG = /* glsl */`
  uniform float uMorph; uniform float uOpacity; uniform float uTime; uniform float uDark;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float noise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                   mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                   mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p){
    float v = 0.0; float a = 0.55;
    for (int i = 0; i < 5; i++) { v += a * noise(p); p *= 2.15; a *= 0.5; }
    return v;
  }
  void main() {
    vec3 N = normalize(vNormal); vec3 V = normalize(vView);
    float ndv = clamp(dot(N, V), 0.0, 1.0);
    float fresnel = pow(1.0 - ndv, 2.4);
    // muted blue oceans, sage continents, soft polar caps
    float land = smoothstep(0.52, 0.565, fbm(vLocal * 3.4 + vec3(7.3)));
    float detail = fbm(vLocal * 9.0 + vec3(2.1));
    vec3 ocean = mix(vec3(0.32,0.47,0.55), vec3(0.45,0.60,0.66), detail);
    vec3 continent = mix(vec3(0.52,0.62,0.48), vec3(0.72,0.74,0.58), detail);
    vec3 earth = mix(ocean, continent, land);
    earth = mix(earth, vec3(0.94,0.95,0.93), smoothstep(0.82, 0.95, abs(vLocal.y)));
    // sunlight + atmosphere rim
    vec3 L = normalize(vec3(-0.55, 0.8, 0.75));
    float spec = pow(max(dot(reflect(-L, N), V), 0.0), 70.0);
    earth += vec3(1.0,0.98,0.94) * spec * 0.5;
    earth = mix(earth, vec3(0.72,0.82,0.88), fresnel * 0.55);
    earth *= mix(1.0, 0.82, uDark);
    earth += vec3(1.0,0.85,0.65) * fresnel * 0.18 * uDark;
    // morph into warm amber glass (continents dissolve)
    float g = clamp(N.y * 0.5 + 0.62, 0.0, 1.0);
    vec3 amber = mix(vec3(0.73,0.31,0.07), vec3(0.91,0.52,0.24), smoothstep(0.05,0.72,g));
    amber = mix(amber, vec3(0.97,0.85,0.68), smoothstep(0.72,1.05,g) * 0.85);
    amber += vec3(0.96,0.76,0.47) * pow(ndv, 2.0) * 0.22;
    amber += vec3(1.0,0.98,0.94) * spec * 0.85;
    amber = mix(amber, vec3(1.0,0.97,0.92), fresnel * 0.4);
    vec3 col = mix(earth, amber, smoothstep(0.12, 0.85, uMorph));
    gl_FragColor = vec4(col, uOpacity * (0.94 + 0.06 * fresnel));
  }`;
const CLOUD_FRAG = /* glsl */`
  uniform float uOpacity;
  varying vec3 vNormal; varying vec3 vView; varying vec3 vLocal;
  float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
  float noise(vec3 p){
    vec3 i = floor(p); vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                   mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                   mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
  }
  void main() {
    float n = noise(vLocal * 5.2 + vec3(11.0)) * 0.65
            + noise(vLocal * 11.0 + vec3(4.0)) * 0.35;
    float a = smoothstep(0.58, 0.78, n) * 0.5 * uOpacity;
    float fresnel = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vView)), 0.0, 1.0), 2.0);
    gl_FragColor = vec4(vec3(1.0, 0.995, 0.98), a * (1.0 - fresnel * 0.6));
  }`;

const smooth = (t: number) => { const x = clamp(t, 0, 1); return x * x * (3 - 2 * x); };
const phase = (t: number, a: number, b: number) => smooth((t - a) / (b - a));

class SplashScene extends OrbitScene {
  private system = new THREE.Group();
  private planets: { def: PlanetDef; mesh: THREE.Mesh; mat: THREE.ShaderMaterial }[] = [];
  private orbitLines: THREE.LineLoop[] = [];
  private sun: THREE.Mesh;
  private sunMat: THREE.ShaderMaterial;
  private earth: THREE.Mesh;
  private earthMat: THREE.ShaderMaterial;
  private clouds: THREE.Mesh;
  private cloudMat: THREE.ShaderMaterial;
  private marker: THREE.Mesh | null = null;
  private ripple: THREE.Mesh | null = null;
  private keralaOutline: THREE.LineLoop | null = null;
  private ribbed: THREE.Mesh;
  private cameraCurve: THREE.CatmullRomCurve3;
  private earthStart: THREE.Vector3;
  private start = performance.now();
  private duration: number;
  private done = false;
  private earthYawTarget = 0;
  private lookTarget = new THREE.Vector3();

  constructor(canvas: HTMLCanvasElement, private opts: SplashOptions) {
    super(canvas, true, 38);
    this.duration = opts.mode === 'full' ? 4.0 : 1.7;
    this.system.scale.setScalar(GROUP_SCALE);
    this.scene.add(this.system);

    // Sun — luminous translucent amber glass
    this.sunMat = glassMaterial(pal('#C45F16', '#F0A04E', '#FBE3BC'), 0.97);
    this.sun = new THREE.Mesh(new THREE.SphereGeometry(0.62, 56, 42), this.sunMat);
    const sunCore = new THREE.Mesh(
      new THREE.SphereGeometry(0.44, 40, 30),
      glassMaterial(pal('#E8843C', '#F6C177', '#FDEBD2'), 0.5));
    this.system.add(this.sun, sunCore);

    for (const def of PLANETS) {
      // fine elliptical orbital path
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 160; i++) {
        pts.push(this.orbitPos(def.orbit, (i / 160) * Math.PI * 2));
      }
      const line = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: isThreeDark() ? 0x5A5A58 : 0xB8A284, transparent: true, opacity: 0.34 }));
      this.orbitLines.push(line);
      this.system.add(line);

      if (def.name === 'Earth') continue; // built below with its shader
      const mat = glassMaterial(def.palette, 0.96);
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(def.size, 44, 32), mat);
      if (def.ring) {
        const ring = new THREE.Mesh(
          new THREE.RingGeometry(def.size * 1.45, def.size * 2.15, 72),
          new THREE.MeshBasicMaterial({
            color: 0xD9C4A3, transparent: true, opacity: 0.55,
            side: THREE.DoubleSide, depthWrite: false,
          }));
        ring.rotation.x = Math.PI / 2.35;
        mesh.add(ring);
      }
      this.planets.push({ def, mesh, mat });
      this.system.add(mesh);
    }

    // Earth — procedural continents, clouds, atmosphere
    this.earthMat = registerDarkMaterial(new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT, fragmentShader: EARTH_FRAG, transparent: true,
      uniforms: { uMorph: { value: 0 }, uOpacity: { value: 1 }, uTime: { value: 0 }, uDark: { value: 1 } },
    }));
    this.earth = new THREE.Mesh(new THREE.SphereGeometry(0.16, 64, 48), this.earthMat);
    this.cloudMat = new THREE.ShaderMaterial({
      vertexShader: EARTH_VERT, fragmentShader: CLOUD_FRAG, transparent: true, depthWrite: false,
      uniforms: { uOpacity: { value: 1 } },
    });
    this.clouds = new THREE.Mesh(new THREE.SphereGeometry(0.166, 56, 42), this.cloudMat);
    this.earth.add(this.clouds);
    this.system.add(this.earth);

    {
      // new users: Earth rotates to Kerala, outline highlighted
      const { lat, lon } = opts.birth ?? { lat: 10.85, lon: 76.27 };
      const phi = ((90 - lat) * Math.PI) / 180;
      const theta = ((lon + 180) * Math.PI) / 180;
      const dir = new THREE.Vector3(
        -Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta));
      this.marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.008, 20, 14),
        new THREE.MeshBasicMaterial({ color: 0xCC4E0B, transparent: true, opacity: 0 }));
      this.marker.position.copy(dir).multiplyScalar(0.163);
      this.ripple = new THREE.Mesh(
        new THREE.RingGeometry(0.013, 0.017, 48),
        new THREE.MeshBasicMaterial({
          color: 0xCC4E0B, transparent: true, opacity: 0,
          side: THREE.DoubleSide, depthWrite: false,
        }));
      this.ripple.position.copy(dir).multiplyScalar(0.165);
      this.ripple.lookAt(dir.clone().multiplyScalar(2));
      this.earth.add(this.marker, this.ripple);
      const outlinePts = KERALA_OUTLINE.map(([la, lo]) => {
        const phi = ((90 - la) * Math.PI) / 180;
        const theta = ((lo + 180) * Math.PI) / 180;
        return new THREE.Vector3(
          -Math.sin(phi) * Math.cos(theta), Math.cos(phi), Math.sin(phi) * Math.sin(theta),
        ).multiplyScalar(0.164);
      });
      this.keralaOutline = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(outlinePts),
        new THREE.LineBasicMaterial({ color: 0xF29B58, transparent: true, opacity: 0 }));
      this.earth.add(this.keralaOutline);
      // rotate Earth so the birthplace faces the camera
      this.earthYawTarget = (-lon * Math.PI) / 180 - Math.PI / 2;
    }

    // ribbed glass panel that rises in the final transition
    this.ribbed = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 1.5),
      ribbedGlassMaterial(new THREE.Color('#F8D9AE')));
    this.ribbed.position.set(0, -2.6, 1.1);
    this.ribbed.visible = false;
    this.scene.add(this.ribbed);

    const earthDef = PLANETS.find((p) => p.name === 'Earth')!;
    this.earthStart = this.orbitPos(earthDef.orbit, earthDef.phase)
      .multiplyScalar(GROUP_SCALE);
    this.cameraCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 1.5, 15.5),
      new THREE.Vector3(2.6, 1.4, 10.5),
      this.earthStart.clone().add(new THREE.Vector3(1.5, 0.75, 3.6)),
      this.earthStart.clone().add(new THREE.Vector3(0.12, 0.22, 2.65)),
    ]);
    this.camera.position.copy(this.cameraCurve.getPoint(0));
    opts.onReady?.();
  }

  private orbitPos(radius: number, angle: number): THREE.Vector3 {
    return new THREE.Vector3(Math.cos(angle) * radius, 0, Math.sin(angle) * radius)
      .applyEuler(new THREE.Euler(TILT, 0, 0));
  }

  /** Skip to the end (tap). */
  finish() {
    if (this.done) return;
    this.done = true;
    this.opts.onDone();
  }

  protected update(dt: number, t: number) {
    const elapsed = (performance.now() - this.start) / 1000;
    // map short mode onto the Earth→home portion of the timeline
    let time = this.opts.mode === 'full'
      ? elapsed
      : 2.3 + (elapsed / this.duration) * 1.7;
    // QA hook: ?splashFreeze=2.95 freezes the timeline for screenshots
    const freeze = new URLSearchParams(location.search).get('splashFreeze');
    if (freeze !== null) time = Number(freeze);
    if (elapsed >= this.duration && freeze === null) { this.finish(); return; }

    const reveal = phase(time, 0, 0.9);
    const journey = phase(time, 1.2, 2.5);
    const personal = phase(time, 2.45, 3.05);
    const morph = phase(time, 3.3, 3.92);
    const fadeSystem = 1 - phase(time, 1.7, 2.9);

    // planets drift along their orbits
    for (const { def, mesh, mat } of this.planets) {
      const angle = def.phase + t * def.speed * 0.35;
      mesh.position.copy(this.orbitPos(def.orbit, angle));
      mesh.rotation.y = t * 0.25;
      (mat.uniforms.uOpacity as { value: number }).value =
        0.96 * reveal * (0.03 + 0.97 * fadeSystem) * (1 - morph);
      mesh.visible = morph < 0.98;
    }
    for (const line of this.orbitLines) {
      (line.material as THREE.LineBasicMaterial).opacity =
        0.34 * reveal * fadeSystem * (1 - morph);
    }
    (this.sunMat.uniforms.uOpacity as { value: number }).value =
      0.97 * reveal * (0.04 + 0.96 * fadeSystem) * (1 - morph);
    this.sun.visible = morph < 0.98;
    if (this.motion) this.sun.rotation.y = t * 0.05;
    this.system.rotation.z = -0.06 + journey * 0.06;

    // Earth: orbit → centre stage → dashboard sphere
    const earthDef = PLANETS.find((p) => p.name === 'Earth')!;
    const orbitAngle = earthDef.phase + Math.min(time, 2.5) * earthDef.speed * 0.35;
    const orbitLocal = this.orbitPos(earthDef.orbit, orbitAngle);
    const finalWorld = this.opts.target === 'today'
      ? new THREE.Vector3(-0.05, 0.45, 0)
      : new THREE.Vector3(0, 0.3, 0);
    const finalLocal = finalWorld.clone().divideScalar(GROUP_SCALE);
    this.earth.position.lerpVectors(orbitLocal, finalLocal, morph);
    const earthWorldRadius = lerp(
      lerp(0.16, 0.34, personal), 0.5, morph);
    const earthScale = earthWorldRadius / (0.16 * GROUP_SCALE);
    this.earth.scale.setScalar(earthScale);
    // rotation: gentle spin, settling with birthplace facing camera
    const spin = this.opts.birth ? this.earthYawTarget - 1.35 : t * 0.18;
    this.earth.rotation.y = lerp(spin, this.earthYawTarget, personal) + morph * 0.4;
    this.clouds.rotation.y = t * 0.05;
    (this.earthMat.uniforms.uMorph as { value: number }).value = morph;
    (this.cloudMat.uniforms.uOpacity as { value: number }).value =
      (1 - morph) * phase(time, 1.6, 2.5);
    if (this.marker && this.ripple) {
      const markerIn = phase(time, 2.65, 3.05) * (1 - morph);
      (this.marker.material as THREE.MeshBasicMaterial).opacity = markerIn;
      const rippleT = ((time - 2.7) % 0.9) / 0.9;
      this.ripple.scale.setScalar(1 + Math.max(0, rippleT) * 1.6);
      (this.ripple.material as THREE.MeshBasicMaterial).opacity =
        markerIn * (1 - Math.max(0, rippleT)) * 0.55;
      if (this.keralaOutline) {
        (this.keralaOutline.material as THREE.LineBasicMaterial).opacity =
          phase(time, 2.55, 3.0) * (1 - morph) * 0.95;
      }
    }

    // ribbed panel rises to meet the sphere
    const ribRise = phase(time, 3.3, 3.72);
    this.ribbed.visible = ribRise > 0.01;
    this.ribbed.position.y = lerp(-2.6, -0.55, ribRise);
    this.ribbed.position.x = finalWorld.x;
    (this.ribbed.material as THREE.ShaderMaterial).transparent = true;

    // cinematic camera: curve to Earth, then settle for the dashboard
    const curveT = this.opts.mode === 'full' ? journey : 1;
    const camPos = this.cameraCurve.getPoint(easeOut(curveT));
    const finalCam = new THREE.Vector3(0, 0, 6.4);
    this.camera.position.lerpVectors(camPos, finalCam, morph);
    const earthWorld = this.earth.position.clone().multiplyScalar(GROUP_SCALE);
    const look = new THREE.Vector3()
      .lerpVectors(new THREE.Vector3(0, 0, 0), earthWorld, phase(time, 0.9, 2.2));
    look.lerp(new THREE.Vector3(0, 0, 0), morph);
    this.lookTarget.lerp(look, 1 - Math.pow(0.0001, dt));
    this.camera.lookAt(this.lookTarget);
    void dt;
  }
}

export function createSplash(
  canvas: HTMLCanvasElement, opts: SplashOptions,
): SceneHandle & { finish: () => void } {
  const scene = new SplashScene(canvas, opts);
  return { dispose: () => scene.dispose(), finish: () => scene.finish() };
}
