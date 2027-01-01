/** Chart — interactive 3D birth chart sculpture at real longitudes. */
import * as THREE from 'three';
import {
  AMBER, OrbitScene, attachGestures, clamp, contactShadow, easeOut,
  glassMaterial, haptic, isThreeDark, lerp, textSprite, type SceneHandle,
} from './core';
import { SIGNS, type Aspect, type Placement } from '../services/astro';

const GLYPHS: Record<string, string> = {
  Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃',
  Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇', 'North Node': '☊',
};
const PLANET_COLORS: Record<string, [string, string]> = {
  Sun: ['#E8843C', '#F8D9AE'], Moon: ['#9AA7B4', '#E8EEF2'], Mercury: ['#B98A5E', '#EBD9BE'],
  Venus: ['#E8A37C', '#FBE3D2'], Mars: ['#C2502A', '#F2B49A'], Jupiter: ['#D9A45B', '#F6E3BC'],
  Saturn: ['#8A7A68', '#DCD0BE'], Uranus: ['#7FA3A0', '#D8E8E4'], Neptune: ['#7E8FA0', '#D5DEE6'],
  Pluto: ['#6E5A52', '#CBB8AC'], 'North Node': ['#A98A76', '#EDE0CE'],
};
const RING_R = 2.25;

class Chart3DScene extends OrbitScene {
  private group = new THREE.Group();
  private planets = new Map<string, { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; target: THREE.Vector3; label: THREE.Sprite }>();
  private aspectLines: { line: THREE.Line; a: string; b: string; mat: THREE.LineBasicMaterial }[] = [];
  private rings: THREE.LineLoop[] = [];
  private signLabels: THREE.Sprite[] = [];
  private centre: THREE.Mesh;
  private reveal = 0;
  private yaw = 0; private pitch = 0.34;
  private yawTarget = 0; private pitchTarget = 0.34;
  private zoom = 8.0; private zoomTarget = 8.0;
  private focus = new THREE.Vector3();
  private focusTarget = new THREE.Vector3();
  private selected: string | null = null;
  private dragging = false;
  private lastDrag = new THREE.Vector2();
  private detach: () => void;
  private raycaster = new THREE.Raycaster();

