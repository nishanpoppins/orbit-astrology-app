/**
 * Kerala-first onboarding: language → welcome → name → birth star →
 * date (Gregorian + Kollavarsham) → time (exact/approx/nazhika/unknown)
 * → birthplace → current location → interests → generation → reveal →
 * account. One question per screen, Malayalam or English throughout.
 */
import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { computeChart } from '../services/astro';
import { cityLabel } from '../services/cities';
import {
  GRAHAS, NAKSHATRAS, kollavarsham, nakshatraOf, rashiOf, type Lang,
} from '../services/kerala';
import { HeroArt, Wordmark } from '../components/art';
import { Icon } from '../components/Icon';
import { CityField, personBirth } from './common';
import { demoPerson, demoState } from '../store';
import { INTERESTS, type OrbitState, type Person } from '../types';
import { parseMalayalamTime, parseSpokenDate } from '../voice/intent';
import { searchCities } from '../services/cities';

const GlassSun3D = lazy(() => import('../three/Orbit3D').then((m) => ({ default: m.GlassSun3D })));
const Onboarding3DView = lazy(() => import('../three/Orbit3D').then((m) => ({ default: m.Onboarding3DView })));

const LOAD_LINES = {
  ml: ['ഗ്രഹനില കണക്കാക്കുന്നു', 'ജന്മനക്ഷത്രം കണ്ടെത്തുന്നു', 'ജന്മരാശി നിർണ്ണയിക്കുന്നു', 'ലഗ്നം കണക്കാക്കുന്നു', 'നിങ്ങളുടെ ജാതകം തയ്യാറാക്കുന്നു'],
  en: ['Calculating Grahanila', 'Finding your Janmanakshatram', 'Determining Janma Rashi', 'Calculating Lagna', 'Preparing your Jathakam'],
};
const INTERESTS_ML = ['ദിവസഫലം', 'ജാതകം', 'വിവാഹപ്പൊരുത്തം', 'തൊഴിൽ', 'വിദ്യാഭ്യാസം', 'സാമ്പത്തികം', 'കുടുംബം', 'പഞ്ചാംഗം', 'ജ്യോതിശ്ശാസ്ത്രം'];

