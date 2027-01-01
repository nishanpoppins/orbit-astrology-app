/**
 * Kerala Jyothisham calculation layer.
 *
 * Sidereal (Nirayana) positions with Lahiri/Chitrapaksha ayanamsa on top
 * of the ephemeris in astro.ts. Nakshatra = 13°20′, Pada = 3°20′,
 * Rashi = 30°, Tithi = 12° of Moon–Sun elongation. Panchangam element
 * end-times are solved numerically. Kollavarsham months begin at the
 * sidereal solar ingress (sankranti) into each Rashi; the civil-day
 * convention used here counts the ingress day as day 1 when ingress is
 * before local sunset, otherwise the next day — regional Panchangams
 * vary, see README.
 */
import { lahiriAyanamsa, longitudeAt, norm360 } from './astro';

export type Lang = 'ml' | 'en';

export const RASHIS = [
  { ml: 'മേടം', en: 'Medam', western: 'Aries', lord: 'Mars' },
  { ml: 'ഇടവം', en: 'Edavam', western: 'Taurus', lord: 'Venus' },
  { ml: 'മിഥുനം', en: 'Midhunam', western: 'Gemini', lord: 'Mercury' },
  { ml: 'കർക്കടകം', en: 'Karkidakam', western: 'Cancer', lord: 'Moon' },
  { ml: 'ചിങ്ങം', en: 'Chingam', western: 'Leo', lord: 'Sun' },
  { ml: 'കന്നി', en: 'Kanni', western: 'Virgo', lord: 'Mercury' },
  { ml: 'തുലാം', en: 'Thulam', western: 'Libra', lord: 'Venus' },
  { ml: 'വൃശ്ചികം', en: 'Vrischikam', western: 'Scorpio', lord: 'Mars' },
  { ml: 'ധനു', en: 'Dhanu', western: 'Sagittarius', lord: 'Jupiter' },
  { ml: 'മകരം', en: 'Makaram', western: 'Capricorn', lord: 'Saturn' },
  { ml: 'കുംഭം', en: 'Kumbham', western: 'Aquarius', lord: 'Saturn' },
  { ml: 'മീനം', en: 'Meenam', western: 'Pisces', lord: 'Jupiter' },
] as const;

export const GRAHAS: Record<string, { ml: string; en: string }> = {
  Sun: { ml: 'സൂര്യൻ', en: 'Suryan' },
  Moon: { ml: 'ചന്ദ്രൻ', en: 'Chandran' },
  Mars: { ml: 'ചൊവ്വ', en: 'Chovva' },
  Mercury: { ml: 'ബുധൻ', en: 'Budhan' },
  Jupiter: { ml: 'വ്യാഴം', en: 'Vyazham' },
  Venus: { ml: 'ശുക്രൻ', en: 'Shukran' },
  Saturn: { ml: 'ശനി', en: 'Shani' },
  'North Node': { ml: 'രാഹു', en: 'Rahu' },
  'South Node': { ml: 'കേതു', en: 'Ketu' },
};

const DASHA_LORDS = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu', 'Jupiter', 'Saturn', 'Mercury'];
export const DASHA_YEARS: Record<string, number> = {
  Ketu: 7, Venus: 20, Sun: 6, Moon: 10, Mars: 7,
  Rahu: 18, Jupiter: 16, Saturn: 19, Mercury: 17,
};

type Gana = 'Deva' | 'Manushya' | 'Rakshasa';
export interface Nakshatra {
  ml: string; en: string; sanskrit: string; symbol: string; symbolMl: string;
  lord: string; gana: Gana; yoni: string;
}
const N = (
  ml: string, en: string, sanskrit: string, symbol: string, symbolMl: string,
  gana: Gana, yoni: string, i: number,
): Nakshatra => ({ ml, en, sanskrit, symbol, symbolMl, gana, yoni, lord: DASHA_LORDS[i % 9] });

