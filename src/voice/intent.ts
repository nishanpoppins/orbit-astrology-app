/**
 * Orbit Voice intent engine — Malayalam, English and Manglish.
 * Pure functions: recognition text in, structured intent out. All factual
 * answers are produced from the calculation engine, never invented.
 */
export type VoiceIntent =
  | 'janmaNakshatra' | 'jathakam' | 'dasha' | 'shaniDasha' | 'vyazhamattam'
  | 'rahukalam' | 'starBirthday' | 'porutham' | 'todayReading'
  | 'tomorrowNakshatra' | 'moon' | 'visiblePlanets' | 'fullMoon'
  | 'openJathakam' | 'openPanchangam' | 'openPorutham' | 'openToday'
  | 'lightMode' | 'darkMode' | 'malayalamLang' | 'englishLang'
  | 'reminder' | 'addFamily' | 'greeting' | 'unknown';

const RULES: [VoiceIntent, RegExp][] = [
  ['openJathakam', /(ജാതകം കാണ|jathakam kaan|show.*(chart|jathakam)|open.*chart)/i],
  ['openPanchangam', /(പഞ്ചാംഗം കാണ|panchangam kaan|show.*panchangam|open.*panchangam)/i],
  ['openPorutham', /(പൊരുത്തം കാണ|porutham kaan|show.*porutham)/i],
  ['lightMode', /(ലൈറ്റ് മോഡ|light mode|velutha)/i],
  ['darkMode', /(ഡാർക്ക് മോഡ|dark mode|irunda)/i],
  ['malayalamLang', /(മലയാളത്തിലേക്ക്|malayalathilekk|switch.*malayalam|malayalam.*maatt)/i],
  ['englishLang', /(ഇംഗ്ലീഷിലേക്ക്|englishilekk|switch.*english)/i],
  ['reminder', /(ഓർമ്മിപ്പിക്ക|ormmippikk|remind)/i],
  ['addFamily', /(അമ്മയുടെ ജാതകം ചേർക്ക|ammayude|add.*(family|mother|amma)|profile.*ch)/i],
  ['shaniDasha', /(ശനിദശ|shani ?dasha|saturn dasha)/i],
  ['vyazhamattam', /(വ്യാഴമാറ്റം|vyazha ?mattam|jupiter.*(transit|change))/i],
  ['starBirthday', /(നക്ഷത്രപ്പിറന്നാൾ|nakshatra ?pirannal|star birthday)/i],
  ['rahukalam', /(രാഹുകാലം|rahu ?kalam)/i],
  ['tomorrowNakshatra', /(നാളത്തെ നക്ഷത്രം|naalathe nakshatra|tomorrow.*nakshatra)/i],
  ['fullMoon', /(പൗർണമി|pournami|full moon)/i],
  ['visiblePlanets', /(ആകാശത്ത്.*ഗ്രഹം|aakashath.*graham|which planet|visible planet|graham etha)/i],
  ['moon', /(ചന്ദ്രനെ|chandrane|moon.*(see|phase)|chandran)/i],
  ['porutham', /(പൊരുത്തം|porutham|compatibility|match)/i],
  ['dasha', /(ദശ|dasha|apaharam|അപഹാരം)/i],
  ['jathakam', /(ജാതകം|jathakam|horoscope|birth chart)/i],
  ['janmaNakshatra', /(എന്റെ നാൾ|ente naal|janma ?nakshatra|birth star|naal entha|നാൾ എന്ത)/i],
  ['todayReading', /(ഇന്നത്തെ (ദിവസം|ഫലം)|innathe (divasam|phalam)|today.*(reading|how)|innu enikk|ഇന്ന് എനിക്ക്)/i],
  ['greeting', /^(നമസ്കാരം|namaskaram|hello|hi|hey)\b/i],
];

export function detectIntent(text: string): VoiceIntent {
  const s = text.trim();
  for (const [intent, re] of RULES) if (re.test(s)) return intent;
  return 'unknown';
}

