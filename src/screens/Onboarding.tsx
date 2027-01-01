import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { computeChart, signOf } from '../services/astro';
import { cityLabel } from '../services/cities';
import { HeroArt, OrbArt, Wordmark } from '../components/art';
import { CityField, personBirth } from './common';
import { demoPerson, demoState } from '../store';
import { INTERESTS, type OrbitState, type Person } from '../types';

const GlassSun3D = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.GlassSun3D })));
const Onboarding3DView = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.Onboarding3DView })));

const LOAD_LINES = [
  'Finding your planetary positions',
  'Calculating your birth chart',
  'Preparing your personal insights',
];

export default function Onboarding({ onDone, toast }: {
  onDone: (s: OrbitState) => void; toast: (m: string) => void;
}) {
  const [step, setStep] = useState(0);
  const [me, setMe] = useState<Person>(demoPerson({
    name: '', relationship: 'Self', date: '', time: '12:00', place: '', color: '#E8B48C',
  }));
  const [interests, setInterests] = useState<string[]>([]);
  const [loadLine, setLoadLine] = useState(0);
  const [email, setEmail] = useState('');
  const set = (p: Partial<Person>) => setMe((x) => ({ ...x, ...p }));

  useEffect(() => {
    if (step !== 6) return;
    setLoadLine(0);
    const t1 = setTimeout(() => setLoadLine(1), 900);
    const t2 = setTimeout(() => setLoadLine(2), 1800);
    const t3 = setTimeout(() => setStep(7), 2700);
    return () => { clearTimeout(t1); clearTimeout(t2); clearTimeout(t3); };
  }, [step]);

  const chart = useMemo(() => {
    if (!me.date || !me.place) return null;
    try { return computeChart(personBirth(me)); } catch { return null; }
  }, [me]);

  const finish = (accountEmail: string) => {
    const base = demoState();
    onDone({
      ...base, onboarded: true, me, email: accountEmail, interests,
      people: [], journal: [], savedReadings: [],
    });
  };

  const shell = (children: React.ReactNode, next?: { label: string; disabled?: boolean; action?: () => void }) => (
    <div className="screen" style={{ paddingBottom: 48 }}>
      {step > 0 && step < 8 && (
        <div className="progress"><i style={{ width: `${(step / 8) * 100}%` }} /></div>
      )}
      {children}
      {next && (
        <div style={{ marginTop: 36 }}>
          <button className="btn wide" disabled={next.disabled}
            onClick={next.action ?? (() => setStep(step + 1))}>{next.label}</button>
          {step > 0 && step < 6 && (
            <button className="text-btn" style={{ display: 'block', margin: '6px auto 0' }}
              onClick={() => setStep(step - 1)}>Back</button>
          )}
        </div>
      )}
    </div>
  );

  switch (step) {
    case 0:
      return shell(
        <div style={{ paddingTop: 30 }}>
          <Wordmark size={34} />
          <h1 className="display" style={{ margin: '26px 0 6px' }}>A little more<br />understanding.</h1>
          <div className="hero">
            <Suspense fallback={<HeroArt />}>
              <GlassSun3D motion variant="welcome" height={300} />
            </Suspense>
          </div>
          <p className="tiny muted" style={{ textAlign: 'center' }}>Touch the glass</p>
          <p className="body muted">Personal astrology, relationships and reflection — calm, minimal, yours.</p>
        </div>,
        { label: 'Get started' },
      );
    case 1:
      return shell(
        <>
          <h1 className="title">What should<br />we call you?</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="mini" height={170} />
          </Suspense>
          <div className="field">
            <input className="input" style={{ fontSize: 26 }} value={me.name} autoFocus
              placeholder="Your name" onChange={(e) => set({ name: e.target.value })} />
          </div>
          <button className="text-btn" onClick={() => onDone(demoState())}>
            I already have an account — explore the demo
          </button>
        </>,
        { label: 'Continue', disabled: !me.name.trim() },
      );
    case 2:
      return shell(
        <>
          <h1 className="title">When were<br />you born?</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="date" height={190} dateKey={me.date} />
          </Suspense>
          <div className="field">
            <input className="input" type="date" value={me.date}
              max={new Date().toISOString().slice(0, 10)}
              onChange={(e) => set({ date: e.target.value })} />
          </div>
        </>,
        { label: 'Continue', disabled: !me.date },
      );
    case 3:
      return shell(
        <>
          <h1 className="title">What time<br />were you born?</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="time" height={190}
              hour={me.time ? Number(me.time.slice(0, 2)) + Number(me.time.slice(3, 5)) / 60 : 12} />
          </Suspense>
          <p className="body muted">
            Birth time sets your rising sign and houses — the part of the chart that changes
            fastest. Even an approximate time helps; unknown is fine too, Orbit just won’t guess.
          </p>
          {me.time !== null ? (
            <>
              <div className="field">
                <input className="input" type="time" value={me.time}
                  onChange={(e) => set({ time: e.target.value })} />
              </div>
              <button className="text-btn" onClick={() => set({ time: null })}>
                I don’t know my birth time
              </button>
            </>
          ) : (
            <>
              <p className="body">No problem — rising sign and houses will be marked as unknown.</p>
              <button className="text-btn" onClick={() => set({ time: '12:00' })}>Add a time instead</button>
            </>
          )}
        </>,
        { label: 'Continue' },
      );
    case 4:
      return shell(
        <>
          <h1 className="title">Where were<br />you born?</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="globe" height={230}
              lat={me.place ? me.latitude : undefined}
              lon={me.place ? me.longitude : undefined} />
          </Suspense>
          <div className="field">
            <CityField value={me.place} onPick={(c) => set({
              place: cityLabel(c), latitude: c.lat, longitude: c.lon, timeZone: c.tz,
            })} />
          </div>
          {me.place && (
            <p className="small muted">
              {me.latitude.toFixed(2)}°, {me.longitude.toFixed(2)}° · {me.timeZone}.
              Historical timezone offsets are applied automatically.
            </p>
          )}
        </>,
        { label: 'Continue', disabled: !me.place },
      );
    case 5:
      return shell(
        <>
          <h1 className="title">What would you<br />like to explore?</h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="mini" height={170} />
          </Suspense>
          <div className="chip-row" style={{ marginTop: 28 }}>
            {INTERESTS.map((i) => (
              <button key={i} className={`chip${interests.includes(i) ? ' on' : ''}`}
                style={{ padding: '13px 20px', fontSize: 15 }}
                onClick={() => setInterests(interests.includes(i)
                  ? interests.filter((x) => x !== i) : [...interests, i])}>
                {i}
              </button>
            ))}
          </div>
        </>,
        { label: 'Create my chart', action: () => setStep(6) },
      );
    case 6:
      return shell(
        <div style={{ textAlign: 'center', paddingTop: 40 }}>
          <Suspense fallback={<div className="skeleton" style={{ height: 300 }} />}>
            <Onboarding3DView motion kind="generation" height={300}
              placements={chart?.placements ?? []} />
          </Suspense>
          <h2 className="h2">{LOAD_LINES[loadLine]}…</h2>
          <p className="small muted">Real positions, calculated on this device.</p>
        </div>,
      );
    case 7: {
      const sun = chart?.placements.find((p) => p.planet === 'Sun');
      const moon = chart?.placements.find((p) => p.planet === 'Moon');
      return shell(
        <div style={{ paddingTop: 16 }}>
          <p className="label">Your chart, {me.name}</p>
          <h1 className="display" style={{ margin: '14px 0 30px' }}>
            {sun?.sign} Sun,<br />{moon?.sign} Moon
            {chart?.ascendant !== null && chart ? <>,<br />{signOf(chart.ascendant)} rising</> : ''}
          </h1>
          <Suspense fallback={null}>
            <Onboarding3DView motion kind="bigthree" height={220} />
          </Suspense>
          <p className="body muted">
            {chart?.ascendant === null
              ? 'Without a birth time there is no rising sign to show — add one later in settings and Orbit will calculate it.'
              : 'That is the headline. The rest of the chart is the interesting part.'}
          </p>
        </div>,
        { label: 'Continue' },
      );
    }
    default:
      return shell(
        <div style={{ paddingTop: 16 }}>
          <h1 className="title">Keep your<br />chart safe</h1>
          <p className="body muted">
            Orbit works fully as a guest on this device. Connect Supabase in settings
            later to sync across devices — no account is required to begin.
          </p>
          <div style={{ display: 'grid', gap: 12, marginTop: 28 }}>
            <button className="btn wide" onClick={() => toast('Apple sign-in activates in the native build — continuing as guest')}>
              Continue with Apple
            </button>
            <button className="btn ghost wide" onClick={() => toast('Google sign-in activates with Supabase configured — continuing as guest')}>
              Continue with Google
            </button>
            <div className="field" style={{ margin: 0 }}>
              <input className="input" type="email" placeholder="Email for magic-link sign-in"
                value={email} onChange={(e) => setEmail(e.target.value)} />
            </div>
            <button className="btn ghost wide" disabled={!email.includes('@')}
              onClick={() => finish(email)}>
              Continue with email
            </button>
            <button className="text-btn" onClick={() => finish('')}>Continue as guest</button>
          </div>
        </div>,
      );
  }
}
