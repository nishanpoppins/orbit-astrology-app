/**
 * Kerala sections: Today's Panchangam details, Tonight's sky (astronomy),
 * Ask Orbit (rule-based answers from verified calculations, labelled AI),
 * Nakshatra detail sheet, and the full Panchangam screen.
 */
import { useMemo, useState } from 'react';
import { computeChart, moonPhase, transitsAt } from '../services/astro';
import {
  GRAHAS, NAKSHATRAS, RASHIS, kollavarsham, nakshatraOf, nextStarBirthday,
  panchangam, rashiOf, siderealLon, vimshottari, type Lang,
} from '../services/kerala';
import { t } from '../i18n';
import { Sheet, personBirth, type ScreenProps } from './common';
import { Icon, type IconName } from '../components/Icon';
import { GlossRow, PlainHead, TermLabel } from '../components/Gloss';
import type { TermKey } from '../services/glossary';

export const fmtTime = (d: Date | null, tz: string, lang: Lang) => d
  ? new Intl.DateTimeFormat(lang === 'ml' ? 'ml-IN' : 'en-IN',
    { timeZone: tz, hour: 'numeric', minute: '2-digit' }).format(d)
  : '—';

function useKerala(state: ScreenProps['state']) {
  const lang = state.prefs.language;
  const loc = state.prefs.currentPlace ?? {
    name: state.me.place, latitude: state.me.latitude,
    longitude: state.me.longitude, timeZone: state.me.timeZone,
  };
  const now = new Date();
  const chart = useMemo(
    () => computeChart(personBirth(state.me), { system: 'sidereal' }),
    [state.me],
  );
  const moon = chart.placements.find((p) => p.planet === 'Moon')!;
  const janma = nakshatraOf(moon.longitude);
  const pan = useMemo(
    () => panchangam(now, loc.latitude, loc.longitude, loc.timeZone),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loc.latitude, loc.longitude, loc.timeZone, now.toDateString()],
  );
  return { lang, loc, now, chart, moon, janma, pan };
}

export function NakshatraSheet({ index, lang, onClose }: {
  index: number; lang: Lang; onClose: () => void;
}) {
  const n = NAKSHATRAS[index];
  const ml = lang === 'ml';
  const rashis = [0, 1, 2, 3].map((pada) =>
    rashiOf(index * (360 / 27) + pada * (360 / 108) + 0.1));
  return (
    <Sheet title={ml ? n.ml : n.en} onClose={onClose}>
      <p className="body muted">
        {n.sanskrit} · {ml ? 'ചിഹ്നം' : 'Symbol'}: {ml ? n.symbolMl : n.symbol}
      </p>
      <div className="kv"><span>{ml ? 'നക്ഷത്രാധിപൻ' : 'Ruling graha'}</span>
        <span>{ml ? GRAHAS[n.lord]?.ml ?? n.lord : n.lord}</span></div>
      <GlossRow term="ganam" label={ml ? 'ഗണം' : 'Gana'} lang={lang} value={n.gana} />
      <GlossRow term="yoni" label={ml ? 'യോനി' : 'Yoni'} lang={lang} value={n.yoni} />
      <div className="kv"><span>{ml ? 'പാദരാശികൾ' : 'Pada Rashis'}</span>
        <span>{rashis.map((r) => (ml ? r.ml : r.en)).join(' · ')}</span></div>
      <p className="body" style={{ marginTop: 16 }}>
        {ml
          ? `${n.ml} നക്ഷത്രം രാശിചക്രത്തിൽ ${(index * 13.333).toFixed(1)}° മുതൽ ${((index + 1) * 13.333).toFixed(1)}° വരെയാണ്. ജനിച്ച സമയത്ത് ചന്ദ്രൻ ഈ ഭാഗത്തായിരുന്നെങ്കിൽ അതാണ് ജന്മനക്ഷത്രം.`
          : `${n.en} spans ${(index * 13.333).toFixed(1)}°–${((index + 1) * 13.333).toFixed(1)}° of the sidereal zodiac. If the Moon was here at birth, this is the Janmanakshatram.`}
      </p>
      <p className="small muted">
        {ml ? 'ജ്യോതിശ്ശാസ്ത്രപരമായി: ചന്ദ്രന്റെ സഞ്ചാരപഥത്തിലെ 27 തുല്യ ഭാഗങ്ങളിൽ ഒന്ന്.'
          : 'Astronomically: one of 27 equal divisions of the Moon’s path.'}
      </p>
    </Sheet>
  );
}

