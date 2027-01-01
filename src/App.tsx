import { useEffect, useRef, useState } from 'react';
import { useOrbitState } from './store';
import { Icon, type IconName } from './components/Icon';
import { t } from './i18n';
import PanchangamScreen from './screens/Kerala';
import LiveScreen from './voice/LiveScreen';
import Today from './screens/Today';
import ChartScreen from './screens/ChartScreen';
import Bonds from './screens/Bonds';
import Journal from './screens/Journal';
import Profile from './screens/Profile';
import Onboarding from './screens/Onboarding';
import { SplashController } from './components/SplashController';
import { applyTheme } from './theme/theme';

const reducedMotion = () =>
  typeof matchMedia !== 'undefined'
  && matchMedia('(prefers-reduced-motion: reduce)').matches;

type Tab = 'today' | 'chart' | 'bonds' | 'journal' | 'profile' | 'panchangam';
const TABS: { id: Tab; labelKey: 'today' | 'jathakam' | 'porutham' | 'panchangam'; icon: IconName }[] = [
  { id: 'today', labelKey: 'today', icon: 'today' },
  { id: 'chart', labelKey: 'jathakam', icon: 'jathakam' },
  { id: 'bonds', labelKey: 'porutham', icon: 'porutham' },
  { id: 'panchangam', labelKey: 'panchangam', icon: 'panchangam' },
];

export default function App() {
  const { state, setState, update, clear } = useOrbitState();
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.replace('#/', '') as Tab;
    return ['today', 'chart', 'bonds', 'journal', 'profile', 'panchangam'].includes(h) ? h : 'today';
  });
  const [sub, setSub] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  // Cinematic splash ONLY on a true cold launch (app killed from recents
  // and reopened). sessionStorage survives reload/back/resume within the
  // same app session and clears when the app is killed, so returning via
  // back or switching back from another app never replays the splash.
  const [splash, setSplash] = useState<{ mode: 'full' | 'short'; key: number } | null>(
    () => {
      if (reducedMotion()) return null;
      try {
        if (sessionStorage.getItem('orbit-launched')) return null;
        sessionStorage.setItem('orbit-launched', '1');
      } catch { /* storage unavailable: still show once */ }
      return { mode: 'full', key: 0 };
    });
  const [voiceOpen, setVoiceOpen] = useState(false);
  const [liveMinimised, setLiveMinimised] = useState(false);
  const splashEnabled = state ? state.prefs.splash && state.prefs.motion && !state.prefs.reducedMotion : true;

  useEffect(() => {
    if (!splash) document.getElementById('static-splash')?.remove();
  }, [splash]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const appearance = state?.prefs.appearance ?? 'dark';
  useEffect(() => {
    if (state) document.documentElement.lang = state.prefs.language;
  }, [state?.prefs.language]);
  useEffect(() => {
    const apply = () => {
      const dark = applyTheme(appearance);
      import('./three/core').then((core) => {
        core.setThreeTheme(dark);
        core.setTiltEnabled(state?.prefs.tilt ?? true);
        core.setHapticsEnabled(state?.prefs.haptics ?? true);
        core.setReducedMotionOverride(state?.prefs.reducedMotion ?? false);
      }).catch(() => { /* 3D chunk optional */ });
    };
    apply();
    if (appearance !== 'system') return;
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [appearance, state?.prefs.tilt, state?.prefs.haptics, state?.prefs.reducedMotion]);

  useEffect(() => {
    const onHash = () => {
      const h = location.hash.replace('#/', '') as Tab;
      if (['today', 'chart', 'bonds', 'journal', 'profile', 'panchangam'].includes(h)) setTab(h);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  const go = (next: string, nextSub?: string) => {
    setTab(next as Tab);
    setSub(nextSub ?? null);
    location.hash = `/${next}`;
    window.scrollTo({ top: 0 });
  };
  const toast = (m: string) => setToastMsg(m);

  if (!state) {
    return (
      <div className="phone">
        <Onboarding toast={toast} onDone={(s) => { setState(s); go('today'); }} />
        {toastMsg && <div className="toast">{toastMsg}</div>}
        {splash && (
          <SplashController key={splash.key} mode={splash.mode} birth={null}
            target="welcome" onDone={() => setSplash(null)} />
        )}
      </div>
    );
  }

  const props = { state, update, toast, go, openVoice: () => { setVoiceOpen(true); setLiveMinimised(false); } };
  return (
    <div className="phone">
      {tab === 'today' && <div key="today" className="screen-enter"><Today {...props} /></div>}
      {tab === 'chart' && <div key="chart" className="screen-enter"><ChartScreen {...props} /></div>}
      {tab === 'bonds' && <div key="bonds" className="screen-enter"><Bonds {...props} /></div>}
      {tab === 'journal' && <div key="journal" className="screen-enter"><Journal {...props} /></div>}
      {tab === 'panchangam' && <div key="panchangam" className="screen-enter"><PanchangamScreen {...props} /></div>}
      {tab === 'profile' && (
        <Profile key={sub ?? 'root'} {...props} sub={sub} clearAll={() => { clear(); go('today'); }} />
      )}
      {!voiceOpen && (
        <form className="command-bar" onSubmit={(e) => {
          e.preventDefault();
          setVoiceOpen(true); setLiveMinimised(false);
        }}>
          <input aria-label={state.prefs.language === 'ml' ? 'താരയോട് ചോദിക്കാം' : 'Ask Thara'}
            placeholder={state.prefs.language === 'ml' ? 'താരയോട് ചോദിക്കാം…' : 'Ask Thara…'} />
          <button type="button" className="command-btn" aria-label="Camera"
            onClick={() => { setVoiceOpen(true); setLiveMinimised(false); }}><Icon name="camera" size={22} /></button>
          <button type="submit" className="command-btn live" aria-label="Orbit Live"><Icon name="live" size={22} /></button>
        </form>
      )}
      <nav className="bottomnav" aria-label="Primary">
        {TABS.map(({ id, labelKey, icon }) => (
          <button key={id} className={`nav-item${tab === id ? ' active' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => go(id)}>
            <Icon name={icon} size={24} />
            {t(state.prefs.language, labelKey)}
          </button>
        ))}
      </nav>
      {state.prefs.floatingMic && !voiceOpen && (
        <button className="floating-mic" aria-label="Orbit Voice"
          onClick={() => setVoiceOpen(true)}><Icon name="mic" size={26} /></button>
      )}
      {voiceOpen && (
        <LiveScreen {...props} minimised={liveMinimised}
          setMinimised={setLiveMinimised}
          onClose={() => { setVoiceOpen(false); setLiveMinimised(false); }} />
      )}
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      {splash && splashEnabled && (
        <SplashController key={splash.key} mode={splash.mode}
          birth={{ lat: state.me.latitude, lon: state.me.longitude }}
          target="today" onDone={() => setSplash(null)} />
      )}
    </div>
  );
}