export const NAKSHATRAS: Nakshatra[] = [
  N('അശ്വതി', 'Aswathi', 'Ashwini', "Horse's head", 'കുതിരത്തല', 'Deva', 'Horse', 0),
  N('ഭരണി', 'Bharani', 'Bharani', 'Yoni', 'യോനി', 'Manushya', 'Elephant', 1),
  N('കാർത്തിക', 'Karthika', 'Krittika', 'Flame / razor', 'അഗ്നിനാളം', 'Rakshasa', 'Sheep', 2),
  N('രോഹിണി', 'Rohini', 'Rohini', 'Cart / chariot', 'വണ്ടി', 'Manushya', 'Serpent', 3),
  N('മകയിരം', 'Makayiram', 'Mrigashira', "Deer's head", 'മാനിന്റെ തല', 'Deva', 'Serpent', 4),
  N('തിരുവാതിര', 'Thiruvathira', 'Ardra', 'Teardrop / gem', 'കണ്ണുനീർത്തുള്ളി', 'Manushya', 'Dog', 5),
  N('പുണർതം', 'Punartham', 'Punarvasu', 'Bow and quiver', 'വില്ലും ആവനാഴിയും', 'Deva', 'Cat', 6),
  N('പൂയം', 'Pooyam', 'Pushya', "Cow's udder / lotus", 'താമര', 'Deva', 'Sheep', 7),
  N('ആയില്യം', 'Ayilyam', 'Ashlesha', 'Coiled serpent', 'ചുരുണ്ട സർപ്പം', 'Rakshasa', 'Cat', 8),
  N('മകം', 'Makam', 'Magha', 'Royal throne', 'സിംഹാസനം', 'Rakshasa', 'Rat', 9),
  N('പൂരം', 'Pooram', 'Purva Phalguni', 'Hammock / bed', 'കട്ടിൽ', 'Manushya', 'Rat', 10),
  N('ഉത്രം', 'Uthram', 'Uttara Phalguni', 'Bed / fig tree', 'കട്ടിൽ', 'Manushya', 'Cow', 11),
  N('അത്തം', 'Atham', 'Hasta', 'Hand', 'കൈ', 'Deva', 'Buffalo', 12),
  N('ചിത്തിര', 'Chithira', 'Chitra', 'Bright jewel / pearl', 'രത്നം', 'Rakshasa', 'Tiger', 13),
  N('ചോതി', 'Chothi', 'Swati', 'Young sprout / coral', 'തളിര്', 'Deva', 'Buffalo', 14),
  N('വിശാഖം', 'Vishakham', 'Vishakha', 'Triumphal arch', 'വിജയകവാടം', 'Rakshasa', 'Tiger', 15),
  N('അനിഴം', 'Anizham', 'Anuradha', 'Lotus', 'താമര', 'Deva', 'Deer', 16),
  N('തൃക്കേട്ട', 'Thrikketta', 'Jyeshtha', 'Earring / umbrella', 'കുട', 'Rakshasa', 'Deer', 17),
  N('മൂലം', 'Moolam', 'Mula', 'Tied roots', 'വേരുകൾ', 'Rakshasa', 'Dog', 18),
  N('പൂരാടം', 'Pooradam', 'Purva Ashadha', 'Fan / winnowing basket', 'വിശറി', 'Manushya', 'Monkey', 19),
  N('ഉത്രാടം', 'Uthradam', 'Uttara Ashadha', "Elephant's tusk", 'ആനക്കൊമ്പ്', 'Manushya', 'Mongoose', 20),
  N('തിരുവോണം', 'Thiruvonam', 'Shravana', 'Ear / three footprints', 'ചെവി', 'Deva', 'Monkey', 21),
  N('അവിട്ടം', 'Avittam', 'Dhanishta', 'Drum', 'മൃദംഗം', 'Rakshasa', 'Lion', 22),
  N('ചതയം', 'Chathayam', 'Shatabhisha', 'Empty circle', 'വൃത്തം', 'Rakshasa', 'Horse', 23),
  N('പൂരുരുട്ടാതി', 'Pooruruttathi', 'Purva Bhadrapada', 'Sword / two-faced man', 'വാൾ', 'Manushya', 'Lion', 24),
  N('ഉത്രട്ടാതി', 'Uthrattathi', 'Uttara Bhadrapada', 'Serpent / twins', 'സർപ്പം', 'Manushya', 'Cow', 25),
  N('രേവതി', 'Revathi', 'Revati', 'Fish / drum', 'മത്സ്യം', 'Deva', 'Elephant', 26),
];