export function KeralaToday({ state, go }: ScreenProps) {
  const { lang, loc, now, janma, pan, moon } = useKerala(state);
  const ml = lang === 'ml';
  const [starOpen, setStarOpen] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const phase = moonPhase(now);
  const visible = transitsAt(now, 'tropical')
    .filter((p) => ['Venus', 'Mars', 'Jupiter', 'Saturn', 'Mercury'].includes(p.planet));
  const birthMonth = kollavarsham(
    new Date(`${state.me.date}T12:00:00+05:30`)).monthIndex;
  const starBday = nextStarBirthday(janma.index, birthMonth, now);
  const rows: [string, string, TermKey?][] = [
    [t(lang, 'todaysNakshatra'),
      `${ml ? NAKSHATRAS[pan.nakshatra.index].ml : NAKSHATRAS[pan.nakshatra.index].en} · ${fmtTime(pan.nakshatra.endsAt, loc.timeZone, lang)} ${ml ? 'വരെ' : 'until'}`, 'todaysNakshatra'],
    [t(lang, 'tithi'), `${ml ? pan.tithi.ml : pan.tithi.en} (${ml ? pan.tithi.pakshaMl : pan.tithi.pakshaEn})`, 'tithi'],
    [t(lang, 'malayalamMonth'),
      `${pan.kollavarsham.year} ${ml ? pan.kollavarsham.month.ml : pan.kollavarsham.month.en} ${pan.kollavarsham.day}`, 'kollavarsham'],
    [t(lang, 'sunrise'), fmtTime(pan.sunrise, loc.timeZone, lang)],
    [t(lang, 'sunset'), fmtTime(pan.sunset, loc.timeZone, lang)],
    [t(lang, 'rahukalam'),
      pan.rahukalam ? `${fmtTime(pan.rahukalam[0], loc.timeZone, lang)} – ${fmtTime(pan.rahukalam[1], loc.timeZone, lang)}` : '—', 'rahukalam'],
    [t(lang, 'moonRashi'), ml ? pan.moonRashi.ml : pan.moonRashi.en, 'rashi'],
    [t(lang, 'starBirthday'),
      new Intl.DateTimeFormat(ml ? 'ml-IN' : 'en-IN', { day: 'numeric', month: 'long' }).format(starBday.date), 'nakshatraBirthday'],
  ];
  return (
    <>
      <div className="section">
        <p className="label">{t(lang, 'dailyReading')}</p>
        <button className="row" onClick={() => setStarOpen(true)}>
          <span className="grow">
            <span className="h2">{ml ? janma.nakshatra.ml : janma.nakshatra.en}</span>
            <span className="muted small"> · {t(lang, 'janmaNakshatra')}</span>
          </span>
          <Icon name="next" size={20} />
        </button>
        <p className="body muted">
          {ml
            ? 'ഇന്നത്തെ ദിവസം കാര്യങ്ങൾ ആലോചിച്ച് തീരുമാനിക്കാൻ മാറ്റിവയ്ക്കാം. അടുത്തുള്ളവരുമായി സംസാരിക്കാൻ കുറച്ച് സമയം കണ്ടെത്തൂ.'
            : 'A day to decide slowly and make time for the people close to you.'}
        </p>
      </div>

      <div className="section">
        <PlainHead title={t(lang, 'todaysDetails')}
          sub={ml ? 'ഇന്നത്തെ പഞ്ചാംഗം ലളിതമായി — ഓരോ വാക്കിനും അർത്ഥം താഴെ കൊടുത്തിട്ടുണ്ട്'
            : "Today's panchangam in simple words — every term explained below it"} />
        {rows.map(([k, v, term]) => term
          ? <GlossRow key={k} term={term} label={k} lang={lang} value={v} />
          : <div className="kv" key={k}><span className="muted">{k}</span><span>{v}</span></div>)}
        <p className="tiny muted">{loc.name}</p>
      </div>

      <div className="section card">
        <p className="label">{t(lang, 'tonightSky')} · {ml ? 'ജ്യോതിശ്ശാസ്ത്രം' : 'Astronomy'}</p>
        <div className="kv"><span>{ml ? 'ചന്ദ്രൻ' : 'Moon'}</span>
          <span>{phase.name} · {Math.round(phase.illumination * 100)}%</span></div>
        <div className="kv"><span>{ml ? 'കാണാവുന്ന ഗ്രഹങ്ങൾ' : 'Planets in the sky'}</span>
          <span>{visible.map((p) => (ml ? GRAHAS[p.planet]?.ml ?? p.planet : p.planet)).join(' · ')}</span></div>
        <p className="tiny muted">
          {ml ? 'കണക്കാക്കിയ ആകാശവിവരങ്ങൾ; ജ്യോതിഷ വ്യാഖ്യാനത്തിൽ നിന്ന് വേറിട്ട്.'
            : 'Calculated sky facts, kept separate from astrological interpretation.'}
        </p>
      </div>

      <div className="section" style={{ display: 'grid', gap: 12 }}>
        <button className="btn wide" onClick={() => setAskOpen(true)}>
          <Icon name="chat" size={18} /> {t(lang, 'askOrbit')} — {ml ? 'നാളിനെക്കുറിച്ച് ചോദിക്കാം' : 'ask about your star'}
        </button>
        <button className="btn ghost wide" onClick={() => go('journal')}>
          <Icon name="journal" size={18} /> {ml ? 'ഡയറി തുറക്കാം' : 'Open journal'}
        </button>
      </div>

      {starOpen && <NakshatraSheet index={janma.index} lang={lang} onClose={() => setStarOpen(false)} />}
      {askOpen && (
        <AskOrbit state={state} onClose={() => setAskOpen(false)}
          janmaIdx={janma.index} moonLon={moon.longitude} pan={pan} loc={loc} />
      )}
    </>
  );
}