export default function Onboarding({ onDone, toast }: {
  onDone: (s: OrbitState) => void; toast: (m: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [lang, setLang] = useState<Lang>('ml');
  const [me, setMe] = useState<Person>(demoPerson({
    name: '', relationship: 'Self', date: '', time: '12:00', place: '', color: '#E8B48C',
  }));
  const [starChoice, setStarChoice] = useState<'know' | 'find' | 'later' | null>(null);
  const [starSearch, setStarSearch] = useState('');
  const [timeMode, setTimeMode] = useState<'exact' | 'approx' | 'unknown' | 'nazhika'>('exact');
  const [nazhika, setNazhika] = useState('');
  const [currentPlace, setCurrentPlace] = useState<OrbitState['prefs']['currentPlace']>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [loadLine, setLoadLine] = useState(0);
  const [email, setEmail] = useState('');
  const [voiceOnboard, setVoiceOnboard] = useState(false);
  const set = (p: Partial<Person>) => setMe((x) => ({ ...x, ...p }));
  const ml = lang === 'ml';
  const L = (m: string, e: string) => (ml ? m : e);

  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  useEffect(() => {
    if (step !== 9) return;
    setLoadLine(0);
    const timers = [1, 2, 3, 4].map((i) => setTimeout(() => setLoadLine(i), i * 620));
    const done = setTimeout(() => setStep(10), 3200);
    return () => { timers.forEach(clearTimeout); clearTimeout(done); };
  }, [step]);

  const chart = useMemo(() => {
    if (!me.date || !me.place) return null;
    try { return computeChart(personBirth(me), { system: 'sidereal' }); } catch { return null; }
  }, [me]);
  const moon = chart?.placements.find((p) => p.planet === 'Moon');
  const janma = moon ? nakshatraOf(moon.longitude) : null;

  const finish = (accountEmail: string) => {
    const base = demoState();
    onDone({
      ...base, onboarded: true, me, email: accountEmail, interests,
      people: [], journal: [], savedReadings: [],
      prefs: { ...base.prefs, language: lang, system: 'sidereal', currentPlace },
    });
  };

  const shell = (children: React.ReactNode, next?: { label: string; disabled?: boolean; action?: () => void }) => (
    <div className="screen" style={{ paddingBottom: 48 }}>
      {step > 1 && step < 10 && (
        <div className="progress"><i style={{ width: `${(step / 11) * 100}%` }} /></div>
      )}
      {children}
      {next && (
        <div style={{ marginTop: 36 }}>
          <button className="btn wide" disabled={next.disabled}
            onClick={next.action ?? (() => setStep(step + 1))}>{next.label}</button>
          {step > 0 && step < 9 && (
            <button className="text-btn" style={{ display: 'block', margin: '6px auto 0' }}
              onClick={() => setStep(step - 1)}>{L('തിരികെ', 'Back')}</button>
          )}
        </div>
      )}
    </div>
  );

  switch (step) {
    case 0:
      return shell(
        <div style={{ paddingTop: 24, textAlign: 'center' }}>
          <Wordmark size={30} />
          <Suspense fallback={<div className="skeleton" style={{ height: 240 }} />}>
            <Onboarding3DView motion kind="lamp" height={250} />
          </Suspense>
          <h1 className="display">നമസ്കാരം</h1>
          <p className="body muted" style={{ margin: '8px 0 2px' }}>Welcome to Orbit</p>
          <p className="body">നിങ്ങൾക്ക് ഇഷ്ടമുള്ള ഭാഷ തിരഞ്ഞെടുക്കുക<br />
            <span className="muted">Choose your preferred language</span></p>
          <div style={{ display: 'grid', gap: 12, marginTop: 26, textAlign: 'left' }}>
            {([['ml', 'മലയാളം', 'Malayalam'], ['en', 'English', 'ഇംഗ്ലീഷ്']] as const).map(([id, a, b]) => (
              <button key={id} className="card" aria-pressed={lang === id}
                style={{
                  border: lang === id ? '1.5px solid var(--accent)' : '1px solid var(--divider)',
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}
                onClick={() => setLang(id)}>
                <span><span className="h2">{a}</span><br /><span className="small muted">{b}</span></span>
                {lang === id && <span className="gold"><Icon name="check" size={22} /></span>}
              </button>
            ))}
          </div>
        </div>,
        { label: 'തുടരുക / Continue' },
      );
    case 1:
      return shell(
        <div style={{ paddingTop: 30 }}>
          <Wordmark size={34} />
          <h1 className="display" style={{ margin: '26px 0 6px' }}>
            {ml ? <>നമസ്കാരം<br />നിങ്ങളുടെ നാളും ജാതകവും അറിയാം.</>
              : <>Welcome.<br />Discover your birth star and horoscope.</>}
          </h1>
          <div className="hero">
            <Suspense fallback={<HeroArt />}>
              <GlassSun3D motion variant="welcome" height={300} />
            </Suspense>
          </div>
          <p className="body muted">
            {L('കേരള ജ്യോതിഷവും ആധുനിക ജ്യോതിശ്ശാസ്ത്രവും ഒരുമിച്ച് — ശാന്തമായി, കൃത്യമായി.',
              'Kerala Jyothisham with modern astronomy — calm and precise.')}
          </p>
          {voiceOnboard ? (
            <VoiceOnboarding lang={lang} onCancel={() => setVoiceOnboard(false)}
              onDone={(patch) => { set(patch); setVoiceOnboard(false); setStep(8); }} />
          ) : (
            <div style={{ display: 'grid', gap: 10, marginTop: 18 }}>
              <button className="btn wide" onClick={() => setVoiceOnboard(true)}>
                <Icon name="mic" size={18} /> {L('സംസാരിച്ച് തുടങ്ങാം', 'Start by speaking')}
              </button>
              <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
                {L('നിങ്ങളുടെ വിവരങ്ങൾ സംസാരിച്ച് നൽകാം.', 'Give your details by voice.')}
              </p>
            </div>
          )}
        </div>,
        { label: L('ടൈപ്പ് ചെയ്ത് തുടങ്ങാം', 'Start by typing') },
      );
    case 2:
      return shell(
        <>
          <h1 className="title">{L('എന്താണ് നിങ്ങളുടെ പേര്?', 'What should we call you?')}</h1>
          <p className="body muted">{L('നിങ്ങളെ ഞങ്ങൾ എന്ത് വിളിക്കണം?', 'Your preferred name is fine.')}</p>
          <Suspense fallback={null}><Onboarding3DView motion kind="mini" height={160} /></Suspense>
          <div className="field">
            <input className="input" style={{ fontSize: 26 }} value={me.name} autoFocus
              placeholder={L('പേര് നൽകുക', 'Your name')}
              onChange={(e) => set({ name: e.target.value })} />
          </div>
          <button className="text-btn" onClick={() => {
            const d = demoState(); d.prefs.language = lang; onDone(d);
          }}>{L('ഡെമോ കാണാം', 'Explore the demo')}</button>
        </>,
        { label: L('തുടരുക', 'Continue'), disabled: !me.name.trim() },
      );
    case 3: {
      const q = starSearch.trim().toLowerCase();
      const stars = NAKSHATRAS.map((n, i) => ({ n, i })).filter(({ n }) =>
        !q || n.ml.includes(q) || n.en.toLowerCase().includes(q)
        || n.sanskrit.toLowerCase().includes(q));
      return shell(
        <>
          <h1 className="title">{L('നിങ്ങളുടെ നാൾ അറിയാമോ?', 'Do you know your birth star?')}</h1>
          <p className="body muted">
            {L('ജന്മനക്ഷത്രം അറിയാമെങ്കിൽ തിരഞ്ഞെടുക്കാം. അറിയില്ലെങ്കിൽ ജനനവിവരങ്ങളിൽ നിന്ന് കണക്കാക്കാം.',
              'Pick it if you know it — otherwise we calculate it from your birth details.')}
          </p>
          <div style={{ display: 'grid', gap: 10, marginTop: 20 }}>
            {([['know', L('നാൾ അറിയാം', 'Yes, I know my birth star')],
              ['find', L('നാൾ അറിയില്ല', 'Help me find it')],
              ['later', L('പിന്നീട് ചേർക്കാം', 'Add later')]] as const).map(([id, label]) => (
              <button key={id} className={`chip${starChoice === id ? ' on' : ''}`}
                style={{ justifyContent: 'center', padding: '14px 20px', fontSize: 15 }}
                onClick={() => setStarChoice(id)}>{label}</button>
            ))}
          </div>
          {starChoice === 'know' && (
            <>
              <div className="field">
                <input className="input" value={starSearch}
                  placeholder={L('നക്ഷത്രം തിരയുക — രോഹിണി / Rohini', 'Search — Rohini / രോഹിണി')}
                  onChange={(e) => setStarSearch(e.target.value)} />
              </div>
              <div style={{ maxHeight: 300, overflow: 'auto' }}>
                {stars.map(({ n, i }) => (
                  <button key={n.en} className="row" onClick={() => set({ janmaNakshatra: i })}>
                    <span className="grow">{ml ? n.ml : n.en}
                      <span className="muted small"> · {ml ? n.en : n.sanskrit}</span></span>
                    {me.janmaNakshatra === i && <span className="gold"><Icon name="check" size={20} /></span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </>,
        {
          label: L('തുടരുക', 'Continue'),
          disabled: !starChoice || (starChoice === 'know' && me.janmaNakshatra == null),
        },
      );
    }
    case 4: {
      const k = me.date ? kollavarsham(new Date(`${me.date}T12:00:00+05:30`)) : null;
      return shell(
        <>
          <h1 className="title">{L('നിങ്ങൾ ജനിച്ചത് എന്നാണ്?', 'When were you born?')}</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="date" height={180} dateKey={me.date} />
          </Suspense>
          <div className="field">
            <label>{L('ഗ്രിഗോറിയൻ കലണ്ടർ', 'Gregorian calendar')}</label>
            <input className="input" type="date" value={me.date}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => set({ date: e.target.value })} />
          </div>
          {k && (
            <p className="body">
              <span className="gold">{L('കൊല്ലവർഷം', 'Kollavarsham')}:</span>{' '}
              {k.year} {ml ? k.month.ml : k.month.en} {k.day}
            </p>
          )}
        </>,
        { label: L('തുടരുക', 'Continue'), disabled: !me.date },
      );
    }
    case 5:
      return shell(
        <>
          <h1 className="title">{L('ജനിച്ച സമയം അറിയാമോ?', 'Do you know your birth time?')}</h1>
          <p className="body muted">
            {L('ലഗ്നവും ജാതകവും കൃത്യമായി കണക്കാക്കാൻ ജനനസമയം സഹായിക്കും.',
              'Birth time sets Lagna and the chart houses. Unknown is fine — Orbit will not guess.')}
          </p>
          <div className="chip-row" style={{ margin: '18px 0' }}>
            {([['exact', L('കൃത്യസമയം അറിയാം', 'Exact time')],
              ['approx', L('ഏകദേശ സമയം', 'Approximate')],
              ['nazhika', L('നാഴികയിൽ', 'In nazhika')],
              ['unknown', L('സമയം അറിയില്ല', "Don't know")]] as const).map(([id, label]) => (
              <button key={id} className={`chip${timeMode === id ? ' on' : ''}`}
                onClick={() => {
                  setTimeMode(id);
                  if (id === 'unknown') set({ time: null });
                  else if (!me.time) set({ time: '12:00' });
                }}>{label}</button>
            ))}
          </div>
          {(timeMode === 'exact' || timeMode === 'approx') && (
            <div className="field">
              <input className="input" type="time" value={me.time ?? '12:00'}
                onChange={(e) => set({ time: e.target.value })} />
              {timeMode === 'approx' && (
                <p className="small muted">{L('ഏകദേശ സമയമായി രേഖപ്പെടുത്തും.',
                  'Stored as approximate; Lagna may shift near a boundary.')}</p>
              )}
            </div>
          )}
          {timeMode === 'nazhika' && (
            <div className="field">
              <label>{L('സൂര്യോദയം മുതൽ നാഴിക (1 നാഴിക = 24 മിനിറ്റ്)', 'Nazhika from sunrise (1 = 24 min)')}</label>
              <input className="input" inputMode="decimal" value={nazhika} placeholder="12.5"
                onChange={(e) => {
                  setNazhika(e.target.value);
                  const n = Number(e.target.value);
                  if (Number.isFinite(n) && n >= 0 && n < 60) {
                    const mins = 360 + n * 24;
                    const hh = String(Math.floor(mins / 60) % 24).padStart(2, '0');
                    const mm = String(Math.round(mins % 60)).padStart(2, '0');
                    set({ time: `${hh}:${mm}` });
                  }
                }} />
              <p className="small muted">
                {L('സൂര്യോദയം രാവിലെ 6:00 എന്ന് കണക്കാക്കി മാറ്റുന്നു.',
                  'Converted from a 06:00 reference sunrise; refine later.')}
                {me.time ? ` → ${me.time}` : ''}
              </p>
            </div>
          )}
        </>,
        { label: L('തുടരുക', 'Continue') },
      );
    case 6:
      return shell(
        <>
          <h1 className="title">{L('നിങ്ങൾ ജനിച്ചത് എവിടെയാണ്?', 'Where were you born?')}</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="globe" height={220}
              lat={me.place ? me.latitude : undefined}
              lon={me.place ? me.longitude : undefined} />
          </Suspense>
          <div className="field">
            <CityField value={me.place} onPick={(c) => set({
              place: cityLabel(c), latitude: c.lat, longitude: c.lon, timeZone: c.tz,
            })} />
          </div>
          {me.place && (
            <p className="small muted">{me.latitude.toFixed(2)}°, {me.longitude.toFixed(2)}° · {me.timeZone}</p>
          )}
        </>,
        { label: L('തുടരുക', 'Continue'), disabled: !me.place },
      );
    case 7:
      return shell(
        <>
          <h1 className="title">{L('ഇപ്പോൾ എവിടെയാണ് താമസം?', 'Where do you live now?')}</h1>
          <p className="body muted">
            {L('നിങ്ങളുടെ സ്ഥലത്തെ പഞ്ചാംഗവും ഉദയാസ്തമയ സമയങ്ങളും അറിയാൻ.',
              'For your local Panchangam, sunrise and sunset.')}
          </p>
          <button className="btn ghost wide" style={{ margin: '18px 0' }}
            onClick={() => {
              setCurrentPlace({
                name: me.place, latitude: me.latitude,
                longitude: me.longitude, timeZone: me.timeZone,
              });
              setStep(8);
            }}><Icon name="location" size={18} /> {L('ജനനസ്ഥലം തന്നെ', 'Same as birthplace')}</button>
          <div className="field">
            <CityField value={currentPlace?.name ?? ''} onPick={(c) => setCurrentPlace({
              name: cityLabel(c), latitude: c.lat, longitude: c.lon, timeZone: c.tz,
            })} />
          </div>
          <button className="text-btn" onClick={() => { setCurrentPlace(null); setStep(8); }}>
            {L('ഇപ്പോൾ ഒഴിവാക്കാം', 'Skip for now')}
          </button>
        </>,
        { label: L('തുടരുക', 'Continue'), disabled: !currentPlace },
      );
    case 8:
      return shell(
        <>
          <h1 className="title">{L('എന്തൊക്കെയാണ് നിങ്ങൾക്ക് അറിയേണ്ടത്?', 'What would you like to explore?')}</h1>
          <Suspense fallback={null}><Onboarding3DView motion kind="mini" height={150} /></Suspense>
          <div className="chip-row" style={{ marginTop: 24 }}>
            {(ml ? INTERESTS_ML : INTERESTS).map((i) => (
              <button key={i} className={`chip${interests.includes(i) ? ' on' : ''}`}
                style={{ padding: '13px 20px', fontSize: 15 }}
                onClick={() => setInterests(interests.includes(i)
                  ? interests.filter((x) => x !== i) : [...interests, i])}>{i}</button>
            ))}
          </div>
        </>,
        { label: L('എന്റെ ജാതകം തയ്യാറാക്കാം', 'Create my Jathakam'), action: () => setStep(9) },
      );
    case 9:
      return shell(
        <div style={{ textAlign: 'center', paddingTop: 40 }}>
          <Suspense fallback={<div className="skeleton" style={{ height: 300 }} />}>
            <Onboarding3DView motion kind="generation" height={300}
              placements={chart?.placements ?? []} />
          </Suspense>
          <h2 className="h2">{LOAD_LINES[lang][loadLine]}…</h2>
          <p className="small muted">
            {L('യഥാർത്ഥ ഗ്രഹനില, ഈ ഉപകരണത്തിൽ തന്നെ കണക്കാക്കുന്നു.',
              'Real positions, calculated on this device.')}
          </p>
        </div>,
      );
    case 10: {
      const manual = me.janmaNakshatra;
      const mismatch = manual != null && janma && manual !== janma.index;
      const lagna = chart?.ascendant != null ? rashiOf(chart.ascendant) : null;
      const rows: [string, string][] = janma ? [
        [L('ജന്മനക്ഷത്രം', 'Janmanakshatram'), ml ? janma.nakshatra.ml : janma.nakshatra.en],
        [L('നക്ഷത്രപാദം', 'Pada'), String(janma.pada)],
        [L('ജന്മരാശി', 'Janma Rashi'), ml ? rashiOf(moon!.longitude).ml : rashiOf(moon!.longitude).en],
        ...(lagna ? [[L('ലഗ്നം', 'Lagna'), ml ? lagna.ml : lagna.en] as [string, string]] : []),
        [L('നക്ഷത്രാധിപൻ', 'Star lord'),
          ml ? GRAHAS[janma.nakshatra.lord]?.ml ?? janma.nakshatra.lord : janma.nakshatra.lord],
      ] : [];
      return shell(
        <div style={{ paddingTop: 16 }}>
          <p className="label">{ml ? `${me.name}യുടെ ജനനവിവരങ്ങൾ` : `${me.name}'s birth details`}</p>
          <Suspense fallback={null}><Onboarding3DView motion kind="bigthree" height={200} /></Suspense>
          {rows.map(([k, v]) => (
            <div key={k} className="row">
              <span className="grow muted">{k}</span>
              <span className="h2" style={{ fontSize: 24 }}>{v}</span>
            </div>
          ))}
          {mismatch && (
            <p className="body" style={{ marginTop: 18 }}>
              {L(`നിങ്ങൾ തിരഞ്ഞെടുത്ത നാൾ ${NAKSHATRAS[manual!].ml} ആണ്; ചന്ദ്രനില പ്രകാരം ${janma!.nakshatra.ml} എന്നാണ് കണക്കാക്കുന്നത്.`,
                `You chose ${NAKSHATRAS[manual!].en}; the Moon's position gives ${janma!.nakshatra.en}. Review birth time in settings.`)}
            </p>
          )}
        </div>,
        { label: L('എന്റെ ജാതകം കാണാം', 'See my Jathakam') },
      );
    }
    default:
      return shell(
        <div style={{ paddingTop: 16 }}>
          <h1 className="title">{L('ജാതകം സുരക്ഷിതമാക്കാം', 'Keep your chart safe')}</h1>
          <p className="body muted">
            {L('അക്കൗണ്ട് ഇല്ലാതെ തന്നെ Orbit പൂർണ്ണമായി ഉപയോഗിക്കാം.',
              'Orbit works fully as a guest on this device.')}
          </p>
          <div style={{ display: 'grid', gap: 12, marginTop: 28 }}>
            <button className="btn wide" onClick={() => toast(L('Apple സൈൻ-ഇൻ നേറ്റീവ് ബിൽഡിൽ', 'Apple sign-in activates in the native build'))}>
              {L('Apple ഉപയോഗിച്ച് തുടരുക', 'Continue with Apple')}
            </button>
            <button className="btn ghost wide" onClick={() => toast(L('Google സൈൻ-ഇൻ ഉടൻ', 'Google sign-in activates with Supabase configured'))}>
              {L('Google ഉപയോഗിച്ച് തുടരുക', 'Continue with Google')}
            </button>
            <div className="field" style={{ margin: 0 }}>
              <input className="input" type="email" placeholder={L('ഇമെയിൽ', 'Email for magic-link sign-in')}
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button className="btn ghost wide" disabled={!email.includes('@')}
              onClick={() => finish(email)}>
              <Icon name="mail" size={18} /> {L('ഇമെയിൽ ഉപയോഗിച്ച് തുടരുക', 'Continue with email')}
            </button>
            <button className="text-btn" onClick={() => finish('')}>
              {L('അതിഥിയായി തുടരുക', 'Continue as guest')}
            </button>
          </div>
        </div>,
      );
  }
}


/** Conversational voice onboarding: name → date → time → place → confirm. */
function VoiceOnboarding({ lang, onDone, onCancel }: {
  lang: Lang; onDone: (patch: Partial<Person>) => void; onCancel: () => void;
}) {
  const ml = lang === 'ml';
  const L = (m: string, e: string) => (ml ? m : e);
  const [stage, setStage] = useState(0);
  const [input, setInput] = useState('');
  const [data, setData] = useState<Partial<Person>>({});
  const [error, setError] = useState('');
  const prompts = [
    L('നമസ്കാരം, ഞാൻ ഓർബിറ്റ്. നിങ്ങളെ എന്ത് വിളിക്കണം?', 'Namaskaram, I am Orbit. What should I call you?'),
    L('നിങ്ങൾ ജനിച്ച തീയതി പറയാമോ? ഉദാഹരണം: 1996 മേയ് 12', 'Your birth date? e.g. 12 May 1996'),
    L('ജനിച്ച സമയം ഓർമ്മയുണ്ടോ? ഉദാഹരണം: രാവിലെ ആറര', 'Birth time? e.g. രാവിലെ ആറര / 6:30 am'),
    L('ജനിച്ച സ്ഥലം എവിടെയാണ്?', 'Where were you born?'),
  ];
  const submit = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    setError('');
    if (stage === 0) {
      const name = text.replace(/^(എന്റെ പേര്|my name is)\s+/i, '');
      setData({ ...data, name }); setStage(1);
    } else if (stage === 1) {
      const date = parseSpokenDate(text);
      if (!date) { setError(L('തീയതി വ്യക്തമായില്ല — വർഷം ഉൾപ്പെടെ പറയാമോ?', 'Please include the year.')); return; }
      setData({ ...data, date }); setStage(2);
    } else if (stage === 2) {
      const time = /അറിയില്ല|don't know|unknown/i.test(text) ? null : parseMalayalamTime(text);
      if (time === null && !/അറിയില്ല|don't know|unknown/i.test(text)) {
        setError(L('സമയം വ്യക്തമായില്ല — രാവിലെ ആറര പോലെ പറയാമോ?', 'Try e.g. 6:30 am.')); return;
      }
      setData({ ...data, time }); setStage(3);
    } else if (stage === 3) {
      const city = searchCities(text)[0];
      if (!city) { setError(L('സ്ഥലം കണ്ടെത്താനായില്ല — അടുത്തുള്ള പട്ടണം പറയാമോ?', 'Place not found — try a nearby town.')); return; }
      setData({
        ...data, place: cityLabel(city), latitude: city.lat,
        longitude: city.lon, timeZone: city.tz,
      });
      setStage(4);
    }
    setInput('');
  };
  const listen = () => {
    const SR = (window as unknown as { webkitSpeechRecognition?: new () => Record<string, unknown> })
      .webkitSpeechRecognition
      ?? (window as unknown as { SpeechRecognition?: new () => Record<string, unknown> }).SpeechRecognition;
    if (!SR) { setError(L('ഈ ബ്രൗസറിൽ ശബ്ദ തിരിച്ചറിയൽ ഇല്ല — ടൈപ്പ് ചെയ്യാം.', 'Speech recognition unavailable — type instead.')); return; }
    const recog = new SR() as unknown as {
      lang: string; onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void;
      start: () => void;
    };
    recog.lang = ml ? 'ml-IN' : 'en-IN';
    recog.onresult = (e) => submit(e.results[0][0].transcript);
    recog.start();
  };
  if (stage === 4) {
    return (
      <div className="card" style={{ marginTop: 18, textAlign: 'left' }}>
        <p className="label">{L('ഉറപ്പാക്കാം', 'Please confirm')}</p>
        <div className="kv"><span className="muted">{L('പേര്', 'Name')}</span><span>{data.name}</span></div>
        <div className="kv"><span className="muted">{L('ജനനത്തീയതി', 'Date')}</span><span>{data.date}</span></div>
        <div className="kv"><span className="muted">{L('സമയം', 'Time')}</span><span>{data.time ?? L('അറിയില്ല', 'Unknown')}</span></div>
        <div className="kv"><span className="muted">{L('സ്ഥലം', 'Place')}</span><span>{data.place}</span></div>
        <div style={{ display: 'grid', gap: 10, marginTop: 16 }}>
          <button className="btn wide" onClick={() => onDone(data)}><Icon name="check" size={18} /> {L('ശരിയാണ്, തുടരാം', 'Correct, continue')}</button>
          <button className="text-btn" onClick={() => { setStage(0); setData({}); }}>
            {L('തിരുത്തണം', 'Start again')}</button>
        </div>
      </div>
    );
  }
  return (
    <div className="card" style={{ marginTop: 18, textAlign: 'left' }}>
      <p className="body" style={{ marginTop: 0 }}>{prompts[stage]}</p>
      {error && <p className="small" style={{ color: 'var(--accent)' }}>{error}</p>}
      <div style={{ display: 'flex', gap: 10 }}>
        <input className="input" style={{ flex: 1 }} value={input}
          placeholder={L('ഉത്തരം…', 'Your answer…')}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') submit(input); }} />
        <button className="btn" aria-label={L('സംസാരിക്കാം', 'Speak')} onClick={listen}><Icon name="mic" size={20} /></button>
        <button className="btn ghost" onClick={() => submit(input)}>{L('ശരി', 'OK')}</button>
      </div>
      <button className="text-btn" onClick={onCancel}>{L('ടൈപ്പ് ചെയ്ത് തുടങ്ങാം', 'Type instead')}</button>
    </div>
  );
}
