import { useEffect, useRef, useState } from 'react';
import { useOrbitState } from './store';
import { IconBonds, IconChart, IconJournal, IconSun } from './components/art';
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

type Tab = 'today' | 'chart' | 'bonds' | 'journal' | 'profile';
const TABS: { id: Tab; label: string; Icon: (p: { size?: number }) => JSX.Element }[] = [
  { id: 'today', label: 'Today', Icon: IconSun },
  { id: 'chart', label: 'Chart', Icon: IconChart },
  { id: 'bonds', label: 'Bonds', Icon: IconBonds },
  { id: 'journal', label: 'Journal', Icon: IconJournal },
];

export default function App() {
  const { state, setState, update, clear } = useOrbitState();
  const [tab, setTab] = useState<Tab>(() => {
    const h = location.hash.replace('#/', '') as Tab;
    return ['today', 'chart', 'bonds', 'journal', 'profile'].includes(h) ? h : 'today';
  });
  const [sub, setSub] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  // cinematic launch: full on cold start, short on resume from background
  const [splash, setSplash] = useState<{ mode: 'full' | 'short'; key: number } | null>(
    () => (reducedMotion() ? null : { mode: 'full', key: 0 }));
  const hiddenAt = useRef<number | null>(null);
  const splashEnabled = state ? state.prefs.splash && state.prefs.motion && !state.prefs.reducedMotion : true;

  useEffect(() => {
    if (!splash) document.getElementById('static-splash')?.remove();
  }, [splash]);

  useEffect(() => {
    const onVis = () => {
      if (document.hidden) {
        hiddenAt.current = Date.now();
      } else if (hiddenAt.current && Date.now() - hiddenAt.current > 4000
        && splashEnabled && !reducedMotion()) {
        setSplash((s) => (s ? s : { mode: 'short', key: Date.now() }));
      }
      if (!document.hidden) hiddenAt.current = null;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [splashEnabled]);

  useEffect(() => {
    if (!toastMsg) return;
    const t = setTimeout(() => setToastMsg(null), 3200);
    return () => clearTimeout(t);
  }, [toastMsg]);

  const appearance = state?.prefs.appearance ?? 'dark';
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
      if (['today', 'chart', 'bonds', 'journal', 'profile'].includes(h)) setTab(h);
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

  const props = { state, update, toast, go };
  return (
    <div className="phone">
      {tab === 'today' && <div key="today" className="screen-enter"><Today {...props} /></div>}
      {tab === 'chart' && <div key="chart" className="screen-enter"><ChartScreen {...props} /></div>}
      {tab === 'bonds' && <div key="bonds" className="screen-enter"><Bonds {...props} /></div>}
      {tab === 'journal' && <div key="journal" className="screen-enter"><Journal {...props} /></div>}
      {tab === 'profile' && (
        <Profile key={sub ?? 'root'} {...props} sub={sub} clearAll={() => { clear(); go('today'); }} />
      )}
      <nav className="bottomnav" aria-label="Primary">
        {TABS.map(({ id, label, Icon }) => (
          <button key={id} className={`nav-item${tab === id ? ' active' : ''}`}
            aria-current={tab === id ? 'page' : undefined}
            onClick={() => go(id)}>
            <Icon size={25} />
            {label}
          </button>
        ))}
      </nav>
      {toastMsg && <div className="toast" role="status">{toastMsg}</div>}
      {splash && splashEnabled && (
        <SplashController key={splash.key} mode={splash.mode}
          birth={{ lat: state.me.latitude, lon: state.me.longitude }}
          target="today" onDone={() => setSplash(null)} />
      )}
    </div>
  );
}