function AskOrbit({ state, onClose, janmaIdx, moonLon, pan, loc }: {
  state: ScreenProps['state']; onClose: () => void;
  janmaIdx: number; moonLon: number;
  pan: ReturnType<typeof panchangam>;
  loc: { timeZone: string };
}) {
  const lang = state.prefs.language;
  const ml = lang === 'ml';
  const [q, setQ] = useState('');
  const [answer, setAnswer] = useState('');
  const dasha = vimshottari(moonLon, new Date(`${state.me.date}T12:00:00Z`));
  const ask = (raw: string) => {
    const s = raw.toLowerCase();
    const star = NAKSHATRAS[janmaIdx];
    if (/naal|nakshatra|star|നാൾ|നക്ഷത്ര/.test(s) && !/birthday|pirannal|പിറന്നാൾ/.test(s)) {
      setAnswer(ml
        ? `നിങ്ങളുടെ ജന്മനക്ഷത്രം ${star.ml} ആണ്. നക്ഷത്രാധിപൻ ${GRAHAS[star.lord]?.ml ?? star.lord}, ഗണം ${star.gana}.`
        : `Your Janmanakshatram is ${star.en} (${star.sanskrit}), ruled by ${star.lord}, ${star.gana} gana.`);
    } else if (/dasha|ദശ/.test(s)) {
      setAnswer(ml
        ? `ഇപ്പോൾ ${GRAHAS[dasha.current.lord]?.ml ?? dasha.current.lord} മഹാദശയാണ്, ${GRAHAS[dasha.currentAntar.lord]?.ml ?? dasha.currentAntar.lord} അപഹാരം നടക്കുന്നു.`
        : `You are in ${dasha.current.lord} Mahadasha, ${dasha.currentAntar.lord} Antardasha.`);
    } else if (/rahukalam|രാഹുകാലം/.test(s)) {
      setAnswer(pan.rahukalam
        ? (ml
          ? `ഇന്നത്തെ രാഹുകാലം ${fmtTime(pan.rahukalam[0], loc.timeZone, lang)} മുതൽ ${fmtTime(pan.rahukalam[1], loc.timeZone, lang)} വരെ.`
          : `Today's Rahukalam: ${fmtTime(pan.rahukalam[0], loc.timeZone, lang)} – ${fmtTime(pan.rahukalam[1], loc.timeZone, lang)}.`)
        : '—');
    } else if (/lagna|ലഗ്നം/.test(s)) {
      const chart = computeChart(personBirth(state.me), { system: 'sidereal' });
      setAnswer(chart.ascendant != null
        ? (ml ? `നിങ്ങളുടെ ലഗ്നം ${rashiOf(chart.ascendant).ml} ആണ്.`
          : `Your Lagna is ${rashiOf(chart.ascendant).en}.`)
        : (ml ? 'ജനനസമയം ഇല്ലാത്തതിനാൽ ലഗ്നം കണക്കാക്കാനാവില്ല.'
          : 'Without a birth time, Lagna cannot be calculated.'));
    } else if (/vyazha|jupiter|വ്യാഴ/.test(s)) {
      const j = siderealLon('Jupiter', new Date());
      setAnswer(ml
        ? `വ്യാഴം ഇപ്പോൾ ${rashiOf(j).ml} രാശിയിലാണ്. ഒരു രാശിയിൽ നിന്ന് മറ്റൊന്നിലേക്ക് വ്യാഴം മാറുന്നതാണ് വ്യാഴമാറ്റം.`
        : `Jupiter is currently in ${rashiOf(j).en}. Vyazhamattam is Jupiter changing Rashi.`);
    } else {
      setAnswer(ml
        ? 'നാള്, ദശ, രാഹുകാലം, ലഗ്നം, വ്യാഴമാറ്റം എന്നിവയെക്കുറിച്ച് ചോദിക്കാം. ഉദാഹരണം: "Ente naal enthaanu?"'
        : 'Ask about your star, dasha, Rahukalam, Lagna or Jupiter. Try: "Ente naal enthaanu?"');
    }
  };
  const suggestions = ml
    ? ['എന്റെ നാൾ എന്താണ്?', 'ഇപ്പോൾ ഏത് ദശയാണ്?', 'ഇന്നത്തെ രാഹുകാലം എപ്പോഴാണ്?', 'എന്റെ ലഗ്നം എന്താണ്?']
    : ['Ente naal enthaanu?', 'Which dasha am I in?', "Today's Rahukalam?", 'What is my Lagna?'];
  return (
    <Sheet title={t(lang, 'askOrbit')} onClose={onClose}>
      <p className="small muted">
        {ml ? 'നിങ്ങളുടെ നാളിനെയും ജാതകത്തെയും കുറിച്ച് ചോദിക്കാം. (AI സഹായി; കണക്കുകൾ യഥാർത്ഥ ഗ്രഹനിലയിൽ നിന്ന്)'
          : 'Ask about your star and chart. (AI assistant; facts from calculated positions)'}
      </p>
      <div className="chip-row" style={{ margin: '14px 0' }}>
        {suggestions.map((s) => (
          <button key={s} className="chip" onClick={() => { setQ(s); ask(s); }}>{s}</button>
        ))}
      </div>
      <div className="field">
        <input className="input" value={q} placeholder={ml ? 'ചോദ്യം എഴുതുക…' : 'Type in Malayalam, English or Manglish…'}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') ask(q); }} />
      </div>
      <button className="btn wide" onClick={() => ask(q)}><Icon name="send" size={18} /> {ml ? 'ചോദിക്കാം' : 'Ask'}</button>
      {answer && <p className="body" style={{ marginTop: 18 }}>{answer}</p>}
    </Sheet>
  );
}

