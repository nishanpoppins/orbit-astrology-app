/**
 * Plain-language label: technical term + one-line simple meaning under it,
 * from the central glossary. Tap opens the deeper explanation where a
 * sheet is wanted (TermSheet).
 */
import { useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { gloss, glossMore, type TermKey } from '../services/glossary';
import type { Lang } from '../services/kerala';
import { Sheet } from '../screens/common';
import { Icon, type IconName } from './Icon';

export function TermLabel({ term, label, lang, icon }: {
  term: TermKey; label: string; lang: Lang; icon?: IconName;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" className="term-label" onClick={() => setOpen(true)}
        aria-label={`${label} — ${lang === 'ml' ? 'അർത്ഥം അറിയാം' : 'what this means'}`}>
        <span className="term-name icon-inline">
          {icon && <Icon name={icon} size={17} />}{label}
          <Icon name="info" size={13} />
        </span>
        <span className="term-meaning">{gloss(term, lang)}</span>
      </button>
      {open && createPortal(
        <Sheet title={label} onClose={() => setOpen(false)}>
          <p className="body" style={{ marginTop: 4 }}>{gloss(term, lang)}</p>
          <p className="body muted">{glossMore(term, lang)}</p>
          <button className="btn wide" onClick={() => setOpen(false)}>
            {lang === 'ml' ? 'മനസ്സിലായി' : 'Got it'}
          </button>
        </Sheet>, document.body)}
    </>
  );
}

/** kv row whose label carries its plain meaning. */
export function GlossRow({ term, label, lang, icon, value }: {
  term: TermKey; label: string; lang: Lang; icon?: IconName; value: ReactNode;
}) {
  return (
    <div className="kv gloss-kv">
      <TermLabel term={term} label={label} lang={lang} icon={icon} />
      <span className="gloss-value">{value}</span>
    </div>
  );
}

/** Section heading with a plain subheading line. */
export function PlainHead({ title, sub }: { title: string; sub?: string }) {
  return (
    <div style={{ marginBottom: 8 }}>
      <h3 className="h2" style={{ margin: 0 }}>{title}</h3>
      {sub && <p className="small muted" style={{ margin: '4px 0 0' }}>{sub}</p>}
    </div>
  );
}
