/**
 * Interpretation layer — deliberately separate from astronomy (astro.ts).
 *
 * Default mode is a deterministic on-device writer: it reads the calculated
 * chart + transits and composes a reading from curated fragments, so the app
 * works offline and never invents placements. If VITE_AI_INSIGHTS_ENDPOINT
 * is configured, generateReading() posts the structured chart to YOUR server
 * (which holds the AI provider key) and falls back to on-device text on any
 * failure. Journal content is never sent anywhere by this module.
 */
import {
  Aspect, Chart, Placement, PlanetName, Sign, aspectsBetween, moonPhase, transitsAt,
} from './astro';

export const SIGN_TRAITS: Record<Sign, { keyword: string; gift: string; shadow: string; style: string }> = {
  Aries: { keyword: 'beginning', gift: 'directness and courage', shadow: 'impatience', style: 'quick, honest and first to move' },
  Taurus: { keyword: 'steadiness', gift: 'patience and a feel for what lasts', shadow: 'holding on too long', style: 'slow, sensory and loyal' },
  Gemini: { keyword: 'curiosity', gift: 'a quick, connecting mind', shadow: 'scattering your attention', style: 'light, verbal and changeable' },
  Cancer: { keyword: 'home', gift: 'emotional memory and care', shadow: 'retreating when hurt', style: 'protective, intuitive and private' },
  Leo: { keyword: 'radiance', gift: 'warmth and creative confidence', shadow: 'needing to be seen', style: 'generous, expressive and proud' },
  Virgo: { keyword: 'refinement', gift: 'discernment and quiet craft', shadow: 'self-criticism', style: 'precise, helpful and observant' },
  Libra: { keyword: 'balance', gift: 'taste and a sense of fairness', shadow: 'avoiding the hard conversation', style: 'gracious, relational and aesthetic' },
  Scorpio: { keyword: 'depth', gift: 'focus and emotional honesty', shadow: 'holding grudges in silence', style: 'intense, private and all-or-nothing' },
  Sagittarius: { keyword: 'horizon', gift: 'candour and appetite for meaning', shadow: 'restlessness', style: 'open, philosophical and blunt' },
  Capricorn: { keyword: 'mastery', gift: 'endurance and dry humour', shadow: 'carrying everything alone', style: 'measured, ambitious and self-contained' },
  Aquarius: { keyword: 'originality', gift: 'independent, humane thinking', shadow: 'detaching when it gets personal', style: 'unconventional, friendly and principled' },
  Pisces: { keyword: 'compassion', gift: 'imagination and softness', shadow: 'absorbing everyone else’s weather', style: 'dreamy, artistic and porous' },
};

export const PLANET_THEMES: Record<PlanetName, { role: string; verb: string }> = {
  Sun: { role: 'identity and vitality', verb: 'shines' },
  Moon: { role: 'emotional rhythm and needs', verb: 'feels' },
  Mercury: { role: 'mind and communication', verb: 'thinks' },
  Venus: { role: 'love, taste and values', verb: 'values' },
  Mars: { role: 'drive and desire', verb: 'acts' },
  Jupiter: { role: 'growth and meaning', verb: 'expands' },
  Saturn: { role: 'structure and lessons', verb: 'builds' },
  Uranus: { role: 'change and originality', verb: 'disrupts' },
  Neptune: { role: 'dreams and dissolution', verb: 'dissolves' },
  Pluto: { role: 'power and transformation', verb: 'transforms' },
  'North Node': { role: 'direction of growth', verb: 'points' },
};

export const HOUSE_THEMES = [
  'self and appearance', 'money and possessions', 'communication and siblings',
  'home and roots', 'pleasure and creativity', 'work and health routines',
  'partnerships', 'shared resources and intimacy', 'beliefs and far horizons',
  'career and public life', 'friendships and community', 'rest and the inner life',
];