export const MALAYALAM_MONTHS = [
  { ml: 'ചിങ്ങം', en: 'Chingam', rashi: 4 }, { ml: 'കന്നി', en: 'Kanni', rashi: 5 },
  { ml: 'തുലാം', en: 'Thulam', rashi: 6 }, { ml: 'വൃശ്ചികം', en: 'Vrischikam', rashi: 7 },
  { ml: 'ധനു', en: 'Dhanu', rashi: 8 }, { ml: 'മകരം', en: 'Makaram', rashi: 9 },
  { ml: 'കുംഭം', en: 'Kumbham', rashi: 10 }, { ml: 'മീനം', en: 'Meenam', rashi: 11 },
  { ml: 'മേടം', en: 'Medam', rashi: 0 }, { ml: 'ഇടവം', en: 'Edavam', rashi: 1 },
  { ml: 'മിഥുനം', en: 'Midhunam', rashi: 2 }, { ml: 'കർക്കടകം', en: 'Karkidakam', rashi: 3 },
] as const;

export const siderealLon = (planet: Parameters<typeof longitudeAt>[0], date: Date) =>
  norm360(longitudeAt(planet, date) - lahiriAyanamsa(date));

export function nakshatraOf(siderealLongitude: number) {
  const lon = norm360(siderealLongitude);
  const span = 360 / 27;
  const index = Math.floor(lon / span);
  const pada = Math.floor((lon % span) / (span / 4)) + 1;
  return { index, pada, nakshatra: NAKSHATRAS[index], fraction: (lon % span) / span };
}
export const rashiOf = (siderealLongitude: number) =>
  RASHIS[Math.floor(norm360(siderealLongitude) / 30)];
export const navamsaRashi = (siderealLongitude: number) =>
  RASHIS[Math.floor(norm360(siderealLongitude) / (30 / 9)) % 12];

/* ---------------- sunrise / sunset (NOAA approximation) ---------------- */
export function sunTimes(date: Date, lat: number, lon: number) {
  const rad = Math.PI / 180;
  const start = Date.UTC(date.getUTCFullYear(), 0, 0);
  const doy = Math.floor((Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - start) / 864e5);
  const calc = (isSunrise: boolean) => {
    const lngHour = lon / 15;
    const t = doy + ((isSunrise ? 6 : 18) - lngHour) / 24;
    const M = 0.9856 * t - 3.289;
    let L = M + 1.916 * Math.sin(M * rad) + 0.020 * Math.sin(2 * M * rad) + 282.634;
    L = norm360(L);
    let RA = Math.atan(0.91764 * Math.tan(L * rad)) / rad;
    RA = norm360(RA) + (Math.floor(L / 90) * 90 - Math.floor(norm360(RA) / 90) * 90);
    RA /= 15;
    const sinDec = 0.39782 * Math.sin(L * rad);
    const cosDec = Math.cos(Math.asin(sinDec));
    const cosH = (Math.cos(90.833 * rad) - sinDec * Math.sin(lat * rad)) / (cosDec * Math.cos(lat * rad));
    if (cosH > 1 || cosH < -1) return null;
    let H = Math.acos(cosH) / rad;
    if (isSunrise) H = 360 - H;
    H /= 15;
    const T = H + RA - 0.06571 * t - 6.622;
    const UT = ((T - lngHour) % 24 + 24) % 24;
    const base = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
    let ms = base + UT * 36e5;
    // keep within ±12h of the requested instant's UTC day window
    if (ms - date.getTime() > 18 * 36e5) ms -= 864e5;
    if (date.getTime() - ms > 18 * 36e5) ms += 864e5;
    return new Date(ms);
  };
  return { sunrise: calc(true), sunset: calc(false) };
}

