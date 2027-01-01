/** Orbit localisation — Malayalam first, English second. */
import type { Lang } from './services/kerala';

export const STRINGS = {
  today: { ml: 'ഇന്ന്', en: 'Today' },
  jathakam: { ml: 'ജാതകം', en: 'Jathakam' },
  porutham: { ml: 'പൊരുത്തം', en: 'Porutham' },
  panchangam: { ml: 'പഞ്ചാംഗം', en: 'Panchangam' },
  journal: { ml: 'ഡയറി', en: 'Journal' },
  profile: { ml: 'പ്രൊഫൈൽ', en: 'Profile' },
  dailyReading: { ml: 'ഇന്നത്തെ നക്ഷത്രഫലം', en: "Today's nakshatra reading" },
  readMore: { ml: 'വിശദമായി വായിക്കാം', en: 'Read more' },
  todaysDetails: { ml: 'ഇന്നത്തെ വിശേഷങ്ങൾ', en: "Today's details" },
  tonightSky: { ml: 'ഇന്നത്തെ ആകാശം', en: "Tonight's sky" },
  askOrbit: { ml: 'ചോദിക്കാം', en: 'Ask Orbit' },
  janmaNakshatra: { ml: 'ജന്മനക്ഷത്രം', en: 'Janmanakshatram (birth star)' },
  todaysNakshatra: { ml: 'ഇന്നത്തെ നക്ഷത്രം', en: "Today's nakshatram" },
  janmaRashi: { ml: 'ജന്മരാശി', en: 'Janma Rashi' },
  lagna: { ml: 'ലഗ്നം', en: 'Lagna' },
  pada: { ml: 'നക്ഷത്രപാദം', en: 'Nakshatra Pada' },
  sunrise: { ml: 'ഉദയം', en: 'Sunrise' },
  sunset: { ml: 'അസ്തമയം', en: 'Sunset' },
  rahukalam: { ml: 'രാഹുകാലം', en: 'Rahukalam' },
  moonRashi: { ml: 'ചന്ദ്രരാശി', en: 'Moon Rashi' },
  tithi: { ml: 'തിഥി', en: 'Tithi' },
  vara: { ml: 'വാരം', en: 'Vara (weekday)' },
  yoga: { ml: 'യോഗം', en: 'Yoga' },
  karana: { ml: 'കരണം', en: 'Karana' },
  malayalamMonth: { ml: 'മലയാളമാസം', en: 'Malayalam month' },
  starBirthday: { ml: 'നക്ഷത്രപ്പിറന്നാൾ', en: 'Nakshatra birthday' },
  appearance: { ml: 'രൂപഭാവം', en: 'Appearance' },
  language: { ml: 'ഭാഷ', en: 'Language' },
  settings: { ml: 'ക്രമീകരണങ്ങൾ', en: 'Settings' },
  continue: { ml: 'തുടരുക', en: 'Continue' },
  back: { ml: 'തിരികെ', en: 'Back' },
} as const;

export type StringKey = keyof typeof STRINGS;
export const t = (lang: Lang, key: StringKey) => STRINGS[key][lang];

export const GREETINGS = {
  morning: { ml: 'സുപ്രഭാതം', en: 'Good morning' },
  afternoon: { ml: 'ശുഭ ഉച്ച', en: 'Good afternoon' },
  evening: { ml: 'ശുഭ സന്ധ്യ', en: 'Good evening' },
  night: { ml: 'ശുഭ രാത്രി', en: 'Good night' },
} as const;
