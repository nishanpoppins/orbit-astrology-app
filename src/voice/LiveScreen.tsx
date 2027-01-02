/**
 * Orbit Live — continuous conversational voice with Thara (താര).
 * Tap once, talk naturally: continuous recognition with auto-restart,
 * interruption (mic amplitude VAD cancels speech), live captions,
 * hold/mute/end, minimised pill, contextual visual panels.
 * Speech uses device/browser services (ml-IN/en-IN); a realtime
 * provider (Gemini Live / OpenAI Realtime over WebRTC with
 * server-issued short-lived tokens) can replace this pipeline.
 */
import { Component, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { computeChart, moonPhase, transitsAt } from '../services/astro';
import {
  GRAHAS, NAKSHATRAS, kollavarsham, nakshatraOf, nextStarBirthday,
  panchangam, porutham, rashiOf, siderealLon, vimshottari,
} from '../services/kerala';
import { detectIntent, type VoiceIntent } from './intent';
import { fmtTime } from '../screens/Kerala';
import { personBirth, type ScreenProps } from '../screens/common';
import { Icon } from '../components/Icon';
import type { FluidHandle, LiveState } from '../three/fluid';
import { LocalLiveClient, type LocalLiveState } from './localLive';

interface Turn { who: 'user' | 'orbit'; text: string }
type Visual = 'rahukalam' | 'dasha' | 'moon' | 'porutham' | 'chart' | null;

/** iOS Safari: holding a getUserMedia stream while webkitSpeechRecognition
 * runs can block recognition entirely, so on iOS we never open one. */
const IS_IOS = typeof navigator !== 'undefined' && (
  /iPad|iPhone|iPod/.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** Recognition errors that will not fix themselves by restarting. */
const FATAL_RECOG_ERRORS = new Set([
  'not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported',
]);
const MAX_RESTART_ATTEMPTS = 5;

type LiveProps = ScreenProps & {
  onClose: () => void;
  minimised: boolean;
  setMinimised: (v: boolean) => void;
};

/** A render crash inside Live must never blank the whole app: show the
 * title, a plain message, retry (remount) and a way back. */
class LiveBoundary extends Component<
  { lang: string; onClose: () => void; children: ReactNode },
  { failed: boolean; attempt: number }
> {
  state = { failed: false, attempt: 0 };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (!this.state.failed) {
      return <div key={this.state.attempt} style={{ display: 'contents' }}>{this.props.children}</div>;
    }
    const ml = this.props.lang === 'ml';
    return (
      <div className="live-screen" role="alertdialog" aria-label="Orbit Live">
        <div className="live-top">
          <span style={{ width: 44 }} />
          <div className="live-title">Orbit Live
            <span className="live-ai">AI · {ml ? 'താര' : 'Thara'}</span>
          </div>
          <span style={{ width: 44 }} />
        </div>
        <div className="live-centre">
          <p className="live-headline" style={{ fontSize: 30 }}>
            {ml ? 'എന്തോ തകരാറായി' : 'Something went wrong'}
          </p>
          <p className="live-sub">
            {ml ? 'Orbit Live തുറക്കാനായില്ല. വീണ്ടും ശ്രമിക്കാം, അല്ലെങ്കിൽ തിരികെ പോകാം.'
              : 'Orbit Live could not open. Try again, or go back.'}
          </p>
          <div style={{ display: 'grid', gap: 10, marginTop: 22, width: '100%', maxWidth: 400 }}>
            <button className="btn wide"
              onClick={() => this.setState((s) => ({ failed: false, attempt: s.attempt + 1 }))}>
              {ml ? 'വീണ്ടും ശ്രമിക്കാം' : 'Try again'}
            </button>
            <button className="btn ghost wide" onClick={this.props.onClose}>
              {ml ? 'തിരികെ app-ലേക്ക്' : 'Back to Orbit'}
            </button>
          </div>
        </div>
      </div>
    );
  }
}

export default function LiveScreen(props: LiveProps) {
  return (
    <LiveBoundary lang={props.state.prefs.language} onClose={props.onClose}>
      <LiveScreenInner {...props} />
    </LiveBoundary>
  );
}

function LiveScreenInner({ state, update, toast, go, onClose, minimised, setMinimised }: ScreenProps & {
  onClose: () => void;
  minimised: boolean;
  setMinimised: (v: boolean) => void;
}) {
  const lang = state.prefs.language;
  const ml = lang === 'ml';
  const L = (m: string, e: string) => (ml ? m : e);
  const [live, setLive] = useState<LiveState>('connecting');
  const [captions, setCaptions] = useState(state.prefs.subtitles);
  const [partial, setPartial] = useState('');
  const [spoken, setSpoken] = useState('');
  const [visual, setVisual] = useState<Visual>(null);
  const [ended, setEnded] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [cameraImg, setCameraImg] = useState<string | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [micError, setMicError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const fluidRef = useRef<FluidHandle | null>(null);
  const recogRef = useRef<{ start: () => void; stop: () => void } | null>(null);
  const utterRef = useRef<SpeechSynthesisUtterance | null>(null);
  // Device-session bookkeeping: whether recognition should be running,
  // a generation counter so stale recognisers cannot restart themselves,
  // and bounded restart backoff so failures surface instead of looping.
  const sessionWantedRef = useRef(false);
  const sessionGenRef = useRef(0);
  const restartTimerRef = useRef<number | null>(null);
  const restartAttemptsRef = useRef(0);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const liveRef = useRef(live);
  liveRef.current = live;
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const topicRef = useRef<string | null>(null);
  const interruptStreak = useRef(0);
  const fileRef = useRef<HTMLInputElement>(null);
  // Self-hosted mode: local RustVani server, zero paid APIs. Falls back
  // to on-device Thara only by explicit user choice (labelled in UI).
  const [mode, setMode] = useState<'local' | 'device'>(
    state.prefs.localVoiceEnabled ? 'local' : 'device');
  const [localStatus, setLocalStatus] = useState<LocalLiveState>('idle');
  const [reminderPending, setReminderPending] = useState<string | null>(null);
  const clientRef = useRef<LocalLiveClient | null>(null);
  const modeRef = useRef(mode); modeRef.current = mode;

  const loc = state.prefs.currentPlace ?? {
    name: state.me.place, latitude: state.me.latitude,
    longitude: state.me.longitude, timeZone: state.me.timeZone,
  };
  const chart = useMemo(
    () => computeChart(personBirth(state.me), { system: 'sidereal' }), [state.me]);
  const moon = chart.placements.find((p) => p.planet === 'Moon')!;
  const janma = nakshatraOf(moon.longitude);

  useEffect(() => {
    let disposed = false;
    import('../three/fluid').then(({ createFluidField }) => {
      if (disposed || !canvasRef.current) return;
      fluidRef.current = createFluidField(canvasRef.current);
      fluidRef.current.setDark(state.prefs.dark);
      fluidRef.current.setState(liveRef.current);
    }).catch(() => undefined);
    return () => { disposed = true; fluidRef.current?.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minimised]);
  useEffect(() => { fluidRef.current?.setState(live); }, [live]);
  useEffect(() => { fluidRef.current?.setDark(state.prefs.dark); }, [state.prefs.dark]);
  // iOS has no analyser stream (see IS_IOS), so while listening the
  // fluid gets a gentle ambient level only — not a claimed mic level.
  // Speaking amplitude still comes from speechSynthesis boundaries.
  useEffect(() => {
    if (!IS_IOS || live !== 'listening' || mode !== 'device') return;
    let tick = 0;
    const id = window.setInterval(() => {
      tick += 1;
      fluidRef.current?.setAmplitude(0.16 + 0.07 * Math.sin(tick / 3));
    }, 140);
    return () => window.clearInterval(id);
  }, [live, mode]);

  const pushTurn = (turn: Turn) => {
    const next = [...turnsRef.current, turn];
    turnsRef.current = next;
    setTurns(next);
    if (state.prefs.voiceHistory) {
      localStorage.setItem('orbit-voice-history', JSON.stringify(next.slice(-40)));
    }
  };

  const speak = (text: string, after?: () => void) => {
    setSpoken(text);
    pushTurn({ who: 'orbit', text });
    if (!('speechSynthesis' in window)) { setLive('listening'); after?.(); return; }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = ml ? 'ml-IN' : 'en-IN';
    utter.rate = state.prefs.voiceRate;
    const voices = window.speechSynthesis.getVoices();
    const pool = voices.filter((v) => v.lang.toLowerCase().startsWith(ml ? 'ml' : 'en'));
    const femaleHints = /female|woman|zira|samantha|veena|lekha|priya|ananya/i;
    const maleHints = /male|man|david|ravi|arjun|hemant/i;
    utter.voice = pool.find((v) => (state.prefs.voiceGender === 'female'
      ? femaleHints : maleHints).test(v.name)) ?? pool[0] ?? null;
    utter.onboundary = () => fluidRef.current?.setAmplitude(0.5 + Math.random() * 0.45);
    utter.onend = () => {
      if (utterRef.current === utter) utterRef.current = null;
      if (liveRef.current === 'speaking') setLive('listening');
      after?.();
    };
    utter.onerror = () => {
      if (utterRef.current === utter) utterRef.current = null;
      if (liveRef.current === 'speaking') setLive('listening');
    };
    setLive('speaking');
    // Keep a reference: iOS Safari can garbage-collect an unreferenced
    // utterance mid-speech and cut Thara off. resume() clears the
    // iOS "paused synthesis" bug before speaking.
    utterRef.current = utter;
    window.speechSynthesis.resume();
    window.speechSynthesis.speak(utter);
  };

  const answer = (intent: VoiceIntent): { text: string; visual?: Visual; action?: () => void } => {
    const now = new Date();
    const pan = panchangam(now, loc.latitude, loc.longitude, loc.timeZone);
    const dasha = vimshottari(moon.longitude, new Date(`${state.me.date}T12:00:00Z`));
    const star = ml ? janma.nakshatra.ml : janma.nakshatra.en;
    const graha = (g: string) => (ml ? GRAHAS[g]?.ml ?? g : g);
    switch (intent) {
      case 'greeting':
        return { text: L(`നമസ്കാരം ${state.me.name}. എന്താണ് അറിയേണ്ടത്?`,
          `Namaskaram ${state.me.name}. What would you like to know?`) };
      case 'janmaNakshatra':
        return { text: L(
          `നിങ്ങളുടെ നാൾ ${star} ആണ്, ${janma.pada}ാം പാദം. ജന്മരാശി ${rashiOf(moon.longitude).ml}.`,
          `Your birth star is ${star}, Pada ${janma.pada}. Janma Rashi ${rashiOf(moon.longitude).en}.`) };
      case 'jathakam':
        return {
          visual: 'chart',
          text: L(
            `തീർച്ചയായും. നാൾ ${star}, ജന്മരാശി ${rashiOf(moon.longitude).ml}${chart.ascendant != null ? `, ലഗ്നം ${rashiOf(chart.ascendant).ml}` : ''}. ഇപ്പോഴത്തെ ദശയെക്കുറിച്ചാണോ അറിയേണ്ടത്?`,
            `Of course. Star ${star}, Janma Rashi ${rashiOf(moon.longitude).en}${chart.ascendant != null ? `, Lagna ${rashiOf(chart.ascendant).en}` : ''}. Shall I explain your current dasha?`),
        };
      case 'dasha':
        return {
          visual: 'dasha',
          text: L(
            `ഒന്ന് നോക്കട്ടെ. ഇപ്പോൾ നടക്കുന്നത് ${graha(dasha.current.lord)}ദശയിൽ ${graha(dasha.currentAntar.lord)}ന്റെ അപഹാരമാണ്.`,
            `You are in ${dasha.current.lord} Mahadasha, ${dasha.currentAntar.lord} Antardasha.`),
        };
      case 'shaniDasha':
        return { text: dasha.current.lord === 'Saturn'
          ? L('അതെ, ഇപ്പോൾ ശനിദശയാണ് നടക്കുന്നത്.', 'Yes, you are in Shani dasha now.')
          : L(`അല്ല, ഇപ്പോൾ ${graha(dasha.current.lord)}ദശയാണ്.`, `No — it is ${dasha.current.lord} dasha now.`) };
      case 'vyazhamattam': {
        const j = siderealLon('Jupiter', now);
        return { text: L(
          `വ്യാഴം ഇപ്പോൾ ${rashiOf(j).ml} രാശിയിലാണ്. നിങ്ങളുടെ ജന്മരാശിയിൽ നിന്ന് കണക്കാക്കിയ ഗോചാരഫലം ജാതകത്തിൽ കാണാം.`,
          `Jupiter is in ${rashiOf(j).en} now. See your Jathakam for the Gochara reading.`) };
      }
      case 'rahukalam':
        return {
          visual: 'rahukalam',
          text: pan.rahukalam ? L(
            `${loc.name.split(',')[0]}യിലെ ഇന്നത്തെ രാഹുകാലം ${fmtTime(pan.rahukalam[0], loc.timeZone, lang)} മുതൽ ${fmtTime(pan.rahukalam[1], loc.timeZone, lang)} വരെയാണ്.`,
            `Today's Rahukalam in ${loc.name.split(',')[0]}: ${fmtTime(pan.rahukalam[0], loc.timeZone, lang)} to ${fmtTime(pan.rahukalam[1], loc.timeZone, lang)}.`)
            : L('ഇന്ന് രാഹുകാലം കണക്കാക്കാനായില്ല.', 'Rahukalam could not be calculated today.'),
        };
      case 'starBirthday': {
        const birthMonth = kollavarsham(new Date(`${state.me.date}T12:00:00+05:30`)).monthIndex;
        const next = nextStarBirthday(janma.index, birthMonth, now);
        const when = new Intl.DateTimeFormat(ml ? 'ml-IN' : 'en-IN',
          { day: 'numeric', month: 'long' }).format(next.date);
        return { text: L(`നിങ്ങളുടെ നക്ഷത്രപ്പിറന്നാൾ ${when} ആണ്.`,
          `Your Nakshatra birthday is ${when}.`) };
      }
      case 'porutham': {
        const person = state.people[0];
        if (!person) return { text: L('പൊരുത്തം നോക്കാൻ ആദ്യം ഒരാളെ ചേർക്കണം.',
          'Add a person first to check Porutham.') };
        const theirs = computeChart(personBirth(person), { system: 'sidereal' });
        const bIdx = nakshatraOf(
          theirs.placements.find((p) => p.planet === 'Moon')!.longitude).index;
        const factors = porutham(janma.index, bIdx);
        const good = factors.filter((f) => f.status === 'good').length;
        return {
          visual: 'porutham',
          text: L(
            `${star}യും ${NAKSHATRAS[bIdx].ml}യും തമ്മിൽ പത്തു ഘടകങ്ങളിൽ ${good} എണ്ണം അനുകൂലമാണ്. വിശദാംശങ്ങൾ പൊരുത്തത്തിൽ കാണാം.`,
            `${good} of 10 Porutham factors are favourable between ${star} and ${NAKSHATRAS[bIdx].en}.`),
        };
      }
      case 'todayReading':
        return { text: L(
          `ഇന്ന് ${NAKSHATRAS[pan.nakshatra.index].ml} നക്ഷത്രം, ${pan.tithi.ml}. കാര്യങ്ങൾ ആലോചിച്ച് തീരുമാനിക്കാൻ നല്ല ദിവസമാണ്.`,
          `Today is ${NAKSHATRAS[pan.nakshatra.index].en} nakshatra, ${pan.tithi.en}. A good day for considered decisions.`) };
      case 'tomorrowNakshatra': {
        const tmr = panchangam(new Date(now.getTime() + 864e5),
          loc.latitude, loc.longitude, loc.timeZone);
        return { text: L(`നാളത്തെ നക്ഷത്രം ${NAKSHATRAS[tmr.nakshatra.index].ml} ആണ്.`,
          `Tomorrow's nakshatra is ${NAKSHATRAS[tmr.nakshatra.index].en}.`) };
      }
      case 'moon': {
        const phase = moonPhase(now);
        return {
          visual: 'moon',
          text: L(
            `ചന്ദ്രൻ ഇപ്പോൾ ${pan.moonRashi.ml} രാശിയിൽ, ${Math.round(phase.illumination * 100)} ശതമാനം പ്രകാശത്തോടെ. അസ്തമയം ${fmtTime(pan.sunset, loc.timeZone, lang)}ന് ശേഷം കാണാം.`,
            `The Moon is in ${pan.moonRashi.en}, ${Math.round(phase.illumination * 100)}% illuminated. Look after sunset at ${fmtTime(pan.sunset, loc.timeZone, lang)}.`),
        };
      }
      case 'visiblePlanets': {
        const visible = transitsAt(now, 'tropical')
          .filter((p) => ['Venus', 'Mars', 'Jupiter', 'Saturn'].includes(p.planet))
          .map((p) => graha(p.planet)).join(', ');
        return { text: L(`ഇന്ന് ആകാശത്ത് പ്രധാന ഗ്രഹങ്ങൾ: ${visible}.`,
          `Planets in today's sky: ${visible}.`) };
      }
      case 'fullMoon': {
        let d = new Date(now);
        for (let i = 0; i < 32; i++) {
          d = new Date(now.getTime() + i * 864e5);
          if (panchangam(d, loc.latitude, loc.longitude, loc.timeZone).tithi.index === 14) break;
        }
        const when = new Intl.DateTimeFormat(ml ? 'ml-IN' : 'en-IN',
          { day: 'numeric', month: 'long' }).format(d);
        return { visual: 'moon', text: L(`ഈ മാസത്തെ പൗർണമി ${when} ആണ്.`,
          `This month's full moon is ${when}.`) };
      }
      case 'openJathakam':
        return { text: L('ജാതകം തുറക്കുന്നു.', 'Opening your Jathakam.'),
          action: () => { onClose(); go('chart'); } };
      case 'openPanchangam':
        return { text: L('ഇന്നത്തെ പഞ്ചാംഗം തുറക്കുന്നു.', "Opening today's Panchangam."),
          action: () => { onClose(); go('panchangam'); } };
      case 'openPorutham':
        return { text: L('പൊരുത്തം തുറക്കുന്നു.', 'Opening Porutham.'),
          action: () => { onClose(); go('bonds'); } };
      case 'openToday':
        return { text: L('ഇന്ന് തുറക്കുന്നു.', 'Opening Today.'),
          action: () => { onClose(); go('today'); } };
      case 'lightMode':
        return { text: L('ലൈറ്റ് മോഡിലേക്ക് മാറ്റി.', 'Switched to light mode.'),
          action: () => update((s) => { s.prefs.appearance = 'light'; s.prefs.dark = false; return s; }) };
      case 'darkMode':
        return { text: L('ഡാർക്ക് മോഡിലേക്ക് മാറ്റി.', 'Switched to dark mode.'),
          action: () => update((s) => { s.prefs.appearance = 'dark'; s.prefs.dark = true; return s; }) };
      case 'malayalamLang':
        return { text: 'മലയാളത്തിലേക്ക് മാറ്റി.',
          action: () => update((s) => { s.prefs.language = 'ml'; return s; }) };
      case 'englishLang':
        return { text: 'Switched to English.',
          action: () => update((s) => { s.prefs.language = 'en'; return s; }) };
      case 'reminder':
        return { text: L(
          'നക്ഷത്രപ്പിറന്നാൾ ഓർമ്മപ്പെടുത്തൽ തയ്യാറാക്കി. ക്രമീകരണങ്ങളിൽ ഉറപ്പാക്കാം.',
          'Reminder prepared — confirm it in settings.') };
      case 'addFamily':
        return { text: L('കുടുംബാംഗത്തെ ചേർക്കാൻ പൊരുത്തം തുറക്കുന്നു.',
          'Opening Porutham to add a family profile.'),
          action: () => { onClose(); go('bonds'); } };
      default:
        return { text: L(
          'അത് എനിക്ക് വ്യക്തമായില്ല. നാൾ, ദശ, രാഹുകാലം, പൊരുത്തം എന്നിവയെക്കുറിച്ച് ചോദിക്കാം.',
          "I didn't catch that. Ask about your star, dasha, Rahukalam or Porutham.") };
    }
  };

  const handleQuestion = (raw: string) => {
    const text = raw.trim();
    if (!text) return;
    if (modeRef.current === 'local' && clientRef.current) {
      setPartial('');
      pushTurn({ who: 'user', text });
      clientRef.current.sendText(text);
      return;
    }
    setPartial('');
    pushTurn({ who: 'user', text });
    let intent = detectIntent(text);
    // session context: "next month engane und?" after career → stay on topic
    if (intent === 'unknown' && topicRef.current
      && /(next|അടുത്ത|month|മാസം|year|വർഷം|engane|എങ്ങനെ)/i.test(text)) {
      intent = topicRef.current as VoiceIntent;
    }
    if (intent !== 'unknown') topicRef.current = intent;
    const calc = ['jathakam', 'dasha', 'porutham', 'rahukalam'].includes(intent);
    setLive('thinking');
    setTimeout(() => {
      if (calc) setLive('calculating');
      setTimeout(() => {
        if (liveRef.current === 'onHold' || liveRef.current === 'ended') return;
        const result = answer(intent);
        setVisual(result.visual ?? null);
        speak(result.text, result.action);
      }, calc ? 650 : 200);
    }, 300);
  };

  /* ---- continuous listening with interruption VAD ---- */
  const clearRestartTimer = () => {
    if (restartTimerRef.current != null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  };

  const stopAll = () => {
    sessionWantedRef.current = false;
    sessionGenRef.current += 1;
    clearRestartTimer();
    try { recogRef.current?.stop(); } catch { /* already stopped */ }
    recogRef.current = null;
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
    utterRef.current = null;
    window.speechSynthesis?.cancel();
  };

  /** Recognition failed in a way restarting cannot fix: stop the loop,
   * say so plainly, and open text mode so the user is never stuck. */
  const failMic = (message: string) => {
    sessionWantedRef.current = false;
    clearRestartTimer();
    try { recogRef.current?.stop(); } catch { /* already stopped */ }
    setPartial('');
    setLive('error');
    setMicError(message);
    setTextMode(true);
  };

  const micErrorMessage = (code: string): string => {
    switch (code) {
      case 'not-allowed':
        return L('മൈക്ക് അനുമതി ലഭിച്ചില്ല. Safari ക്രമീകരണങ്ങളിൽ ഈ സൈറ്റിന് മൈക്ക് അനുവദിച്ച് വീണ്ടും ശ്രമിക്കൂ. അതുവരെ ടൈപ്പ് ചെയ്ത് ചോദിക്കാം.',
          'Microphone permission was not granted. Allow the microphone for this site in Safari settings, then try again. You can type meanwhile.');
      case 'service-not-allowed':
      case 'language-not-supported':
        return L('ഈ ബ്രൗസറിൽ ശബ്ദ തിരിച്ചറിയൽ അനുവദിച്ചിട്ടില്ല. ടൈപ്പ് ചെയ്ത് ചോദിക്കാം, അല്ലെങ്കിൽ മൈക്ക് വീണ്ടും ശ്രമിക്കാം.',
          'Speech recognition is not allowed in this browser. You can type instead, or try the microphone again.');
      case 'audio-capture':
        return L('മൈക്ക് കണ്ടെത്താനായില്ല. മറ്റൊരു app മൈക്ക് ഉപയോഗിക്കുന്നുണ്ടോ എന്ന് നോക്കി വീണ്ടും ശ്രമിക്കൂ. അതുവരെ ടൈപ്പ് ചെയ്ത് ചോദിക്കാം.',
          'No microphone could be captured. Check no other app is using it, then try again. You can type meanwhile.');
      default:
        return L('ശബ്ദ തിരിച്ചറിയൽ പ്രതികരിക്കുന്നില്ല. ടൈപ്പ് ചെയ്ത് ചോദിക്കാം, അല്ലെങ്കിൽ മൈക്ക് വീണ്ടും ശ്രമിക്കാം.',
          'Speech recognition is not responding. You can type instead, or try the microphone again.');
    }
  };

  const startSession = async () => {
    // A fresh session supersedes any previous recogniser.
    sessionGenRef.current += 1;
    const gen = sessionGenRef.current;
    clearRestartTimer();
    try { recogRef.current?.stop(); } catch { /* already stopped */ }
    recogRef.current = null;
    sessionWantedRef.current = true;
    restartAttemptsRef.current = 0;
    setMicError(null);

    const SR = (window as unknown as {
      SpeechRecognition?: new () => Record<string, unknown>;
      webkitSpeechRecognition?: new () => Record<string, unknown>;
    }).SpeechRecognition ?? (window as unknown as {
      webkitSpeechRecognition?: new () => Record<string, unknown>;
    }).webkitSpeechRecognition;
    if (!SR) {
      failMic(L('ഈ ബ്രൗസറിൽ ശബ്ദ തിരിച്ചറിയൽ ഇല്ല — ടൈപ്പ് ചെയ്ത് ചോദിക്കാം.',
        'Speech recognition is unavailable in this browser — type instead.'));
      greet();
      return;
    }
    // Non-iOS only: analyser stream for amplitude + interruption VAD.
    // On iOS this stream can block webkitSpeechRecognition, so it is
    // never opened there and recog.start() below stays inside the
    // user-gesture call stack (no await before it).
    if (!IS_IOS && !streamRef.current) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true },
        });
        if (gen !== sessionGenRef.current) {
          stream.getTracks().forEach((tr) => tr.stop());
          return;
        }
        streamRef.current = stream;
        const ctx = new AudioContext();
        audioCtxRef.current = ctx;
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        ctx.createMediaStreamSource(stream).connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const pump = () => {
          if (!streamRef.current) return;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += Math.abs(v - 128);
          const amp = Math.min(1, sum / data.length / 26);
          fluidRef.current?.setAmplitude(amp);
          // intelligent interruption: sustained user voice while Thara speaks
          if (liveRef.current === 'speaking' && amp > 0.42) {
            interruptStreak.current += 1;
            if (interruptStreak.current > 7) {
              interruptStreak.current = 0;
              window.speechSynthesis?.cancel();
              setLive('interrupted');
              setTimeout(() => {
                if (liveRef.current === 'interrupted') setLive('listening');
              }, 350);
            }
          } else {
            interruptStreak.current = Math.max(0, interruptStreak.current - 1);
          }
          requestAnimationFrame(pump);
        };
        pump();
      } catch {
        if (gen !== sessionGenRef.current) return;
        failMic(micErrorMessage('not-allowed'));
        return;
      }
    }
    const recog = new SR() as unknown as {
      lang: string; interimResults: boolean; continuous: boolean;
      onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string }; isFinal: boolean }; length: number } }) => void;
      onstart: () => void;
      onend: () => void;
      onerror: (e: { error?: string }) => void;
      start: () => void; stop: () => void;
    };
    recog.lang = ml ? 'ml-IN' : 'en-IN';
    recog.interimResults = true;
    recog.continuous = true;

    const tryStart = (): boolean => {
      try {
        recog.start();
        return true;
      } catch {
        return false;
      }
    };
    const scheduleRestart = () => {
      if (gen !== sessionGenRef.current || !sessionWantedRef.current) return;
      clearRestartTimer();
      // Bounded exponential backoff: brief pause after a normal end,
      // longer after repeated failures, then surface the problem.
      const delay = Math.min(300 * 2 ** restartAttemptsRef.current, 4000);
      restartTimerRef.current = window.setTimeout(() => {
        restartTimerRef.current = null;
        if (gen !== sessionGenRef.current || !sessionWantedRef.current) return;
        if (!tryStart()) {
          restartAttemptsRef.current += 1;
          if (restartAttemptsRef.current > MAX_RESTART_ATTEMPTS) {
            failMic(micErrorMessage('network'));
          } else {
            scheduleRestart();
          }
        }
      }, delay);
    };

    recog.onstart = () => {
      if (gen !== sessionGenRef.current) return;
      if (liveRef.current === 'connecting' || liveRef.current === 'error') {
        setLive('listening');
      }
    };
    recog.onresult = (e) => {
      if (gen !== sessionGenRef.current) return;
      restartAttemptsRef.current = 0;
      const last = e.results[e.results.length - 1];
      const transcript = last[0].transcript;
      if (last.isFinal) {
        if (liveRef.current === 'speaking') window.speechSynthesis?.cancel();
        handleQuestion(transcript);
      } else {
        setPartial(transcript);
      }
    };
    recog.onerror = (e) => {
      if (gen !== sessionGenRef.current) return;
      const code = e?.error ?? 'unknown';
      if (FATAL_RECOG_ERRORS.has(code)) {
        failMic(micErrorMessage(code));
        return;
      }
      // Transient (no-speech / network / aborted): count it and let
      // onend restart with backoff; give up visibly after the cap.
      restartAttemptsRef.current += 1;
      if (restartAttemptsRef.current > MAX_RESTART_ATTEMPTS) {
        failMic(micErrorMessage(code));
      }
    };
    recog.onend = () => {
      if (gen !== sessionGenRef.current) return;
      // Continuous conversation: restart unless held/muted/ended/failed
      // (all of which clear sessionWantedRef before stopping).
      if (sessionWantedRef.current
        && !['onHold', 'muted', 'ended'].includes(liveRef.current)) {
        scheduleRestart();
      }
    };
    recogRef.current = recog;
    if (!tryStart()) {
      failMic(micErrorMessage('unknown'));
      return;
    }
    setLive('listening');
    greet();
  };

  /** Retry from a fresh user gesture (required by iOS Safari). */
  const retryMic = () => {
    setMicError(null);
    setLive('connecting');
    void startSession();
  };

  const greet = () => {
    const first = !localStorage.getItem('orbit-live-met-thara');
    localStorage.setItem('orbit-live-met-thara', '1');
    if (first) {
      speak(L('നമസ്കാരം, ഞാൻ താര, ഓർബിറ്റിന്റെ AI അസിസ്റ്റന്റാണ്. എന്താണ് അറിയേണ്ടത്?',
        "Namaskaram, I'm Thara, Orbit's AI assistant. What's on your mind?"));
    } else {
      setSpoken('');
    }
  };

  const connectLocal = async () => {
    setLocalStatus('connecting');
    setLive('connecting');
    const client = new LocalLiveClient();
    clientRef.current = client;
    const profile = {
      me: state.me, people: state.people,
      currentPlace: state.prefs.currentPlace, language: lang,
    };
    try {
      await client.connect(state.prefs.localVoiceUrl, state.prefs.localVoicePairing, profile, {
        language: ml ? 'ml-IN' : 'en-IN',
        voice: state.prefs.localVoiceSpeaker,
        speed: state.prefs.localVoiceSpeed,
        onState: (st) => {
          setLocalStatus(st);
          const map: Record<string, LiveState> = {
            connecting: 'connecting', connected: 'listening', listening: 'listening',
            thinking: 'thinking', speaking: 'speaking', interrupted: 'interrupted',
            muted: 'muted', onHold: 'onHold', reconnecting: 'reconnecting',
            disconnected: 'error', ended: 'ended', error: 'error', idle: 'idle',
          };
          setLive(map[st] ?? 'idle');
        },
        onTranscriptPartial: (t) => setPartial(t),
        onTranscriptFinal: (t) => { setPartial(''); pushTurn({ who: 'user', text: t }); },
        onAssistantText: (t) => { setSpoken(t); pushTurn({ who: 'orbit', text: t }); },
        onAmplitude: (mic, playback) =>
          fluidRef.current?.setAmplitude(Math.max(mic, playback)),
        onTool: (_name, phase) => { if (phase === 'started') setLive('calculating'); },
        onVisual: (v) => {
          if (['rahukalam', 'dasha', 'moon', 'chart', 'porutham'].includes(v.kind)) {
            setVisual(v.kind as Visual);
          } else if (v.kind === 'navigate' && typeof v.data?.screen === 'string') {
            onClose(); go(v.data.screen as never);
          } else if (v.kind === 'theme') {
            const dark = v.data?.appearance !== 'light';
            update((st) => { st.prefs.appearance = dark ? 'dark' : 'light'; st.prefs.dark = dark; return st; });
          } else if (v.kind === 'language') {
            update((st) => { st.prefs.language = v.data?.language === 'en' ? 'en' : 'ml'; return st; });
          } else if (v.kind === 'reminder.pending') {
            setReminderPending(String(v.data?.title ?? ''));
          }
        },
        onError: (_code, message) => toast(message),
      });
      greet();
    } catch {
      setLocalStatus('disconnected');
      setLive('error');
    }
  };

  useEffect(() => {
    if (modeRef.current === 'local') void connectLocal();
    else void startSession();
    const onVis = () => {
      if (document.hidden && liveRef.current !== 'ended') {
        window.speechSynthesis?.cancel();
        // Stop recognition too, or its restart loop spins in background.
        sessionWantedRef.current = false;
        clearRestartTimer();
        try { recogRef.current?.stop(); } catch { /* already stopped */ }
        setLive('onHold');
      }
    };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      stopAll();
      void clientRef.current?.end();
      clientRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleMute = () => {
    if (modeRef.current === 'local' && clientRef.current) {
      clientRef.current.setMuted(!clientRef.current.isMuted);
      return;
    }
    if (live === 'muted') {
      streamRef.current?.getAudioTracks().forEach((tr) => { tr.enabled = true; });
      sessionWantedRef.current = true;
      restartAttemptsRef.current = 0;
      setLive('listening');
      // Actually restart recognition (inside this tap gesture); if the
      // recogniser is gone or refuses, start a fresh session.
      let restarted = false;
      try { recogRef.current?.start(); restarted = !!recogRef.current; }
      catch { restarted = false; }
      if (!restarted) void startSession();
    } else {
      sessionWantedRef.current = false;
      clearRestartTimer();
      streamRef.current?.getAudioTracks().forEach((tr) => { tr.enabled = false; });
      try { recogRef.current?.stop(); } catch { /* already stopped */ }
      setPartial('');
      setLive('muted');
    }
  };
  const toggleHold = () => {
    if (modeRef.current === 'local' && clientRef.current) {
      if (clientRef.current.isHeld) clientRef.current.resume();
      else clientRef.current.hold();
      return;
    }
    if (live === 'onHold') {
      setLive('listening');
      void startSession();
    } else {
      window.speechSynthesis?.cancel();
      sessionWantedRef.current = false;
      clearRestartTimer();
      try { recogRef.current?.stop(); } catch { /* already stopped */ }
      setPartial('');
      setLive('onHold');
    }
  };
  const endSession = () => {
    if (modeRef.current === 'local') void clientRef.current?.end();
    sessionWantedRef.current = false;
    clearRestartTimer();
    setLive('ended');
    setTimeout(() => { stopAll(); setEnded(true); }, 650);
  };

  const pan = panchangam(new Date(), loc.latitude, loc.longitude, loc.timeZone);
  const dasha = vimshottari(moon.longitude, new Date(`${state.me.date}T12:00:00Z`));
  const phase = moonPhase(new Date());

  if (minimised && !ended) {
    return (
      <div className="live-pill" role="status" aria-label="Orbit Live">
        <span className={`live-dot ${live}`} />
        <span className="live-pill-label">Orbit Live</span>
        <button aria-label={live === 'muted' ? L('മൈക്ക് ഓൺ', 'Unmute') : L('മൈക്ക് മ്യൂട്ട്', 'Mute')}
          onClick={toggleMute}><Icon name={live === 'muted' ? 'mute' : 'mic'} size={20} /></button>
        <button aria-label={L('വലുതാക്കുക', 'Expand')} onClick={() => setMinimised(false)}><Icon name="expand" size={20} /></button>
        <button className="end" aria-label={L('അവസാനിപ്പിക്കുക', 'End')} onClick={endSession}><Icon name="hangup" size={20} /></button>
      </div>
    );
  }

  return (
    <div className={`live-screen${state.prefs.dark ? '' : ' light'}`} role="dialog" aria-label="Orbit Live">
      <div className="live-top">
        <button className="live-icon" aria-label={L('ചുരുക്കുക', 'Minimise')}
          onClick={() => setMinimised(true)}><Icon name="minimise" size={24} /></button>
        <div className="live-title">
          Orbit Live
          <span className="live-ai">AI · {L('താര', 'Thara')}</span>
        </div>
        <div style={{ display: 'flex', gap: 4 }}>
          <button className={`live-icon${captions ? ' on' : ''}`}
            aria-label={L('ക്യാപ്ഷൻ', 'Captions')} onClick={() => setCaptions(!captions)}><Icon name="captions" size={24} /></button>
          <button className="live-icon" aria-label={L('കൂടുതൽ', 'More options')}
            onClick={() => setTextMode(!textMode)}><Icon name="keyboard" size={24} /></button>
        </div>
      </div>

      <div className="live-centre">
        {!ended && turns.length === 0 && (
          <>
            <p className="live-headline">{L('എന്താണ് അറിയേണ്ടത്?', "What's on your mind?")}</p>
            <p className="live-sub">{L('സംസാരിച്ചോളൂ, ഞാൻ കേൾക്കുന്നുണ്ട്.',
              "Just talk — I'm listening.")}</p>
          </>
        )}
        {captions && !ended && (
          <div className="live-captions" aria-live="polite">
            {turns.slice(-4).map((turn, i) => (
              <p key={i} className={turn.who === 'user' ? 'cap user' : 'cap'}>{turn.text}</p>
            ))}
            {partial && <p className="cap partial">{partial}</p>}
            {!partial && live === 'speaking' && spoken && turns[turns.length - 1]?.text !== spoken && (
              <p className="cap">{spoken}</p>
            )}
          </div>
        )}
        {live === 'listening' && !ended && (
          <p className="live-sub" role="status"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
            <span className="live-dot listening" aria-hidden />
            {L('കേൾക്കുന്നു…', 'Listening…')}
          </p>
        )}
        {!captions && partial && !ended && (
          <p className="live-sub" aria-live="polite" style={{ opacity: 0.75 }}>{partial}</p>
        )}
        {live === 'connecting' && !ended && (
          <p className="live-sub" role="status">{L('ബന്ധിപ്പിക്കുന്നു…', 'Connecting…')}</p>
        )}
        {live === 'thinking' && <p className="live-sub">{L('ഒന്ന് നോക്കട്ടെ...', 'One moment...')}</p>}
        {live === 'calculating' && <p className="live-sub">{L('ഗ്രഹനില കണക്കാക്കുന്നു...', 'Calculating...')}</p>}
        {live === 'onHold' && <p className="live-sub">{L('താൽക്കാലികമായി നിർത്തി', 'On hold')}</p>}
        {live === 'muted' && <p className="live-sub">{L('മൈക്ക് മ്യൂട്ട്', 'Microphone muted')}</p>}

        {visual && !ended && (
          <div className="live-panel">
            <button className="live-panel-x" aria-label={L('അടയ്ക്കുക', 'Dismiss')}
              onClick={() => setVisual(null)}><Icon name="close" size={18} /></button>
            {visual === 'rahukalam' && pan.rahukalam && (
              <>
                <p className="label">{L('രാഹുകാലം', 'Rahukalam')} · {loc.name.split(',')[0]}</p>
                <div className="voice-timeline">
                  <i style={{
                    left: `${((pan.rahukalam[0].getTime() - (pan.sunrise?.getTime() ?? 0))
                      / ((pan.sunset?.getTime() ?? 1) - (pan.sunrise?.getTime() ?? 0))) * 100}%`,
                    width: `${((pan.rahukalam[1].getTime() - pan.rahukalam[0].getTime())
                      / ((pan.sunset?.getTime() ?? 1) - (pan.sunrise?.getTime() ?? 0))) * 100}%`,
                  }} />
                </div>
                <p className="small muted">
                  {fmtTime(pan.rahukalam[0], loc.timeZone, lang)} – {fmtTime(pan.rahukalam[1], loc.timeZone, lang)}
                </p>
              </>
            )}
            {visual === 'dasha' && (
              <>
                <p className="label">{L('ദശാകാലം', 'Dasha')}</p>
                {dasha.periods.slice(0, 4).map((p) => (
                  <div className="kv" key={p.lord + p.start.toISOString()}
                    style={p === dasha.current ? { color: 'var(--accent)', fontWeight: 600 } : undefined}>
                    <span>{ml ? GRAHAS[p.lord]?.ml ?? p.lord : p.lord}</span>
                    <span className="muted small">{p.start.getFullYear()} – {p.end.getFullYear()}</span>
                  </div>
                ))}
              </>
            )}
            {visual === 'moon' && (
              <div style={{ textAlign: 'center' }}>
                <div className="voice-moon" style={{
                  background: `radial-gradient(circle at ${30 + phase.illumination * 40}% 40%, #F4E3BC, #8B8D85 70%)`,
                }} />
                <p className="small muted">{phase.name} · {Math.round(phase.illumination * 100)}%</p>
              </div>
            )}
            {(visual === 'chart' || visual === 'porutham') && (
              <>
                <p className="label">{visual === 'chart' ? L('ജാതകം', 'Jathakam') : L('പൊരുത്തം', 'Porutham')}</p>
                <p className="body" style={{ margin: 0 }}>
                  {ml ? janma.nakshatra.ml : janma.nakshatra.en} · {ml ? rashiOf(moon.longitude).ml : rashiOf(moon.longitude).en}
                </p>
                <button className="text-btn" onClick={() => setMinimised(true)}>
                  {L('ചുരുക്കി app-ൽ കാണാം', 'Minimise and browse')} <Icon name="next" size={16} />
                </button>
              </>
            )}
          </div>
        )}

        {mode === 'device' && micError && !ended && (
          <div className="live-panel" role="alert">
            <p className="label">{L('മൈക്ക് പ്രവർത്തിക്കുന്നില്ല', 'Microphone not working')}</p>
            <p className="small muted">{micError}</p>
            <button className="btn wide" onClick={retryMic}>
              <Icon name="mic" size={18} /> {L('മൈക്ക് വീണ്ടും ശ്രമിക്കാം', 'Try microphone again')}
            </button>
          </div>
        )}
        {mode === 'local' && (localStatus === 'disconnected' || localStatus === 'error') && !ended && (
          <div className="live-panel" role="alert">
            <p className="label">{L('ലോക്കൽ സെർവർ ലഭ്യമല്ല', 'Local server unreachable')}</p>
            <p className="small muted">
              {L(`സ്വന്തം സെർവറിലെ താര (${state.prefs.localVoiceUrl}) കണക്ട് ആയില്ല. സെർവർ ഓടുന്നുണ്ടോ എന്ന് നോക്കൂ — paid API ഒന്നും ഉപയോഗിക്കുന്നില്ല.`,
                `Thara on your own server (${state.prefs.localVoiceUrl}) did not connect. Check the server is running — no paid API is used.`)}
            </p>
            <div style={{ display: 'grid', gap: 8 }}>
              <button className="btn wide" onClick={() => void connectLocal()}>
                {L('വീണ്ടും ശ്രമിക്കാം', 'Retry connection')}</button>
              <button className="btn ghost wide" onClick={() => {
                setMode('device'); modeRef.current = 'device';
                void clientRef.current?.end(); clientRef.current = null;
                void startSession();
              }}>{L('ഉപകരണത്തിലെ താര ഉപയോഗിക്കാം (on-device)', 'Use on-device Thara')}</button>
            </div>
          </div>
        )}
        {mode === 'local' && localStatus !== 'disconnected' && localStatus !== 'error' && !ended && (
          <p className="live-sub">{L('സ്വന്തം സെർവർ · self-hosted', 'Your server · self-hosted')}</p>
        )}
        {reminderPending !== null && (
          <div className="live-panel" role="alertdialog">
            <p className="label">{L('ഓർമ്മപ്പെടുത്തൽ', 'Reminder')}</p>
            <p className="small">{reminderPending}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => {
                setReminderPending(null);
                toast(L('ഓർമ്മപ്പെടുത്തൽ ഉറപ്പാക്കി', 'Reminder confirmed'));
              }}>{L('ഉറപ്പാക്കാം', 'Confirm')}</button>
              <button className="btn ghost" onClick={() => setReminderPending(null)}>
                {L('വേണ്ട', 'Cancel')}</button>
            </div>
          </div>
        )}
        {cameraImg && (
          <div className="live-panel">
            <button className="live-panel-x" aria-label={L('അടയ്ക്കുക', 'Dismiss')}
              onClick={() => setCameraImg(null)}><Icon name="close" size={18} /></button>
            <img src={cameraImg} alt={L('ജാതക ഫോട്ടോ', 'Horoscope photo')}
              style={{ width: '100%', borderRadius: 14 }} />
            <p className="small muted">
              {L('ഫോട്ടോ ലഭിച്ചു. വായിക്കാനാവുന്ന വിവരങ്ങൾ ഉറപ്പാക്കിയ ശേഷം മാത്രം ചേർക്കാം — OCR provider ബന്ധിപ്പിക്കുമ്പോൾ ഓട്ടോമാറ്റിക് വായന ലഭ്യമാകും.',
                'Photo received. Details are only saved after your confirmation — automatic reading arrives with the OCR provider.')}
            </p>
          </div>
        )}

        {ended && (
          <div className="live-summary">
            <p className="live-headline" style={{ fontSize: 30 }}>
              {L('സംഭാഷണം അവസാനിച്ചു', 'Conversation ended')}
            </p>
            <p className="live-sub">
              {turns.filter((t) => t.who === 'user').length} {L('ചോദ്യങ്ങൾ', 'questions')}
            </p>
            <div style={{ display: 'grid', gap: 10, marginTop: 18, width: '100%' }}>
              <button className="btn wide" onClick={onClose}><Icon name="back" size={18} /> {L('തിരികെ app-ലേക്ക്', 'Back to Orbit')}</button>
              <button className="btn ghost wide" onClick={() => {
                localStorage.removeItem('orbit-voice-history');
                setTurns([]); turnsRef.current = [];
                toast(L('സംഭാഷണം മായ്ച്ചു', 'Conversation deleted'));
              }}><Icon name="delete" size={18} /> {L('സംഭാഷണം മായ്ക്കുക', 'Delete conversation')}</button>
            </div>
          </div>
        )}

        {textMode && !ended && (
          <div className="voice-text">
            <input className="input" value={textInput} autoFocus
              placeholder={L('മലയാളം / English / Manglish…', 'Malayalam / English / Manglish…')}
              onChange={(e) => setTextInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') { handleQuestion(textInput); setTextInput(''); }
              }} />
            <button className="btn" onClick={() => { handleQuestion(textInput); setTextInput(''); }}>
              <Icon name="send" size={18} /> {L('ചോദിക്കാം', 'Ask')}
            </button>
          </div>
        )}
      </div>

      <canvas ref={canvasRef} className="live-fluid" aria-hidden />
      <input ref={fileRef} type="file" accept="image/*" capture="environment" hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          const reader = new FileReader();
          reader.onload = () => setCameraImg(String(reader.result));
          reader.readAsDataURL(file);
        }} />

      {!ended && (
        <div className="live-controls">
          <button className={`live-ctl mic${live === 'muted' ? ' off' : ''}`}
            aria-label={live === 'muted' ? L('മൈക്ക് ഓൺ', 'Unmute') : L('മൈക്ക് മ്യൂട്ട്', 'Mute')}
            onClick={toggleMute}><Icon name={live === 'muted' ? 'mute' : 'mic'} size={28} /></button>
          <button className="live-ctl hold"
            aria-label={live === 'onHold' ? L('തുടരുക', 'Resume') : L('നിർത്തുക', 'Hold')}
            onClick={toggleHold}><Icon name={live === 'onHold' ? 'resume' : 'hold'} size={28} /></button>
          <button className="live-ctl camera"
            aria-label={L('ജാതകം കാണിക്കാം', 'Show a horoscope photo')}
            onClick={() => fileRef.current?.click()}><Icon name="camera" size={28} /></button>
          <button className="live-ctl end"
            aria-label={L('സംഭാഷണം അവസാനിപ്പിക്കുക', 'End conversation')}
            onClick={endSession}><Icon name="hangup" size={28} /></button>
        </div>
      )}
    </div>
  );
}