/* ---- Malayalam number / time parsing for voice onboarding ---- */
const ML_NUMBERS: Record<string, number> = {
  'ഒന്ന്': 1, 'ഒരു': 1, 'രണ്ട്': 2, 'രണ്ടു': 2, 'മൂന്ന്': 3, 'മൂന്നു': 3,
  'നാല്': 4, 'നാലു': 4, 'അഞ്ച്': 5, 'അഞ്ചു': 5, 'ആറ്': 6, 'ആറു': 6,
  'ഏഴ്': 7, 'ഏഴു': 7, 'എട്ട്': 8, 'എട്ടു': 8, 'ഒമ്പത്': 9, 'ഒൻപത്': 9,
  'പത്ത്': 10, 'പത്തു': 10, 'പതിനൊന്ന്': 11, 'പന്ത്രണ്ട്': 12, 'പന്ത്രണ്ടു': 12,
};
const ML_FRACTIONS: [RegExp, number][] = [
  [/മുക്കാൽ$/, 45], [/കാൽ$/, 15], [/ര$/, 30],
];
/**
 * Parse Malayalam time expressions:
 * രാവിലെ ആറര (06:30), വൈകിട്ട് അഞ്ചേകാൽ (17:15), രാത്രി പന്ത്രണ്ടര (00:30),
 * പുലർച്ചെ നാലുമണി (04:00), രാത്രി ഒമ്പത് മണിക്ക് (21:00), 6:30, 6.30 am
 */
export function parseMalayalamTime(text: string): string | null {
  const s = text.trim();
  const digit = s.match(/(\d{1,2})[:.](\d{2})\s*(am|pm)?/i);
  if (digit) {
    let h = Number(digit[1]);
    if (/pm/i.test(digit[3] ?? '') && h < 12) h += 12;
    if (/am/i.test(digit[3] ?? '') && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${digit[2]}`;
  }
  let period: 'morning' | 'evening' | 'night' | 'dawn' | null = null;
  if (/രാവിലെ|ravile|morning/i.test(s)) period = 'morning';
  else if (/വൈകിട്ട്|വൈകുന്നേരം|vaikitt|evening/i.test(s)) period = 'evening';
  else if (/രാത്രി|raathri|night/i.test(s)) period = 'night';
  else if (/പുലർച്ചെ|pularche|dawn/i.test(s)) period = 'dawn';

  let hour: number | null = null;
  let minutes = 0;
  for (const token of s.split(/\s+/)) {
    const clean = token.replace(/(മണിക്ക്|മണി|ന്)$/, '');
    for (const [re, mins] of ML_FRACTIONS) {
      if (re.test(clean)) {
        minutes = mins;
        const base = clean.replace(re, '').replace(/േ$/, '');
        for (const [word, n] of Object.entries(ML_NUMBERS)) {
          if (base.startsWith(word.slice(0, 3)) || word.startsWith(base)) hour = n;
        }
      }
    }
    if (ML_NUMBERS[clean] != null) hour = ML_NUMBERS[clean];
    const num = clean.match(/^(\d{1,2})$/);
    if (num) hour = Number(num[1]);
  }
  if (hour == null) return null;
  if (period === 'evening' && hour < 12) hour += 12;
  if (period === 'night') hour = hour === 12 ? 0 : hour < 7 ? hour : hour + 12;
  if (period === 'morning' && hour === 12) hour = 0;
  return `${String(hour % 24).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

const ML_MONTHS: Record<string, number> = {
  'ജനുവരി': 1, 'ഫെബ്രുവരി': 2, 'മാർച്ച്': 3, 'ഏപ്രിൽ': 4, 'മേയ്': 5, 'മെയ്': 5,
  'ജൂൺ': 6, 'ജൂലൈ': 7, 'ആഗസ്റ്റ്': 8, 'സെപ്റ്റംബർ': 9, 'ഒക്ടോബർ': 10,
  'നവംബർ': 11, 'ഡിസംബർ': 12,
  january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7,
  august: 8, september: 9, october: 10, november: 11, december: 12,
};
/** Parse "1996 മേയ് 12", "12 May 1996", "12/05/1996". Ambiguous → null. */
export function parseSpokenDate(text: string): string | null {
  const s = text.trim().toLowerCase();
  const iso = s.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (iso) return iso[0];
  const slash = s.match(/(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slash) {
    const [, d, m, y] = slash;
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`;
  }
  let month: number | null = null;
  for (const [name, n] of Object.entries(ML_MONTHS)) {
    if (s.includes(name)) month = n;
  }
  const year = s.match(/(19|20)\d{2}/)?.[0];
  const nums = ((year ? s.replace(year, '') : s).match(/\d{1,2}/g) ?? []).map(Number).filter((n) => n >= 1 && n <= 31);
  if (month && year && nums.length >= 1) {
    return `${year}-${String(month).padStart(2, '0')}-${String(nums[0]).padStart(2, '0')}`;
  }
  return null;
}
