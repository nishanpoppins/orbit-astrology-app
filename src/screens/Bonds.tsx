import { Suspense, lazy, useMemo, useState } from 'react';
import { computeChart } from '../services/astro';
import { bondSections, placementText } from '../services/interpret';
import { DiscsArt } from '../components/art';
import { Icon, type IconName } from '../components/Icon';
import { PersonForm, Sheet, personBirth, type ScreenProps } from './common';
import { demoPerson, uid } from '../store';
import type { Person } from '../types';
import { NAKSHATRAS, nakshatraOf, porutham } from '../services/kerala';
import { t } from '../i18n';
import { GlossRow } from '../components/Gloss';
import { gloss } from '../services/glossary';

const Bonds3DView = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.Bonds3DView })));

const SECTION_ICONS: Record<string, IconName> = {
  Communication: 'chat', 'Emotional rhythm': 'phase', 'Love & affection': 'heart',
  'Shared values': 'compass', Trust: 'privacy', Friendship: 'family',
  'Potential challenges': 'warning', 'Personal growth': 'insights', 'Relationship dynamics': 'porutham',
};

export default function Bonds({ state, update, toast, go }: ScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [discInfo, setDiscInfo] = useState<'me' | 'them' | 'shared' | null>(null);
  const [mode, setMode] = useState<'nakshatra' | 'jathaka'>('nakshatra');
  const lang = state.prefs.language;
  const ml = lang === 'ml';

  const person = state.people.find((p) => p.id === selectedId) ?? state.people[0] ?? null;
  const bondData = useMemo(() => {
    if (!person) return null;
    const opts = { system: state.prefs.system, houseSystem: state.prefs.houseSystem };
    const mine = computeChart(personBirth(state.me), opts);
    const theirs = computeChart(personBirth(person), opts);
    const bond = bondSections(mine, theirs, state.me.name, person.name);
    const soft = bond.synastry.filter((a) => a.type === 'trine' || a.type === 'sextile' || a.type === 'conjunction').length;
    const hard = bond.synastry.filter((a) => a.type === 'square' || a.type === 'opposition').length;
    // visual metaphor only: more soft contacts, discs rest closer
    const harmony = Math.min(1, Math.max(0.15, 0.5 + (soft - hard) * 0.07));
    return { bond, mine, theirs, harmony };
  }, [person, state.me, state.prefs.system, state.prefs.houseSystem]);
  const bond = bondData?.bond ?? null;

  const freeLimit = !state.prefs.plus && state.people.length >= 1;

  return (
    <div className="screen">
      <div className="toprow" style={{ alignItems: 'center' }}>
        <h1 className="title">{t(lang, 'porutham')}</h1>
        <button className="icon-btn" aria-label="Add a person" onClick={() => {
          if (freeLimit) { toast('Free plan includes one bond — Orbit Plus is unlimited'); go('profile', 'plus'); }
          else setAdding(true);
        }}>
          <Icon name="add-person" size={26} />
        </button>
      </div>

      {state.people.length === 0 ? (
        <div className="empty">
          <div style={{ maxWidth: 280, margin: '0 auto' }}><DiscsArt /></div>
          <h2 className="h2">No bonds yet</h2>
          <p className="body muted">Add someone you care about and Orbit will read the two charts together — privately, on this device.</p>
          <button className="btn" onClick={() => setAdding(true)}><Icon name="add-person" size={18} /> Add a person</button>
        </div>
      ) : (
        <>
          <div className="people" style={{ marginTop: 18 }}>
            {state.people.map((p) => (
              <button key={p.id} className={`person-pick${person?.id === p.id ? ' on' : ''}`}
                onClick={() => setSelectedId(p.id)}>
                <span className="ring">
                  <span className="face" style={{ background: p.color }}>
                    {p.photo ? <img src={p.photo} alt={p.name} /> : p.name.slice(0, 1)}
                  </span>
                </span>
                {p.name}
              </button>
            ))}
          </div>

          {person && bondData && (
            <Suspense fallback={<DiscsArt />}>
              <Bonds3DView
                motion={state.prefs.motion}
                harmony={bondData.harmony}
                personKey={person.id}
                onDisc={(who) => setDiscInfo(who)}
                onIntersection={() => setDiscInfo('shared')}
              />
            </Suspense>
          )}
          <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>
            Drag a disc · tap the overlap for a shared insight
          </p>

          {person && bond && (
            <>
              <h2 className="title" style={{ fontSize: 34, marginTop: 8 }}>You and {person.name}</h2>
              <p className="body" style={{ maxWidth: 300 }}>{bond.headline}</p>
              <p className="tiny muted">
                {person.relationship} · born {new Date(`${person.date}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}
                {person.time ? '' : ' · birth time unknown, houses qualified'}
              </p>
              <PoruthamSection state={state} person={person} mode={mode} setMode={setMode} />
              <div style={{ marginTop: 10 }}>
                {bond.sections.map((s) => (
                  <button className="row" key={s.label} onClick={() => setOpenSection(s.label)}>
                    <span className="row-icon"><Icon name={SECTION_ICONS[s.label] ?? 'porutham'} size={22} /></span>
                    <span className="grow" style={{ fontSize: 16 }}>{s.label}</span>
                    <Icon name="next" size={20} />
                  </button>
                ))}
              </div>
              <div className="section">
                <h3 className="h2" style={{ marginBottom: 4 }}>{ml ? 'രണ്ട് ജാതകങ്ങളും തമ്മിൽ' : 'Strongest synastry contacts'}</h3>
                <p className="small muted" style={{ margin: '0 0 8px' }}>
                  {ml ? 'നിങ്ങളുടെ ഗ്രഹങ്ങളും അവരുടെ ഗ്രഹങ്ങളും തമ്മിലുള്ള ബന്ധങ്ങൾ'
                    : 'Where the grahas in your two charts meet each other'}
                </p>
                {bond.synastry.slice(0, 6).map((a, i) => (
                  <div className="kv" key={i}>
                    <span>{a.a} {a.type} {a.b}</span>
                    <span className="muted">orb {a.orb}°</span>
                  </div>
                ))}
                <p className="tiny muted" style={{ marginTop: 14 }}>
                  No scores, no percentages — aspects between two real charts, read plainly.
                </p>
                <button className="btn ghost" style={{ marginTop: 10 }} onClick={() => setEditing(person)}>
                  <Icon name="edit" size={18} /> Edit {person.name}’s profile
                </button>
              </div>
            </>
          )}
        </>
      )}

      {adding && (
        <Sheet title="Add a person" onClose={() => setAdding(false)}>
          <PersonForm
            initial={demoPerson({ id: uid(), name: '', date: '1996-01-01', time: '12:00', place: '' })}
            relationships={['Partner', 'Friend', 'Family', 'Colleague']}
            saveLabel="Save profile"
            onSave={(p) => {
              update((s) => { s.people.push(p); return s; });
              setSelectedId(p.id); setAdding(false);
              toast(`${p.name} added to Bonds`);
            }}
          />
        </Sheet>
      )}
      {editing && (
        <Sheet title={`Edit ${editing.name}`} onClose={() => setEditing(null)}>
          <PersonForm
            initial={editing}
            relationships={['Partner', 'Friend', 'Family', 'Colleague']}
            saveLabel="Save changes"
            onSave={(p) => {
              update((s) => { s.people = s.people.map((x) => (x.id === p.id ? p : x)); return s; });
              setEditing(null); toast('Profile updated');
            }}
            onDelete={() => {
              update((s) => { s.people = s.people.filter((x) => x.id !== editing.id); return s; });
              setEditing(null); setSelectedId(null); toast('Profile deleted');
            }}
          />
        </Sheet>
      )}
      {discInfo && person && bond && bondData && (
        <Sheet
          title={discInfo === 'shared' ? 'Where you meet'
            : discInfo === 'me' ? `You, ${state.me.name}` : person.name}
          onClose={() => setDiscInfo(null)}>
          {discInfo === 'shared' ? (
            <>
              <p className="body">{bond.headline}</p>
              <p className="body muted">
                {bond.sections.find((x) => x.label === 'Friendship')?.text}
              </p>
            </>
          ) : (
            <>
              {(['Sun', 'Moon', 'Venus'] as const).map((name) => {
                const chart = discInfo === 'me' ? bondData.mine : bondData.theirs;
                const p = chart.placements.find((x) => x.planet === name)!;
                return (
                  <div key={name} style={{ marginBottom: 14 }}>
                    <p className="label">{name} in {p.sign}</p>
                    <p className="body" style={{ margin: '6px 0 0' }}>{placementText(p)}</p>
                  </div>
                );
              })}
            </>
          )}
          <button className="btn wide" onClick={() => setDiscInfo(null)}>Done</button>
        </Sheet>
      )}
      {openSection && bond && (
        <Sheet title={openSection} onClose={() => setOpenSection(null)}>
          <p className="body">{bond.sections.find((s) => s.label === openSection)?.text}</p>
          <button className="btn wide" onClick={() => setOpenSection(null)}>Done</button>
        </Sheet>
      )}
    </div>
  );
}


function PoruthamSection({ state, person, mode, setMode }: {
  state: ScreenProps['state']; person: Person;
  mode: 'nakshatra' | 'jathaka'; setMode: (m: 'nakshatra' | 'jathaka') => void;
}) {
  const lang = state.prefs.language;
  const ml = lang === 'ml';
  const mine = computeChart(personBirth(state.me), { system: 'sidereal' });
  const theirs = computeChart(personBirth(person), { system: 'sidereal' });
  const moonOf = (c: typeof mine) => c.placements.find((p) => p.planet === 'Moon')!;
  const aIdx = state.me.janmaNakshatra ?? nakshatraOf(moonOf(mine).longitude).index;
  const bIdx = person.janmaNakshatra ?? nakshatraOf(moonOf(theirs).longitude).index;
  const factors = porutham(aIdx, bIdx);
  const good = factors.filter((f) => f.status === 'good').length;
  const marsHouse = (c: typeof mine) =>
    c.placements.find((p) => p.planet === 'Mars')?.house ?? null;
  const statusMark = { good: '✓', mid: '–', caution: '!' } as const;
  const statusColor = {
    good: 'var(--forest)', mid: 'var(--muted)', caution: 'var(--accent)',
  } as const;
  return (
    <div className="section" style={{ marginTop: 26 }}>
      <div className="chip-row" role="group" aria-label="Porutham mode">
        <button className={`chip${mode === 'nakshatra' ? ' on' : ''}`}
          onClick={() => setMode('nakshatra')}>
          {ml ? 'നക്ഷത്രപ്പൊരുത്തം' : 'Nakshatra Porutham'}
        </button>
        <button className={`chip${mode === 'jathaka' ? ' on' : ''}`}
          onClick={() => setMode('jathaka')}>
          {ml ? 'ജാതകപ്പൊരുത്തം' : 'Jathaka Porutham'}
        </button>
      </div>
      <p className="small muted" style={{ marginTop: 16 }}>{gloss('porutham', lang)}</p>
      <p className="body" style={{ marginTop: 10 }}>
        {ml ? NAKSHATRAS[aIdx].ml : NAKSHATRAS[aIdx].en}
        {' · '}
        {ml ? NAKSHATRAS[bIdx].ml : NAKSHATRAS[bIdx].en}
        <span className="muted small">
          {' — '}{ml ? `10-ൽ ${good} ഘടകങ്ങൾ അനുകൂലം` : `${good} of 10 factors favourable`}
        </span>
      </p>
      {factors.map((f) => (
        <div key={f.en} style={{ padding: '13px 0', borderBottom: '1px solid var(--divider)' }}>
          <div style={{ display: 'flex', gap: 10, alignItems: 'baseline' }}>
            <span style={{ color: statusColor[f.status], width: 16, display: 'inline-flex' }}>
              {f.status === 'good' ? <Icon name="check" size={16} />
                : f.status === 'caution' ? <Icon name="warning" size={16} />
                : <span style={{ fontWeight: 700 }}>{statusMark[f.status]}</span>}
            </span>
            <span style={{ fontWeight: 500 }}>{ml ? f.ml : f.en}</span>
          </div>
          <p className="small muted" style={{ margin: '4px 0 0 26px' }}>
            {ml ? f.noteMl : f.noteEn}
          </p>
        </div>
      ))}
      {mode === 'jathaka' && (
        <div style={{ marginTop: 16 }}>
          <GlossRow term="chovvaDosham" lang={lang}
            label={ml ? 'ചൊവ്വാദോഷം (ചൊവ്വയുടെ ഭാവം)' : 'Chovva Dosham (Mars house)'}
            value={`${marsHouse(mine) ?? '—'} · ${marsHouse(theirs) ?? '—'}`} />
          <p className="small muted">
            {ml
              ? 'പാപസാമ്യവും ദശാസന്ധിയും പ്രാദേശിക രീതികൾ അനുസരിച്ച് വ്യത്യാസപ്പെടാം; വിശദമായ ജാതക പരിശോധനയ്ക്ക് യോഗ്യനായ ജ്യോതിഷിയെ സമീപിക്കുക.'
              : 'Papasamyam and Dasha Sandhi vary by regional method; consult a qualified Jyothishi for a full chart review.'}
          </p>
        </div>
      )}
      <p className="tiny muted" style={{ marginTop: 14 }}>
        {ml
          ? 'പരമ്പരാഗത പൊരുത്തം ഒരു സൂചന മാത്രമാണ് — ബന്ധത്തിന്റെ വിജയം ഇത് തീരുമാനിക്കുന്നില്ല.'
          : 'Traditional matching is one lens only — it never decides whether a relationship succeeds.'}
      </p>
    </div>
  );
}