/* ---------------- Kollavarsham ---------------- */
function sankrantiBefore(date: Date): { at: Date; rashiIndex: number } {
  // most recent sidereal Sun ingress into a Rashi
  let lo = new Date(date.getTime() - 40 * 864e5);
  let hi = date;
  const target = Math.floor(siderealLon('Sun', date) / 30) * 30;
  for (let i = 0; i < 60; i++) {
    const mid = new Date((lo.getTime() + hi.getTime()) / 2);
    const lon = siderealLon('Sun', mid);
    const diff = norm360(lon - target);
    if (diff > 180) lo = mid; else hi = mid;
  }
  return { at: hi, rashiIndex: Math.floor(target / 30) };
}
export function kollavarsham(date: Date, timeZone = 'Asia/Kolkata') {
  const { at, rashiIndex } = sankrantiBefore(date);
  const month = MALAYALAM_MONTHS.find((m) => m.rashi === rashiIndex)!;
  const dayKey = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone }).format(d);
  const days = Math.round(
    (Date.parse(dayKey(date)) - Date.parse(dayKey(at))) / 864e5) + 1;
  // Kollam era year increments on Chingam 1 (mid-August): derive the
  // cycle start from this month's sankranti minus elapsed months.
  const monthIdx = MALAYALAM_MONTHS.indexOf(month);
  const cycleStart = new Date(at.getTime() - monthIdx * 30.44 * 864e5);
  const year = cycleStart.getUTCFullYear() - 824;
  return { day: Math.max(1, days), month, monthIndex: monthIdx, year, sankranti: at };
}

/* ---------------- Panchangam ---------------- */
const TITHIS = ['പ്രഥമ', 'ദ്വിതീയ', 'തൃതീയ', 'ചതുർത്ഥി', 'പഞ്ചമി', 'ഷഷ്ഠി', 'സപ്തമി',
  'അഷ്ടമി', 'നവമി', 'ദശമി', 'ഏകാദശി', 'ദ്വാദശി', 'ത്രയോദശി', 'ചതുർദ്ദശി'];
const TITHIS_EN = ['Prathama', 'Dvitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi',
  'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dvadashi', 'Trayodashi', 'Chaturdashi'];
const YOGAS = ['വിഷ്കംഭം', 'പ്രീതി', 'ആയുഷ്മാൻ', 'സൗഭാഗ്യം', 'ശോഭനം', 'അതിഗണ്ഡം', 'സുകർമ്മം',
  'ധൃതി', 'ശൂലം', 'ഗണ്ഡം', 'വൃദ്ധി', 'ധ്രുവം', 'വ്യാഘാതം', 'ഹർഷണം', 'വജ്രം', 'സിദ്ധി',
  'വ്യതീപാതം', 'വരീയാൻ', 'പരിഘം', 'ശിവം', 'സിദ്ധം', 'സാധ്യം', 'ശുഭം', 'ശുക്ലം',
  'ബ്രഹ്മം', 'ഇന്ദ്രം', 'വൈധൃതി'];
