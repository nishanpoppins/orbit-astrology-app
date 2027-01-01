import { Suspense, lazy, useMemo, useState } from 'react';
import { computeChart } from '../services/astro';
import { bondSections, placementText } from '../services/interpret';
import { DiscsArt, IconPlus } from '../components/art';
import { PersonForm, Sheet, personBirth, type ScreenProps } from './common';
import { demoPerson, uid } from '../store';
import type { Person } from '../types';

const Bonds3DView = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.Bonds3DView })));

const SECTION_ICONS: Record<string, string> = {
  Communication: '≈', 'Emotional rhythm': '◐', 'Love & affection': '♡',
  'Shared values': '◇', Trust: '⬡', Friendship: '○○',
  'Potential challenges': '△', 'Personal growth': '↗', 'Relationship dynamics': '◎',
};

export default function Bonds({ state, update, toast, go }: ScreenProps) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState<Person | null>(null);
  const [openSection, setOpenSection] = useState<string | null>(null);
  const [discInfo, setDiscInfo] = useState<'me' | 'them' | 'shared' | null>(null);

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
        <h1 className="title">Bonds</h1>
        <button className="icon-btn" aria-label="Add a person" onClick={() => {
          if (freeLimit) { toast('Free plan includes one bond — Orbit Plus is unlimited'); go('profile', 'plus'); }
          else setAdding(true);
        }}>
          <IconPlus size={26} />
        </button>
      </div>

      {state.people.length === 0 ? (
        <div className="empty">
          <div style={{ maxWidth: 280, margin: '0 auto' }}><DiscsArt /></div>
          <h2 className="h2">No bonds yet</h2>
          <p className="body muted">Add someone you care about and Orbit will read the two charts together — privately, on this device.</p>
          <button className="btn" onClick={() => setAdding(true)}>Add a person</button>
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
              <div style={{ marginTop: 10 }}>
                {bond.sections.map((s) => (
                  <button className="row" key={s.label} onClick={() => setOpenSection(s.label)}>
                    <span style={{ width: 28, textAlign: 'center', fontSize: 17 }}>{SECTION_ICONS[s.label]}</span>
                    <span className="grow" style={{ fontSize: 16 }}>{s.label}</span>
                    <span aria-hidden>›</span>
                  </button>
                ))}
              </div>
              <div className="section">
                <h3 className="h2" style={{ marginBottom: 8 }}>Strongest synastry contacts</h3>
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
                  Edit {person.name}’s profile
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
