import { Suspense, lazy, useMemo, useRef, useState } from 'react';
import {
  ELEMENTS_OF_SIGN, MODALITY_OF_SIGN, SIGNS, computeChart, formatDegree,
  signOf, transitsAt, type Placement,
} from '../services/astro';
import { HOUSE_THEMES, SIGN_TRAITS, aspectText, ordinal, placementText } from '../services/interpret';
import { Icon, type IconName } from '../components/Icon';
import { NavRow, Sheet, personBirth, type ScreenProps } from './common';
import {
  GRAHAS, RASHIS, nakshatraOf, navamsaRashi, rashiOf, vimshottari,
} from '../services/kerala';
import { t } from '../i18n';
import { PersonalSummaryCard } from './Summary';
import { GlossRow, PlainHead } from '../components/Gloss';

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
  const [view, setView] = useState<'traditional' | '3d' | '2d'>('traditional');
  const lang = state.prefs.language;
  const ml = lang === 'ml';
  const sidereal = useMemo(
    () => computeChart(personBirth(state.me), { system: 'sidereal' }),
    [state.me],
  );
  const sMoon = sidereal.placements.find((p) => p.planet === 'Moon')!;
  const janma = nakshatraOf(sMoon.longitude);
  const dasha = vimshottari(sMoon.longitude,
    new Date(`${state.me.date}T${state.me.time ?? '12:00'}:00+05:30`));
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
          <h1 className="title">{t(lang, 'jathakam')}</h1>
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
          <Icon name="edit" size={24} />
        </button>
      </div>

      <PersonalSummaryCard state={state} go={go} />

      <div className="section" style={{ marginTop: 22 }}>
        <GlossRow term="janmanakshatra" label={t(lang, 'janmaNakshatra')} lang={lang}
          value={`${ml ? janma.nakshatra.ml : janma.nakshatra.en} · ${t(lang, 'pada')} ${janma.pada}`} />
        <GlossRow term="janmarashi" label={t(lang, 'janmaRashi')} lang={lang}
          value={ml ? rashiOf(sMoon.longitude).ml : rashiOf(sMoon.longitude).en} />
        <GlossRow term="lagna" label={t(lang, 'lagna')} lang={lang}
          value={sidereal.ascendant != null
            ? (ml ? rashiOf(sidereal.ascendant).ml : rashiOf(sidereal.ascendant).en)
            : (ml ? 'സമയം അറിയില്ല' : 'Birth time unknown')} />
        <GlossRow term="navamsa" label={ml ? 'നവാംശ രാശി (ചന്ദ്രൻ)' : 'Navamsa (Moon)'} lang={lang}
          value={ml ? navamsaRashi(sMoon.longitude).ml : navamsaRashi(sMoon.longitude).en} />
      </div>

      <div className="chip-row" style={{ marginTop: 18 }} role="group" aria-label="Chart view">
        <button className={`chip${view === 'traditional' ? ' on' : ''}`}
          onClick={() => setView('traditional')}>
          <Icon name="jathakam" size={15} /> {ml ? 'പരമ്പരാഗത ജാതകം' : 'Traditional'}
        </button>
        <button className={`chip${view === '3d' ? ' on' : ''}`}
          onClick={() => { setView('3d'); update((s) => { s.prefs.chart3d = true; return s; }); }}>
          <Icon name="cube" size={15} /> Interactive 3D
        </button>
        <button className={`chip${view === '2d' ? ' on' : ''}`}
          onClick={() => { setView('2d'); update((s) => { s.prefs.chart3d = false; return s; }); }}>
          <Icon name="planet" size={15} /> {ml ? 'ഗ്രഹനില പട്ടിക' : 'Planetary table'}
        </button>
      </div>
      {view === 'traditional' ? (
        <TraditionalChart chart={sidereal} lang={lang} name={state.me.name} />
      ) : view === '3d' ? (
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
        <button className="chip" onClick={() => { setRotation(0); setZoom(1); }}><Icon name="refresh" size={15} /> Reset</button>
        <button className="chip" onClick={() => go('profile', 'chart-settings')}><Icon name="settings" size={15} /> Chart settings</button>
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
          { label: 'Sun', sign: sun.sign, icon: 'sun' as IconName,
            sub: ml ? 'സൂര്യൻ — നിങ്ങളുടെ ഉള്ളിലെ ലക്ഷ്യം' : 'Your inner purpose' },
          { label: 'Moon', sign: moon.sign, icon: 'moon' as IconName,
            sub: ml ? 'ചന്ദ്രൻ — നിങ്ങളുടെ മനസ്സും വികാരങ്ങളും' : 'Your mind and feelings' },
          { label: 'Rising', sign: risingSign ?? 'Needs birth time', icon: 'lagna' as IconName,
            sub: ml ? 'ലഗ്നം — മറ്റുള്ളവർ ആദ്യം കാണുന്ന നിങ്ങൾ' : 'How others first meet you' },
        ].map((r) => (
          <button className="row" key={r.label} onClick={() => setBigThree(r.label)}>
            <span className="row-icon"><Icon name={r.icon} size={22} /></span>
            <span className="grow" style={{ fontSize: 16 }}>{r.label}
              <span className="term-meaning">{r.sub}</span></span>
            <span className="sign">{r.sign}</span>
            <Icon name="next" size={20} />
          </button>
        ))}
      </div>

      <div className="section">
        <PlainHead title={ml ? 'ദശാകാലം' : 'Vimshottari Dasha'}
          sub={ml ? 'ജീവിതത്തിലെ ഓരോ കാലഘട്ടത്തിലും ഒരു ഗ്രഹം മുന്നിൽ നിൽക്കും; ഇപ്പോൾ ഏതാണെന്ന് ഇവിടെ കാണാം'
            : 'In each life period one graha leads; here is yours, past and coming'} />
        <p className="body muted">
          {ml
            ? `ജന്മശിഷ്ടദശ: ${GRAHAS[dasha.periods[0].lord]?.ml ?? dasha.periods[0].lord} ${dasha.balanceYears.toFixed(1)} വർഷം. ഇപ്പോൾ ${GRAHAS[dasha.current.lord]?.ml ?? dasha.current.lord} മഹാദശ, ${GRAHAS[dasha.currentAntar.lord]?.ml ?? dasha.currentAntar.lord} അപഹാരം.`
            : `Birth balance: ${dasha.periods[0].lord} ${dasha.balanceYears.toFixed(1)} years. Now ${dasha.current.lord} Mahadasha, ${dasha.currentAntar.lord} Antardasha.`}
        </p>
        {dasha.periods.map((p) => (
          <div className="kv" key={p.lord + p.start.toISOString()}
            style={p === dasha.current ? { color: 'var(--accent)', fontWeight: 600 } : undefined}>
            <span>{ml ? GRAHAS[p.lord]?.ml ?? p.lord : p.lord}</span>
            <span className="muted small">
              {p.start.getFullYear()} – {p.end.getFullYear()}
            </span>
          </div>
        ))}
      </div>

      <div className="section">
        <PlainHead title={ml ? 'ഗ്രഹനില' : 'Placements'}
          sub={ml ? 'ജനിച്ച സമയത്ത് ഓരോ ഗ്രഹവും ഏത് രാശിയിൽ നിന്നു എന്നത്'
            : 'Which sign each graha was in when you were born'} />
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
          <PlainHead title={ml ? 'ഭാവങ്ങൾ (Houses)' : 'Houses'}
            sub={ml ? 'ജാതകത്തിലെ 12 ഭാഗങ്ങൾ; ഓരോന്നും ജീവിതത്തിലെ ഓരോ മേഖല'
              : 'The 12 divisions of the chart, one per area of life'} />
          {chart.houseCusps.map((cusp, i) => (
            <div className="kv" key={i}>
              <span>{ordinal(i + 1)} house <span className="muted small">· {HOUSE_THEMES[i]}</span></span>
              <span className="muted">{formatDegree(cusp)}</span>
            </div>
          ))}
        </div>
      )}

      <div className="section">
        <PlainHead title={ml ? 'ഗ്രഹങ്ങൾ തമ്മിലുള്ള ബന്ധം' : 'Major aspects'}
          sub={ml ? 'രണ്ട് ഗ്രഹങ്ങൾ തമ്മിലുള്ള കോണുകൾ; അവ പരസ്പരം എങ്ങനെ സംസാരിക്കുന്നു എന്ന്'
            : 'Angles between grahas — how they talk to each other'} />
        {chart.aspects.slice(0, 8).map((a, i) => (
          <p key={i} className="body" style={{ margin: '0 0 12px' }}>{aspectText(a)}</p>
        ))}
      </div>

      <div className="section">
        <PlainHead title={ml ? 'സന്തുലിതാവസ്ഥ' : 'Balance'}
          sub={ml ? 'നിങ്ങളുടെ ജാതകത്തിൽ ഏത് സ്വഭാവമാണ് കൂടുതൽ, ഏതാണ് കുറവ്'
            : 'Which qualities your chart has plenty of, and which are lighter'} />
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
        <PlainHead title={ml ? 'ശക്തികളും വളർച്ചയും' : 'Strengths & growth'}
          sub={ml ? 'സൂര്യനും ചന്ദ്രനും നൽകുന്ന നല്ല വശങ്ങളും ശ്രദ്ധിക്കേണ്ട വശവും'
            : 'What your Sun and Moon give you, and the edge to watch'} />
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