const KARANAS = ['ബവം', 'ബാലവം', 'കൗലവം', 'തൈതിലം', 'ഗരജം', 'വണിജം', 'വിഷ്ടി'];
const VARAS = [
  { ml: 'ഞായർ', en: 'Sunday' }, { ml: 'തിങ്കൾ', en: 'Monday' },
  { ml: 'ചൊവ്വ', en: 'Tuesday' }, { ml: 'ബുധൻ', en: 'Wednesday' },
  { ml: 'വ്യാഴം', en: 'Thursday' }, { ml: 'വെള്ളി', en: 'Friday' },
  { ml: 'ശനി', en: 'Saturday' },
];
// segment (of 8 daytime parts) by weekday Sun..Sat
const RAHU_SEG = [8, 2, 7, 5, 6, 4, 3];
const GULIKA_SEG = [7, 6, 5, 4, 3, 2, 1];
const YAMA_SEG = [5, 4, 3, 2, 1, 7, 6];

function nextTransition(date: Date, value: (d: Date) => number, span: number) {
  const start = Math.floor(value(date) / span);
  let lo = date.getTime();
  let hi = lo + 40 * 36e5;
  for (let i = 0; i < 50; i++) {
    const mid = (lo + hi) / 2;
    if (Math.floor(value(new Date(mid)) / span) === start) lo = mid; else hi = mid;
  }
  return new Date(hi);
}

export interface Panchangam {
  vara: { ml: string; en: string };
  tithi: { index: number; ml: string; en: string; pakshaMl: string; pakshaEn: string; endsAt: Date };
  nakshatra: { index: number; pada: number; endsAt: Date };
  yoga: { ml: string; endsAt: Date };
  karana: { ml: string; endsAt: Date };
  moonRashi: (typeof RASHIS)[number];
  sunrise: Date | null; sunset: Date | null;
  rahukalam: [Date, Date] | null; gulikakalam: [Date, Date] | null; yamagandam: [Date, Date] | null;
  kollavarsham: ReturnType<typeof kollavarsham>;
}
export function panchangam(date: Date, lat: number, lon: number, timeZone: string): Panchangam {
  const elong = (d: Date) => norm360(longitudeAt('Moon', d) - longitudeAt('Sun', d));
  const tithiIdx = Math.floor(elong(date) / 12);
  const paksha = tithiIdx < 15 ? 0 : 1;
  const tithiName = tithiIdx === 14
    ? { ml: 'പൗർണമി', en: 'Pournami (full moon)' }
    : tithiIdx === 29
      ? { ml: 'അമാവാസി', en: 'Amavasi (new moon)' }
      : { ml: TITHIS[tithiIdx % 15], en: TITHIS_EN[tithiIdx % 15] };
  const moonSid = (d: Date) => siderealLon('Moon', d);
  const nak = nakshatraOf(moonSid(date));
  const yogaSum = (d: Date) => norm360(siderealLon('Sun', d) + siderealLon('Moon', d));
  const yogaIdx = Math.floor(yogaSum(date) / (360 / 27));
  const karanaIdx = Math.floor(elong(date) / 6);
  const karanaMl = karanaIdx === 0 ? 'കിംസ്തുഘ്നം'
    : karanaIdx >= 57 ? ['ശകുനി', 'ചതുഷ്പാദം', 'നാഗം'][karanaIdx - 57]
      : KARANAS[(karanaIdx - 1) % 7];
  const { sunrise, sunset } = sunTimes(date, lat, lon);
  const weekday = Number(new Intl.DateTimeFormat('en', { timeZone, weekday: 'short' })
    .format(date) === 'Sun' ? 0 : -1);
  const wd = weekday >= 0 ? weekday
    : ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      .indexOf(new Intl.DateTimeFormat('en', { timeZone, weekday: 'short' }).format(date)) + 1;
  const segment = (seg: number): [Date, Date] | null => {
    if (!sunrise || !sunset) return null;
    const part = (sunset.getTime() - sunrise.getTime()) / 8;
    return [new Date(sunrise.getTime() + part * (seg - 1)),
      new Date(sunrise.getTime() + part * seg)];
  };
  return {
    vara: VARAS[wd],
    tithi: {
      index: tithiIdx, ...tithiName,
      pakshaMl: paksha === 0 ? 'ശുക്ലപക്ഷം' : 'കൃഷ്ണപക്ഷം',
      pakshaEn: paksha === 0 ? 'Shukla Paksha (waxing)' : 'Krishna Paksha (waning)',
      endsAt: nextTransition(date, elong, 12),
    },
    nakshatra: {
      index: nak.index, pada: nak.pada,
      endsAt: nextTransition(date, moonSid, 360 / 27),
    },
    yoga: { ml: YOGAS[yogaIdx], endsAt: nextTransition(date, yogaSum, 360 / 27) },
    karana: { ml: karanaMl, endsAt: nextTransition(date, elong, 6) },
    moonRashi: rashiOf(moonSid(date)),
    sunrise, sunset,
    rahukalam: segment(RAHU_SEG[wd]),
    gulikakalam: segment(GULIKA_SEG[wd]),
    yamagandam: segment(YAMA_SEG[wd]),
    kollavarsham: kollavarsham(date, timeZone),
  };
}

