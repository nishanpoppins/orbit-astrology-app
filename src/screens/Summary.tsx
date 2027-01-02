/**
 * "നിങ്ങളെക്കുറിച്ച് ചുരുക്കത്തിൽ" card — compact on Today, full in Jathakam.
 * Built from the real sidereal chart via services/summary.
 */
import { useMemo } from 'react';
import { computeChart } from '../services/astro';
import { nakshatraOf, siderealLon } from '../services/kerala';
import { personalSummary } from '../services/summary';
import { personBirth, type ScreenProps } from './common';
import { Icon } from '../components/Icon';

export function PersonalSummaryCard({ state, go, compact }: Pick<ScreenProps, 'state' | 'go'> & { compact?: boolean }) {
  const lang = state.prefs.language;
  const ml = lang === 'ml';
  const summary = useMemo(() => {
    const chart = computeChart(personBirth(state.me), { system: 'sidereal' });
    const moon = chart.placements.find((p) => p.planet === 'Moon')!;
    const sun = chart.placements.find((p) => p.planet === 'Sun')!;
    return personalSummary({
      lang,
      name: state.me.name,
      moonLon: moon.longitude,
      sunLon: sun.longitude,
      ascendant: chart.ascendant,
      birthDate: new Date(`${state.me.date}T${state.me.time ?? '12:00'}:00+05:30`),
      todayNakshatraIndex: nakshatraOf(siderealLon('Moon', new Date())).index,
    });
  }, [state.me, lang]);
  const sections = compact ? summary.sections.slice(0, 3) : summary.sections;
  return (
    <div className="section">
      <div className="summary-card">
        <p className="label">{ml ? 'ലളിതമായി പറഞ്ഞാൽ' : 'In simple words'}</p>
        <h3 className="h2" style={{ margin: '8px 0 4px' }}>{summary.heading}</h3>
        {sections.map((s) => (
          <div className="summary-sec" key={s.title}>
            <h4>{s.title}</h4>
            <p className="body">{s.text}</p>
          </div>
        ))}
        <p className="tiny muted" style={{ margin: '12px 0 0' }}>{summary.note}</p>
        {compact && (
          <button className="text-btn icon-inline" style={{ marginTop: 12 }}
            onClick={() => go('chart')}>
            {ml ? 'മുഴുവൻ ജാതകത്തിൽ വായിക്കാം' : 'Read the full version in Jathakam'}
            <Icon name="next" size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
