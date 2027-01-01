/**
 * Original code-drawn "glass sculpture" artwork: translucent amber spheres,
 * ribbed glass, overlapping discs. Layered SVG gradients + blur give the
 * refraction feel without stock imagery. Atmosphere shifts with time of day.
 */
export type Atmosphere = 'morning' | 'afternoon' | 'evening' | 'night';
export function atmosphereNow(d = new Date()): Atmosphere {
  const h = d.getHours();
  return h < 11 ? 'morning' : h < 17 ? 'afternoon' : h < 21 ? 'evening' : 'night';
}
const PALETTES: Record<Atmosphere, [string, string, string]> = {
  morning: ['#F6C177', '#E8843C', '#B94E12'],
  afternoon: ['#F8D2A0', '#F0A868', '#D97A35'],
  evening: ['#E8A37C', '#C96A44', '#96431F'],
  night: ['#B9C4CC', '#7E8FA0', '#55677A'],
};

export function HeroArt({ atmosphere = 'morning' }: { atmosphere?: Atmosphere }) {
  const [light, mid, deep] = PALETTES[atmosphere];
  const ribs = Array.from({ length: 72 }, (_, i) => i * 6.1);
  return (
    <svg viewBox="0 0 430 308" role="img" aria-label="Amber glass sphere behind ribbed glass">
      <defs>
        <radialGradient id="sphere" cx="38%" cy="22%" r="85%">
          <stop offset="0%" stopColor="#FFF6E8" stopOpacity=".98" />
          <stop offset="30%" stopColor={light} stopOpacity=".92" />
          <stop offset="72%" stopColor={mid} stopOpacity=".94" />
          <stop offset="100%" stopColor={deep} stopOpacity=".97" />
        </radialGradient>
        <linearGradient id="ribfade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity=".55" />
          <stop offset="55%" stopColor="#F7E3CC" stopOpacity=".28" />
          <stop offset="100%" stopColor="#FAF8F5" stopOpacity="0" />
        </linearGradient>
        <filter id="soft" x="-40%" y="-40%" width="180%" height="180%">
          <feGaussianBlur stdDeviation="10" />
        </filter>
      </defs>
      <g className="float-slow">
        <circle cx="172" cy="188" r="122" fill="url(#sphere)" />
        <ellipse cx="124" cy="100" rx="54" ry="30" fill="#FFFFFF" opacity=".5" filter="url(#soft)" transform="rotate(-22 128 104)" />
      </g>
      {/* full-width ribbed glass band across the lower sphere, fading down */}
      <defs>
        <linearGradient id="ribmaskg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="70%" stopColor="#FFFFFF" stopOpacity=".55" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>
        <mask id="ribmask"><rect x="0" y="188" width="430" height="120" fill="url(#ribmaskg)" /></mask>
      </defs>
      <g mask="url(#ribmask)">
        <rect x="0" y="188" width="430" height="120" fill="url(#ribfade)" />
        {ribs.map((x, i) => (
          <rect key={i} x={x} y="188" width="2.2" height="120"
            fill={i % 2 ? '#FFFFFF' : deep} opacity={i % 2 ? 0.42 : 0.16} />
        ))}
      </g>
      <defs>
        <linearGradient id="bottomfade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: 'var(--bg)', stopOpacity: 0 }} />
          <stop offset="100%" style={{ stopColor: 'var(--bg)', stopOpacity: 1 }} />
        </linearGradient>
      </defs>
      <rect x="0" y="232" width="430" height="76" fill="url(#bottomfade)" />
      <line x1="0" y1="188" x2="430" y2="188" stroke="#FFFFFF" strokeOpacity=".65" />
    </svg>
  );
}

export function DiscsArt() {
  return (
    <svg viewBox="0 0 430 280" role="img" aria-label="Two overlapping glass discs" style={{ width: '100%', height: 'auto', display: 'block' }}>
      <defs>
        <radialGradient id="peach" cx="34%" cy="24%" r="88%">
          <stop offset="0%" stopColor="#FFF0DC" stopOpacity=".97" />
          <stop offset="52%" stopColor="#F6BE8E" stopOpacity=".78" />
          <stop offset="100%" stopColor="#DE8A4E" stopOpacity=".88" />
        </radialGradient>
        <radialGradient id="smoke" cx="36%" cy="24%" r="88%">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity=".92" />
          <stop offset="55%" stopColor="#EFE7DC" stopOpacity=".55" />
          <stop offset="100%" stopColor="#C9BBA9" stopOpacity=".72" />
        </radialGradient>
        <filter id="soft2" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="9" /></filter>
      </defs>
      <ellipse cx="238" cy="252" rx="158" ry="16" fill="#C97A3D" opacity=".22" filter="url(#soft2)" />
      <g className="float-slow">
        <circle cx="158" cy="132" r="104" fill="url(#peach)" />
        <ellipse cx="272" cy="146" rx="96" ry="104" fill="url(#smoke)" transform="rotate(14 272 146)" />
        <ellipse cx="272" cy="146" rx="96" ry="104" fill="none" stroke="#FFFFFF" strokeOpacity=".65" transform="rotate(14 272 146)" />
        <ellipse cx="118" cy="72" rx="40" ry="21" fill="#fff" opacity=".55" filter="url(#soft2)" transform="rotate(-22 118 72)" />
        <ellipse cx="238" cy="86" rx="34" ry="18" fill="#fff" opacity=".5" filter="url(#soft2)" transform="rotate(-20 238 86)" />
      </g>
    </svg>
  );
}