/* ---------------- Vimshottari dasha ---------------- */
export interface DashaPeriod { lord: string; start: Date; end: Date }
export function vimshottari(moonSiderealLon: number, birth: Date) {
  const nak = nakshatraOf(moonSiderealLon);
  const startLordIdx = DASHA_LORDS.indexOf(nak.nakshatra.lord);
  const balanceYears = DASHA_YEARS[nak.nakshatra.lord] * (1 - nak.fraction);
  const periods: DashaPeriod[] = [];
  let cursor = birth.getTime();
  const yearMs = 365.25 * 864e5;
  for (let i = 0; i < 9; i++) {
    const lord = DASHA_LORDS[(startLordIdx + i) % 9];
    const years = i === 0 ? balanceYears : DASHA_YEARS[lord];
    const end = cursor + years * yearMs;
    periods.push({ lord, start: new Date(cursor), end: new Date(end) });
    cursor = end;
  }
  const now = Date.now();
  const current = periods.find((p) => now >= p.start.getTime() && now < p.end.getTime())
    ?? periods[0];
  // antardasha within current mahadasha (proportional, from its start)
  const antardashas: DashaPeriod[] = [];
  {
    const total = DASHA_YEARS[current.lord];
    const span = current.end.getTime() - current.start.getTime();
    let c = current.start.getTime();
    const idx = DASHA_LORDS.indexOf(current.lord);
    for (let i = 0; i < 9; i++) {
      const lord = DASHA_LORDS[(idx + i) % 9];
      void total;
      const dur = span * (DASHA_YEARS[lord] / 120);
      antardashas.push({ lord, start: new Date(c), end: new Date(c + dur) });
      c += dur;
    }
  }
  const currentAntar = antardashas.find(
    (p) => now >= p.start.getTime() && now < p.end.getTime()) ?? antardashas[0];
  return { birthNakshatra: nak, balanceYears, periods, current, antardashas, currentAntar };
}

