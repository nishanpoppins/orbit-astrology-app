import { testLocalVoiceConnection } from '../voice/localLive';
import { useState } from 'react';
import { computeChart, formatDegree } from '../services/astro';
import { resolveDark, type Appearance } from '../theme/theme';
import { OrbArt, Wordmark } from '../components/art';
import { Icon } from '../components/Icon';
import {
  Face, NavRow, PersonForm, Sheet, SubHeader, ToggleRow,
  downloadJSON, personBirth, type ScreenProps,
} from './common';

export default function Profile({ state, update, toast, go, sub, clearAll }: ScreenProps & {
  sub: string | null; clearAll: () => void;
}) {
  const [page, setPage] = useState<string | null>(sub);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [plan, setPlan] = useState<'monthly' | 'annual'>('annual');
  const back = () => (page ? setPage(null) : go('today'));
  const chart = computeChart(personBirth(state.me), { system: state.prefs.system });
  const sun = chart.placements[0]; const moon = chart.placements[1];

  if (page === 'appearance') {
    const p = state.prefs;
    const setPref = (patch: Partial<typeof p>) => update((s) => { s.prefs = { ...s.prefs, ...patch }; return s; });
    const options: { id: Appearance; name: string; sub: string; cls: string }[] = [
      { id: 'dark', name: 'Dark', sub: 'Default', cls: 'mini-dark' },
      { id: 'light', name: 'Light', sub: 'Warm ivory', cls: 'mini-light' },
      { id: 'system', name: 'System', sub: 'Follow device', cls: 'mini-system' },
    ];
    return (
      <div className="screen">
        <SubHeader title="Appearance" onBack={back} />
        <p className="small muted" style={{ margin: 0 }}>
          Dark is Orbit's signature. Your choice applies instantly everywhere —
          screens, glass, splash — and is remembered on this device.
        </p>
        <div className="appearance-grid" role="radiogroup" aria-label="Appearance">
          {options.map((o) => (
            <button key={o.id} role="radio" aria-checked={p.appearance === o.id}
              className={`appearance-option${p.appearance === o.id ? ' selected' : ''}`}
              onClick={() => setPref({ appearance: o.id, dark: resolveDark(o.id) })}>
              {p.appearance === o.id && <span className="check"><Icon name="check" size={13} /></span>}
              <span className={`mini-preview ${o.cls}`} style={{ display: 'block' }}>
                <span className="mp-date">SATURDAY</span>
                <span className="mp-title" style={{ display: 'block' }}>Good morning</span>
                <span className="mp-sphere" style={{ display: 'block' }} />
                <span className="mp-line" style={{ display: 'block', width: '82%' }} />
                <span className="mp-line" style={{ display: 'block', width: '58%' }} />
                <span className="mp-btn" style={{ display: 'block' }} />
              </span>
              <span className="name" style={{ display: 'block' }}>{o.name}</span>
              <span className="sub" style={{ display: 'block' }}>{o.sub}</span>
            </button>
          ))}
        </div>
        <div className="section" style={{ marginTop: 26 }}>
          <p className="label">Experience</p>
          <ToggleRow icon="orbit" label="Launch animation" sub="Solar system to your dashboard on open"
            on={p.splash} onChange={(v) => setPref({ splash: v })} />
          <ToggleRow icon="cube" label="Interactive 3D effects" sub="Glass responds to touch, idle motion"
            on={p.motion} onChange={(v) => setPref({ motion: v })} />
          <ToggleRow icon="motion" label="Device tilt effects" sub="Reflections follow your phone"
            on={p.tilt} onChange={async (v) => {
              setPref({ tilt: v });
              if (v) {
                const { requestTiltPermission } = await import('../three/core');
                const ok = await requestTiltPermission();
                toast(ok ? 'Tilt on' : 'Tilt permission not granted on this device');
              }
            }} />
          <ToggleRow icon="hold" label="Reduced motion" sub="Calm, still interface"
            on={p.reducedMotion} onChange={(v) => setPref({ reducedMotion: v })} />
          <ToggleRow icon="speaker" label="Haptic feedback" sub="Gentle taps on the glass"
            on={p.haptics} onChange={(v) => setPref({ haptics: v })} />
        </div>
      </div>
    );
  }

  if (page === 'birth') {
    return (
      <div className="screen">
        <SubHeader title="Birth details" onBack={back} />
        <PersonForm initial={state.me} saveLabel="Save & recalculate"
          onSave={(p) => {
            update((s) => { s.me = p; return s; });
            toast('Chart recalculated'); setPage(null);
          }} />
      </div>
    );
  }

  if (page === 'chart-settings') {
    const p = state.prefs;
    const setPref = (patch: Partial<typeof p>) => update((s) => { s.prefs = { ...s.prefs, ...patch }; return s; });
    return (
      <div className="screen">
        <SubHeader title="Chart settings" onBack={back} />
        <p className="label">Zodiac system</p>
        <div className="chip-row" style={{ margin: '12px 0 8px' }}>
          <button className={`chip${p.system === 'tropical' ? ' on' : ''}`}
            onClick={() => setPref({ system: 'tropical' })}>Western tropical</button>
          <button className={`chip${p.system === 'sidereal' ? ' on' : ''}`}
            onClick={() => setPref({ system: 'sidereal' })}>Sidereal · Lahiri</button>
        </div>
        <p className="small muted">
          {p.system === 'sidereal'
            ? `Sidereal longitudes subtract the Lahiri ayanamsa (${chart.ayanamsa.toFixed(2)}° at your birth), as used in Vedic astrology. Interpretations update everywhere.`
            : 'Tropical longitudes are measured from the March equinox, as in Western astrology.'}
        </p>
        <p className="label" style={{ marginTop: 30 }}>House system</p>
        <div className="chip-row" style={{ margin: '12px 0' }}>
          {(['whole', 'equal', 'porphyry'] as const).map((h) => (
            <button key={h} className={`chip${p.houseSystem === h ? ' on' : ''}`}
              onClick={() => setPref({ houseSystem: h })}>
              {h === 'whole' ? 'Whole sign' : h[0].toUpperCase() + h.slice(1)}
            </button>
          ))}
        </div>
        <ToggleRow icon="compass" label="Show degrees" on={p.showDegrees}
          onChange={(v) => setPref({ showDegrees: v })} />
        <ToggleRow icon="constellation" label="Show aspect lines" on={p.showAspects}
          onChange={(v) => setPref({ showAspects: v })} />
      </div>
    );
  }

  if (page === 'plus') {
    const monthly = import.meta.env.VITE_ORBIT_PLUS_MONTHLY_INR ?? '299';
    const annual = import.meta.env.VITE_ORBIT_PLUS_ANNUAL_INR ?? '1999';
    return (
      <div className="screen">
        <SubHeader title="Orbit Plus" onBack={back} />
        <div style={{ width: 130, margin: '6px auto' }}><OrbArt seed={0} /></div>
        <h1 className="title" style={{ textAlign: 'center' }}>A little more<br />understanding.</h1>
        <p className="body muted" style={{ textAlign: 'center' }}>
          Detailed daily readings, unlimited bonds, advanced chart analysis,
          weekly & monthly insights and a transit calendar.
        </p>
        <div style={{ display: 'grid', gap: 12, margin: '28px 0' }}>
          <button className={`plan-card${plan === 'annual' ? ' on' : ''}`} onClick={() => setPlan('annual')}>
            <strong>Annual</strong> <span className="muted">· best value</span>
            <div className="h2" style={{ marginTop: 6 }}>₹{annual}<span className="small muted"> / year</span></div>
          </button>
          <button className={`plan-card${plan === 'monthly' ? ' on' : ''}`} onClick={() => setPlan('monthly')}>
            <strong>Monthly</strong>
            <div className="h2" style={{ marginTop: 6 }}>₹{monthly}<span className="small muted"> / month</span></div>
          </button>
        </div>
        {state.prefs.plus ? (
          <>
            <p className="body" style={{ textAlign: 'center' }}>
              <Icon name="success" size={18} /> Orbit Plus is active ({state.prefs.plusPlan}, sandbox).
            </p>
            <button className="btn ghost wide" onClick={() => {
              update((s) => { s.prefs.plus = false; s.prefs.plusPlan = null; return s; });
              toast('Subscription cancelled (sandbox)');
            }}>Cancel subscription</button>
          </>
        ) : (
          <>
            <button className="btn wide" onClick={() => {
              update((s) => { s.prefs.plus = true; s.prefs.plusPlan = plan; return s; });
              toast('Welcome to Orbit Plus (sandbox purchase)');
            }}>Start Orbit Plus — sandbox</button>
            <button className="text-btn" style={{ display: 'block', margin: '8px auto 0' }}
              onClick={() => toast('No previous purchase found on this device')}>
              Restore purchases
            </button>
          </>
        )}
        <p className="tiny muted" style={{ textAlign: 'center', marginTop: 18 }}>
          No countdowns, no pressure. In production this screen is backed by
          RevenueCat / App Store & Play billing; here it runs in sandbox mode.
          Free forever: daily reading, basic chart, one bond, journal.
        </p>
      </div>
    );
  }

  if (page === 'legal' || page === 'help') {
    return (
      <div className="screen">
        <SubHeader title={page === 'help' ? 'Help & support' : 'Terms & privacy'} onBack={back} />
        {page === 'help' ? (
          <>
            <p className="body"><strong>Is my chart real?</strong><br />
              Yes — positions are calculated from orbital elements on your device.
              Accuracy is arc-minutes to a few tenths of a degree; see the project
              docs for the engine’s limits.</p>
            <p className="body"><strong>Where is my journal?</strong><br />
              On this device, unless you connect Supabase sync. It is never sent to
              an AI service.</p>
            <p className="body"><strong>Support</strong><br />
              Write to support@orbit.example — replace with your real address before launch.</p>
          </>
        ) : (
          <>
            <p className="body">Orbit presents astrology as a tool for personal reflection
              and entertainment. It does not provide medical, financial or legal advice,
              and readings are not deterministic predictions.</p>
            <p className="body">Your birth details, bonds and journal are stored locally by
              default. If you enable Supabase sync, row-level security restricts every
              row to your account. You can export or delete everything at any time from
              this screen.</p>
            <p className="body muted">Template text — have counsel review before public launch.</p>
          </>
        )}
      </div>
    );
  }

  const p = state.prefs;
  const setPref = (patch: Partial<typeof p>) => update((s) => { s.prefs = { ...s.prefs, ...patch }; return s; });

  return (
    <div className="screen">
      <SubHeader title="Profile" onBack={back} />
      <div style={{ textAlign: 'center', marginBottom: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'center' }}><Face person={state.me} size={88} /></div>
        <h1 className="h2" style={{ fontSize: 32, margin: '14px 0 4px' }}>{state.me.name}</h1>
        <p className="small muted" style={{ margin: 0 }}>
          {state.email || 'Guest account'} · {sun.sign} Sun · {moon.sign} Moon
        </p>
        <p className="tiny muted">
          Born {state.me.date}{state.me.time ? ` · ${state.me.time}` : ''} · {state.me.place}
          {' '}· Sun {formatDegree(sun.longitude)}
        </p>
      </div>

      <NavRow icon="profile" label="Edit birth details" onClick={() => setPage('birth')} />
      <NavRow icon="sky" label="Astrology system" value={p.system === 'sidereal' ? 'Sidereal · Lahiri' : 'Western tropical'}
        onClick={() => setPage('chart-settings')} />
      <NavRow icon="premium" label="Orbit Plus" value={p.plus ? `Active · ${p.plusPlan}` : 'Free plan'}
        onClick={() => setPage('plus')} />

      <div className="section" style={{ marginTop: 28 }}>
        <p className="label">Preferences</p>
        <ToggleRow icon="notification" label="Daily reading notification" sub="A gentle morning nudge"
          on={p.notifications} onChange={async (v) => {
            if (v && 'Notification' in window) {
              const perm = await Notification.requestPermission();
              if (perm !== 'granted') { toast('Notifications are blocked in this browser'); return; }
              new Notification('Orbit', { body: 'Your daily reading is ready.' });
            }
            setPref({ notifications: v });
          }} />
        <NavRow icon="theme" label="Appearance"
          value={p.appearance === 'dark' ? 'Dark' : p.appearance === 'light' ? 'Light' : 'System'}
          onClick={() => setPage('appearance')} />
        <div className="section" style={{ marginTop: 28 }}>
          <p className="label">{p.language === 'ml' ? 'ശബ്ദവും ഭാഷയും' : 'Voice & Language'}</p>
          <div className="row">
            <span className="row-icon"><Icon name="headset" size={22} /></span>
            <span className="grow" style={{ fontSize: 16 }}>{p.language === 'ml' ? 'ശബ്ദം' : 'Voice'}</span>
            <span className="chip-row">
              <button className={`chip${p.voiceGender === 'female' ? ' on' : ''}`}
                onClick={() => setPref({ voiceGender: 'female' })}>
                {p.language === 'ml' ? 'സ്ത്രീ ശബ്ദം' : 'Female'}</button>
              <button className={`chip${p.voiceGender === 'male' ? ' on' : ''}`}
                onClick={() => setPref({ voiceGender: 'male' })}>
                {p.language === 'ml' ? 'പുരുഷ ശബ്ദം' : 'Male'}</button>
            </span>
          </div>
          <div className="row">
            <span className="grow" style={{ fontSize: 16 }}>{p.language === 'ml' ? 'വേഗത' : 'Speaking speed'}</span>
            <input type="range" min="0.7" max="1.3" step="0.05" value={p.voiceRate}
              aria-label="Speaking speed"
              onChange={(e) => setPref({ voiceRate: Number(e.target.value) })} />
          </div>
          <button className="text-btn" onClick={() => {
            if (!('speechSynthesis' in window)) { toast('Voice preview unavailable here'); return; }
            const u = new SpeechSynthesisUtterance(p.language === 'ml'
              ? 'നമസ്കാരം, ഞാൻ ഓർബിറ്റ്. എന്താണ് അറിയേണ്ടത്?'
              : 'Namaskaram, I am Orbit. What would you like to know?');
            u.lang = p.language === 'ml' ? 'ml-IN' : 'en-IN';
            u.rate = p.voiceRate;
            window.speechSynthesis.speak(u);
          }}><Icon name="speaker" size={16} /> {p.language === 'ml' ? 'ശബ്ദം കേൾക്കാം' : 'Voice preview'}</button>
          <ToggleRow icon="captions" label={p.language === 'ml' ? 'തത്സമയ സബ്ടൈറ്റിൽ' : 'Live subtitles'}
            on={p.subtitles} onChange={(v) => setPref({ subtitles: v })} />
          <ToggleRow icon="mic" label={p.language === 'ml' ? 'ഫ്ലോട്ടിംഗ് മൈക്ക്' : 'Floating microphone'}
            on={p.floatingMic} onChange={(v) => setPref({ floatingMic: v })} />
          <ToggleRow icon="history" label={p.language === 'ml' ? 'സംഭാഷണ ചരിത്രം' : 'Conversation history'}
            sub={p.language === 'ml' ? 'ഈ ഉപകരണത്തിൽ മാത്രം' : 'On this device only'}
            on={p.voiceHistory} onChange={(v) => setPref({ voiceHistory: v })} />
          <button className="text-btn" onClick={() => {
            localStorage.removeItem('orbit-voice-history');
            toast(p.language === 'ml' ? 'സംഭാഷണങ്ങൾ മായ്ച്ചു' : 'Conversations deleted');
          }}><Icon name="delete" size={16} /> {p.language === 'ml' ? 'സംഭാഷണങ്ങൾ മായ്ക്കുക' : 'Delete conversations'}</button>
          <ToggleRow icon="live" label={p.language === 'ml' ? 'സ്വന്തം സെർവറിലെ താര' : 'Thara on my server'}
            sub={p.language === 'ml' ? 'Self-hosted · paid API ഇല്ല' : 'Self-hosted · zero paid APIs'}
            on={p.localVoiceEnabled} onChange={(v) => setPref({ localVoiceEnabled: v })} />
          {p.localVoiceEnabled && (
            <div style={{ display: 'grid', gap: 10, padding: '4px 0 8px' }}>
              <input className="input" value={p.localVoiceUrl} aria-label="Local voice server URL"
                placeholder="http://127.0.0.1:8080"
                onChange={(e) => setPref({ localVoiceUrl: e.target.value })} />
              <input className="input" value={p.localVoicePairing} aria-label="Pairing code"
                placeholder={p.language === 'ml' ? 'Pairing code' : 'Pairing code'}
                onChange={(e) => setPref({ localVoicePairing: e.target.value })} />
              <span className="chip-row">
                {(['Anjali', 'Anju', 'Harish'] as const).map((name) => (
                  <button key={name} className={`chip${p.localVoiceSpeaker === name ? ' on' : ''}`}
                    onClick={() => setPref({ localVoiceSpeaker: name })}>{name}</button>
                ))}
              </span>
              <div className="row">
                <span className="grow" style={{ fontSize: 16 }}>
                  {p.language === 'ml' ? 'ശബ്ദ വേഗത' : 'Voice speed'}</span>
                <input type="range" min="0.7" max="1.3" step="0.05" value={p.localVoiceSpeed}
                  aria-label="Local voice speed"
                  onChange={(e) => setPref({ localVoiceSpeed: Number(e.target.value) })} />
              </div>
              <button className="text-btn" onClick={async () => {
                const r = await testLocalVoiceConnection(p.localVoiceUrl);
                toast(r.ok
                  ? (p.language === 'ml' ? 'സെർവർ കണക്ട് ആയി' : 'Server connected')
                  : `${p.language === 'ml' ? 'കണക്ട് ആയില്ല' : 'Not connected'}: ${r.detail}`);
              }}><Icon name="check" size={16} /> {p.language === 'ml' ? 'കണക്ഷൻ പരിശോധിക്കാം' : 'Test connection'}</button>
            </div>
          )}
        </div>
        <ToggleRow icon="lock" label="Journal lock" sub="Require unlock to open Journal"
          on={p.journalLock} onChange={(v) => setPref({ journalLock: v })} />
        <ToggleRow icon="motion" label="3D motion & device tilt" sub="Glass responds to touch and tilt"
          on={p.motion} onChange={async (v) => {
            setPref({ motion: v });
            if (v) {
              const { requestTiltPermission } = await import('../three/core');
              const ok = await requestTiltPermission();
              toast(ok ? 'Motion on — tilt your phone over the glass'
                : 'Motion on — tilt permission not granted on this device');
            }
          }} />
        <ToggleRow icon="cube" label="Interactive 3D chart" sub="Off shows the minimal 2D chart"
          on={p.chart3d} onChange={(v) => setPref({ chart3d: v })} />
        <ToggleRow icon="orbit" label="Launch animation" sub="Solar system to your dashboard on open"
          on={p.splash} onChange={(v) => setPref({ splash: v })} />
        <div className="row">
          <span className="row-icon"><Icon name="language" size={22} /></span>
          <span className="grow" style={{ fontSize: 16 }}>ഭാഷ / Language</span>
          <span className="chip-row">
            <button className={`chip${p.language === 'ml' ? ' on' : ''}`}
              onClick={() => setPref({ language: 'ml' })}>മലയാളം</button>
            <button className={`chip${p.language === 'en' ? ' on' : ''}`}
              onClick={() => setPref({ language: 'en' })}>English</button>
          </span>
        </div>
        <NavRow icon="journal" label={p.language === 'ml' ? 'ഡയറി' : 'Journal'}
          sub={p.language === 'ml' ? 'നിങ്ങളുടെ കുറിപ്പുകൾ' : 'Your reflections'}
          onClick={() => go('journal')} />
      </div>

      <div className="section" style={{ marginTop: 28 }}>
        <p className="label">Your data</p>
        <NavRow icon="download" label="Export account data" sub="Profile, bonds, journal, preferences (JSON)"
          onClick={() => { downloadJSON('orbit-export.json', state); toast('Export downloaded'); }} />
        <NavRow icon="help" label="Help & support" onClick={() => setPage('help')} />
        <NavRow icon="privacy" label="Terms & privacy" onClick={() => setPage('legal')} />
      </div>

      <div style={{ display: 'grid', gap: 12, marginTop: 34 }}>
        <button className="btn ghost wide" onClick={() => { toast('Signed out — data stays on this device'); clearAll(); }}>
          <Icon name="logout" size={18} /> Sign out
        </button>
        <button className="btn ghost wide" style={{ color: 'var(--accent)' }}
          onClick={() => setConfirmDelete(true)}>
          <Icon name="delete" size={18} /> Delete account & all data
        </button>
      </div>
      <p style={{ textAlign: 'center', marginTop: 30 }}><Wordmark size={20} /></p>

      {confirmDelete && (
        <Sheet title="Delete everything?" onClose={() => setConfirmDelete(false)}>
          <p className="body">Your profile, bonds, journal and preferences on this device
            will be permanently deleted. Export first if you want a copy.</p>
          <button className="btn wide" style={{ background: 'var(--accent)' }}
            onClick={() => { setConfirmDelete(false); clearAll(); toast('All local data deleted'); }}>
            Yes, delete everything
          </button>
          <button className="btn ghost wide" style={{ marginTop: 10 }}
            onClick={() => setConfirmDelete(false)}>Keep my data</button>
        </Sheet>
      )}
    </div>
  );
}