export function placementText(p: Placement): string {
  const t = SIGN_TRAITS[p.sign];
  const house = p.house ? ` In the ${ordinal(p.house)} house, this plays out through ${HOUSE_THEMES[p.house - 1]}.` : '';
  const retro = p.retrograde ? ' Retrograde at birth, this energy tends to turn inward first and ripen with time.' : '';
  return `Your ${p.planet} ${PLANET_THEMES[p.planet].verb} in a ${t.style} way — ${t.keyword} is the theme, with ${t.gift} as the gift and ${t.shadow} as the edge to watch.${house}${retro}`;
}

export const ordinal = (n: number) =>
  `${n}${['th', 'st', 'nd', 'rd'][(n % 100 > 10 && n % 100 < 14) ? 0 : Math.min(n % 10, 4)] ?? 'th'}`;

export function aspectText(a: Aspect): string {
  const mood: Record<Aspect['type'], string> = {
    conjunction: 'fuse together, so they are hard to separate in practice',
    sextile: 'cooperate when you give them a small opening',
    square: 'create friction that forces growth',
    trine: 'flow easily, sometimes so easily you forget to use them',
    opposition: 'pull in opposite directions until you find the middle',
  };
  return `${a.a} and ${a.b} ${mood[a.type]} (${a.type}, orb ${a.orb}°).`;
}

const HEADLINES: Record<string, string[]> = {
  soft: ['Room to breathe', 'A gentler pace', 'Things click quietly', 'Light through the glass', 'An easier yes'],
  hard: ['Hold the line, softly', 'One thing at a time', 'Friction, then clarity', 'Say less, mean more', 'Patience is the move'],
  neutral: ['Notice the small shift', 'A day for noticing', 'Steady as she goes', 'The quiet detail matters', 'Begin where you are'],
};

function seedFrom(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return Math.abs(h);
}

export interface DailyReading {
  dateKey: string;
  headline: string;
  summary: string;
  body: string[];
  focus: { label: string; text: string }[];
  prompt: string;
  moonSign: Sign;
  moonPhaseName: string;
  keyTransits: Aspect[];
  source: 'on-device' | 'ai-server';
}

const PROMPTS = [
  'What can you leave for tomorrow?',
  'Where did your body relax today?',
  'What would “enough” look like tonight?',
  'Which small routine quietly held you up?',
  'What are you ready to stop rehearsing?',
  'Who made today easier, and do they know?',
  'What does your future self thank you for?',
];

