/**
 * Orbit Voice sphere — audio-reactive amber glass.
 * Amplitude (0..1) is fed from the microphone analyser while listening
 * and from speech-synthesis boundary pulses while speaking. Vertex
 * displacement in the glass shader gives organic liquid deformation.
 */
import * as THREE from 'three';
import {
  AMBER, OrbitScene, clamp, contactShadow, glassMaterial, lerp, type SceneHandle,
} from './core';

export type VoiceState = 'idle' | 'listening' | 'thinking' | 'calculating' | 'speaking';

export interface VoiceHandle extends SceneHandle {
  setState: (s: VoiceState) => void;
  setAmplitude: (a: number) => void;
}

class VoiceScene extends OrbitScene {
  private sphere: THREE.Mesh;
  private core: THREE.Mesh;
  private rings: THREE.Group;
  private state: VoiceState = 'idle';
  private amp = 0;
  private ampSmooth = 0;
  private ringOpacity = 0;

  constructor(canvas: HTMLCanvasElement, motion: boolean) {
    super(canvas, motion);
    this.camera.position.z = 6.2;
    const mat = glassMaterial(AMBER, 0.97);
    // inject amplitude displacement into the glass vertex shader
    mat.uniforms.uAmp = { value: 0 };
    mat.uniforms.uVoiceTime = { value: 0 };
    mat.vertexShader = mat.vertexShader
      .replace('varying vec3 vNormal;', `varying vec3 vNormal;
        uniform float uAmp; uniform float uVoiceTime;`)
      .replace('vec4 mv = modelViewMatrix * vec4(position, 1.0);',
        `float wob = sin(position.y * 4.0 + uVoiceTime * 3.1)
           * sin(position.x * 3.4 - uVoiceTime * 2.3)
           * sin(position.z * 3.8 + uVoiceTime * 2.7);
         vec3 displaced = position + normal * wob * uAmp * 0.09;
         vec4 mv = modelViewMatrix * vec4(displaced, 1.0);`);
    (this as unknown as { mat: THREE.ShaderMaterial }).mat = mat;
    this.sphere = new THREE.Mesh(new THREE.SphereGeometry(1.15, 72, 54), mat);
    this.core = new THREE.Mesh(
      new THREE.SphereGeometry(0.55, 48, 36),
      glassMaterial({
        deep: new THREE.Color('#B34E0E'), mid: new THREE.Color('#F29B58'),
        light: new THREE.Color('#FFE3BC'), glow: new THREE.Color('#FFC98A'),
      }, 0.9),
    );
    this.rings = new THREE.Group();
    for (const [r, tilt] of [[1.55, 1.15], [1.75, 0.55], [1.95, 1.45]] as const) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= 140; i++) {
        const a = (i / 140) * Math.PI * 2;
        pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r, 0));
      }
      const ring = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xD6B477, transparent: true, opacity: 0 }),
      );
      ring.rotation.x = tilt;
      this.rings.add(ring);
    }
    const shadow = contactShadow(3.2, 0.26);
    shadow.position.set(0, -1.65, -0.6);
    this.scene.add(this.sphere, this.core, this.rings, shadow);
  }

  setState(s: VoiceState) { this.state = s; }
  setAmplitude(a: number) { this.amp = clamp(a, 0, 1); }

  protected update(dt: number, t: number) {
    const mat = (this as unknown as { mat: THREE.ShaderMaterial }).mat;
    this.ampSmooth = lerp(this.ampSmooth, this.amp, 1 - Math.pow(0.0001, dt));
    this.amp *= Math.pow(0.02, dt); // decay when no new audio arrives
    const breathe = this.motion ? Math.sin(t * (Math.PI * 2 / 5.2)) * 0.018 : 0;
    const base = this.state === 'listening' ? 0.35
      : this.state === 'speaking' ? 0.5
        : this.state === 'thinking' || this.state === 'calculating' ? 0.22 : 0.08;
    const amp = clamp(base * 0.4 + this.ampSmooth, 0, 1);
    mat.uniforms.uAmp.value = amp;
    mat.uniforms.uVoiceTime.value = t;
    const scale = 1 + breathe + amp * 0.07;
    this.sphere.scale.setScalar(scale);
    this.core.scale.setScalar(1 + breathe * 1.6 + amp * 0.16);
    this.sphere.position.y = this.motion ? Math.sin(t * 0.8) * 0.05 : 0;
    this.core.position.y = this.sphere.position.y;
    if (this.state === 'thinking' || this.state === 'calculating') {
      this.sphere.rotation.y += dt * 0.55;
      this.core.rotation.y -= dt * 0.8;
    } else {
      this.sphere.rotation.y += dt * 0.08;
    }
    const ringTarget = this.state === 'calculating' ? 0.65 : 0;
    this.ringOpacity = lerp(this.ringOpacity, ringTarget, 1 - Math.pow(0.001, dt));
    this.rings.children.forEach((ring, i) => {
      (ring as THREE.LineLoop).material = (ring as THREE.LineLoop).material;
      ((ring as THREE.LineLoop).material as THREE.LineBasicMaterial).opacity =
        this.ringOpacity * (1 - i * 0.22);
      ring.rotation.z += dt * (0.25 + i * 0.14);
    });
    this.rings.position.y = this.sphere.position.y;
  }
}

export function createVoiceSphere(canvas: HTMLCanvasElement, motion: boolean): VoiceHandle {
  const scene = new VoiceScene(canvas, motion);
  return {
    dispose: () => scene.dispose(),
    setState: (s) => scene.setState(s),
    setAmplitude: (a) => scene.setAmplitude(a),
  };
}
