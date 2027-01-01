/** Today — interactive glass sun behind ribbed glass. */
import * as THREE from 'three';
import {
  AMBER, OrbitScene, Spring2, attachGestures, clamp, contactShadow, glassMaterial,
  haptic, lerp, paletteAt, requestTiltPermission, ribbedGlassMaterial,
  type SceneHandle,
} from './core';

export interface SunCallbacks {
  onTap?: () => void;
  onLongPress?: () => void;
}

class GlassSunScene extends OrbitScene {
  private sphere: THREE.Mesh;
  private core: THREE.Mesh;
  private mat: THREE.ShaderMaterial;
  private ribbed: THREE.Mesh;
  private shadow: THREE.Mesh;
  private spring = new Spring2(90, 18);
  private home = new THREE.Vector2(-0.72, 0.18);
  private dragging = false;
  private dragOffset = new THREE.Vector2();
  private pulse = 0;
  private expand = 0;
  private expandTarget = 0;
  private detach: () => void;
  private paletteTimer = 0;
  private ripples: { mesh: THREE.Mesh; t: number }[] = [];

  constructor(
    canvas: HTMLCanvasElement,
    private cb: () => SunCallbacks,
    motion: boolean,
    private variant: 'hero' | 'welcome',
  ) {
    super(canvas, motion);
    if (variant === 'welcome') this.home.set(0, 0.05);
    this.spring.snap(this.home.x, this.home.y);
    const palette = variant === 'welcome' ? AMBER : paletteAt();
    this.mat = glassMaterial(palette, 0.97);
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1.32, 64, 48), this.mat);
    this.core = new THREE.Mesh(
      new THREE.SphereGeometry(0.8, 48, 36),
      glassMaterial({ ...palette, deep: palette.mid, mid: palette.glow, light: palette.light }, 0.34),
    );
    this.core.position.z = -0.12;
    this.shadow = contactShadow(3.1, 0.3);
    this.shadow.position.set(this.home.x + 0.15, -1.62, -0.6);
    this.scene.add(this.shadow, this.core, this.sphere);

    if (variant === 'hero') {
      this.ribbed = new THREE.Mesh(
        new THREE.PlaneGeometry(9.5, 1.85),
        ribbedGlassMaterial(palette.light),
      );
      this.ribbed.position.set(0, -1.28, 0.85);
      this.scene.add(this.ribbed);
    } else {
      this.ribbed = new THREE.Mesh(new THREE.PlaneGeometry(0.01, 0.01), ribbedGlassMaterial(palette.light));
      this.ribbed.visible = false;
      this.scene.add(this.ribbed);
    }

    canvas.style.touchAction = 'pan-y';
    this.detach = attachGestures(canvas, (e) => this.pointerWorld(e), {
      onDragStart: (p) => {
        void requestTiltPermission();
        const d = p.distanceTo(this.spring.pos);
        if (d < 1.55) {
          this.dragging = true;
          this.dragOffset.copy(this.spring.pos).sub(p);
          return true;
        }
        return false;
      },
      onDrag: (p) => {
        if (!this.dragging) return;
        const t = p.clone().add(this.dragOffset);
        this.spring.target.set(
          clamp(t.x, this.home.x - 1.15, this.home.x + 1.15),
          clamp(t.y, this.home.y - 0.75, this.home.y + 0.75),
        );
        this.spring.pos.lerp(this.spring.target, 0.55);
      },
      onDragEnd: () => {
        this.dragging = false;
        this.spring.target.copy(this.home);
      },
      onTap: (p) => {
        if (p.distanceTo(this.spring.pos) < 1.6) {
          this.pulse = 1;
          haptic(10);
          if (this.variant === 'welcome') this.spawnRipple();
          this.cb().onTap?.();
        }
      },
      onLongPress: (p) => {
        if (p.distanceTo(this.spring.pos) < 1.7) {
          this.expandTarget = 1;
          haptic(22);
          this.cb().onLongPress?.();
          setTimeout(() => { this.expandTarget = 0; }, 1600);
        }
      },
    });
  }

  private spawnRipple() {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.34, 1.4, 72),
      new THREE.MeshBasicMaterial({
        color: 0xf4a261, transparent: true, opacity: 0.65,
        side: THREE.DoubleSide, depthWrite: false,
      }),
    );
    ring.position.copy(this.sphere.position);
    ring.position.z += 0.4;
    this.scene.add(ring);
    this.ripples.push({ mesh: ring, t: 0 });
  }

  protected update(dt: number, t: number) {
    if (!this.dragging) this.spring.step(dt);
    // scroll depth: sphere sinks behind the ribbed glass as you scroll
    const scroll = this.variant === 'hero'
      ? clamp(window.scrollY / 420, 0, 1) : 0;
    const idle = this.motion ? Math.sin(t * (Math.PI * 2 / 10)) * 0.055 : 0;
    const tiltX = this.tiltSmooth.x * 0.16;
    const tiltY = -this.tiltSmooth.y * 0.12;
    this.sphere.position.set(
      this.spring.pos.x + tiltX,
      this.spring.pos.y + idle + tiltY - scroll * 0.55,
      -scroll * 0.9,
    );
    this.core.position.set(this.sphere.position.x, this.sphere.position.y, this.sphere.position.z - 0.12);
    this.pulse = Math.max(0, this.pulse - dt * 1.7);
    this.expand = lerp(this.expand, this.expandTarget, 1 - Math.pow(0.001, dt));
    const s = 1 + this.pulse * 0.045 + this.expand * 0.09 - scroll * 0.06;
    this.sphere.scale.setScalar(s);
    this.core.scale.setScalar(s);
    if (this.motion) {
      this.sphere.rotation.y = t * 0.05;
      this.core.rotation.y = -t * 0.035;
    }
    (this.mat.uniforms.uPulse as { value: number }).value = this.pulse;
    this.shadow.position.x = this.sphere.position.x + 0.15;
    this.shadow.scale.setScalar(1 - scroll * 0.25);
    // time-of-day palette drift (checked every few seconds, lerped smooth)
    this.paletteTimer += dt;
    if (this.paletteTimer > 4 && this.variant === 'hero') {
      this.paletteTimer = 0;
      const p = paletteAt();
      const u = this.mat.uniforms as Record<string, { value: THREE.Color }>;
      u.uDeep.value.lerp(p.deep, 0.25); u.uMid.value.lerp(p.mid, 0.25);
      u.uLight.value.lerp(p.light, 0.25); u.uGlow.value.lerp(p.glow, 0.25);
    }
    for (let i = this.ripples.length - 1; i >= 0; i--) {
      const r = this.ripples[i];
      r.t += dt * 1.4;
      r.mesh.scale.setScalar(1 + r.t * 0.85);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65 * (1 - r.t);
      if (r.t >= 1) {
        this.scene.remove(r.mesh);
        r.mesh.geometry.dispose();
        (r.mesh.material as THREE.Material).dispose();
        this.ripples.splice(i, 1);
      }
    }
  }

  override dispose() { this.detach(); super.dispose(); }
}

export function createGlassSun(
  canvas: HTMLCanvasElement, cb: () => SunCallbacks, motion: boolean,
  variant: 'hero' | 'welcome' = 'hero',
): SceneHandle {
  const scene = new GlassSunScene(canvas, cb, motion, variant);
  return { dispose: () => scene.dispose() };
}
