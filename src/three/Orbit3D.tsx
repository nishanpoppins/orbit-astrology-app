/**
 * React wrappers for the Orbit Three.js scenes. Each screen mounts at
 * most one canvas; scenes dispose GPU resources on unmount and fall
 * back to the original SVG artwork when WebGL is unavailable.
 */
import { useEffect, useRef, useState } from 'react';
import { webglAvailable, type SceneHandle } from './core';
import { createGlassSun, type SunCallbacks } from './sun';
import { createChart3D } from './chart3d';
import { createBonds3D, type BondCallbacks } from './bonds3d';
import { createJournalSculpture, seedFromString } from './journal3d';
import { createOnboarding3D, type OnboardingKind } from './onboarding3d';
import { DiscsArt, HeroArt, OrbArt, atmosphereNow } from '../components/art';
import type { Aspect, Placement } from '../services/astro';

function useScene(
  create: (canvas: HTMLCanvasElement) => SceneHandle,
  deps: unknown[],
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<SceneHandle | null>(null);
  const [failed, setFailed] = useState(!webglAvailable());
  useEffect(() => {
    if (failed || !canvasRef.current) return;
    let handle: SceneHandle;
    try {
      handle = create(canvasRef.current);
    } catch {
      setFailed(true);
      return;
    }
    handleRef.current = handle;
    const canvas = canvasRef.current;
    const onLost = () => setFailed(true);
    canvas.addEventListener('webglcontextlost', onLost);
    return () => {
      canvas.removeEventListener('webglcontextlost', onLost);
      handle.dispose();
      handleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  return { canvasRef, handleRef, failed };
}

const wrapStyle = (height: number): React.CSSProperties => ({
  position: 'relative', width: '100%', height, overflow: 'visible',
});
const canvasStyle: React.CSSProperties = {
  position: 'absolute', inset: 0, width: '100%', height: '100%', display: 'block',
};

export function GlassSun3D({ motion, onTap, onLongPress, variant = 'hero', height = 308 }: {
  motion: boolean;
  onTap?: () => void;
  onLongPress?: () => void;
  variant?: 'hero' | 'welcome';
  height?: number;
}) {
  const cbRef = useRef<SunCallbacks>({});
  cbRef.current = { onTap, onLongPress };
  const { canvasRef, failed } = useScene(
    (canvas) => createGlassSun(canvas, () => cbRef.current, motion, variant),
    [motion, variant],
  );
  if (failed) return <HeroArt atmosphere={atmosphereNow()} />;
  return (
    <div style={wrapStyle(height)} className="scene3d" role="img"
      aria-label="Interactive amber glass sphere. Drag to move it, tap for a light pulse, long-press for today's main influence.">
      <canvas ref={canvasRef} style={canvasStyle} />
    </div>
  );
}

export function Chart3DView({ motion, dark, placements, ascendant, aspects, selected, onSelect }: {
  motion: boolean;
  dark?: boolean;
  placements: Placement[];
  ascendant: number | null;
  aspects: Aspect[];
  selected: string | null;
  onSelect: (p: Placement) => void;
}) {
  const cbRef = useRef({ onSelect });
  cbRef.current = { onSelect };
  const key = placements.map((p) => `${p.planet}:${p.longitude.toFixed(2)}`).join('|');
  const { canvasRef, handleRef, failed } = useScene(
    (canvas) => createChart3D(canvas, placements, ascendant, aspects, () => cbRef.current, motion),
    [key, motion, dark],
  );
  useEffect(() => { handleRef.current?.setSelected?.(selected); }, [selected, handleRef]);
  if (failed) return null; // caller renders the 2D chart instead
  return (
    <div style={wrapStyle(380)} className="scene3d" role="img"
      aria-label="Interactive 3D birth chart. Drag to rotate, pinch to zoom, tap a planet for its reading, double-tap to reset.">
      <canvas ref={canvasRef} style={canvasStyle} />
    </div>
  );
}

export function Bonds3DView({ motion, harmony, personKey, onDisc, onIntersection }: {
  motion: boolean;
  harmony: number;
  personKey: string;
  onDisc: (who: 'me' | 'them') => void;
  onIntersection: () => void;
}) {
  const cbRef = useRef<BondCallbacks>({});
  cbRef.current = { onDisc, onIntersection };
  const { canvasRef, handleRef, failed } = useScene(
    (canvas) => createBonds3D(canvas, () => cbRef.current, motion, harmony, personKey),
    [motion],
  );
  useEffect(() => {
    handleRef.current?.setPerson?.(personKey, harmony);
  }, [personKey, harmony, handleRef]);
  if (failed) return <DiscsArt />;
  return (
    <div style={wrapStyle(280)} className="scene3d" role="img"
      aria-label="Two interactive glass discs. Drag either disc, tap one for that person's core traits, tap the overlap for a shared insight.">
      <canvas ref={canvasRef} style={canvasStyle} />
    </div>
  );
}

export function JournalSculpture3D({ motion, mood, seedKey, seed, height = 210 }: {
  motion: boolean;
  mood: string;
  seedKey: string;
  seed?: number;
  height?: number;
}) {
  const effectiveSeed = seed ?? seedFromString(seedKey);
  const { canvasRef, handleRef, failed } = useScene(
    (canvas) => createJournalSculpture(canvas, mood, effectiveSeed, motion),
    [effectiveSeed, motion],
  );
  useEffect(() => { handleRef.current?.setMood?.(mood); }, [mood, handleRef]);
  if (failed) {
    return <div style={{ width: 150, margin: '0 auto' }}><OrbArt seed={effectiveSeed % 97} /></div>;
  }
  return (
    <div style={wrapStyle(height)} className="scene3d" role="img"
      aria-label={`Glass sculpture for this ${mood.toLowerCase()} entry. Drag to rotate it.`}>
      <canvas ref={canvasRef} style={canvasStyle} />
    </div>
  );
}

export function Onboarding3DView({ motion, kind, placements, lat, lon, hour, dateKey, height = 240 }: {
  motion: boolean;
  kind: OnboardingKind;
  placements?: Placement[];
  lat?: number;
  lon?: number;
  hour?: number;
  dateKey?: string;
  height?: number;
}) {
  const { canvasRef, handleRef, failed } = useScene(
    (canvas) => createOnboarding3D(canvas, kind, motion, placements ?? []),
    [kind, motion, placements?.length],
  );
  useEffect(() => {
    if (lat !== undefined && lon !== undefined) handleRef.current?.setPlace?.(lat, lon);
  }, [lat, lon, handleRef]);
  useEffect(() => {
    if (hour !== undefined) handleRef.current?.setHour?.(hour);
  }, [hour, handleRef]);
  useEffect(() => {
    if (dateKey) handleRef.current?.setDate?.(dateKey);
  }, [dateKey, handleRef]);
  if (failed) return <HeroArt />;
  return (
    <div style={wrapStyle(height)} className="scene3d" aria-hidden="true">
      <canvas ref={canvasRef} style={canvasStyle} />
    </div>
  );
}
