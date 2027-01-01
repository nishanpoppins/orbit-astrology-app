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