  constructor(
    canvas: HTMLCanvasElement,
    private placements: Placement[],
    private ascendant: number | null,
    aspects: Aspect[],
    private cb: () => { onSelect?: (p: Placement) => void },
    motion: boolean,
  ) {
    super(canvas, motion, 36);
    this.camera.position.set(0, 0, this.zoom);
    this.scene.add(this.group);
    if (!motion) this.reveal = 1;

    const shadow = contactShadow(4.6, 0.2);
    shadow.position.set(0.2, -2.35, -1.2);
    this.scene.add(shadow);

    // central amber sphere
    this.centre = new THREE.Mesh(
      new THREE.SphereGeometry(0.52, 48, 36),
      glassMaterial({
        deep: new THREE.Color('#C45F16'), mid: new THREE.Color('#F0A04E'),
        light: new THREE.Color('#FBE3BC'), glow: new THREE.Color('#F8C98A'),
      }, 0.97));
    this.group.add(this.centre);

    // concentric orbital rings with measurement ticks
    const dark = isThreeDark();
    const ringMat = (op: number) => new THREE.LineBasicMaterial({
      color: dark ? 0x9a958e : 0x8a7a68, transparent: true, opacity: op,
    });
    for (const [r, op] of [[RING_R, 0.55], [RING_R - 0.42, 0.3], [1.15, 0.22]] as const) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 180; i++) {
        const a = (i / 180) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
      }
      const geo = new THREE.BufferGeometry().setFromPoints(pts);
      const ring = new THREE.LineLoop(geo, ringMat(op));
      this.rings.push(ring);
      this.group.add(ring);
    }
    const tickPts: THREE.Vector3[] = [];
    for (let i = 0; i < 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const inner = RING_R - (i % 6 === 0 ? 0.24 : 0.12);
      tickPts.push(
        new THREE.Vector3(Math.cos(a) * RING_R, Math.sin(a) * RING_R, 0),
        new THREE.Vector3(Math.cos(a) * inner, Math.sin(a) * inner, 0),
      );
    }
    const ticks = new THREE.LineSegments(
      new THREE.BufferGeometry().setFromPoints(tickPts), ringMat(0.4));
    this.group.add(ticks);

    // sign labels at true zodiac positions (ascendant at left, CCW)
    SIGNS.forEach((sign, i) => {
      const pos = this.posOf(i * 30 + 15, RING_R - 0.62);
      const label = textSprite(sign.slice(0, 3), dark ? '#CFC8BE' : '#8A8178', 0.125);
      label.position.copy(pos);
      this.signLabels.push(label);
      this.group.add(label);
    });
    if (ascendant !== null) {
      const asc = textSprite('ASC', dark ? '#FF945C' : '#CC4E0B', 0.14, 600);
      asc.position.copy(this.posOf(ascendant, RING_R - 0.32)).add(new THREE.Vector3(0.1, 0.34, 0));
      this.signLabels.push(asc);
      this.group.add(asc);
    }

    // planets at calculated longitudes, slight z stagger for depth
    placements.forEach((p, i) => {
      const [deep, light] = PLANET_COLORS[p.planet] ?? ['#B98A5E', '#EBD9BE'];
      const palette = {
        deep: new THREE.Color(deep), mid: new THREE.Color(deep).lerp(new THREE.Color(light), 0.45),
        light: new THREE.Color(light), glow: new THREE.Color(light),
      };
      const mat = glassMaterial(palette, 0.97);
      const radius = p.planet === 'Sun' || p.planet === 'Moon' ? 0.17 : 0.125;
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 36, 28), mat);
      mesh.userData.planet = p.planet;
      const target = this.posOf(p.longitude, RING_R - 0.42);
      target.z = ((i % 3) - 1) * 0.09;
      mesh.position.set(0, 0, 0);
      const label = textSprite(GLYPHS[p.planet] ?? p.planet[0], dark ? '#F5F1EB' : '#4A4238', 0.17);
      label.position.copy(target).add(new THREE.Vector3(0, 0.26, 0.05));
      this.planets.set(p.planet, { mesh, mat, target, label });
      this.group.add(mesh, label);
    });

    // aspect connections
    for (const a of aspects.slice(0, 14)) {
      const pa = this.planets.get(a.a); const pb = this.planets.get(a.b);
      if (!pa || !pb) continue;
      const hard = a.type === 'square' || a.type === 'opposition';
      const mat = new THREE.LineBasicMaterial({
        color: hard ? (dark ? 0xff945c : 0xcc4e0b) : (dark ? 0x9a958e : 0x8a7a68), transparent: true, opacity: 0,
      });
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints([pa.target, pb.target]), mat);
      this.aspectLines.push({ line, a: a.a, b: a.b, mat });
      this.group.add(line);
    }

    canvas.style.touchAction = 'none';
    this.detach = attachGestures(canvas, (e) => this.pointerWorld(e), {
      onDragStart: (p) => { this.dragging = true; this.lastDrag.copy(p); return true; },
      onDrag: (p) => {
        const d = p.clone().sub(this.lastDrag);
        this.lastDrag.copy(p);
        this.yawTarget += d.x * 0.55;
        this.pitchTarget = clamp(this.pitchTarget + d.y * 0.4, 0.05, 1.05);
      },
      onDragEnd: () => { this.dragging = false; },
      onPinch: (scale) => { this.zoomTarget = clamp(this.zoomTarget / scale, 4.6, 10.5); },
      onTap: (p) => this.pick(p),
      onDoubleTap: () => {
        this.yawTarget = 0; this.pitchTarget = 0.34; this.zoomTarget = 8.0;
        this.focusTarget.set(0, 0, 0);
      },
    });
    canvas.addEventListener('wheel', this.onWheel, { passive: true });
  }
  private onWheel = (e: WheelEvent) => {
    this.zoomTarget = clamp(this.zoomTarget + e.deltaY * 0.01, 4.6, 10.5);
  };

  private posOf(longitude: number, r: number): THREE.Vector3 {
    const base = this.ascendant ?? 0;
    const a = ((180 - (longitude - base)) * Math.PI) / 180;
    return new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0);
  }

  private pick(p: THREE.Vector2) {
    // project planet world positions to the z=0 plane and take the nearest
    let best: Placement | null = null; let bestD = 0.42;
    for (const placement of this.placements) {
      const entry = this.planets.get(placement.planet);
      if (!entry) continue;
      const world = entry.mesh.getWorldPosition(new THREE.Vector3());
      const d = Math.hypot(world.x - p.x, world.y - p.y);
      if (d < bestD) { bestD = d; best = placement; }
    }
    if (best) {
      haptic(10);
      this.setSelected(best.planet);
      this.cb().onSelect?.(best);
    }
  }

  setSelected(name: string | null) {
    this.selected = name;
    if (name) {
      const entry = this.planets.get(name);
      if (entry) {
        const world = entry.target.clone()
          .applyEuler(new THREE.Euler(this.pitchTarget, 0, this.yawTarget));
        this.focusTarget.copy(world.multiplyScalar(-0.45));
        this.zoomTarget = 6.4;
      }
    } else {
      this.focusTarget.set(0, 0, 0);
      this.zoomTarget = 8.0;
    }
  }

  protected update(dt: number, t: number) {
    this.reveal = Math.min(1, this.reveal + dt / 1.8);
    const r = easeOut(this.reveal);
    // rings draw themselves
    this.rings.forEach((ring, i) => {
      const total = 181;
      const local = clamp(r * 1.6 - i * 0.18, 0, 1);
      ring.geometry.setDrawRange(0, Math.floor(total * local));
    });
    this.centre.scale.setScalar(0.4 + 0.6 * easeOut(clamp(r * 2.2, 0, 1)));
    if (this.motion) this.centre.rotation.y = t * 0.06;
    let idx = 0;
    for (const [name, entry] of this.planets) {
      const local = easeOut(clamp(r * 1.5 - 0.25 - idx * 0.035, 0, 1));
      entry.mesh.position.lerpVectors(new THREE.Vector3(0, 0, 0), entry.target, local);
      const dim = this.selected && this.selected !== name ? 1 : 0;
      const u = entry.mat.uniforms as Record<string, { value: number }>;
      u.uDim.value = lerp(u.uDim.value, dim * 0.75, 0.12);
      const selScale = this.selected === name ? 1.35 : 1;
      entry.mesh.scale.setScalar(Math.max(0.001, local) * selScale);
      (entry.label.material as THREE.SpriteMaterial).opacity =
        clamp(r * 2 - 1, 0, 1) * (this.selected && this.selected !== name ? 0.35 : 0.95);
      idx++;
    }
    for (const { a, b, mat } of this.aspectLines) {
      const related = !this.selected || a === this.selected || b === this.selected;
      const target = clamp(r * 2.4 - 1.2, 0, 1) * (related ? (this.selected ? 0.75 : 0.32) : 0.05);
      mat.opacity = lerp(mat.opacity, target, 0.12);
    }
    for (const label of this.signLabels) {
      (label.material as THREE.SpriteMaterial).opacity = clamp(r * 2 - 0.9, 0, 1) * 0.72;
    }
    // smooth camera / rotation with tilt parallax
    const k = 1 - Math.pow(0.0001, dt);
    this.yaw = lerp(this.yaw, this.yawTarget, k);
    this.pitch = lerp(this.pitch, this.pitchTarget, k);
    this.zoom = lerp(this.zoom, this.zoomTarget, k);
    this.focus.lerp(this.focusTarget, k);
    this.group.rotation.set(
      this.pitch + this.tiltSmooth.y * 0.05, 0,
      this.yaw + this.tiltSmooth.x * 0.04,
    );
    this.group.position.copy(this.focus);
    this.camera.position.z = this.zoom;
    void this.dragging;
    void this.raycaster;
  }

  override dispose() {
    this.detach();
    this.canvas.removeEventListener('wheel', this.onWheel);
    super.dispose();
  }
}

export function createChart3D(
  canvas: HTMLCanvasElement,
  placements: Placement[],
  ascendant: number | null,
  aspects: Aspect[],
  cb: () => { onSelect?: (p: Placement) => void },
  motion: boolean,
): SceneHandle {
  const scene = new Chart3DScene(canvas, placements, ascendant, aspects, cb, motion);
  return {
    dispose: () => scene.dispose(),
    setSelected: (name) => scene.setSelected(name),
  };
}
