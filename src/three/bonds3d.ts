/** Bonds — two interactive glass discs informed by synastry. */
import * as THREE from 'three';
import {
  AMBER, OrbitScene, SMOKY, Spring2, attachGestures, clamp, contactShadow,
  glassMaterial, haptic, lerp, requestTiltPermission, setPalette,
  type GlassPalette, type SceneHandle,
} from './core';

export interface BondCallbacks {
  onDisc?: (who: 'me' | 'them') => void;
  onIntersection?: () => void;
}

const DISC_COLORS: Record<string, string> = {
  peach: '#E8A37C', rose: '#E3C7B8', sage: '#A8B5A0', sand: '#C9B8A3', amber: '#D98E5F',
};

class BondsScene extends OrbitScene {
  private discA: THREE.Mesh; // me — warm amber
  private discB: THREE.Mesh; // them — smoky, tinted per profile
  private matA: THREE.ShaderMaterial;
  private matB: THREE.ShaderMaterial;
  private springA = new Spring2(90, 18);
  private springB = new Spring2(90, 18);
  private homeA = new THREE.Vector2(-0.78, 0.08);
  private homeB = new THREE.Vector2(0.78, -0.04);
  private harmony: number;
  private dragWhich: 'a' | 'b' | null = null;
  private dragOffset = new THREE.Vector2();
  private pulse = 0;
  private detach: () => void;
  private targetPaletteB: GlassPalette = SMOKY;

  constructor(
    canvas: HTMLCanvasElement,
    private cb: () => BondCallbacks,
    motion: boolean,
    harmony: number,
    personKey: string,
  ) {
    super(canvas, motion);
    this.harmony = harmony;
    this.applyHarmony(true);
    const geo = new THREE.SphereGeometry(1.18, 64, 48);
    this.matA = glassMaterial(AMBER, 0.88);
    this.matB = glassMaterial(SMOKY, 0.78);
    this.discA = new THREE.Mesh(geo, this.matA);
    this.discB = new THREE.Mesh(geo.clone(), this.matB);
    this.discA.scale.set(1, 1, 0.34);
    this.discB.scale.set(0.94, 1.02, 0.34);
    this.discB.rotation.z = 0.24;
    const shadow = contactShadow(4.2, 0.26);
    shadow.position.set(0.1, -1.55, -0.7);
    this.scene.add(shadow, this.discA, this.discB);
    this.setPerson(personKey, harmony);

    canvas.style.touchAction = 'pan-y';
    this.detach = attachGestures(canvas, (e) => this.pointerWorld(e), {
      onDragStart: (p) => {
        void requestTiltPermission();
        const da = p.distanceTo(this.springA.pos);
        const db = p.distanceTo(this.springB.pos);
        if (Math.min(da, db) < 1.3) {
          this.dragWhich = da <= db ? 'a' : 'b';
          const spring = this.dragWhich === 'a' ? this.springA : this.springB;
          this.dragOffset.copy(spring.pos).sub(p);
          return true;
        }
        return false;
      },
      onDrag: (p) => {
        if (!this.dragWhich) return;
        const spring = this.dragWhich === 'a' ? this.springA : this.springB;
        const home = this.dragWhich === 'a' ? this.homeA : this.homeB;
        const t = p.clone().add(this.dragOffset);
        spring.target.set(
          clamp(t.x, home.x - 1.1, home.x + 1.1),
          clamp(t.y, home.y - 0.8, home.y + 0.8),
        );
        spring.pos.lerp(spring.target, 0.55);
      },
      onDragEnd: () => {
        this.dragWhich = null;
        this.springA.target.copy(this.homeA);
        this.springB.target.copy(this.homeB);
      },
      onTap: (p) => {
        const da = p.distanceTo(this.springA.pos);
        const db = p.distanceTo(this.springB.pos);
        const inA = da < 1.18; const inB = db < 1.12;
        this.pulse = 1;
        haptic(10);
        if (inA && inB) this.cb().onIntersection?.();
        else if (inA) this.cb().onDisc?.('me');
        else if (inB) this.cb().onDisc?.('them');
      },
    });
  }

  private applyHarmony(snap = false) {
    // More soft synastry contacts -> discs rest closer. A visual metaphor
    // only; never presented as a compatibility score.
    const dist = lerp(1.78, 1.18, clamp(this.harmony, 0, 1));
    this.homeA.set(-dist / 2, 0.08);
    this.homeB.set(dist / 2, -0.04);
    if (snap) {
      this.springA.snap(this.homeA.x, this.homeA.y);
      this.springB.snap(this.homeB.x, this.homeB.y);
    } else {
      this.springA.target.copy(this.homeA);
      this.springB.target.copy(this.homeB);
    }
  }

  setPerson(key: string, harmony: number) {
    this.harmony = harmony;
    this.applyHarmony(false);
    // tint the second disc from the person's colour family, smoothly
    const names = Object.keys(DISC_COLORS);
    let hash = 0;
    for (const ch of key) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
    const tint = new THREE.Color(DISC_COLORS[names[hash % names.length]]);
    this.targetPaletteB = {
      deep: SMOKY.deep.clone().lerp(tint, 0.45),
      mid: SMOKY.mid.clone().lerp(tint, 0.4),
      light: SMOKY.light.clone(),
      glow: SMOKY.glow.clone().lerp(tint, 0.5),
    };
  }

  protected update(dt: number, t: number) {
    if (this.dragWhich !== 'a') this.springA.step(dt);
    if (this.dragWhich !== 'b') this.springB.step(dt);
    // scrolling gently brings the discs together
    const scroll = clamp(window.scrollY / 520, 0, 1);
    const squeeze = scroll * 0.16;
    const idleA = this.motion ? Math.sin(t * (Math.PI * 2 / 10)) * 0.045 : 0;
    const idleB = this.motion ? Math.sin(t * (Math.PI * 2 / 10) + 1.4) * 0.045 : 0;
    const tiltX = this.tiltSmooth.x * 0.14;
    const tiltY = -this.tiltSmooth.y * 0.1;
    this.discA.position.set(this.springA.pos.x + squeeze + tiltX, this.springA.pos.y + idleA + tiltY, 0);
    this.discB.position.set(this.springB.pos.x - squeeze + tiltX * 0.7, this.springB.pos.y + idleB + tiltY * 0.7, 0.22);
    this.pulse = Math.max(0, this.pulse - dt * 1.8);
    const uA = this.matA.uniforms as Record<string, { value: number }>;
    const uB = this.matB.uniforms as Record<string, { value: number }>;
    uA.uPulse.value = this.pulse * 0.7;
    uB.uPulse.value = this.pulse * 0.7;
    // warm light where the discs overlap: glow rises with proximity
    const overlap = clamp(1 - (this.discA.position.distanceTo(this.discB.position) - 0.9) / 1.1, 0, 1);
    uA.uPulse.value += overlap * 0.16;
    uB.uPulse.value += overlap * 0.2;
    setPalette(this.matB, this.targetPaletteB, 1 - Math.pow(0.001, dt));
    if (this.motion) {
      this.discA.rotation.y = Math.sin(t * 0.22) * 0.14;
      this.discB.rotation.y = Math.cos(t * 0.19) * 0.14;
    }
  }

  override dispose() { this.detach(); super.dispose(); }
}

export function createBonds3D(
  canvas: HTMLCanvasElement, cb: () => BondCallbacks, motion: boolean,
  harmony: number, personKey: string,
): SceneHandle {
  const scene = new BondsScene(canvas, cb, motion, harmony, personKey);
  return {
    dispose: () => scene.dispose(),
    setPerson: (key, h) => scene.setPerson(key, h),
  };
}
