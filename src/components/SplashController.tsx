/**
 * SplashController — launch overlay. Full cinematic journey on cold
 * launch, shortened Earth→home version on resume, tap to skip.
 * Never blocks the app: WebGL failure or reduced motion fades straight
 * through, and the dashboard renders underneath in parallel.
 */
import { useEffect, useRef, useState } from 'react';
import { Wordmark } from './art';

export function SplashController({ mode, birth, target, onDone }: {
  mode: 'full' | 'short';
  birth: { lat: number; lon: number } | null;
  target: 'today' | 'welcome';
  onDone: () => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const finishRef = useRef<(() => void) | null>(null);
  const [leaving, setLeaving] = useState(false);
  const doneRef = useRef(false);

  const finish = () => {
    if (doneRef.current) return;
    doneRef.current = true;
    setLeaving(true);
    setTimeout(onDone, 420);
  };

  useEffect(() => {
    let dispose: (() => void) | null = null;
    let cancelled = false;
    // safety net: never trap the user on the splash
    const safety = setTimeout(finish, mode === 'full' ? 5200 : 2900);
    (async () => {
      try {
        const [{ createSplash }, { webglAvailable }] = await Promise.all([
          import('../three/splash'),
          import('../three/core'),
        ]);
        if (cancelled || !canvasRef.current) return;
        if (!webglAvailable()) { finish(); return; }
        const handle = createSplash(canvasRef.current, {
          mode, birth, target,
          onDone: finish,
          onReady: () => document.getElementById('static-splash')?.remove(),
        });
        finishRef.current = handle.finish;
        dispose = handle.dispose;
      } catch {
        finish();
      }
    })();
    return () => {
      cancelled = true;
      clearTimeout(safety);
      dispose?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      className={`splash${leaving ? ' leaving' : ''}`}
      role="button"
      aria-label="Orbit launch animation. Tap to skip."
      onPointerDown={() => (finishRef.current ? finishRef.current() : finish())}
    >
      <canvas ref={canvasRef} className="splash-canvas" />
      <div className={`splash-wordmark${mode === 'short' ? ' short' : ''}`}>
        <Wordmark size={30} />
        <p className="splash-tagline">The universe, made personal.</p>
      </div>
    </div>
  );
}
