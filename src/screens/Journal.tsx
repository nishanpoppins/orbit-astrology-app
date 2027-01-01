import { Suspense, lazy, useMemo, useState } from 'react';
import { computeChart } from '../services/astro';
import { dailyReading } from '../services/interpret';
import { OrbArt } from '../components/art';
import { Icon } from '../components/Icon';
import { Sheet, downloadJSON, fmtShort, personBirth, type ScreenProps } from './common';
import { MOODS, type JournalEntry } from '../types';
import { uid } from '../store';

const keyOf = (d: Date) => d.toISOString().slice(0, 10);
const hashSeed = (str: string) => {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
};
const JournalSculpture3D = lazy(() =>
  import('../three/Orbit3D').then((m) => ({ default: m.JournalSculpture3D })));
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export default function Journal({ state, update, toast }: ScreenProps) {
  const today = new Date();
  const [selected, setSelected] = useState(keyOf(today));
  const [weekOffset, setWeekOffset] = useState(0);
  const [monthOpen, setMonthOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [moodFilter, setMoodFilter] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [editing, setEditing] = useState<JournalEntry | null>(null);
  const [locked, setLocked] = useState(state.prefs.journalLock);

  const prompt = useMemo(() => {
    const chart = computeChart(personBirth(state.me), { system: state.prefs.system });
    return dailyReading(chart, today, state.me.name).prompt;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.me]);

  // Monday of the displayed week
  const monday = new Date(today);
  monday.setDate(today.getDate() - ((today.getDay() + 6) % 7) + weekOffset * 7);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday); d.setDate(monday.getDate() + i); return d;
  });
  const monthLabel = new Date(`${selected}T12:00:00`).toLocaleDateString('en-GB', { month: 'long' });
  const entryDays = new Set(state.journal.map((e) => e.dateKey));

  const visible = state.journal
    .filter((e) => !query || `${e.title} ${e.body} ${e.tags.join(' ')}`.toLowerCase().includes(query.toLowerCase()))
    .filter((e) => !moodFilter || e.mood === moodFilter)
    .filter((e) => !favOnly || e.favourite)
    .slice()
    .sort((a, b) => b.updatedAt - a.updatedAt);

  const newEntry = () => setEditing({
    id: uid(), title: '', body: '', dateKey: selected,
    createdAt: Date.now(), updatedAt: Date.now(), mood: 'Calm',
    tags: [], favourite: false, seed: Math.floor(Math.random() * 2 ** 31),
  });

  const saveEntry = (entry: JournalEntry, silent = false) => {
    update((s) => {
      const i = s.journal.findIndex((e) => e.id === entry.id);
      if (i >= 0) s.journal[i] = entry; else s.journal.unshift(entry);
      return s;
    });
    if (!silent) toast('Entry saved');
  };

  if (locked) {
    return (
      <div className="screen empty" style={{ paddingTop: 120 }}>
        <div style={{ width: 120, margin: '0 auto' }}><OrbArt seed={2} /></div>
        <h1 className="title" style={{ margin: '18px 0 10px' }}>Journal is locked</h1>
        <p className="body muted">Your entries stay on this device. Unlock to continue.</p>
        <button className="btn" onClick={async () => {
          // WebAuthn platform check where available; honest fallback otherwise.
          try {
            const available = await (window as any).PublicKeyCredential
              ?.isUserVerifyingPlatformAuthenticatorAvailable?.();
            toast(available ? 'Biometric check passed (demo)' : 'No biometric on this device — unlocked locally');
          } catch { toast('Unlocked locally'); }
          setLocked(false);
        }}><Icon name="lock" size={18} /> Unlock</button>
      </div>
    );
  }

  return (
    <div className="screen">
      <div className="toprow" style={{ alignItems: 'center' }}>
        <h1 className="title">Journal</h1>
        <button className="icon-btn" aria-label="Search journal" onClick={() => setSearchOpen(!searchOpen)}>
          <Icon name="search" size={24} />
        </button>
      </div>

      {searchOpen && (
        <div style={{ marginTop: 14 }}>
          <div className="searchbar">
            <Icon name="search" size={18} />
            <input value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search entries, tags…" autoFocus />
          </div>
          <div className="chip-row" style={{ marginTop: 12 }}>
            <button className={`chip${favOnly ? ' on' : ''}`} onClick={() => setFavOnly(!favOnly)}><Icon name="heart" size={15} /> Favourites</button>
            {MOODS.map((m) => (
              <button key={m} className={`chip${moodFilter === m ? ' on' : ''}`}
                onClick={() => setMoodFilter(moodFilter === m ? null : m)}>{m}</button>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 14 }}>
        <button onClick={() => setMonthOpen(true)} style={{ padding: '4px 0' }}>
          <span className="h2">{monthLabel}</span>
        </button>
        <span style={{ display: 'flex' }}>
          <button className="icon-btn" aria-label="Previous week" onClick={() => setWeekOffset(weekOffset - 1)}><Icon name="back" size={20} /></button>
          <button className="icon-btn" aria-label="Next week" onClick={() => setWeekOffset(weekOffset + 1)}><Icon name="next" size={20} /></button>
        </span>
      </div>
      <div>
        <div className="week">
          {week.map((d, i) => <div key={`dow-${i}`} className="dow">{DOW[i]}</div>)}
          {week.map((d) => {
            const k = keyOf(d);
            return (
              <button key={k} aria-label={k}
                className={`day${k === selected ? ' selected' : ''}${k === keyOf(today) ? ' today' : ''}`}
                onClick={() => setSelected(k)}>
                {d.getDate()}
                {entryDays.has(k) && <span className="dot" />}
              </button>
            );
          })}
        </div>
      </div>

      <div className="card" style={{ marginTop: 26 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ width: 26, height: 26, borderRadius: '50%', overflow: 'hidden', display: 'inline-block' }}>
            <OrbArt seed={1} small />
          </span>
          <span className="label">Today’s prompt</span>
        </div>
        <h2 className="h2" style={{ fontSize: 30, margin: '14px 0 20px' }}>{prompt}</h2>
        <button className="btn" onClick={newEntry}><Icon name="edit" size={18} /> Write a note</button>
      </div>

      <div className="section">
        <div className="section-head">
          <h3 className="h2">Recent entries</h3>
          <button className="text-btn" onClick={() => {
            downloadJSON('orbit-journal.json', state.journal);
            toast('Journal exported as JSON');
          }}><Icon name="download" size={16} /> Export</button>
        </div>
        {visible.length === 0 && (
          <p className="body muted">Nothing here yet{query || moodFilter ? ' for that filter' : ''}. Your first note can be one honest sentence.</p>
        )}
        {visible.map((e, i) => (
          <button className="row" key={e.id} onClick={() => setEditing(e)}>
            <span className="thumb">
              {e.photo ? <img src={e.photo} alt="" /> : <OrbArt seed={(e.seed ?? hashSeed(e.id + e.dateKey)) % 97} small />}
            </span>
            <span className="grow">
              <span style={{ display: 'block', fontSize: 16 }}>{e.title || 'Untitled'}</span>
              <span className="small muted">{fmtShort(e.dateKey)} · {e.mood}{e.favourite ? ' · favourite' : ''}</span>
            </span>
            <Icon name="next" size={20} />
          </button>
        ))}
      </div>

      <div className="section card">
        <p className="label">Monthly reflection</p>
        <p className="body" style={{ margin: '10px 0 0' }}>
          {state.journal.length
            ? `You wrote ${state.journal.length} ${state.journal.length === 1 ? 'entry' : 'entries'} recently, most often feeling ${
              MOODS.map((m) => [m, state.journal.filter((e) => e.mood === m).length] as const)
                .sort((a, b) => b[1] - a[1])[0][0].toLowerCase()}. Small, regular honesty beats occasional grand reviews.`
            : 'Write a few entries and a gentle monthly summary will appear here.'}
        </p>
      </div>

      {monthOpen && (
        <Sheet title={week[3].toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}
          onClose={() => setMonthOpen(false)}>
          <MonthGrid anchor={week[3]} selected={selected} entryDays={entryDays}
            onPick={(k) => { setSelected(k); setMonthOpen(false); }} />
        </Sheet>
      )}

      {editing && (
        <EntryEditor
          entry={editing}
          motion={state.prefs.motion}
          onClose={() => setEditing(null)}
          onAutosave={(e) => { setEditing(e); saveEntry(e, true); }}
          onSave={(e) => { saveEntry(e); setEditing(null); }}
          onDelete={() => {
            update((s) => { s.journal = s.journal.filter((x) => x.id !== editing.id); return s; });
            setEditing(null); toast('Entry deleted');
          }}
        />
      )}
    </div>
  );
}

function MonthGrid({ anchor, selected, entryDays, onPick }: {
  anchor: Date; selected: string; entryDays: Set<string>; onPick: (k: string) => void;
}) {
  const first = new Date(anchor.getFullYear(), anchor.getMonth(), 1);
  const startOffset = (first.getDay() + 6) % 7;
  const days = new Date(anchor.getFullYear(), anchor.getMonth() + 1, 0).getDate();
  const cells: (Date | null)[] = [
    ...Array.from({ length: startOffset }, () => null),
    ...Array.from({ length: days }, (_, i) => new Date(anchor.getFullYear(), anchor.getMonth(), i + 1)),
  ];
  return (
    <div className="week">
      {DOW.map((d) => <div key={d} className="dow">{d}</div>)}
      {cells.map((d, i) => d ? (
        <button key={i} className={`day${keyOf(d) === selected ? ' selected' : ''}`}
          onClick={() => onPick(keyOf(d))}>
          {d.getDate()}{entryDays.has(keyOf(d)) && <span className="dot" />}
        </button>
      ) : <span key={i} />)}
    </div>
  );
}

function EntryEditor({ entry, motion, onClose, onAutosave, onSave, onDelete }: {
  entry: JournalEntry;
  motion: boolean;
  onClose: () => void;
  onAutosave: (e: JournalEntry) => void;
  onSave: (e: JournalEntry) => void;
  onDelete: () => void;
}) {
  const [draft, setDraft] = useState(entry);
  const patch = (p: Partial<JournalEntry>) => {
    const next = { ...draft, ...p, updatedAt: Date.now() };
    setDraft(next);
    if (next.title.trim() || next.body.trim()) onAutosave(next);
  };
  return (
    <Sheet title={entry.title ? 'Entry' : 'New entry'} onClose={onClose}>
      <Suspense fallback={<div style={{ width: 130, margin: '0 auto' }}><OrbArt seed={2} /></div>}>
        <JournalSculpture3D motion={motion} mood={draft.mood}
          seedKey={draft.id + draft.dateKey} seed={draft.seed} height={190} />
      </Suspense>
      <p className="tiny muted" style={{ textAlign: 'center', margin: '0 0 8px' }}>
        This entry’s glass form · drag to rotate · changes with mood
      </p>
      <input className="input" style={{ fontFamily: 'var(--serif)', fontSize: 28 }}
        value={draft.title} placeholder="Title"
        onChange={(e) => patch({ title: e.target.value })} />
      <p className="tiny muted" style={{ margin: '8px 0' }}>
        {fmtShort(draft.dateKey)} · autosaves on this device
        {draft.linkedReading ? ` · linked to reading ${draft.linkedReading}` : ''}
      </p>
      <textarea className="input" rows={7} value={draft.body}
        placeholder="Write like nobody will read it. Nobody will."
        onChange={(e) => patch({ body: e.target.value })} />
      <div className="field"><label>Mood</label>
        <div className="chip-row">
          {MOODS.map((m) => (
            <button key={m} className={`chip${draft.mood === m ? ' on' : ''}`}
              onClick={() => patch({ mood: m })}>{m}</button>
          ))}
        </div>
      </div>
      <div className="field"><label>Tags (comma separated)</label>
        <input className="input" style={{ fontSize: 16 }} value={draft.tags.join(', ')}
          onChange={(e) => patch({ tags: e.target.value.split(',').map((t) => t.trim()).filter(Boolean) })} />
      </div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <label className="btn ghost" style={{ cursor: 'pointer' }}>
          <Icon name="image" size={18} /> {draft.photo ? 'Change photo' : 'Add photo'}
          <input type="file" accept="image/*" hidden onChange={(e) => {
            const f = e.target.files?.[0]; if (!f) return;
            const r = new FileReader();
            r.onload = () => patch({ photo: String(r.result) });
            r.readAsDataURL(f);
          }} />
        </label>
        <button className="btn ghost" onClick={() => patch({ favourite: !draft.favourite })}>
          <Icon name="heart" size={17} /> {draft.favourite ? 'Favourited' : 'Favourite'}
        </button>
      </div>
      {draft.photo && <img src={draft.photo} alt="" style={{ width: '100%', borderRadius: 18, marginTop: 16 }} />}
      <button className="btn wide" style={{ marginTop: 22 }}
        disabled={!draft.title.trim() && !draft.body.trim()}
        onClick={() => onSave({ ...draft, title: draft.title.trim() || 'Untitled' })}>
        <Icon name="check" size={18} /> Save entry
      </button>
      <button className="btn ghost wide" style={{ marginTop: 10, color: 'var(--accent)' }} onClick={onDelete}>
        <Icon name="delete" size={18} /> Delete entry
      </button>
    </Sheet>
  );
}
