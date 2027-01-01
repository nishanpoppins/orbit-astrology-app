/**
 * Orbit astronomy engine.
 *
 * Planetary longitudes use the JPL Keplerian elements table (valid 1800–2050,
 * Standish 1992) — the same approximate ephemeris NASA publishes for
 * low-precision work. Typical accuracy: arc-minutes for inner planets,
 * a few tenths of a degree for the outer planets and the Moon (Meeus
 * low-precision lunar series). This is a genuine calculation from orbital
 * elements, not stored horoscope data. For arc-second work, swap this module
 * for Swiss Ephemeris behind the same interface (see docs/ASTROLOGY_ENGINE.md).
 *
 * Astronomical calculation is kept strictly separate from interpretation
 * (services/interpret.ts).
 */

export const SIGNS = [
  'Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo',
  'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces',
] as const;
export type Sign = (typeof SIGNS)[number];

export type PlanetName =
  | 'Sun' | 'Moon' | 'Mercury' | 'Venus' | 'Mars' | 'Jupiter'
  | 'Saturn' | 'Uranus' | 'Neptune' | 'Pluto' | 'North Node';

export interface BirthInput {
  /** ISO date yyyy-mm-dd */
  date: string;
  /** HH:mm local time, or null when unknown */
  time: string | null;
  latitude: number;
  longitude: number;
  /** IANA timezone of the birthplace */
  timeZone: string;
}

export interface Placement {
  planet: PlanetName;
  /** Ecliptic longitude 0–360 (tropical unless system = sidereal) */
  longitude: number;
  sign: Sign;
  degreeInSign: number;
  house: number | null;
  retrograde: boolean;
  /** degrees per day */
  speed: number;
}

export interface Aspect {
  a: PlanetName; b: PlanetName;
  type: 'conjunction' | 'sextile' | 'square' | 'trine' | 'opposition';
  angle: number; orb: number; applying: boolean;
}

export type HouseSystem = 'whole' | 'equal' | 'porphyry';
export type ZodiacSystem = 'tropical' | 'sidereal';

export interface Chart {
  utc: Date;
  placements: Placement[];
  ascendant: number | null;
  midheaven: number | null;
  houseCusps: number[] | null; // 12 cusps, index 0 = house 1
  aspects: Aspect[];
  timeKnown: boolean;
  ayanamsa: number;
  system: ZodiacSystem;
  houseSystem: HouseSystem;
}

const RAD = Math.PI / 180;
export const norm360 = (d: number) => ((d % 360) + 360) % 360;
export const signOf = (lon: number): Sign => SIGNS[Math.floor(norm360(lon) / 30)];
export const degreeInSign = (lon: number) => norm360(lon) % 30;
export function formatDegree(lon: number): string {
  const d = degreeInSign(lon);
  const whole = Math.floor(d);
  const mins = Math.floor((d - whole) * 60);
  return `${whole}°${String(mins).padStart(2, '0')}′ ${signOf(lon)}`;
}

