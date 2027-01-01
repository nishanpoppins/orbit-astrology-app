/** Onboarding — continuous 3D storytelling scenes. */
import * as THREE from 'three';
import {
  AMBER, OrbitScene, PEACH, SMOKY, clamp, contactShadow, easeOut,
  glassMaterial, lerp, paletteAt, setPalette, type SceneHandle,
} from './core';
import type { Placement } from '../services/astro';

export type OnboardingKind = 'mini' | 'date' | 'time' | 'globe' | 'generation' | 'bigthree' | 'lamp';

class OnboardingScene extends OrbitScene {
  private group = new THREE.Group();
  private sphereMat = glassMaterial(AMBER, 0.97);
  private sphere: THREE.Mesh;
  private extras: THREE.Object3D[] = [];
  private planets: { mesh: THREE.Mesh; target: THREE.Vector3 }[] = [];
  private globe: THREE.Group | null = null;
  private marker: THREE.Mesh | null = null;
  private globeYaw = 0; private globeYawTarget = 0;
  private hour = 12;
  private dateAngle = 0; private dateAngleTarget = 0;
  private start = performance.now();

  constructor(
    canvas: HTMLCanvasElement,
    private kind: OnboardingKind,
    motion: boolean,
    placements: Placement[] = [],
  ) {
    super(canvas, motion);
    this.camera.position.z = 6.4;
    const shadow = contactShadow(2.8, 0.24);
    shadow.position.set(0.1, -1.5, -0.6);
    this.scene.add(shadow, this.group);

    const radius = kind === 'globe' || kind === 'generation' ? 0.62 : kind === 'lamp' ? 0.34 : 0.95;
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(radius, 56, 42), this.sphereMat);
    this.group.add(this.sphere);