export function OrbArt({ seed = 0, small = false }: { seed?: number; small?: boolean }) {
  const hues: [string, string][] = [
    ['#F6C177', '#CC4E0B'], ['#E8C9A8', '#B98A5E'], ['#F4A261', '#96431F'],
    ['#D8C7B4', '#8A7A68'], ['#F0B27A', '#D97A35'],
  ];
  const [light, deep] = hues[Math.abs(seed) % hues.length];
  const id = `orb-${Math.abs(seed) % hues.length}-${small ? 's' : 'l'}`;
  return (
    <svg viewBox="0 0 120 120" role="img" aria-label="Glass orb" style={{ width: '100%', height: '100%', display: 'block' }}>
      <defs>
        <radialGradient id={id} cx="34%" cy="26%" r="85%">
          <stop offset="0%" stopColor="#FFF3E2" />
          <stop offset="45%" stopColor={light} />
          <stop offset="100%" stopColor={deep} />
        </radialGradient>
      </defs>
      <rect width="120" height="120" fill="transparent" />
      <circle cx="60" cy="62" r="38" fill={`url(#${id})`} opacity=".94" />
      <ellipse cx="46" cy="42" rx="14" ry="8" fill="#fff" opacity=".55" transform="rotate(-24 46 42)" />
      <path d="M14 88 A52 52 0 0 1 106 40" fill="none" stroke="#CC4E0B" strokeOpacity=".45" strokeWidth="1.4" />
    </svg>
  );
}

export function Wordmark({ size = 30 }: { size?: number }) {
  return (
    <span style={{ fontFamily: 'var(--serif)', fontSize: size, letterSpacing: '.01em' }}>
      Orbit<span style={{ color: 'var(--accent)' }}>.</span>
    </span>
  );
}

/* Minimal line icons (stroke = currentColor) */
const I = ({ children, size = 24 }: { children: React.ReactNode; size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const IconSun = (p: { size?: number }) => (
  <I {...p}><circle cx="12" cy="12" r="4" /><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5 5l1.7 1.7M17.3 17.3L19 19M19 5l-1.7 1.7M6.7 17.3L5 19" /></I>
);
export const IconChart = (p: { size?: number }) => (
  <I {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" fill="currentColor" /></I>
);
export const IconBonds = (p: { size?: number }) => (
  <I {...p}><circle cx="9" cy="12" r="6" /><circle cx="15" cy="12" r="6" /></I>
);
export const IconJathakam = (p: { size?: number }) => (
  <I {...p}><rect x="3.5" y="3.5" width="17" height="17" rx="1.5" /><path d="M3.5 8.75h17M3.5 15.25h17M8.75 3.5v17M15.25 3.5v17" /></I>
);
export const IconPanchangam = (p: { size?: number }) => (
  <I {...p}><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 9.5h17M8 3v4M16 3v4" /><path d="M16.8 16.8a3.4 3.4 0 1 1-3.4-4.6 2.7 2.7 0 0 0 3.4 4.6z" /></I>
);
export const IconJournal = (p: { size?: number }) => (
  <I {...p}><path d="M6 3.5h12a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H6z" /><path d="M6 3.5v17M9.5 8h6M9.5 12h6" /></I>
);
export const IconPlus = (p: { size?: number }) => <I {...p}><path d="M12 5v14M5 12h14" /></I>;
export const IconSearch = (p: { size?: number }) => <I {...p}><circle cx="11" cy="11" r="6.5" /><path d="m20 20-3.8-3.8" /></I>;
export const IconEdit = (p: { size?: number }) => <I {...p}><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4z" /></I>;
export const IconBack = (p: { size?: number }) => <I {...p}><path d="M15 5l-7 7 7 7" /></I>;
export const IconArrow = (p: { size?: number }) => <I {...p}><path d="M9 5l7 7-7 7" /></I>;
export const IconShare = (p: { size?: number }) => <I {...p}><path d="M12 15V4m0 0L8 8m4-4 4 4" /><path d="M5 13v6a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 19v-6" /></I>;
export const IconHeart = ({ size = 24, filled = false }: { size?: number; filled?: boolean }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'}
    stroke="currentColor" strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20.5S4 15.5 4 9.8A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.8c0 5.7-8 10.7-8 10.7z" />
  </svg>
);
export const IconCheck = (p: { size?: number }) => <I {...p}><path d="m4.5 12.5 5 5 10-11" /></I>;
export const IconX = (p: { size?: number }) => <I {...p}><path d="M6 6l12 12M18 6L6 18" /></I>;