/** Julian day from a UTC Date. */
export function julianDay(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

/* JPL Table 1: a(AU), e, I(deg), L(deg), ϖ(deg), Ω(deg) + rates / Julian century */
const ELEMENTS: Record<string, [number[], number[]]> = {
  Mercury: [[0.38709927, 0.20563593, 7.00497902, 252.2503235, 77.45779628, 48.33076593],
            [0.00000037, 0.00001906, -0.00594749, 149472.67411175, 0.16047689, -0.12534081]],
  Venus:   [[0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],
            [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418]],
  Earth:   [[1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],
            [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0]],
  Mars:    [[1.52371034, 0.0933941, 1.84969142, -4.55343205, -23.94362959, 49.55953891],
            [0.00001847, 0.00007882, -0.00813131, 19140.30268499, 0.44441088, -0.29257343]],
  Jupiter: [[5.202887, 0.04838624, 1.30439695, 34.39644051, 14.72847983, 100.47390909],
            [-0.00011607, -0.00013253, -0.00183714, 3034.74612775, 0.21252668, 0.20469106]],
  Saturn:  [[9.53667594, 0.05386179, 2.48599187, 49.95424423, 92.59887831, 113.66242448],
            [-0.0012506, -0.00050991, 0.00193609, 1222.49362201, -0.41897216, -0.28867794]],
  Uranus:  [[19.18916464, 0.04725744, 0.77263783, 313.23810451, 170.9542763, 74.01692503],
            [-0.00196176, -0.00004397, -0.00242939, 428.48202785, 0.40805281, 0.04240589]],
  Neptune: [[30.06992276, 0.00859048, 1.77004347, -55.12002969, 44.96476227, 131.78422574],
            [0.00026291, 0.00005105, 0.00035372, 218.45945325, -0.32241464, -0.00508664]],
  Pluto:   [[39.48211675, 0.2488273, 17.14001206, 238.92903833, 224.06891629, 110.30393684],
            [-0.00031596, 0.0000517, 0.00004818, 145.20780515, -0.04062942, -0.01183482]],
};

/** Heliocentric ecliptic rectangular coordinates (AU), J2000 ecliptic. */
function heliocentric(name: string, jd: number): [number, number, number] {
  const T = (jd - 2451545.0) / 36525;
  const [base, rate] = ELEMENTS[name];
  const [a, e, I, L, wbar, node] = base.map((v, i) => v + rate[i] * T);
  const w = (wbar - node) * RAD;              // argument of perihelion
  const M = norm360(L - wbar) * RAD;          // mean anomaly
  // Solve Kepler's equation E - e sinE = M (Newton iterations)
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 12; i++) {
    E = E - (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
  }
  const xp = a * (Math.cos(E) - e);
  const yp = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const cw = Math.cos(w), sw = Math.sin(w);
  const cO = Math.cos(node * RAD), sO = Math.sin(node * RAD);
  const cI = Math.cos(I * RAD), sI = Math.sin(I * RAD);
  const x = (cw * cO - sw * sO * cI) * xp + (-sw * cO - cw * sO * cI) * yp;
  const y = (cw * sO + sw * cO * cI) * xp + (-sw * sO + cw * cO * cI) * yp;
  const z = sw * sI * xp + cw * sI * yp;
  return [x, y, z];
}

/** Moon geocentric ecliptic longitude (Meeus low-precision series, ~0.3°). */
function moonLongitude(jd: number): number {
  const T = (jd - 2451545.0) / 36525;
  const Lp = norm360(218.3164477 + 481267.88123421 * T);
  const D = norm360(297.8501921 + 445267.1114034 * T) * RAD;
  const M = norm360(357.5291092 + 35999.0502909 * T) * RAD;
  const Mp = norm360(134.9633964 + 477198.8675055 * T) * RAD;
  const F = norm360(93.272095 + 483202.0175233 * T) * RAD;
  return norm360(
    Lp
    + 6.289 * Math.sin(Mp)
    + 1.274 * Math.sin(2 * D - Mp)
    + 0.658 * Math.sin(2 * D)
    + 0.214 * Math.sin(2 * Mp)
    - 0.186 * Math.sin(M)
    - 0.114 * Math.sin(2 * F)
    + 0.059 * Math.sin(2 * D - 2 * Mp)
    + 0.057 * Math.sin(2 * D - M - Mp)
    + 0.053 * Math.sin(2 * D + Mp),
  );
}

/** Tropical geocentric ecliptic longitude of a body at a UTC instant. */
export function longitudeAt(planet: PlanetName, date: Date): number {
  const jd = julianDay(date);
  if (planet === 'Moon') return moonLongitude(jd);
  if (planet === 'North Node') {
    const T = (jd - 2451545.0) / 36525;
    return norm360(125.04452 - 1934.136261 * T);
  }
  const earth = heliocentric('Earth', jd);
  if (planet === 'Sun') return norm360(Math.atan2(-earth[1], -earth[0]) / RAD);
  const p = heliocentric(planet, jd);
  return norm360(Math.atan2(p[1] - earth[1], p[0] - earth[0]) / RAD);
}

/** Lahiri ayanamsa (degrees) — linear approximation, arc-minute class. */
export function lahiriAyanamsa(date: Date): number {
  const years = (julianDay(date) - 2451545.0) / 365.25;
  return 23.853 + 0.013969 * years;
}

/** Moon phase: illumination 0–1 and phase name. */
export function moonPhase(date: Date): { illumination: number; name: string; ageDays: number } {
  const elong = norm360(longitudeAt('Moon', date) - longitudeAt('Sun', date));
  const illumination = (1 - Math.cos(elong * RAD)) / 2;
  const names = ['New Moon', 'Waxing Crescent', 'First Quarter', 'Waxing Gibbous',
    'Full Moon', 'Waning Gibbous', 'Last Quarter', 'Waning Crescent'];
  return {
    illumination,
    name: names[Math.floor(((elong + 22.5) % 360) / 45)],
    ageDays: (elong / 360) * 29.53058867,
  };
}

/** Offset (minutes east of UTC) of an IANA zone at an instant, via Intl. */
export function tzOffsetMinutes(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone, hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  }).formatToParts(instant);
  const get = (t: string) => Number(parts.find((p) => p.type === t)?.value ?? 0);
  const asUTC = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
  return Math.round((asUTC - instant.getTime()) / 60000);
}