    if (kind === 'lamp') {
      // abstract nilavilakku: brass stem + bowl, glass flame (the sphere)
      const brass = glassMaterial({
        deep: new THREE.Color('#8A6428'), mid: new THREE.Color('#D6B477'),
        light: new THREE.Color('#F4E3BC'), glow: new THREE.Color('#E8C98A'),
      }, 0.97);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.16, 1.15, 32), brass);
      stem.position.y = -0.85;
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 0.1, 40), brass);
      base.position.y = -1.45;
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.18, 0.22, 48), brass);
      bowl.position.y = -0.22;
      this.sphere.position.y = 0.42;
      this.sphere.scale.set(0.72, 1.35, 0.72);
      const lamp = new THREE.Group();
      lamp.add(stem, base, bowl);
      this.group.add(lamp);
      this.extras.push(lamp);
    }

    if (kind === 'mini' || kind === 'date') {
      // orbital ring; on the date step it rotates with the chosen day
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 140; i++) {
        const a = (i / 140) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * 1.45, Math.sin(a) * 1.45, 0));
      }
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xcc4e0b, transparent: true, opacity: 0.5 }));
      ring.rotation.x = 1.2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.13, 28, 22), glassMaterial(PEACH, 0.97));
      bead.position.set(1.45, 0, 0);
      const ringGroup = new THREE.Group();
      ringGroup.add(ring, bead);
      ringGroup.name = 'dateRing';
      this.group.add(ringGroup);
      this.extras.push(ringGroup);
    }

    if (kind === 'globe') {
      this.sphereMat = glassMaterial({
        deep: new THREE.Color('#B98A5E'), mid: new THREE.Color('#E8C9A8'),
        light: new THREE.Color('#FFF3E2'), glow: new THREE.Color('#F0D9B8'),
      }, 0.82);
      this.sphere.material = this.sphereMat;
      this.globe = new THREE.Group();
      const lineMat = new THREE.LineBasicMaterial({ color: 0x8a7a68, transparent: true, opacity: 0.45 });
      for (let i = 0; i < 6; i++) { // meridians
        const pts: THREE.Vector3[] = [];
        for (let j = 0; j <= 60; j++) {
          const a = (j / 60) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * 0.64, Math.sin(a) * 0.64, 0));
        }
        const m = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), lineMat);
        m.rotation.y = (i / 6) * Math.PI;
        this.globe.add(m);
      }
      for (const lat of [-0.42, 0, 0.42]) { // parallels
        const r = Math.sqrt(0.64 * 0.64 - lat * lat);
        const pts: THREE.Vector3[] = [];
        for (let j = 0; j <= 60; j++) {
          const a = (j / 60) * Math.PI * 2;
          pts.push(new THREE.Vector3(Math.cos(a) * r, lat, Math.sin(a) * r));
        }
        this.globe.add(new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
      }
      this.marker = new THREE.Mesh(
        new THREE.SphereGeometry(0.07, 24, 18),
        new THREE.MeshBasicMaterial({ color: 0xcc4e0b }));
      this.marker.visible = false;
      this.globe.add(this.marker);
      this.globe.scale.setScalar(1.85);
      this.sphere.scale.setScalar(1.85);
      this.group.add(this.globe);
    }

    if (kind === 'generation') {
      this.camera.position.z = 7.3;
      const ringPts: THREE.Vector3[] = [];
      for (let i = 0; i <= 160; i++) {
        const a = (i / 160) * Math.PI * 2;
        ringPts.push(new THREE.Vector3(Math.cos(a) * 1.85, Math.sin(a) * 1.85, 0));
      }
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(ringPts),
        new THREE.LineBasicMaterial({ color: 0x8a7a68, transparent: true, opacity: 0.5 }));
      ring.rotation.x = 0.5;
      this.group.add(ring);
      const list = placements.length ? placements : [];
      list.slice(0, 11).forEach((p, i) => {
        const a = ((180 - p.longitude) * Math.PI) / 180;
        const target = new THREE.Vector3(Math.cos(a) * 1.85, Math.sin(a) * 1.85, 0)
          .applyEuler(new THREE.Euler(0.5, 0, 0));
        const mesh = new THREE.Mesh(
          new THREE.SphereGeometry(i < 2 ? 0.16 : 0.11, 32, 24),
          glassMaterial(i % 3 === 0 ? AMBER : i % 3 === 1 ? PEACH : SMOKY, 0.97));
        mesh.position.set(0, 0, 0);
        this.planets.push({ mesh, target });
        this.group.add(mesh);
      });
    }

    if (kind === 'bigthree') {
      this.sphere.position.set(-1.15, 0.1, 0);
      this.sphere.scale.setScalar(0.92);
      const moon = new THREE.Mesh(new THREE.SphereGeometry(0.78, 52, 40), glassMaterial(SMOKY, 0.95));
      moon.position.set(0.15, -0.18, 0.25);
      const rising = new THREE.Mesh(new THREE.SphereGeometry(0.6, 48, 36), glassMaterial(PEACH, 0.95));
      rising.position.set(1.25, 0.32, -0.1);
      this.group.add(moon, rising);
      this.extras.push(moon, rising);
    }
  }

  setPlace(lat: number, lon: number) {
    if (!this.marker || !this.globe) return;
    const phi = ((90 - lat) * Math.PI) / 180;
    const theta = ((lon + 180) * Math.PI) / 180;
    const r = 0.66;
    this.marker.position.set(
      -r * Math.sin(phi) * Math.cos(theta),
      r * Math.cos(phi),
      r * Math.sin(phi) * Math.sin(theta),
    );
    this.marker.visible = true;
    this.globeYawTarget = (-lon * Math.PI) / 180 - Math.PI / 2;
  }
  setHour(hour: number) { this.hour = hour; }
  setDate(dateKey: string) {
    if (!dateKey) return;
    const d = new Date(`${dateKey}T12:00:00`);
    const start = new Date(d.getFullYear(), 0, 0);
    const day = Math.floor((d.getTime() - start.getTime()) / 864e5);
    this.dateAngleTarget = (day / 365) * Math.PI * 2;
  }

  protected update(dt: number, t: number) {
    const elapsed = (performance.now() - this.start) / 1000;
    const enter = easeOut(clamp(elapsed / 0.7, 0, 1));
    const idle = this.motion ? Math.sin(t * (Math.PI * 2 / 10)) * 0.05 : 0;
    this.group.position.y = idle + (1 - enter) * -0.35;
    this.group.scale.setScalar(0.82 + enter * 0.18);
    this.group.rotation.y = this.tiltSmooth.x * 0.22;
    this.group.rotation.x = this.tiltSmooth.y * 0.12;
    if (this.motion) this.sphere.rotation.y = t * 0.07;
    if (this.kind === 'lamp' && this.motion) {
      const flicker = 1 + Math.sin(t * 7.3) * 0.03 + Math.sin(t * 13.7) * 0.02;
      this.sphere.scale.set(0.72 * flicker, 1.35 * (2 - flicker), 0.72 * flicker);
    }

    if (this.kind === 'time') {
      const fake = new Date(); fake.setHours(Math.floor(this.hour), (this.hour % 1) * 60, 0, 0);
      setPalette(this.sphereMat, paletteAt(fake), 1 - Math.pow(0.001, dt));
    }
    if (this.kind === 'date' || this.kind === 'mini') {
      this.dateAngle = lerp(this.dateAngle, this.dateAngleTarget, 1 - Math.pow(0.001, dt));
      const ring = this.extras[0];
      if (ring) ring.rotation.z = this.dateAngle + (this.motion ? t * 0.05 : 0);
    }
    if (this.kind === 'globe' && this.globe) {
      this.globeYaw = lerp(this.globeYaw, this.globeYawTarget, 1 - Math.pow(0.002, dt));
      this.globe.rotation.y = this.globeYaw + (this.motion && !this.marker?.visible ? t * 0.08 : 0);
      this.sphere.rotation.y = this.globe.rotation.y;
      if (this.marker?.visible) {
        const s = 1 + Math.sin(t * 3.2) * 0.25;
        this.marker.scale.setScalar(s);
      }
    }
    if (this.kind === 'generation') {
      // sphere separates into planets that fly to their real positions
      const p = easeOut(clamp(elapsed / 2.4, 0, 1));
      this.sphere.scale.setScalar(1 - p * 0.35);
      this.planets.forEach(({ mesh, target }, i) => {
        const local = easeOut(clamp(p * 1.35 - i * 0.04, 0, 1));
        mesh.position.lerpVectors(new THREE.Vector3(0, 0, 0), target, local);
        mesh.scale.setScalar(Math.max(0.001, local));
      });
      if (this.motion) this.group.rotation.y += dt * 0.08;
    }
    if (this.kind === 'bigthree' && this.motion) {
      this.extras.forEach((o, i) => {
        o.position.y += Math.sin(t * 0.7 + i * 2.1) * 0.0009;
      });
    }
  }
}

export function createOnboarding3D(
  canvas: HTMLCanvasElement, kind: OnboardingKind, motion: boolean,
  placements: Placement[] = [],
): SceneHandle {
  const scene = new OnboardingScene(canvas, kind, motion, placements);
  return {
    dispose: () => scene.dispose(),
    setPlace: (lat, lon) => scene.setPlace(lat, lon),
    setHour: (h) => scene.setHour(h),
    setDate: (d) => scene.setDate(d),
  };
}