/* ---------------- Porutham (nakshatra matching) ---------------- */
const RAJJU = [0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0, 0, 1, 2, 3, 4, 3, 2, 1, 0];
const VEDHA: Record<number, number> = {
  0: 17, 17: 0, 1: 16, 16: 1, 2: 15, 15: 2, 3: 14, 14: 3, 4: 22, 22: 4,
  5: 21, 21: 5, 6: 20, 20: 6, 7: 19, 19: 7, 8: 18, 18: 8, 9: 26, 26: 9,
  10: 25, 25: 10, 11: 24, 24: 11, 12: 23, 23: 12,
};
const YONI_ENEMIES: [string, string][] = [
  ['Horse', 'Buffalo'], ['Elephant', 'Lion'], ['Sheep', 'Monkey'],
  ['Serpent', 'Mongoose'], ['Dog', 'Deer'], ['Cat', 'Rat'], ['Cow', 'Tiger'],
];
const FRIENDS: Record<string, string[]> = {
  Sun: ['Moon', 'Mars', 'Jupiter'], Moon: ['Sun', 'Mercury'],
  Mars: ['Sun', 'Moon', 'Jupiter'], Mercury: ['Sun', 'Venus'],
  Jupiter: ['Sun', 'Moon', 'Mars'], Venus: ['Mercury', 'Saturn'],
  Saturn: ['Mercury', 'Venus'],
};
export interface PoruthamFactor {
  ml: string; en: string; status: 'good' | 'mid' | 'caution'; noteMl: string; noteEn: string;
}
export function porutham(aIdx: number, bIdx: number): PoruthamFactor[] {
  const a = NAKSHATRAS[aIdx]; const b = NAKSHATRAS[bIdx];
  const count = ((bIdx - aIdx + 27) % 27) + 1; // from A to B inclusive
  const rasiA = Math.floor((aIdx * (360 / 27) + 360 / 54) / 30);
  const rasiB = Math.floor((bIdx * (360 / 27) + 360 / 54) / 30);
  const rasiDist = ((rasiB - rasiA + 12) % 12) + 1;
  const lordA = RASHIS[rasiA].lord; const lordB = RASHIS[rasiB].lord;
  const yoniEnemy = YONI_ENEMIES.some(([x, y]) =>
    (a.yoni === x && b.yoni === y) || (a.yoni === y && b.yoni === x));
  const F = (
    ml: string, en: string, status: PoruthamFactor['status'], noteMl: string, noteEn: string,
  ): PoruthamFactor => ({ ml, en, status, noteMl, noteEn });
  return [
    F('ദിനപ്പൊരുത്തം', 'Dina Porutham',
      [2, 4, 6, 8, 9].includes(count % 9 === 0 ? 9 : count % 9) ? 'good' : 'caution',
      'ദൈനംദിന ജീവിതത്തിലെ യോജിപ്പിനെ സൂചിപ്പിക്കുന്നു.',
      'Reflects day-to-day harmony and wellbeing together.'),
    F('ഗണപ്പൊരുത്തം', 'Gana Porutham',
      a.gana === b.gana ? 'good'
        : [a.gana, b.gana].includes('Rakshasa') && [a.gana, b.gana].includes('Deva') ? 'caution' : 'mid',
      `ഗണങ്ങൾ: ${a.gana} – ${b.gana}. സ്വഭാവപ്പൊരുത്തം നോക്കുന്നു.`,
      `Ganas: ${a.gana} – ${b.gana}. Temperament compatibility.`),
    F('മഹേന്ദ്രപ്പൊരുത്തം', 'Mahendra Porutham',
      [4, 7, 10, 13, 16, 19, 22, 25].includes(count) ? 'good' : 'mid',
      'കുടുംബസൗഖ്യത്തെയും സന്താനഭാഗ്യത്തെയും കുറിച്ച് പരമ്പരാഗതമായി പറയുന്നു.',
      'Traditionally linked with family wellbeing and progeny.'),
    F('സ്ത്രീദീർഘപ്പൊരുത്തം', 'Sthree Deergha Porutham',
      count > 13 ? 'good' : 'mid',
      'ദീർഘകാല ബന്ധത്തിലെ ഐശ്വര്യത്തെ സൂചിപ്പിക്കുന്നു.',
      'Traditionally read for lasting prosperity in the bond.'),
    F('യോനിപ്പൊരുത്തം', 'Yoni Porutham',
      a.yoni === b.yoni ? 'good' : yoniEnemy ? 'caution' : 'mid',
      `യോനികൾ: ${a.yoni} – ${b.yoni}. ശാരീരിക-മാനസിക അടുപ്പം.`,
      `Yonis: ${a.yoni} – ${b.yoni}. Physical and instinctive closeness.`),
    F('രാശിപ്പൊരുത്തം', 'Rasi Porutham',
      [1, 3, 4, 7, 10, 11].includes(rasiDist) ? 'good' : 'caution',
      `ജന്മരാശികൾ തമ്മിലുള്ള അകലം ${rasiDist}.`,
      `Distance between birth Rashis: ${rasiDist}.`),
    F('രാശ്യാധിപപ്പൊരുത്തം', 'Rasyadhipa Porutham',
      lordA === lordB || (FRIENDS[lordA]?.includes(lordB) && FRIENDS[lordB]?.includes(lordA))
        ? 'good' : FRIENDS[lordA]?.includes(lordB) || FRIENDS[lordB]?.includes(lordA) ? 'mid' : 'caution',
      `രാശ്യാധിപന്മാർ: ${GRAHAS[lordA].ml} – ${GRAHAS[lordB].ml}.`,
      `Rashi lords: ${lordA} – ${lordB} and their friendship.`),
    F('വശ്യപ്പൊരുത്തം', 'Vasya Porutham',
      rasiDist === 1 || rasiDist === 7 ? 'good' : 'mid',
      'പരസ്പര ആകർഷണവും സ്വാധീനവും.',
      'Mutual attraction and influence.'),
    F('രജ്ജുപ്പൊരുത്തം', 'Rajju Porutham',
      RAJJU[aIdx] === RAJJU[bIdx] ? 'caution' : 'good',
      RAJJU[aIdx] === RAJJU[bIdx]
        ? 'ഒരേ രജ്ജു — പരമ്പരാഗതമായി ശ്രദ്ധിക്കേണ്ടതായി പറയുന്നു.'
        : 'വ്യത്യസ്ത രജ്ജുക്കൾ — അനുകൂലം.',
      RAJJU[aIdx] === RAJJU[bIdx]
        ? 'Same Rajju group — traditionally treated with caution.'
        : 'Different Rajju groups — favourable.'),
    F('വേധപ്പൊരുത്തം', 'Vedha Porutham',
      VEDHA[aIdx] === bIdx ? 'caution' : 'good',
      VEDHA[aIdx] === bIdx ? 'വേധ നക്ഷത്രജോഡി.' : 'വേധമില്ല — അനുകൂലം.',
      VEDHA[aIdx] === bIdx ? 'A Vedha (afflicting) star pair.' : 'No Vedha affliction — favourable.'),
  ];
}

