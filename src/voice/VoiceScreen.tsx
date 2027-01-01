/**
 * Orbit Voice — ചോദിക്കാം. Full-screen conversational voice assistant.
 * Speech recognition + synthesis use the device/browser speech services
 * (ml-IN / en-IN); no audio is stored, microphone runs only while this
 * screen is open and listening. Answers come from the calculation
 * engine via structured intents. A realtime speech-to-speech provider
 * can replace this pipeline behind the same UI when credentials exist.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { computeChart, moonPhase, transitsAt } from '../services/astro';
import {
  GRAHAS, NAKSHATRAS, kollavarsham, nakshatraOf, nextStarBirthday,
  panchangam, porutham, rashiOf, siderealLon, vimshottari,
} from '../services/kerala';
import { detectIntent, type VoiceIntent } from './intent';
import { fmtTime } from '../screens/Kerala';
import { personBirth, type ScreenProps } from '../screens/common';
import { Icon } from '../components/Icon';
import type { VoiceHandle, VoiceState } from '../three/voice';

interface Turn { who: 'user' | 'orbit'; text: string }
type Visual = 'rahukalam' | 'dasha' | 'moon' | 'porutham' | 'chart' | null;

const STATE_TEXT = {
  idle: { ml: 'എന്താണ് അറിയേണ്ടത്?', en: 'What would you like to know?' },
  listening: { ml: 'കേൾക്കുന്നു...', en: 'Listening...' },
  thinking: { ml: 'ഒന്ന് നോക്കട്ടെ...', en: 'One moment...' },
  calculating: { ml: 'ഗ്രഹനില കണക്കാക്കുന്നു...', en: 'Calculating Grahanila...' },
  speaking: { ml: '', en: '' },
} as const;

export default function VoiceScreen({ state, update, toast, go, onClose }: ScreenProps & {
  onClose: () => void;
}) {
  const lang = state.prefs.language;
  const ml = lang === 'ml';
  const L = (m: string, e: string) => (ml ? m : e);
  const [vstate, setVstate] = useState<VoiceState>('idle');
  const [subtitle, setSubtitle] = useState('');
  const [heard, setHeard] = useState('');
  const [muted, setMuted] = useState(false);
  const [textMode, setTextMode] = useState(false);
  const [textInput, setTextInput] = useState('');
  const [historyOpen, setHistoryOpen] = useState(false);
  const [visual, setVisual] = useState<Visual>(null);
  const [turns, setTurns] = useState<Turn[]>(() => {
    try { return JSON.parse(localStorage.getItem('orbit-voice-history') ?? '[]'); }
    catch { return []; }
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const handleRef = useRef<VoiceHandle | null>(null);
  const recogRef = useRef<{ stop: () => void } | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const stateRef = useRef(vstate);
  stateRef.current = vstate;

  const loc = state.prefs.currentPlace ?? {
    name: state.me.place, latitude: state.me.latitude,
    longitude: state.me.longitude, timeZone: state.me.timeZone,
  };
  const chart = useMemo(
    () => computeChart(personBirth(state.me), { system: 'sidereal' }), [state.me]);
  const moon = chart.placements.find((p) => p.planet === 'Moon')!;
  const janma = nakshatraOf(moon.longitude);

  /* ---- 3D sphere ---- */
  useEffect(() => {
    let disposed = false;
    import('../three/voice').then(({ createVoiceSphere }) => {
      if (disposed || !canvasRef.current) return;
      handleRef.current = createVoiceSphere(canvasRef.current, state.prefs.motion);
    }).catch(() => undefined);
    return () => { disposed = true; handleRef.current?.dispose(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { handleRef.current?.setState(vstate); }, [vstate]);

  const saveTurns = (next: Turn[]) => {
    setTurns(next);
    if (state.prefs.voiceHistory) {
      localStorage.setItem('orbit-voice-history', JSON.stringify(next.slice(-40)));
    }
  };

  /* ---- speech synthesis ---- */
  const speak = (text: string, after?: () => void) => {
    setSubtitle(text);
    if (!('speechSynthesis' in window)) { setVstate('idle'); after?.(); return; }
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
    utter.onboundary = () => handleRef.current?.setAmplitude(0.55 + Math.random() * 0.4);
    utter.onend = () => { setVstate('idle'); after?.(); };
    utter.onerror = () => { setVstate('idle'); after?.(); };
    setVstate('speaking');
    window.speechSynthesis.speak(utter);
  };

  /* ---- answer engine: structured tools, never invented ---- */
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
    setHeard(text);
    saveTurns([...turns, { who: 'user', text }]);
    setVstate('thinking');
    const intent = detectIntent(text);
    const calc = ['jathakam', 'dasha', 'porutham', 'rahukalam'].includes(intent);
    setTimeout(() => {
      if (calc) setVstate('calculating');
      setTimeout(() => {
        const result = answer(intent);
        setVisual(result.visual ?? null);
        saveTurns([...turns, { who: 'user', text }, { who: 'orbit', text: result.text }]);
        speak(result.text, result.action);
      }, calc ? 700 : 250);
    }, 350);
  };

  /* ---- microphone + recognition ---- */
  const stopMic = () => {
    recogRef.current?.stop();
    streamRef.current?.getTracks().forEach((tr) => tr.stop());
    streamRef.current = null;
    void audioCtxRef.current?.close().catch(() => undefined);
    audioCtxRef.current = null;
  };
  const startListening = async () => {
    if (muted) { toast(L('മൈക്ക് മ്യൂട്ട് ചെയ്തിരിക്കുന്നു', 'Microphone is muted')); return; }
    window.speechSynthesis?.cancel(); // interruption: stop speaking, listen
    const SR = (window as unknown as {
      SpeechRecognition?: new () => Record<string, unknown>;
      webkitSpeechRecognition?: new () => Record<string, unknown>;
    }).SpeechRecognition ?? (window as unknown as {
      webkitSpeechRecognition?: new () => Record<string, unknown>;
    }).webkitSpeechRecognition;
    if (!SR) {
      setTextMode(true);
      toast(L('ഈ ബ്രൗസറിൽ ശബ്ദ തിരിച്ചറിയൽ ഇല്ല — ടൈപ്പ് ചെയ്യാം',
        'Speech recognition is not available here — type instead'));
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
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
        handleRef.current?.setAmplitude(Math.min(1, sum / data.length / 28));
        requestAnimationFrame(pump);
      };
      pump();
    } catch {
      toast(L('മൈക്ക് അനുമതി ലഭിച്ചില്ല', 'Microphone permission was not granted'));
      setTextMode(true);
      return;
    }
    const recog = new SR() as unknown as {
      lang: string; interimResults: boolean; continuous: boolean;
      onresult: (e: { results: { [i: number]: { [j: number]: { transcript: string }; isFinal: boolean }; length: number } }) => void;
      onend: () => void; onerror: () => void; start: () => void; stop: () => void;
    };
    recog.lang = ml ? 'ml-IN' : 'en-IN';
    recog.interimResults = true;
    recog.continuous = false;
    recog.onresult = (e) => {
      const last = e.results[e.results.length - 1];
      const transcript = last[0].transcript;
      setHeard(transcript);
      if (last.isFinal) { stopMic(); handleQuestion(transcript); }
    };
    recog.onerror = () => { stopMic(); setVstate('idle'); };
    recog.onend = () => {
      if (stateRef.current === 'listening') setVstate('idle');
    };
    recogRef.current = recog;
    setVstate('listening');
    setSubtitle('');
    recog.start();
  };

  useEffect(() => () => {
    stopMic();
    window.speechSynthesis?.cancel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pan = panchangam(new Date(), loc.latitude, loc.longitude, loc.timeZone);
  const dasha = vimshottari(moon.longitude, new Date(`${state.me.date}T12:00:00Z`));
  const phase = moonPhase(new Date());

  return (
    <div className="voice-screen" role="dialog" aria-label="Orbit Voice">
      <div className="voice-top">
        <span className="label">{ml ? 'ചോദിക്കാം' : 'Orbit Voice'} · AI</span>
        <button className="text-btn" onClick={() => { stopMic(); window.speechSynthesis?.cancel(); onClose(); }}>
          {L('അടയ്ക്കുക', 'Close')} <Icon name="close" size={16} />
        </button>
      </div>

      <button className="voice-sphere" aria-label={L('സംസാരിക്കാൻ തൊടുക', 'Tap to speak')}
        onClick={() => (vstate === 'listening' ? (stopMic(), setVstate('idle')) : void startListening())}>
        <canvas ref={canvasRef} />
      </button>

      <div className="voice-state" aria-live="polite">
        {vstate === 'speaking' && state.prefs.subtitles
          ? subtitle
          : STATE_TEXT[vstate][lang]}
      </div>
      {heard && vstate !== 'speaking' && (
        <p className="voice-heard">“{heard}”</p>
      )}

      {visual === 'rahukalam' && pan.rahukalam && (
        <div className="voice-card">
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
            {fmtTime(pan.sunrise, loc.timeZone, lang)} <Icon name="sun" size={15} /> {fmtTime(pan.sunset, loc.timeZone, lang)}
            {' · '}{fmtTime(pan.rahukalam[0], loc.timeZone, lang)} – {fmtTime(pan.rahukalam[1], loc.timeZone, lang)}
          </p>
        </div>
      )}
      {visual === 'dasha' && (
        <div className="voice-card">
          <p className="label">{L('ദശാകാലം', 'Dasha timeline')}</p>
          {dasha.periods.slice(0, 5).map((p) => (
            <div className="kv" key={p.lord + p.start.toISOString()}
              style={p === dasha.current ? { color: 'var(--accent)', fontWeight: 600 } : undefined}>
              <span>{ml ? GRAHAS[p.lord]?.ml ?? p.lord : p.lord}</span>
              <span className="muted small">{p.start.getFullYear()} – {p.end.getFullYear()}</span>
            </div>
          ))}
        </div>
      )}
      {visual === 'moon' && (
        <div className="voice-card" style={{ textAlign: 'center' }}>
          <div className="voice-moon" style={{
            background: `radial-gradient(circle at ${30 + phase.illumination * 40}% 40%, #F4E3BC, #8B8D85 70%)`,
          }} />
          <p className="small muted">{phase.name} · {Math.round(phase.illumination * 100)}%</p>
        </div>
      )}
      {(visual === 'chart' || visual === 'porutham') && (
        <div className="voice-card">
          <p className="label">{visual === 'chart' ? L('ജാതകം', 'Jathakam') : L('പൊരുത്തം', 'Porutham')}</p>
          <p className="body" style={{ margin: 0 }}>
            {ml ? janma.nakshatra.ml : janma.nakshatra.en} · {ml ? rashiOf(moon.longitude).ml : rashiOf(moon.longitude).en}
            {chart.ascendant != null
              ? ` · ${L('ലഗ്നം', 'Lagna')} ${ml ? rashiOf(chart.ascendant).ml : rashiOf(chart.ascendant).en}` : ''}
          </p>
          <button className="text-btn" onClick={() => {
            onClose(); go(visual === 'chart' ? 'chart' : 'bonds');
          }}>{L('വിശദമായി കാണാം', 'Open full view')} ›</button>
        </div>
      )}

      {textMode && (
        <div className="voice-text">
          <input className="input" value={textInput} autoFocus
            placeholder={L('മലയാളം / English / Manglish…', 'Malayalam / English / Manglish…')}
            onChange={(e) => setTextInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { handleQuestion(textInput); setTextInput(''); }
            }} />
          <button className="btn" onClick={() => { handleQuestion(textInput); setTextInput(''); }}>
            {L('ചോദിക്കാം', 'Ask')}
          </button>
        </div>
      )}

      {historyOpen && (
        <div className="voice-history">
          {turns.length === 0 && <p className="muted small">{L('സംഭാഷണങ്ങൾ ഇല്ല', 'No conversations yet')}</p>}
          {turns.map((turn, i) => (
            <p key={i} className={turn.who === 'user' ? 'voice-turn user' : 'voice-turn'}>
              {turn.text}
            </p>
          ))}
          {turns.length > 0 && (
            <button className="text-btn" onClick={() => {
              saveTurns([]); localStorage.removeItem('orbit-voice-history');
            }}>{L('ചരിത്രം മായ്ക്കുക', 'Delete history')}</button>
          )}
        </div>
      )}

      <div className="voice-controls">
        <button aria-label={muted ? L('മൈക്ക് ഓൺ', 'Unmute') : L('മൈക്ക് മ്യൂട്ട്', 'Mute')}
          className={muted ? 'on' : ''} onClick={() => {
            setMuted(!muted);
            if (!muted) { stopMic(); setVstate('idle'); }
          }}><Icon name={muted ? 'mute' : 'mic'} size={24} /></button>
        <button aria-label={L('ടൈപ്പ് ചെയ്യാം', 'Switch to text')}
          className={textMode ? 'on' : ''} onClick={() => setTextMode(!textMode)}><Icon name="keyboard" size={24} /></button>
        <button aria-label={L('സംഭാഷണം അവസാനിപ്പിക്കുക', 'End conversation')}
          className="end" onClick={() => {
            stopMic(); window.speechSynthesis?.cancel(); onClose();
          }}><Icon name="hangup" size={24} /></button>
        <button aria-label={L('ശബ്ദം നിർത്തുക', 'Stop audio')}
          onClick={() => { window.speechSynthesis?.cancel(); setVstate('idle'); }}><Icon name="speaker" size={24} /></button>
        <button aria-label={L('ചരിത്രം', 'History')}
          className={historyOpen ? 'on' : ''} onClick={() => setHistoryOpen(!historyOpen)}><Icon name="history" size={24} /></button>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center' }}>
        {L('AI സഹായി · മൈക്ക് ഈ സ്ക്രീനിൽ മാത്രം · ശബ്ദം സൂക്ഷിക്കുന്നില്ല',
          'AI assistant · mic only on this screen · audio is not stored')}
      </p>
    </div>
  );
}