const FESTIVALS = [
  { ml: 'വിഷു', en: 'Vishu', note: 'Medam 1' },
  { ml: 'ചിങ്ങം ഒന്ന്', en: 'Chingam 1', note: 'Malayalam New Year' },
  { ml: 'അത്തം', en: 'Atham', note: 'Onam begins' },
  { ml: 'തിരുവോണം', en: 'Thiruvonam', note: 'Onam' },
  { ml: 'തിരുവാതിര', en: 'Thiruvathira', note: 'Dhanu Thiruvathira' },
  { ml: 'മഹാശിവരാത്രി', en: 'Maha Shivaratri', note: 'Kumbham Krishna Chaturdashi' },
  { ml: 'ഗുരുവായൂർ ഏകാദശി', en: 'Guruvayur Ekadashi', note: 'Vrischikam Shukla Ekadashi' },
  { ml: 'കർക്കടക വാവ്', en: 'Karkidaka Vavu', note: 'Karkidakam Amavasi' },
  { ml: 'നവരാത്രി', en: 'Navaratri', note: 'Kanni Shukla Prathama' },
  { ml: 'വിജയദശമി', en: 'Vijayadashami', note: 'Kanni Shukla Dashami' },
];

export default function PanchangamScreen({ state }: ScreenProps) {
  const { lang, loc, now, pan, janma } = useKerala(state);
  const ml = lang === 'ml';
  const [offset, setOffset] = useState(0);
  const date = new Date(now.getTime() + offset * 864e5);
  const p = offset === 0 ? pan
    : panchangam(date, loc.latitude, loc.longitude, loc.timeZone);
  const el = (label: string, value: string, ends?: Date, icon?: IconName, term?: TermKey) => (
    <div className="kv gloss-kv" key={label}>
      {term
        ? <TermLabel term={term} label={label} lang={lang} icon={icon} />
        : <span className="muted icon-inline">{icon && <Icon name={icon} size={17} />}{label}</span>}
      <span className="gloss-value">{value}{ends ? <span className="muted small"> · {fmtTime(ends, loc.timeZone, lang)} {ml ? 'വരെ' : 'until'}</span> : null}</span>
    </div>
  );
  return (
    <div className="screen">
      <h1 className="title">{t(lang, 'panchangam')}</h1>
      <p className="body muted" style={{ margin: '6px 0 0' }}>
        {ml ? 'ഒരു ദിവസത്തെ അഞ്ച് കാര്യങ്ങൾ — വാരം, തിഥി, നക്ഷത്രം, യോഗം, കരണം. ഓരോന്നിനും അർത്ഥം താഴെ ഉണ്ട്, തൊട്ടാൽ കൂടുതൽ അറിയാം.'
          : 'Five things about each day — weekday, tithi, nakshatra, yoga, karana. Each is explained below; tap a word for more.'}
      </p>
      <p className="body muted">
        {new Intl.DateTimeFormat(ml ? 'ml-IN' : 'en-IN',
          { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(date)}
        {' · '}{p.kollavarsham.year} {ml ? p.kollavarsham.month.ml : p.kollavarsham.month.en} {p.kollavarsham.day}
      </p>
      <p className="small muted icon-inline"><Icon name="location" size={15} />{loc.name}</p>
      <div className="chip-row" style={{ margin: '16px 0' }}>
        {[[-1, ml ? 'ഇന്നലെ' : 'Yesterday'], [0, ml ? 'ഇന്ന്' : 'Today'], [1, ml ? 'നാളെ' : 'Tomorrow']]
          .map(([o, label]) => (
            <button key={o} className={`chip${offset === o ? ' on' : ''}`}
              onClick={() => setOffset(o as number)}>{label}</button>
          ))}
      </div>
      <div className="section" style={{ marginTop: 10 }}>
        {el(t(lang, 'vara'), ml ? p.vara.ml : p.vara.en, undefined, undefined, 'vara')}
        {el(t(lang, 'tithi'), `${ml ? p.tithi.ml : p.tithi.en} (${ml ? p.tithi.pakshaMl : p.tithi.pakshaEn})`, p.tithi.endsAt, undefined, 'tithi')}
        {el(t(lang, 'todaysNakshatra'),
          `${ml ? NAKSHATRAS[p.nakshatra.index].ml : NAKSHATRAS[p.nakshatra.index].en} ${ml ? 'പാദം' : 'Pada'} ${p.nakshatra.pada}`,
          p.nakshatra.endsAt, undefined, 'todaysNakshatra')}
        {el(t(lang, 'yoga'), p.yoga.ml, p.yoga.endsAt, undefined, 'yoga')}
        {el(t(lang, 'karana'), p.karana.ml, p.karana.endsAt, undefined, 'karana')}
      </div>
      <div className="section">
        <PlainHead title={ml ? 'ദിവസ വിശേഷങ്ങൾ' : 'Day details'}
          sub={ml ? 'ഉദയാസ്തമയവും പ്രത്യേക സമയങ്ങളും' : 'Sunrise, sunset and the special times of the day'} />
        {el(ml ? 'സൂര്യോദയം' : 'Sunrise', fmtTime(p.sunrise, loc.timeZone, lang), undefined, 'sun')}
        {el(ml ? 'സൂര്യാസ്തമയം' : 'Sunset', fmtTime(p.sunset, loc.timeZone, lang), undefined, 'today')}
        {el(t(lang, 'rahukalam'), p.rahukalam
          ? `${fmtTime(p.rahukalam[0], loc.timeZone, lang)} – ${fmtTime(p.rahukalam[1], loc.timeZone, lang)}` : '—', undefined, 'rahu', 'rahukalam')}
        {el(ml ? 'ഗുളികകാലം' : 'Gulikakalam', p.gulikakalam
          ? `${fmtTime(p.gulikakalam[0], loc.timeZone, lang)} – ${fmtTime(p.gulikakalam[1], loc.timeZone, lang)}` : '—', undefined, undefined, 'gulikakalam')}
        {el(ml ? 'യമഗണ്ഡം' : 'Yamagandam', p.yamagandam
          ? `${fmtTime(p.yamagandam[0], loc.timeZone, lang)} – ${fmtTime(p.yamagandam[1], loc.timeZone, lang)}` : '—', undefined, undefined, 'yamagandam')}
        {el(t(lang, 'moonRashi'), ml ? p.moonRashi.ml : p.moonRashi.en, undefined, 'rashi', 'rashi')}
        {el(t(lang, 'janmaNakshatra'), ml ? janma.nakshatra.ml : janma.nakshatra.en, undefined, 'nakshatra', 'janmanakshatra')}
      </div>
      <div className="section">
        <div className="section-head"><h3 className="h2">{ml ? 'പ്രധാന ദിവസങ്ങൾ' : 'Important days'}</h3></div>
        {FESTIVALS.map((f) => (
          <div className="kv" key={f.en}>
            <span>{ml ? f.ml : f.en}</span><span className="muted small">{f.note}</span>
          </div>
        ))}
        <p className="tiny muted">
          {ml
            ? 'കണക്കാക്കൽ: ലാഹിരി അയനാംശം, ദൃക് രീതി. പ്രാദേശിക പഞ്ചാംഗങ്ങളിൽ ചെറിയ വ്യത്യാസങ്ങൾ ഉണ്ടാകാം.'
            : 'Method: Lahiri ayanamsa, Drik calculation. Regional Panchangams may differ slightly.'}
        </p>
      </div>
    </div>
  );
}