export function dailyReading(chart: Chart, date: Date, name: string): DailyReading {
  const dateKey = date.toISOString().slice(0, 10);
  const transits = transitsAt(date, chart.system);
  const hits = aspectsBetween(transits, chart.placements)
    .filter((a) => a.a !== a.b || a.orb > 0.01)
    .slice(0, 6);
  const hard = hits.filter((a) => a.type === 'square' || a.type === 'opposition').length;
  const soft = hits.filter((a) => a.type === 'trine' || a.type === 'sextile').length;
  const mood = hard > soft + 1 ? 'hard' : soft > hard ? 'soft' : 'neutral';
  const seed = seedFrom(`${dateKey}-${name}-${chart.placements[0].longitude.toFixed(1)}`);
  const headline = HEADLINES[mood][seed % HEADLINES[mood].length];
  const moon = transits.find((p) => p.planet === 'Moon')!;
  const natalMoon = chart.placements.find((p) => p.planet === 'Moon')!;
  const natalSun = chart.placements.find((p) => p.planet === 'Sun')!;
  const phase = moonPhase(date);
  const top = hits[0];

  const summary = mood === 'hard'
    ? 'Take a little time before you say yes to something new.'
    : mood === 'soft'
      ? 'The day rewards a small, honest step more than a grand plan.'
      : 'Nothing needs forcing today. Notice first, decide second.';

  const body = [
    top
      ? `Transiting ${top.a} is in ${top.type} with your natal ${top.b} (orb ${top.orb}°). In plain terms: ${PLANET_THEMES[top.a].role} is touching ${PLANET_THEMES[top.b].role} in your chart, so that part of life feels louder than usual.`
      : `No major transit is pressing on your chart today, ${name}. That quiet is information too — a maintenance day, not a missing one.`,
    `The Moon is in ${moon.sign} (${phase.name.toLowerCase()}), colouring the emotional weather with ${SIGN_TRAITS[moon.sign].keyword}. Your own Moon in ${natalMoon.sign} ${PLANET_THEMES.Moon.verb} best with ${SIGN_TRAITS[natalMoon.sign].gift}; give it that, in a small way, before the day fills up.`,
    `With your Sun in ${natalSun.sign}, you recharge through ${SIGN_TRAITS[natalSun.sign].keyword}. Today may feel ${mood === 'hard' ? 'a little slower than usual' : 'lighter than the week so far'}. Give yourself permission to finish one meaningful thing instead of starting five.`,
  ];

  const venus = transits.find((p) => p.planet === 'Venus')!;
  const mars = transits.find((p) => p.planet === 'Mars')!;
  const saturn = transits.find((p) => p.planet === 'Saturn')!;
  const focus = [
    { label: 'Love & relationships', text: `Venus in ${venus.sign} favours ${SIGN_TRAITS[venus.sign].style.split(',')[0]} gestures. A small, specific kindness lands better than a big declaration today.` },
    { label: 'Career', text: `Mars in ${mars.sign} puts drive behind ${SIGN_TRAITS[mars.sign].keyword}. Put your best hour on the task that needs courage, not the one that needs tidying.` },
    { label: 'Money', text: `Saturn in ${saturn.sign} asks for one boring, useful money decision — a bill, a buffer, a cancelled subscription. Future you is already grateful.` },
    { label: 'Wellbeing', text: `${phase.name} energy: ${phase.illumination > 0.5 ? 'things are visible now; rest is still allowed.' : 'a good stretch for planting intentions and sleeping properly.'}` },
  ];

  return {
    dateKey, headline, summary, body, focus,
    prompt: PROMPTS[seed % PROMPTS.length],
    moonSign: moon.sign, moonPhaseName: phase.name,
    keyTransits: hits.slice(0, 3), source: 'on-device',
  };
}

/** Optional AI-server reading. Falls back to on-device text on any failure. */
export async function generateReading(chart: Chart, date: Date, name: string): Promise<DailyReading> {
  const local = dailyReading(chart, date, name);
  const endpoint = import.meta.env.VITE_AI_INSIGHTS_ENDPOINT as string | undefined;
  if (!endpoint) return local;
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        kind: 'daily', date: local.dateKey,
        placements: chart.placements, transits: local.keyTransits,
        moonSign: local.moonSign, moonPhase: local.moonPhaseName,
      }),
    });
    if (!res.ok) return local;
    const data = await res.json();
    if (typeof data?.headline === 'string' && Array.isArray(data?.body)) {
      return { ...local, headline: data.headline, summary: data.summary ?? local.summary, body: data.body, source: 'ai-server' };
    }
    return local;
  } catch {
    return local;
  }
}

export interface BondSection { label: string; text: string }