/** Convert a local birth date/time in an IANA zone to the UTC instant. */
export function birthToUTC(input: BirthInput): Date {
  const [y, m, d] = input.date.split('-').map(Number);
  const [hh, mm] = (input.time ?? '12:00').split(':').map(Number);
  let guess = Date.UTC(y, m - 1, d, hh, mm);
  // Two passes settle historical offsets / DST boundaries.
  for (let i = 0; i < 2; i++) {
    const offset = tzOffsetMinutes(new Date(guess), input.timeZone);
    guess = Date.UTC(y, m - 1, d, hh, mm) - offset * 60000;
  }
  return new Date(guess);
}

function gmstDegrees(date: Date): number {
  const jd = julianDay(date);
  const T = (jd - 2451545.0) / 36525;
  return norm360(280.46061837 + 360.98564736629 * (jd - 2451545.0)
    + 0.000387933 * T * T - (T * T * T) / 38710000);
}

export function ascendantMC(date: Date, latitude: number, longitude: number) {
  const ramc = norm360(gmstDegrees(date) + longitude);
  const eps = 23.4392911 * RAD;
  const ramcR = ramc * RAD;
  let mc = Math.atan2(Math.tan(ramcR), Math.cos(eps)) / RAD;
  mc = norm360(mc);
  // Place MC in the same half as RAMC
  if (Math.abs(norm360(mc - ramc + 180) - 180) > 90) mc = norm360(mc + 180);
  const asc = norm360(Math.atan2(
    Math.cos(ramcR),
    -(Math.sin(ramcR) * Math.cos(eps) + Math.tan(latitude * RAD) * Math.sin(eps)),
  ) / RAD);
  return { ascendant: asc, midheaven: mc, ramc };
}

function houseCusps(asc: number, mc: number, system: HouseSystem): number[] {
  if (system === 'whole') {
    const start = Math.floor(asc / 30) * 30;
    return Array.from({ length: 12 }, (_, i) => norm360(start + i * 30));
  }
  if (system === 'equal') {
    return Array.from({ length: 12 }, (_, i) => norm360(asc + i * 30));
  }
  // Porphyry: trisect each quadrant between the angles.
  const cusps = new Array(12).fill(0);
  const quad = (from: number, to: number) => norm360(to - from);
  cusps[0] = asc; cusps[9] = mc;
  cusps[6] = norm360(asc + 180); cusps[3] = norm360(mc + 180);
  const q1 = quad(mc, asc) / 3;          // houses 11, 12
  cusps[10] = norm360(mc + q1); cusps[11] = norm360(mc + 2 * q1);
  const q2 = quad(asc, cusps[3]) / 3;    // houses 2, 3
  cusps[1] = norm360(asc + q2); cusps[2] = norm360(asc + 2 * q2);
  const q3 = quad(cusps[3], cusps[6]) / 3; // houses 5, 6
  cusps[4] = norm360(cusps[3] + q3); cusps[5] = norm360(cusps[3] + 2 * q3);
  const q4 = quad(cusps[6], mc) / 3;     // houses 8, 9
  cusps[7] = norm360(cusps[6] + q4); cusps[8] = norm360(cusps[6] + 2 * q4);
  return cusps;
}

function houseOf(lon: number, cusps: number[]): number {
  for (let i = 0; i < 12; i++) {
    const start = cusps[i];
    const span = norm360(cusps[(i + 1) % 12] - start) || 360;
    if (norm360(lon - start) < span) return i + 1;
  }
  return 1;
}

const ASPECT_DEFS: { type: Aspect['type']; angle: number; orb: number }[] = [
  { type: 'conjunction', angle: 0, orb: 8 },
  { type: 'sextile', angle: 60, orb: 4 },
  { type: 'square', angle: 90, orb: 6 },
  { type: 'trine', angle: 120, orb: 6 },
  { type: 'opposition', angle: 180, orb: 8 },
];

