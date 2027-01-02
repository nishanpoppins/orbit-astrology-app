import { Suspense, lazy, useMemo, useState } from 'react';
import { computeChart, formatDegree, transitsAt } from '../services/astro';
import { dailyReading, placementText } from '../services/interpret';
import { HeroArt, atmosphereNow } from '../components/art';
import { Icon } from '../components/Icon';
import { Face, Sheet, SubHeader, fmtDate, personBirth, type ScreenProps } from './common';
import { uid } from '../store';
import { KeralaToday } from './Kerala';
import { PersonalSummaryCard } from './Summary';
import { GREETINGS } from '../i18n';
import { kollavarsham } from '../services/kerala';

const GlassSun3D = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.GlassSun3D })));

export default function Today({ state, update, toast, go, openVoice }: ScreenProps) {
  const [offset, setOffset] = useState(0); // reading day offset
  const [detail, setDetail] = useState(false);
  const [moonOpen, setMoonOpen] = useState(false);
  const [influenceOpen, setInfluenceOpen] = useState(false);
  const chart = useMemo(
    () => computeChart(personBirth(state.me), { system: state.prefs.system, houseSystem: state.prefs.houseSystem }),
    [state.me, state.prefs.system, state.prefs.houseSystem],
  );
  const now = new Date();
  const readingDate = new Date(now); readingDate.setDate(now.getDate() + offset);
  const reading = useMemo(
    () => dailyReading(chart, readingDate, state.me.name),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chart, offset, state.me.name],
  );
  const tomorrow = useMemo(
    () => dailyReading(chart, new Date(now.getTime() + 864e5), state.me.name),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chart],
  );
  const transits = transitsAt(now, state.prefs.system);
  const lang = state.prefs.language;
  const greeting = GREETINGS[now.getHours() < 12 ? 'morning' : now.getHours() < 17 ? 'afternoon' : now.getHours() < 20 ? 'evening' : 'night'][lang];
  const kolla = kollavarsham(now);
  const saved = state.savedReadings.includes(reading.dateKey);

  const share = async () => {
    const text = `Orbit — ${reading.headline}\n${reading.summary}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Orbit daily reading', text });
      else { await navigator.clipboard.writeText(text); toast('Reading copied to clipboard'); }
    } catch { /* user cancelled */ }
  };

  if (detail) {
    return (
      <div className="screen">
        <SubHeader title="Daily reading" onBack={() => setDetail(false)} />
        <p className="label">{fmtDate(readingDate)}</p>
        <h1 className="title" style={{ margin: '10px 0 14px' }}>{reading.headline}</h1>
        <p className="body muted">{reading.summary}</p>
        <div className="hero" style={{ margin: '18px -24px 6px' }}>
          <Suspense fallback={<HeroArt atmosphere={atmosphereNow(readingDate)} />}>
            <GlassSun3D motion={state.prefs.motion} height={260} />
          </Suspense>
        </div>
        {reading.body.map((para, i) => <p key={i} className="body">{para}</p>)}
        <div className="section">
          <p className="label">Key transits</p>
          {reading.keyTransits.length === 0 && <p className="body muted">No tight transits today — a quiet sky.</p>}
          {reading.keyTransits.map((t, i) => (
            <div className="kv" key={i}>
              <span>{t.a} {t.type} natal {t.b}</span>
              <span className="muted">orb {t.orb}°</span>
            </div>
          ))}
          <div className="kv"><span>Moon</span><span className="muted">{reading.moonSign} · {reading.moonPhaseName}</span></div>
        </div>
        <div className="section">
          <p className="label">Reflect</p>
          <p className="h2" style={{ margin: '10px 0 18px' }}>{reading.prompt}</p>
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
            <button className="btn" onClick={() => {
              update((s) => {
                s.savedReadings = saved
                  ? s.savedReadings.filter((d) => d !== reading.dateKey)
                  : [...s.savedReadings, reading.dateKey];
                return s;
              });
              toast(saved ? 'Removed from saved readings' : 'Reading saved');
            }}>
              <Icon name="bookmark" size={18} /> {saved ? 'Saved' : 'Save reading'}
            </button>
            <button className="btn ghost" onClick={share}><Icon name="share" size={18} /> Share</button>
            <button className="btn ghost" onClick={() => {
              update((s) => {
                s.journal.unshift({
                  id: uid(), title: reading.headline, body: `${reading.prompt}\n\n`,
                  dateKey: new Date().toISOString().slice(0, 10),
                  createdAt: Date.now(), updatedAt: Date.now(), mood: 'Calm',
                  tags: ['daily reading'], favourite: false, linkedReading: reading.dateKey,
                });
                return s;
              });
              toast('Added to your journal');
              go('journal');
            }}><Icon name="journal" size={18} /> Add to journal</button>
          </div>
        </div>
        <div className="divider" />
        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
          <button className="text-btn icon-inline" onClick={() => setOffset(offset - 1)}><Icon name="back" size={16} /> Yesterday</button>
          <button className="text-btn" disabled={offset === 0} onClick={() => setOffset(0)}>Today</button>
          <button className="text-btn icon-inline" onClick={() => setOffset(offset + 1)}>Tomorrow <Icon name="next" size={16} /></button>
        </div>
        <p className="tiny muted" style={{ marginTop: 24 }}>
          Calculated from your birth chart and today’s transits, on this device.
          Astrology here is a tool for reflection, not prediction.
        </p>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="gemini-topbar">
        <div className="gemini-brand"><span className="gemini-spark"><Icon name="nakshatra" size={20} /></span>Orbit</div>
        <button onClick={() => go('profile')} aria-label="Profile and settings">
          <Face person={state.me} size={40} />
        </button>
      </div>
      <div className="date-line">{fmtDate(now)} · {kolla.year} {lang === 'ml' ? kolla.month.ml : kolla.month.en} {kolla.day}</div>
      <h1 className="hero-greeting gradient-text">{greeting}, {state.me.name}</h1>
      <p className="hero-question">
        {lang === 'ml' ? 'ഇന്ന് എന്താണ് അറിയേണ്ടത്?' : 'How can I help you today?'}
      </p>
      <div className="suggestion-row">
        <button className="suggestion" onClick={openVoice}>
          <i><Icon name="live" size={18} /></i>{lang === 'ml' ? 'താരയോട് സംസാരിക്കാം' : 'Talk to Thara'}
        </button>
        <button className="suggestion" onClick={() => go('panchangam')}>
          <i><Icon name="panchangam" size={18} /></i>{lang === 'ml' ? 'ഇന്നത്തെ പഞ്ചാംഗം' : "Today's Panchangam"}
        </button>
        <button className="suggestion" onClick={() => go('chart')}>
          <i><Icon name="jathakam" size={18} /></i>{lang === 'ml' ? 'എന്റെ ജാതകം' : 'My Jathakam'}
        </button>
        <button className="suggestion" onClick={() => go('bonds')}>
          <i><Icon name="porutham" size={18} /></i>{lang === 'ml' ? 'പൊരുത്തം നോക്കാം' : 'Check Porutham'}
        </button>
      </div>

      <div className="hero">
        <Suspense fallback={<HeroArt atmosphere={atmosphereNow(now)} />}>
          <GlassSun3D motion={state.prefs.motion}
            onLongPress={() => setInfluenceOpen(true)} />
        </Suspense>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center', margin: '2px 0 0' }}>
        Drag the glass · long-press for today’s main influence
      </p>

      <p className="label" style={{ marginTop: 6 }}>Daily reading</p>
      <h2 className="title" style={{ fontSize: 34, margin: '8px 0 10px' }}>{reading.headline}</h2>
      <p className="body" style={{ margin: '0 0 20px', maxWidth: 300 }}>{reading.summary}</p>
      <button className="btn" onClick={() => setDetail(true)}>Read more <Icon name="next" size={18} /></button>

      <PersonalSummaryCard state={state} go={go} compact />

      <div className="divider" style={{ margin: '30px 0 4px' }} />
      <button className="row" onClick={() => setMoonOpen(true)}>
<Icon name="moon" size={22} />
        <span className="grow">Moon in {reading.moonSign}</span>
        <span className="muted small">{reading.moonPhaseName}</span>
        <Icon name="next" size={20} />
      </button>

      <KeralaToday state={state} update={update} toast={toast} go={go} />

      <div className="section">
        <div className="section-head"><h3 className="h2">{lang === 'ml' ? 'ഇന്നത്തെ സ്വാധീനങ്ങൾ' : 'Today’s influences'}</h3></div>
        <p className="small muted" style={{ margin: '0 0 6px' }}>
          {lang === 'ml' ? 'ഇന്ന് ഗ്രഹങ്ങൾ നിങ്ങളുടെ ജാതകത്തെ എങ്ങനെ തൊടുന്നു എന്നത് (ഗോചാരം)'
            : 'How today’s grahas touch your birth chart (gocharam)'}
        </p>
        {reading.focus.map((f) => (
          <div key={f.label} style={{ padding: '16px 0', borderBottom: '1px solid var(--divider)' }}>
            <p style={{ margin: '0 0 6px', fontWeight: 500 }}>{f.label}</p>
            <p className="body muted" style={{ margin: 0 }}>{f.text}</p>
          </div>
        ))}
      </div>

      <div className="section">
        <div className="section-head"><h3 className="h2">{lang === 'ml' ? 'ഇന്ന് ഗ്രഹങ്ങൾ എവിടെ' : 'Planets today'}</h3></div>
        <p className="small muted" style={{ margin: '0 0 6px' }}>
          {lang === 'ml' ? 'ഗ്രഹങ്ങൾ ഇപ്പോൾ ആകാശത്ത് നിൽക്കുന്ന സ്ഥാനം'
            : 'Where the grahas actually are in the sky right now'}
        </p>
        {transits.slice(0, 7).map((p) => (
          <div className="kv" key={p.planet}>
            <span>{p.planet}{p.retrograde ? ' ℞' : ''}</span>
            <span className="muted">{formatDegree(p.longitude)}</span>
          </div>
        ))}
      </div>

      <div className="section card">
        <p className="label">Tomorrow</p>
        <h3 className="h2" style={{ margin: '8px 0' }}>{tomorrow.headline}</h3>
        <p className="body muted" style={{ margin: 0 }}>{tomorrow.summary}</p>
      </div>

      <div className="section">
        <div className="section-head"><h3 className="h2">Your week</h3></div>
        <p className="body muted">
          {state.prefs.plus
            ? 'Your Orbit Plus weekly overview is prepared from this week’s transits to your chart — the loudest contact sets the theme, the Moon sets the daily weather.'
            : 'Weekly and monthly overviews are part of Orbit Plus. Your daily reading stays free, always.'}
        </p>
        {!state.prefs.plus && (
          <button className="btn ghost" onClick={() => go('profile', 'plus')}><Icon name="premium" size={18} /> See Orbit Plus</button>
        )}
      </div>

      {influenceOpen && (
        <Sheet title="Today’s main influence" onClose={() => setInfluenceOpen(false)}>
          {reading.keyTransits.length > 0 ? (
            <>
              <p className="label">{reading.keyTransits[0].a} {reading.keyTransits[0].type} natal {reading.keyTransits[0].b} · orb {reading.keyTransits[0].orb}°</p>
              <p className="body" style={{ marginTop: 14 }}>{reading.focus[0].text}</p>
            </>
          ) : (
            <p className="body">No tight transits today — a quiet sky. {reading.focus[0].text}</p>
          )}
          <button className="btn wide" onClick={() => setInfluenceOpen(false)}>Done</button>
        </Sheet>
      )}
      {moonOpen && (
        <Sheet title={`Moon in ${reading.moonSign}`} onClose={() => setMoonOpen(false)}>
          <p className="body">{placementText(transits.find((p) => p.planet === 'Moon')!)}</p>
          <p className="body muted">
            Phase: {reading.moonPhaseName}. The Moon changes sign roughly every two and a half days,
            so this is weather, not climate — notice it, don’t obey it.
          </p>
          <button className="btn wide" onClick={() => setMoonOpen(false)}>Done</button>
        </Sheet>
      )}
    </div>
  );
}
