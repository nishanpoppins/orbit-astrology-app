import { useState } from 'react';
import type { OrbitState, Person } from '../types';
import { cityLabel, searchCities, type City } from '../services/cities';
import { Icon, type IconName } from '../components/Icon';

export interface ScreenProps {
  state: OrbitState;
  update: (fn: (s: OrbitState) => OrbitState) => void;
  toast: (msg: string) => void;
  go: (tab: string, sub?: string) => void;
  openVoice?: () => void;
}

export function Face({ person, size = 48 }: { person: Person; size?: number }) {
  return (
    <span className="avatar" style={{ width: size, height: size, background: person.color, fontSize: size * 0.42 }}>
      {person.photo ? <img src={person.photo} alt={person.name} /> : person.name.slice(0, 1).toUpperCase() || '·'}
    </span>
  );
}

export function Sheet({ title, onClose, children }: {
  title?: string; onClose: () => void; children: React.ReactNode;
}) {
  return (
    <div className="sheet-backdrop" onClick={onClose} role="dialog" aria-modal="true">
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="grab" />
        {title && <h2 className="h2" style={{ marginBottom: 14 }}>{title}</h2>}
        {children}
      </div>
    </div>
  );
}

export function SubHeader({ title, onBack, right }: {
  title: string; onBack: () => void; right?: React.ReactNode;
}) {
  return (
    <div className="toprow" style={{ alignItems: 'center', marginBottom: 18 }}>
      <button className="icon-btn" onClick={onBack} aria-label="Back" style={{ marginLeft: -12 }}>
        <Icon name="back" size={24} />
      </button>
      <span style={{ fontWeight: 500, fontSize: 16 }}>{title}</span>
      <span style={{ width: 44, display: 'grid', placeItems: 'center' }}>{right}</span>
    </div>
  );
}

export function NavRow({ label, value, onClick, sub, icon }: {
  label: string; value?: string; sub?: string; onClick?: () => void; icon?: IconName;
}) {
  return (
    <button className="row" onClick={onClick}>
      {icon && <span className="row-icon"><Icon name={icon} size={22} /></span>}
      <span className="grow">
        <span style={{ display: 'block', fontSize: 16 }}>{label}</span>
        {sub && <span className="small muted" style={{ display: 'block', marginTop: 2 }}>{sub}</span>}
      </span>
      {value && <span className="muted small">{value}</span>}
      {onClick && <Icon name="next" size={20} />}
    </button>
  );
}

export function ToggleRow({ label, sub, on, onChange, icon }: {
  label: string; sub?: string; on: boolean; onChange: (v: boolean) => void; icon?: IconName;
}) {
  return (
    <div className="row">
      {icon && <span className="row-icon"><Icon name={icon} size={22} /></span>}
      <span className="grow">
        <span style={{ display: 'block', fontSize: 16 }}>{label}</span>
        {sub && <span className="small muted" style={{ display: 'block', marginTop: 2 }}>{sub}</span>}
      </span>
      <button className={`switch${on ? ' on' : ''}`} role="switch" aria-checked={on}
        aria-label={label} onClick={() => onChange(!on)} />
    </div>
  );
}

export function CityField({ value, onPick }: {
  value: string; onPick: (city: City) => void;
}) {
  const [query, setQuery] = useState(value);
  const [open, setOpen] = useState(false);
  const results = searchCities(query);
  return (
    <div>
      <input className="input" value={query} placeholder="Start typing a city…"
        onChange={(e) => { setQuery(e.target.value); setOpen(true); }}
        onFocus={() => setOpen(true)} autoComplete="off" />
      {open && results.length > 0 && (
        <div className="suggest">
          {results.map((c) => (
            <button key={cityLabel(c)} onClick={() => { onPick(c); setQuery(cityLabel(c)); setOpen(false); }}>
              {c.name} <span className="muted">· {c.region}, {c.country}</span>
            </button>
          ))}
        </div>
      )}
      {open && query.trim() && results.length === 0 && (
        <p className="small muted">No match in the offline gazetteer yet — try a nearby larger city.</p>
      )}
    </div>
  );
}

/** Add / edit a person (bond profile or own birth details). */
export function PersonForm({ initial, relationships, onSave, onDelete, saveLabel }: {
  initial: Person;
  relationships?: Person['relationship'][];
  onSave: (p: Person) => void;
  onDelete?: () => void;
  saveLabel: string;
}) {
  const [p, setP] = useState<Person>(initial);
  const set = (patch: Partial<Person>) => setP((x) => ({ ...x, ...patch }));
  const valid = p.name.trim().length > 0 && /^\d{4}-\d{2}-\d{2}$/.test(p.date) && p.place.length > 0;
  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '6px 0 4px' }}>
        <label style={{ cursor: 'pointer' }} title="Add a photo">
          <Face person={p} size={84} />
          <input type="file" accept="image/*" hidden onChange={(e) => {
            const f = e.target.files?.[0]; if (!f) return;
            const r = new FileReader();
            r.onload = () => set({ photo: String(r.result) });
            r.readAsDataURL(f);
          }} />
        </label>
      </div>
      <p className="tiny muted" style={{ textAlign: 'center' }}>Tap the disc to add a photo (stored on this device only)</p>
      <div className="field"><label>Name</label>
        <input className="input" value={p.name} onChange={(e) => set({ name: e.target.value })} placeholder="Name" />
      </div>
      {relationships && (
        <div className="field"><label>Relationship</label>
          <div className="chip-row">
            {relationships.map((r) => (
              <button key={r} className={`chip${p.relationship === r ? ' on' : ''}`}
                onClick={() => set({ relationship: r })}>{r}</button>
            ))}
          </div>
        </div>
      )}
      <div className="field"><label>Date of birth</label>
        <input className="input" type="date" value={p.date} max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => set({ date: e.target.value })} />
      </div>
      <div className="field"><label>Time of birth</label>
        {p.time !== null ? (
          <>
            <input className="input" type="time" value={p.time} onChange={(e) => set({ time: e.target.value })} />
            <button className="text-btn" onClick={() => set({ time: null })}>I don’t know the birth time</button>
          </>
        ) : (
          <>
            <p className="small muted">Unknown — rising sign, houses and Moon degree will be qualified, not invented.</p>
            <button className="text-btn" onClick={() => set({ time: '12:00' })}>Add a time instead</button>
          </>
        )}
      </div>
      <div className="field"><label>Place of birth</label>
        <CityField value={p.place} onPick={(c) => set({
          place: cityLabel(c), latitude: c.lat, longitude: c.lon, timeZone: c.tz,
        })} />
        <p className="tiny muted" style={{ marginTop: 8 }}>
          {p.latitude.toFixed(2)}°, {p.longitude.toFixed(2)}° · {p.timeZone} (historical offset applied)
        </p>
      </div>
      <button className="btn wide" disabled={!valid} onClick={() => onSave({ ...p, name: p.name.trim() })}>
        {saveLabel}
      </button>
      {onDelete && (
        <button className="btn ghost wide" style={{ marginTop: 12, color: 'var(--accent)' }} onClick={onDelete}>
          <Icon name="delete" size={18} /> Delete profile
        </button>
      )}
    </div>
  );
}

export function downloadJSON(filename: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export const fmtDate = (d: Date) =>
  d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
export const fmtShort = (dateKey: string) =>
  new Date(`${dateKey}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const personBirth = (p: Person) => ({
  date: p.date, time: p.time, latitude: p.latitude, longitude: p.longitude, timeZone: p.timeZone,
});