const GRAHA_SHORT: Record<string, [string, string]> = {
  Sun: ['സൂ', 'Su'], Moon: ['ച', 'Mo'], Mars: ['ചൊ', 'Ma'], Mercury: ['ബു', 'Me'],
  Jupiter: ['വ്യാ', 'Ju'], Venus: ['ശു', 'Ve'], Saturn: ['ശ', 'Sa'],
  'North Node': ['രാ', 'Ra'], 'South Node': ['കേ', 'Ke'],
};
// South Indian fixed-sign layout: rashi index per cell, -1 = centre
const CELLS = [11, 0, 1, 2, 10, -1, -1, 3, 9, -1, -1, 4, 8, 7, 6, 5];

function TraditionalChart({ chart, lang, name }: {
  chart: ReturnType<typeof computeChart>; lang: 'ml' | 'en'; name: string;
}) {
  const ml = lang === 'ml';
  const byRashi = new Map<number, string[]>();
  const add = (planet: string, lon: number) => {
    const r = Math.floor(((lon % 360) + 360) % 360 / 30);
    byRashi.set(r, [...(byRashi.get(r) ?? []), planet]);
  };
  for (const p of chart.placements) {
    if (GRAHA_SHORT[p.planet]) add(p.planet, p.longitude);
  }
  const node = chart.placements.find((p) => p.planet === 'North Node');
  if (node) add('South Node', node.longitude + 180);
  const lagnaRashi = chart.ascendant != null
    ? Math.floor(((chart.ascendant % 360) + 360) % 360 / 30) : -1;
  const moon = chart.placements.find((p) => p.planet === 'Moon')!;
  const janma = nakshatraOf(moon.longitude);
  return (
    <div>
      <div className="jathaka-grid" role="img"
        aria-label={ml ? 'പരമ്പരാഗത കേരള ജാതകം' : 'Traditional Kerala horoscope chart'}>
        {CELLS.map((r, i) => r === -1 ? (
          i === 5 ? (
            <div key={i} className="jathaka-centre">
              <div>
                <div className="h2" style={{ fontSize: 20 }}>{name}</div>
                <div className="small muted">
                  {ml ? janma.nakshatra.ml : janma.nakshatra.en} · {ml ? 'പാദം' : 'Pada'} {janma.pada}
                </div>
                <div className="tiny muted">{ml ? 'രാശിചക്രം' : 'Rashi chart'}</div>
              </div>
            </div>
          ) : null
        ) : (
          <div key={i} className="jathaka-cell">
            <div className="rashi">{ml ? RASHIS[r].ml : RASHIS[r].en}</div>
            {r === lagnaRashi && <span className="lagna-mark">{ml ? 'ല' : 'La'}</span>}
            <div>
              {(byRashi.get(r) ?? []).map((planet) => (
                <span key={planet} className="graha">
                  {GRAHA_SHORT[planet][ml ? 0 : 1]}
                </span>
              ))}
            </div>
          </div>
        ))}
      </div>
      <p className="tiny muted">
        {ml
          ? 'ദക്ഷിണേന്ത്യൻ സ്ഥിരരാശി രീതി. ല = ലഗ്നം. രാഹു-കേതുക്കൾ ഗണിത ബിന്ദുക്കളാണ്, ഭൗതിക ഗ്രഹങ്ങളല്ല.'
          : 'South Indian fixed-sign layout. La = Lagna. Rahu and Ketu are mathematical lunar nodes, not physical planets.'}
      </p>
    </div>
  );
}