/* ---------------- star birthday ---------------- */
export function nextStarBirthday(janmaIdx: number, birthMonthIdx: number, from = new Date()) {
  let fallback: Date | null = null;
  for (let d = 1; d < 420; d++) {
    const date = new Date(from.getTime() + d * 864e5);
    if (nakshatraOf(siderealLon('Moon', date)).index === janmaIdx) {
      if (!fallback) fallback = date;
      if (kollavarsham(date).monthIndex === birthMonthIdx) return { date, inBirthMonth: true };
    }
  }
  return { date: fallback ?? from, inBirthMonth: false };
}

/** Simplified Kerala boundary (lat/lon) for the splash highlight. */
export const KERALA_OUTLINE: [number, number][] = [
  [12.75, 74.85], [12.45, 75.05], [11.95, 75.35], [11.55, 75.65], [11.25, 75.78],
  [10.95, 75.95], [10.55, 76.05], [10.25, 76.18], [9.95, 76.28], [9.55, 76.35],
  [9.15, 76.42], [8.85, 76.55], [8.45, 76.95], [8.08, 77.55], [8.35, 77.35],
  [8.75, 77.15], [9.05, 77.05], [9.35, 77.15], [9.65, 77.15], [10.05, 77.05],
  [10.35, 76.95], [10.65, 76.85], [10.95, 76.65], [11.25, 76.45], [11.65, 76.25],
  [12.05, 75.95], [12.45, 75.55], [12.75, 75.15], [12.75, 74.85],
];