export function aspectsBetween(
  a: { planet: PlanetName; longitude: number; speed?: number }[],
  b?: { planet: PlanetName; longitude: number; speed?: number }[],
): Aspect[] {
  const out: Aspect[] = [];
  const listB = b ?? a;
  for (let i = 0; i < a.length; i++) {
    for (let j = 0; j < listB.length; j++) {
      if (!b && j <= i) continue;
      if (b && a[i].planet === listB[j].planet && a === b) continue;
      const sep = Math.abs(norm360(a[i].longitude - listB[j].longitude + 180) - 180);
      for (const def of ASPECT_DEFS) {
        const orb = Math.abs(sep - def.angle);
        const luminary = ['Sun', 'Moon'].includes(a[i].planet) || ['Sun', 'Moon'].includes(listB[j].planet);
        if (orb <= def.orb + (luminary ? 2 : 0)) {
          const relSpeed = (a[i].speed ?? 0) - (listB[j].speed ?? 0);
          const signed = norm360(a[i].longitude - listB[j].longitude + 180) - 180;
          const applying = Math.sign(signed) * relSpeed < 0
            ? Math.abs(sep) < def.angle || def.angle === 0
            : Math.abs(sep) > def.angle;
          out.push({
            a: a[i].planet, b: listB[j].planet, type: def.type,
            angle: def.angle, orb: Math.round(orb * 10) / 10, applying,
          });
        }
      }
    }
  }
  return out.sort((x, y) => x.orb - y.orb);
}

const PLANETS: PlanetName[] = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars',
  'Jupiter', 'Saturn', 'Uranus', 'Neptune', 'Pluto', 'North Node'];

export function computeChart(
  input: BirthInput,
  opts: { system?: ZodiacSystem; houseSystem?: HouseSystem } = {},
): Chart {
  const system = opts.system ?? 'tropical';
  const houseSystem = opts.houseSystem ?? 'whole';
  const utc = birthToUTC(input);
  const ayanamsa = lahiriAyanamsa(utc);
  const shift = system === 'sidereal' ? ayanamsa : 0;
  const timeKnown = input.time !== null;

  const angles = timeKnown ? ascendantMC(utc, input.latitude, input.longitude) : null;
  const asc = angles ? norm360(angles.ascendant - shift) : null;
  const mc = angles ? norm360(angles.midheaven - shift) : null;
  const cusps = asc !== null && mc !== null ? houseCusps(asc, mc, houseSystem) : null;

  const placements: Placement[] = PLANETS.map((planet) => {
    const lon = norm360(longitudeAt(planet, utc) - shift);
    const before = longitudeAt(planet, new Date(utc.getTime() - 43200000));
    const after = longitudeAt(planet, new Date(utc.getTime() + 43200000));
    let speed = norm360(after - before + 180) - 180; // per day
    if (planet === 'North Node') speed = -0.053;
    return {
      planet, longitude: lon, sign: signOf(lon), degreeInSign: degreeInSign(lon),
      house: cusps ? houseOf(lon, cusps) : null,
      retrograde: speed < 0 && planet !== 'Sun' && planet !== 'Moon',
      speed: Math.round(speed * 1000) / 1000,
    };
  });

  return {
    utc, placements, ascendant: asc, midheaven: mc, houseCusps: cusps,
    aspects: aspectsBetween(placements), timeKnown, ayanamsa, system, houseSystem,
  };
}

/** Transiting placements for an instant (no houses of their own). */
export function transitsAt(date: Date, system: ZodiacSystem = 'tropical'): Placement[] {
  const shift = system === 'sidereal' ? lahiriAyanamsa(date) : 0;
  return PLANETS.map((planet) => {
    const lon = norm360(longitudeAt(planet, date) - shift);
    const before = longitudeAt(planet, new Date(date.getTime() - 43200000));
    const after = longitudeAt(planet, new Date(date.getTime() + 43200000));
    const speed = norm360(after - before + 180) - 180;
    return {
      planet, longitude: lon, sign: signOf(lon), degreeInSign: degreeInSign(lon),
      house: null, retrograde: speed < 0 && planet !== 'Sun' && planet !== 'Moon',
      speed: Math.round(speed * 1000) / 1000,
    };
  });
}

export const ELEMENTS_OF_SIGN: Record<Sign, 'Fire' | 'Earth' | 'Air' | 'Water'> = {
  Aries: 'Fire', Leo: 'Fire', Sagittarius: 'Fire',
  Taurus: 'Earth', Virgo: 'Earth', Capricorn: 'Earth',
  Gemini: 'Air', Libra: 'Air', Aquarius: 'Air',
  Cancer: 'Water', Scorpio: 'Water', Pisces: 'Water',
};
export const MODALITY_OF_SIGN: Record<Sign, 'Cardinal' | 'Fixed' | 'Mutable'> = {
  Aries: 'Cardinal', Cancer: 'Cardinal', Libra: 'Cardinal', Capricorn: 'Cardinal',
  Taurus: 'Fixed', Leo: 'Fixed', Scorpio: 'Fixed', Aquarius: 'Fixed',
  Gemini: 'Mutable', Virgo: 'Mutable', Sagittarius: 'Mutable', Pisces: 'Mutable',
};