export function bondSections(
  mine: Chart, theirs: Chart, myName: string, theirName: string,
): { headline: string; sections: BondSection[]; synastry: Aspect[] } {
  const synastry = aspectsBetween(mine.placements, theirs.placements).slice(0, 24);
  const find = (c: Chart, p: PlanetName) => c.placements.find((x) => x.planet === p)!;
  const pair = (p: PlanetName, q: PlanetName) =>
    synastry.find((a) => (a.a === p && a.b === q) || (a.a === q && a.b === p));
  const describe = (a: Aspect | undefined, fallback: string) =>
    a ? `${a.a} ${a.type === 'conjunction' ? 'meets' : `in ${a.type} with`} ${a.b} (orb ${a.orb}°). ${aspectText(a)}` : fallback;

  const myMoon = find(mine, 'Moon'); const theirMoon = find(theirs, 'Moon');
  const myVenus = find(mine, 'Venus'); const theirVenus = find(theirs, 'Venus');
  const myMerc = find(mine, 'Mercury'); const theirMerc = find(theirs, 'Mercury');
  const mySun = find(mine, 'Sun'); const theirSun = find(theirs, 'Sun');
  const mySaturn = find(mine, 'Saturn'); const theirSaturn = find(theirs, 'Saturn');
  const sameElement = (a: Sign, b: Sign) =>
    ['Aries', 'Leo', 'Sagittarius'].includes(a) === ['Aries', 'Leo', 'Sagittarius'].includes(b);

  const headline = myMoon.sign === theirMoon.sign || pair('Moon', 'Moon')
    ? 'You find common ground in small routines.'
    : sameElement(mySun.sign, theirSun.sign)
      ? 'Different tempos, a shared direction.'
      : 'You teach each other a second language.';

  const sections: BondSection[] = [
    { label: 'Communication', text: `${myName} thinks in ${myMerc.sign} style — ${SIGN_TRAITS[myMerc.sign].style}. ${theirName} thinks in ${theirMerc.sign} style — ${SIGN_TRAITS[theirMerc.sign].style}. ${describe(pair('Mercury', 'Mercury'), 'No tight Mercury contact: you may need to translate, kindly and out loud, more often than you expect.')}` },
    { label: 'Emotional rhythm', text: `Moon in ${myMoon.sign} meets Moon in ${theirMoon.sign}. ${describe(pair('Moon', 'Moon'), 'Your comfort needs differ; naming them plainly prevents most small misunderstandings.')}` },
    { label: 'Love & affection', text: `Venus in ${myVenus.sign} and Venus in ${theirVenus.sign} describe how each of you gives and receives warmth. ${describe(pair('Venus', 'Mars') ?? pair('Venus', 'Venus'), 'Affection here is learned behaviour — ask, don’t guess.')}` },
    { label: 'Shared values', text: `Sun in ${mySun.sign} with Sun in ${theirSun.sign}: ${SIGN_TRAITS[mySun.sign].keyword} meets ${SIGN_TRAITS[theirSun.sign].keyword}. ${describe(pair('Sun', 'Sun'), 'Your core directions are simply different; shared projects bridge them better than shared opinions.')}` },
    { label: 'Trust', text: `Saturn in ${mySaturn.sign} and Saturn in ${theirSaturn.sign} show where each of you is careful. ${describe(pair('Saturn', 'Moon') ?? pair('Saturn', 'Sun'), 'Trust builds through kept small promises rather than big talks.')}` },
    { label: 'Friendship', text: `The easy contacts between your charts — ${synastry.filter((a) => a.type === 'trine' || a.type === 'sextile').length} soft aspects in the tightest set — are where hanging out feels effortless. Protect that lightness; it is load-bearing.` },
    { label: 'Potential challenges', text: `The harder contacts (${synastry.filter((a) => a.type === 'square' || a.type === 'opposition').length} in the tightest set) mark recurring friction, not incompatibility. ${describe(synastry.find((a) => a.type === 'square' || a.type === 'opposition'), 'No tight hard aspects: your friction will be situational, not structural.')}` },
    { label: 'Personal growth', text: `${theirName}’s chart lights up your ${SIGN_TRAITS[theirSun.sign].keyword}; yours returns the favour through ${SIGN_TRAITS[mySun.sign].keyword}. Growth here looks like borrowing each other’s strengths without keeping score.` },
    { label: 'Relationship dynamics', text: `Overall, this is a ${headline.toLowerCase()} The strongest single contact is ${synastry[0] ? `${synastry[0].a} ${synastry[0].type} ${synastry[0].b} (orb ${synastry[0].orb}°)` : 'not tight, so the relationship is built more by choice than by fate'} — which, honestly, is a good foundation.` },
  ];
  return { headline, sections, synastry };
}
