/** Journal — procedural glass sculpture per entry (mood + saved seed). */
import * as THREE from 'three';
import {
  OrbitScene, attachGestures, clamp, contactShadow, glassMaterial,
  lerp, type GlassPalette, type SceneHandle,
} from './core';

const MOOD_PALETTES: Record<string, GlassPalette> = {
  Calm: pal('#B98A5E', '#E8C9A8', '#FFF3E2'),
  Bright: pal('#D97A35', '#F4A261', '#FDEBD2'),
  Tender: pal('#DE9A7C', '#F2C4AC', '#FFF0E6'),
  Tired: pal('#7E8FA0', '#B9C4CC', '#EDF1F4'),
  Restless: pal('#C2502A', '#E8843C', '#FBE3BC'),
  Grateful: pal('#DE8A4E', '#F6BE8E', '#FFF0DC'),
  Heavy: pal('#55677A', '#8296A8', '#D5DEE6'),
  Clear: pal('#A8B5A0', '#D8E2D2', '#F4F8F0'),
};
function pal(deep: string, mid: string, light: string): GlassPalette {
  return {
    deep: new THREE.Color(deep), mid: new THREE.Color(mid),
    light: new THREE.Color(light), glow: new THREE.Color(mid),
  };
}

/** Deterministic PRNG so an entry's sculpture is identical every reopen. */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
export function seedFromString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

class JournalScene extends OrbitScene {
  private group = new THREE.Group();
  private sculpture: THREE.Group | null = null;
  private morph = 1;
  private rotY = 0; private rotX = 0.12;
  private velY = 0; private velX = 0;
  private dragging = false;
  private last = new THREE.Vector2();
  private detach: () => void;
  private mood: string;
  private seed: number;

  constructor(canvas: HTMLCanvasElement, mood: string, seed: number, motion: boolean) {
    super(canvas, motion);
    this.camera.position.z = 6.1;
    this.mood = mood; this.seed = seed;
    const shadow = contactShadow(2.6, 0.24);
    shadow.position.set(0.1, -1.35, -0.6);
    this.scene.add(shadow, this.group);
    this.build(mood, seed);
    canvas.style.touchAction = 'none';
    this.detach = attachGestures(canvas, (e) => this.pointerWorld(e), {
      onDragStart: (p) => { this.dragging = true; this.last.copy(p); this.velY = 0; this.velX = 0; return true; },
      onDrag: (p) => {
        const d = p.clone().sub(this.last);
        this.last.copy(p);
        this.rotY += d.x * 1.6;
        this.rotX = clamp(this.rotX + d.y * 1.1, -0.7, 0.8);
        this.velY = d.x * 1.6; this.velX = d.y * 1.1;
      },
      onDragEnd: () => { this.dragging = false; },
    });
  }

  setMood(mood: string) {
    if (mood === this.mood) return;
    this.mood = mood;
    this.morph = 0;
    // rebuild halfway through the shrink for a smooth transform
    setTimeout(() => { if (!this.disposed) this.build(mood, this.seed); }, 160);
  }

