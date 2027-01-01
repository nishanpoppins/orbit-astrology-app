import { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  ELEMENTS_OF_SIGN, MODALITY_OF_SIGN, SIGNS, computeChart, formatDegree,
  signOf, transitsAt, type Placement,
} from '../services/astro';
import { HOUSE_THEMES, SIGN_TRAITS, aspectText, ordinal, placementText } from '../services/interpret';
import { IconEdit } from '../components/art';
import { NavRow, Sheet, personBirth, type ScreenProps } from './common';

const Chart3DView = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.Chart3DView })));

const GLYPHS: Record<string, string> = {
  Sun: '☉', Moon: '☽', Mercury: '☿', Venus: '♀', Mars: '♂', Jupiter: '♃',
  Saturn: '♄', Uranus: '♅', Neptune: '♆', Pluto: '♇', 'North Node': '☊',
};

export default function ChartScreen({ state, update, go }: ScreenProps) {
  const [selected, setSelected] = useState<Placement | null>(null);
  const [bigThree, setBigThree] = useState<string | null>(null);
  const [rotation, setRotation] = useState(0);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; rot: number } | null>(null);

  const chart = useMemo(
    () => computeChart(personBirth(state.me), { system: state.prefs.system, houseSystem: state.prefs.houseSystem }),
    [state.me, state.prefs.system, state.prefs.houseSystem],
  );
  const get = (name: string) => chart.placements.find((p) => p.planet === name)!;
  const sun = get('Sun'); const moon = get('Moon');
  const risingSign = chart.ascendant !== null ? signOf(chart.ascendant) : null;

  // Chart geometry: ascendant on the left (9 o'clock), zodiac counter-clockwise.
  const C = 190; const R = 168;
  const base = chart.ascendant ?? 0;
  const point = (lon: number, r: number) => {
    const a = ((180 - (lon - base) + rotation) * Math.PI) / 180;
    return [C + r * Math.cos(a), C - r * Math.sin(a)] as const;
  };
  const ticks = Array.from({ length: 72 }, (_, i) => i * 5);

  const elements = ['Fire', 'Earth', 'Air', 'Water'].map((el) => ({
    el, n: chart.placements.slice(0, 10).filter((p) => ELEMENTS_OF_SIGN[p.sign] === el).length,
  }));
  const modalities = ['Cardinal', 'Fixed', 'Mutable'].map((m) => ({
    m, n: chart.placements.slice(0, 10).filter((p) => MODALITY_OF_SIGN[p.sign] === m).length,
  }));
  const transits = transitsAt(new Date(), state.prefs.system);
  const retroNow = transits.filter((p) => p.retrograde);

  const bigThreeText: Record<string, string> = {
    Sun: placementText(sun),
    Moon: placementText(moon),
    Rising: risingSign
      ? `Your rising sign is how the world meets you first: ${SIGN_TRAITS[risingSign].style}. It is set by the exact minute and place of birth${chart.timeKnown ? '' : ' — and needs a birth time, so it is hidden until you add one'}.`
      : 'Add your birth time to calculate your rising sign. Without it, Orbit will not guess.',
  };

  return (
    <div className="screen">
      <div className="toprow">
        <div>
          <h1 className="title">Birth chart</h1>
          <p className="small muted" style={{ margin: '8px 0 0' }}>
            {new Date(`${state.me.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
            {state.me.time ? ` · ${state.me.time}` : ' · time unknown'} · {state.me.place.split(',')[0]}
          </p>
          <p className="tiny muted" style={{ margin: '4px 0 0' }}>
            {state.prefs.system === 'sidereal'
              ? `Sidereal · Lahiri ayanamsa ${chart.ayanamsa.toFixed(2)}°`
              : 'Western tropical'} · {state.prefs.houseSystem === 'whole' ? 'Whole sign' : state.prefs.houseSystem} houses
          </p>
        </div>
        <button className="icon-btn" aria-label="Edit birth details" onClick={() => go('profile', 'birth')}>
          <IconEdit />
        </button>
      </div>

      <div className="chip-row" style={{ marginTop: 18 }} role="group" aria-label="Chart view">
        <button className={`chip${state.prefs.chart3d ? ' on' : ''}`}
          onClick={() => update((s) => { s.prefs.chart3d = true; return s; })}>
          Interactive 3D
        </button>
        <button className={`chip${!state.prefs.chart3d ? ' on' : ''}`}
          onClick={() => update((s) => { s.prefs.chart3d = false; return s; })}>
          Minimal 2D
        </button>
      </div>
      {state.prefs.chart3d ? (
        <Suspense fallback={<div className="skeleton" style={{ height: 380, marginTop: 10 }} />}>
          <Chart3DView
            motion={state.prefs.motion}
            dark={state.prefs.dark}
            placements={chart.placements}
            ascendant={chart.ascendant}
            aspects={state.prefs.showAspects ? chart.aspects : []}
            selected={selected?.planet ?? null}
            onSelect={setSelected}
          />
        </Suspense>
      ) : (<>
      <div className="chart-wrap"
        onPointerDown={(e) => { drag.current = { x: e.clientX, rot: rotation }; }}
        onPointerMove={(e) => {
          if (drag.current) setRotation(drag.current.rot + (e.clientX - drag.current.x) * 0.4);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}>
        <svg viewBox="0 0 380 380" style={{ width: '100%', height: 'auto', display: 'block', transform: `scale(${zoom})`, transition: 'transform .3s ease' }}
          role="img" aria-label="Interactive natal chart wheel">
          <defs>
            <radialGradient id="centre" cx="36%" cy="28%" r="85%">
              <stop offset="0%" stopColor="#FFF3E2" />
              <stop offset="45%" stopColor="#F4A261" />
              <stop offset="100%" stopColor="#CC4E0B" />
            </radialGradient>
            <filter id="csoft" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="7" /></filter>
          </defs>
          <circle cx={C} cy={C} r={R} fill="none" stroke="var(--ink)" strokeOpacity=".55" />
          <circle cx={C} cy={C} r={R - 26} fill="none" stroke="var(--ink)" strokeOpacity=".3" />
          <circle cx={C} cy={C} r={R - 62} fill="none" stroke="var(--ink)" strokeOpacity=".18" />
          {ticks.map((t) => {
            const [x1, y1] = point(t, R);
            const [x2, y2] = point(t, R - (t % 30 === 0 ? 14 : 7));
            return <line key={t} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeOpacity={t % 30 === 0 ? .6 : .3} />;
          })}
          {SIGNS.map((s, i) => {
            const [x, y] = point(i * 30 + 15, R - 42);
            return (
              <text key={s} x={x} y={y} textAnchor="middle" dominantBaseline="middle"
                fontSize="9.5" fill="var(--muted)" fillOpacity=".75" fontFamily="var(--sans)">
                {s.slice(0, 3)}
              </text>
            );
          })}
          {chart.houseCusps?.map((cusp, i) => {
            const [x1, y1] = point(cusp, R - 26);
            const [x2, y2] = point(cusp, 58);
            return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--ink)" strokeOpacity={i % 3 === 0 ? .4 : .14} />;
          })}
          {state.prefs.showAspects && chart.aspects.slice(0, 14).map((a, i) => {
            const pa = get(a.a); const pb = get(a.b);
            const [x1, y1] = point(pa.longitude, R - 62);
            const [x2, y2] = point(pb.longitude, R - 62);
            return (
              <line key={i} x1={x1} y1={y1} x2={x2} y2={y2}
                stroke={a.type === 'square' || a.type === 'opposition' ? 'var(--accent)' : 'var(--ink)'}
                strokeOpacity=".32" />
            );
          })}
          <ellipse cx={C + 6} cy={C + 34} rx="34" ry="9" fill="#B95E22" opacity=".28" filter="url(#csoft)" />
          <circle cx={C} cy={C} r="31" fill="url(#centre)" />
          <ellipse cx={C - 11} cy={C - 13} rx="12" ry="7" fill="#fff" opacity=".55" filter="url(#csoft)" />
          {[...chart.placements].reverse().map((p) => {
            const [x, y] = point(p.longitude, R - 62);
            const hot = ['Sun', 'Moon', 'Venus', 'Mars'].includes(p.planet);
            return (
              <g key={p.planet} className="planet-dot" onClick={() => setSelected(p)}>
                <circle cx={x} cy={y} r="15" fill="transparent" />
                <circle cx={x} cy={y} r={hot ? 5 : 4} fill={hot ? 'var(--accent)' : 'var(--ink)'} />
                <text x={x} y={y - 13} textAnchor="middle" fontSize="12" fill="var(--ink)">{GLYPHS[p.planet]}</text>
              </g>
            );
          })}
          {chart.ascendant !== null && (() => {
            const [x, y] = point(chart.ascendant, R + 2);
            return <text x={x + 6} y={y} fontSize="11" fontWeight="600" fill="var(--accent)">ASC</text>;
          })()}
        </svg>
      </div>
      <div className="chart-tools">
        <button className="chip" onClick={() => setZoom(Math.min(1.5, zoom + 0.15))}>Zoom +</button>
        <button className="chip" onClick={() => setZoom(Math.max(0.8, zoom - 0.15))}>Zoom −</button>
        <button className="chip" onClick={() => { setRotation(0); setZoom(1); }}>Reset</button>
        <button className="chip" onClick={() => go('profile', 'chart-settings')}>Chart settings</button>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center' }}>Drag to rotate · tap a planet for its reading</p>
      </>)}
      {state.prefs.chart3d && (
        <p className="tiny muted" style={{ textAlign: 'center', marginTop: 2 }}>
          Drag to rotate · pinch to zoom · tap a planet · double-tap to reset
        </p>
      )}

      <div className="bigthree section" style={{ marginTop: 26 }}>
        {[
          { label: 'Sun', sign: sun.sign, icon: '☉' },
          { label: 'Moon', sign: moon.sign, icon: '☽' },
          { label: 'Rising', sign: risingSign ?? 'Needs birth time', icon: '△' },
        ].map((r) => (
          <button className="row" key={r.label} onClick={() => setBigThree(r.label)}>
            <span style={{ width: 26, textAlign: 'center', fontSize: 18 }}>{r.icon}</span>
            <span className="grow" style={{ fontSize: 16 }}>{r.label}</span>
            <span className="sign">{r.sign}</span>
            <span aria-hidden>›</span>
          </button>
        ))}
      </div>

      <div className="section">
        <h3 className="h2" style={{ marginBottom: 8 }}>Placements</h3>
        {chart.placements.map((p) => (
          <NavRow key={p.planet}
            label={`${GLYPHS[p.planet]}  ${p.planet}${p.retrograde ? ' ℞' : ''}`}
            sub={p.house ? `${ordinal(p.house)} house · ${HOUSE_THEMES[p.house - 1]}` : 'House needs a birth time'}
            value={state.prefs.showDegrees ? formatDegree(p.longitude) : p.sign}
            onClick={() => setSelected(p)} />
        ))}
      </div>

      {chart.houseCusps && (
        <div className="section">
          <h3 className="h2" style={{ marginBottom: 8 }}>Houses</h3>
          {chart.houseCusps.map((cusp, i) => (
            <div className="kv" key={i}>
              <span>{ordinal(i + 1)} house <span className="muted small">· {HOUSE_THEMES[i]}</span></span>
              <span className="muted">{formatDegree(cusp)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="section">
        <h3 className="h2" style={{ marginBottom: 8 }}>Major aspects</h3>
        {chart.aspects.slice(0, 8).map((a, i) => (
          <p key={i} className="body" style={{ margin: '0 0 12px' }}>{aspectText(a)}</p>
        ))}
      </div>

      <div className="section">
        <h3 className="h2" style={{ marginBottom: 12 }}>Balance</h3>
        {elements.map(({ el, n }) => (
          <div key={el} style={{ marginBottom: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
              <span>{el}</span><span className="muted">{n} placements</span>
            </div>
            <div style={{ height: 5, background: 'var(--surface)', borderRadius: 99, marginTop: 6 }}>
              <div style={{ height: '100%', width: `${n * 14}%`, background: 'var(--accent2)', borderRadius: 99 }} />
            </div>
          </div>
        ))}
        <p className="body muted">
          Modalities: {modalities.map(({ m, n }) => `${m} ${n}`).join(' · ')}. {' '}
          Your strongest element, {elements.slice().sort((a, b) => b.n - a.n)[0].el.toLowerCase()},
          is where life feels most natural; the lightest is where you grow on purpose.
        </p>
      </div>

      <div className="section">
        <h3 className="h2" style={{ marginBottom: 8 }}>Strengths & growth</h3>
        <p className="body">
          Sun in {sun.sign} gives you {SIGN_TRAITS[sun.sign].gift}; Moon in {moon.sign} adds{' '}
          {SIGN_TRAITS[moon.sign].gift}. The growth edge is mostly{' '}
          {SIGN_TRAITS[sun.sign].shadow} — noticed early, it becomes information instead of a mood.
        </p>
        <p className="body muted">
          Retrograde now: {retroNow.length ? retroNow.map((p) => p.planet).join(', ') : 'none'}.
          Transiting Moon is in {transits[1].sign} today.
        </p>
      </div>

      {selected && (
        <Sheet title={`${selected.planet} in ${selected.sign}`} onClose={() => setSelected(null)}>
          <p className="label">{formatDegree(selected.longitude)}
            {selected.house ? ` · ${ordinal(selected.house)} house` : ''}
            {selected.retrograde ? ' · retrograde' : ''}</p>
          <p className="body" style={{ marginTop: 14 }}>{placementText(selected)}</p>
          {chart.aspects.filter((a) => a.a === selected.planet || a.b === selected.planet)
            .slice(0, 4).map((a, i) => <p key={i} className="body muted">{aspectText(a)}</p>)}
          <button className="btn wide" onClick={() => setSelected(null)}>Done</button>
        </Sheet>
      )}
      {bigThree && (
        <Sheet title={bigThree} onClose={() => setBigThree(null)}>
          <p className="body">{bigThreeText[bigThree]}</p>
          <button className="btn wide" onClick={() => setBigThree(null)}>Done</button>
        </Sheet>
      )}
    </div>
  );
}