  private build(mood: string, seed: number) {
    if (this.sculpture) {
      this.group.remove(this.sculpture);
      this.sculpture.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose?.();
        (m.material as THREE.Material | undefined)?.dispose?.();
      });
    }
    const rand = rng(seed);
    const palette = MOOD_PALETTES[mood] ?? MOOD_PALETTES.Calm;
    const g = new THREE.Group();
    const sphere = (r: number, x: number, y: number, z: number, op = 0.95) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 36), glassMaterial(palette, op));
      mesh.position.set(x, y, z);
      g.add(mesh);
      return mesh;
    };
    const disc = (r: number, x: number, y: number, z: number, rz = 0) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(r, 56, 40), glassMaterial(palette, 0.85));
      mesh.scale.set(1, 1, 0.3);
      mesh.position.set(x, y, z);
      mesh.rotation.z = rz;
      g.add(mesh);
      return mesh;
    };
    switch (mood) {
      case 'Bright': { // warm golden floating shapes
        sphere(0.72, 0, 0.05, 0);
        const n = 4 + Math.floor(rand() * 3);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rand() * 0.6;
          sphere(0.16 + rand() * 0.14, Math.cos(a) * 1.05, Math.sin(a) * 0.8, (rand() - 0.5) * 0.5);
        }
        break;
      }
      case 'Tender': // layered translucent discs
        disc(0.95, -0.25, 0.1, -0.15, 0.2);
        disc(0.8, 0.35, -0.08, 0.18, -0.3);
        disc(0.55, 0.05, 0.28, 0.42, 0.5);
        break;
      case 'Restless': { // sculptural glass curve
        const pts: THREE.Vector3[] = [];
        const turns = 2 + rand();
        for (let i = 0; i <= 90; i++) {
          const t = i / 90;
          const a = t * Math.PI * 2 * turns;
          pts.push(new THREE.Vector3(
            Math.cos(a) * (0.85 - t * 0.35), (t - 0.5) * 1.7, Math.sin(a) * (0.85 - t * 0.35)));
        }
        const tube = new THREE.Mesh(
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 140, 0.13, 20, false),
          glassMaterial(palette, 0.95));
        g.add(tube);
        sphere(0.24, 0, 0.95, 0);
        break;
      }
      case 'Grateful': { // interconnected peach forms
        const nodes: THREE.Vector3[] = [];
        const n = 5 + Math.floor(rand() * 2);
        for (let i = 0; i < n; i++) {
          const a = (i / n) * Math.PI * 2 + rand() * 0.5;
          const p = new THREE.Vector3(Math.cos(a) * 0.78, Math.sin(a) * 0.62, (rand() - 0.5) * 0.4);
          nodes.push(p);
          sphere(0.3 + rand() * 0.12, p.x, p.y, p.z);
        }
        sphere(0.42, 0, 0, 0.1);
        const linePts: THREE.Vector3[] = [];
        for (const p of nodes) linePts.push(new THREE.Vector3(0, 0, 0.1), p);
        const lines = new THREE.LineSegments(
          new THREE.BufferGeometry().setFromPoints(linePts),
          new THREE.LineBasicMaterial({ color: 0xcc4e0b, transparent: true, opacity: 0.4 }));
        g.add(lines);
        break;
      }
      case 'Heavy': // soft smoky sphere, resting low
        sphere(0.88, 0, -0.22, 0, 0.96);
        disc(1.05, 0, -0.95, -0.2, 0).rotation.x = Math.PI / 2.4;
        break;
      case 'Tired':
        sphere(0.85, 0, -0.1, 0, 0.94);
        sphere(0.34, 0.75, 0.55, 0.2, 0.8);
        break;
      case 'Clear': { // clear sphere + orbital ring
        sphere(0.8, 0, 0, 0, 0.9);
        const ringPts: THREE.Vector3[] = [];
        for (let i = 0; i <= 120; i++) {
          const a = (i / 120) * Math.PI * 2;
          ringPts.push(new THREE.Vector3(Math.cos(a) * 1.12, Math.sin(a) * 1.12, 0));
        }
        const ring = new THREE.LineLoop(
          new THREE.BufferGeometry().setFromPoints(ringPts),
          new THREE.LineBasicMaterial({ color: 0xcc4e0b, transparent: true, opacity: 0.55 }));
        ring.rotation.x = 1.15; ring.rotation.y = 0.4;
        g.add(ring);
        break;
      }
      default: // Calm — smooth transparent sphere
        sphere(0.9, 0, 0, 0, 0.94);
        sphere(0.3, 0.82, 0.62, 0.25, 0.85);
    }
    g.rotation.y = rand() * Math.PI * 2;
    this.sculpture = g;
    this.group.add(g);
  }

  protected update(dt: number, t: number) {
    this.morph = Math.min(1, this.morph + dt / 0.45);
    const morphScale = this.morph < 0.5
      ? 1 - (this.morph / 0.5) * 0.25
      : 0.75 + ((this.morph - 0.5) / 0.5) * 0.25;
    if (!this.dragging) {
      this.rotY += this.velY;
      this.rotX = clamp(this.rotX + this.velX, -0.7, 0.8);
      this.velY *= Math.pow(0.02, dt); // inertia damping
      this.velX *= Math.pow(0.02, dt);
      if (this.motion && Math.abs(this.velY) < 0.001) this.rotY += dt * 0.12;
    }
    const idle = this.motion ? Math.sin(t * (Math.PI * 2 / 10)) * 0.05 : 0;
    this.group.position.y = idle;
    this.group.rotation.y = this.rotY + this.tiltSmooth.x * 0.25;
    this.group.rotation.x = lerp(this.group.rotation.x, this.rotX + this.tiltSmooth.y * 0.15, 0.2);
    this.group.scale.setScalar(morphScale);
  }

  override dispose() { this.detach(); super.dispose(); }
}

export function createJournalSculpture(
  canvas: HTMLCanvasElement, mood: string, seed: number, motion: boolean,
): SceneHandle {
  const scene = new JournalScene(canvas, mood, seed, motion);
  return {
    dispose: () => scene.dispose(),
    setMood: (m) => scene.setMood(m),
  };
}
