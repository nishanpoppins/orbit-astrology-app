/**
 * "നിങ്ങളെക്കുറിച്ച് ചുരുക്കത്തിൽ" — a personal astrology summary in simple
 * spoken Malayalam (English too), generated from the real calculated
 * sidereal chart. Traditional interpretation, clearly labelled; no
 * scores, no frightening or guaranteed predictions.
 */
import {
  GRAHAS, NAKSHATRAS, nakshatraOf, rashiOf, vimshottari, type Lang,
} from './kerala';

/** One plain line per nakshatra — how the star is traditionally described. */
export const NAKSHATRA_TRAITS: { ml: string; en: string }[] = [
  { ml: 'വേഗവും ഉത്സാഹവും; പുതിയത് തുടങ്ങാൻ മുന്നിൽ നിൽക്കുന്നവർ', en: 'quick and energetic; first to start something new' },
  { ml: 'ഉത്തരവാദിത്തബോധവും സഹനശക്തിയും; കാര്യങ്ങൾ ചുമലിലേറ്റുന്നവർ', en: 'responsible and enduring; carries things through' },
  { ml: 'തെളിച്ചമുള്ള ചിന്തയും നേരിട്ട് പറയുന്ന രീതിയും', en: 'clear-minded and direct in speech' },
  { ml: 'സ്നേഹവും സ്ഥിരതയും; വീടും കുടുംബവും പ്രധാനം', en: 'loving and steady; home and family matter most' },
  { ml: 'അന്വേഷണബുദ്ധിയും മൃദുസ്വഭാവവും; പുതിയത് അറിയാൻ ഇഷ്ടം', en: 'curious and gentle; loves discovering new things' },
  { ml: 'ആഴമുള്ള വികാരങ്ങളും മാറ്റങ്ങളെ നേരിടാനുള്ള കരുത്തും', en: 'deep feelings and strength through change' },
  { ml: 'ശുഭാപ്തിവിശ്വാസവും തിരിച്ചുവരാനുള്ള കഴിവും', en: 'optimistic, with a gift for bouncing back' },
  { ml: 'കരുതലും ക്ഷമയും; മറ്റുള്ളവരെ വളർത്തുന്നവർ', en: 'caring and patient; helps others grow' },
  { ml: 'ബുദ്ധിയും ഉൾക്കാഴ്ചയും; മനസ്സ് എളുപ്പം വായിക്കാനാവില്ല', en: 'sharp and intuitive; not easy to read' },
  { ml: 'അഭിമാനവും പാരമ്പര്യത്തോടുള്ള ബഹുമാനവും', en: 'proud, with respect for roots and tradition' },
  { ml: 'സൗഹൃദവും സുഖസൗകര്യങ്ങളോടുള്ള ഇഷ്ടവും', en: 'warm and sociable; enjoys comfort and company' },
  { ml: 'വിശ്വസ്തതയും സഹായമനസ്സും; വാക്ക് പാലിക്കുന്നവർ', en: 'loyal and helpful; keeps their word' },
  { ml: 'കൈവേലയിലും കാര്യങ്ങൾ ഒരുക്കുന്നതിലും മിടുക്ക്', en: 'skilled with hands and with organising things' },
  { ml: 'സൗന്ദര്യബോധവും സൃഷ്ടിപരതയും', en: 'an eye for beauty and a creative streak' },
  { ml: 'സ്വാതന്ത്ര്യവും വഴക്കവും; കാറ്റുപോലെ നീങ്ങുന്നവർ', en: 'independent and flexible; moves like the wind' },
  { ml: 'ലക്ഷ്യബോധവും നേട്ടത്തിനുള്ള ആഗ്രഹവും', en: 'goal-minded, with a drive to achieve' },
  { ml: 'സ്നേഹവും സൗഹൃദവും; ആളുകളെ ചേർത്തുനിർത്തുന്നവർ', en: 'affectionate; brings people together' },
  { ml: 'ആത്മവിശ്വാസവും സംരക്ഷണമനസ്സും', en: 'confident and protective of their own' },
  { ml: 'സത്യം തേടുന്ന മനസ്സും വേരുകളിലേക്ക് ഇറങ്ങുന്ന ചിന്തയും', en: 'truth-seeking; thinks down to the roots' },
  { ml: 'ഉത്സാഹവും വിജയത്തിനുള്ള വാശിയും', en: 'spirited, with a will to win' },
  { ml: 'ക്ഷമയും ഉറച്ച നിലപാടും; പതുക്കെ, ഉറപ്പോടെ', en: 'patient and firm; slow and sure' },
  { ml: 'കേൾക്കാനുള്ള കഴിവും അറിവിനോടുള്ള ഇഷ്ടവും', en: 'a good listener who loves learning' },
  { ml: 'താളബോധവും കൂട്ടായ്മയിലെ ഊർജ്ജവും', en: 'rhythmic energy; shines in a group' },
  { ml: 'സ്വന്തം ലോകവും ആഴമുള്ള ചിന്തകളും', en: 'a world of their own; deep thinker' },
  { ml: 'തീവ്രതയും ആദർശങ്ങളും', en: 'intense, with strong ideals' },
  { ml: 'ശാന്തതയും ആഴവും; കൊടുങ്കാറ്റിലും ഉറച്ചുനിൽക്കുന്നവർ', en: 'calm and deep; steady in a storm' },
  { ml: 'കരുണയും സുരക്ഷിതത്വം നൽകുന്ന സാന്നിധ്യവും', en: 'kind, and a reassuring presence' },
];

/** One plain line per rashi. */
export const RASHI_TRAITS: { ml: string; en: string }[] = [
  { ml: 'ധൈര്യവും നേരിട്ടുള്ള രീതിയും', en: 'courage and directness' },
  { ml: 'ക്ഷമയും സ്ഥിരതയും', en: 'patience and steadiness' },
  { ml: 'വേഗമുള്ള മനസ്സും സംസാരപ്രിയവും', en: 'a quick mind that loves to talk' },
  { ml: 'വികാരങ്ങളും വീട്ടിനോടുള്ള സ്നേഹവും', en: 'feelings and love of home' },
  { ml: 'ആത്മവിശ്വാസവും ഊഷ്മളതയും', en: 'confidence and warmth' },
  { ml: 'ശ്രദ്ധയും ക്രമവും', en: 'care and order' },
  { ml: 'സന്തുലിതാവസ്ഥയും നീതിബോധവും', en: 'balance and fairness' },
  { ml: 'ആഴവും ഉറച്ച മനസ്സും', en: 'depth and determination' },
  { ml: 'തുറന്ന മനസ്സും അറിവിനോടുള്ള ആഗ്രഹവും', en: 'openness and hunger to learn' },
  { ml: 'അധ്വാനവും ഉത്തരവാദിത്തവും', en: 'hard work and responsibility' },
  { ml: 'സ്വന്തം വഴിയും മനുഷ്യസ്നേഹവും', en: 'an own path, with humanity' },
  { ml: 'ഭാവനയും കരുണയും', en: 'imagination and compassion' },
];

/** What each dasha lord's period is traditionally about, in plain words. */
export const DASHA_PLAIN: Record<string, { ml: string; en: string }> = {
  Sun: { ml: 'ആത്മവിശ്വാസം, സ്ഥാനം, സ്വന്തം വഴി എന്നിവ മുന്നിൽ വരുന്ന കാലം', en: 'a time when confidence, position and your own path come forward' },
  Moon: { ml: 'മനസ്സ്, വീട്, കുടുംബം എന്നിവയ്ക്ക് പ്രാധാന്യമുള്ള കാലം', en: 'a time when mind, home and family take centre stage' },
  Mars: { ml: 'ഊർജ്ജവും ധൈര്യവും പ്രവർത്തിയും മുന്നിൽ നിൽക്കുന്ന കാലം', en: 'a time of energy, courage and action' },
  Mercury: { ml: 'പഠനം, ജോലി, ബിസിനസ്, സംസാരം എന്നിവയ്ക്ക് നല്ല കാലം', en: 'a time favouring study, work, business and communication' },
  Jupiter: { ml: 'വളർച്ച, അറിവ്, ഗുരുക്കന്മാർ, ഭാഗ്യം എന്നിവയുടെ കാലം', en: 'a time of growth, knowledge, mentors and good fortune' },
  Venus: { ml: 'സ്നേഹം, സുഖസൗകര്യങ്ങൾ, കല, ബന്ധങ്ങൾ എന്നിവയുടെ കാലം', en: 'a time of love, comfort, art and relationships' },
  Saturn: { ml: 'അധ്വാനം, ക്ഷമ, ഉത്തരവാദിത്തം എന്നിവ പഠിപ്പിക്കുന്ന കാലം; ഫലം പതുക്കെ, ഉറപ്പോടെ', en: 'a time that teaches work, patience and responsibility; results come slowly but surely' },
  Rahu: { ml: 'പുതിയ ആഗ്രഹങ്ങളും വലിയ മാറ്റങ്ങളും വരുന്ന കാലം', en: 'a time of new ambitions and big changes' },
  Ketu: { ml: 'ഉള്ളിലേക്ക് നോക്കാനും ലളിതമാകാനും തോന്നുന്ന കാലം', en: 'a time of looking inward and simplifying' },
};

export interface SummarySection { title: string; text: string }
export interface PersonalSummary {
  heading: string;
  sections: SummarySection[];
  note: string;
}

export interface SummaryInput {
  lang: Lang;
  name: string;
  /** sidereal Moon longitude at birth */
  moonLon: number;
  /** sidereal Sun longitude at birth */
  sunLon: number;
  /** sidereal ascendant longitude, null when birth time unknown */
  ascendant: number | null;
  birthDate: Date;
  /** today's Moon nakshatra index, if computed */
  todayNakshatraIndex?: number | null;
  now?: Date;
}

export function personalSummary(input: SummaryInput): PersonalSummary {
  const { lang, name } = input;
  const ml = lang === 'ml';
  const janma = nakshatraOf(input.moonLon);
  const star = NAKSHATRAS[janma.index];
  const moonRashi = rashiOf(input.moonLon);
  const moonRashiIdx = Math.floor(((input.moonLon % 360) + 360) % 360 / 30);
  const sunRashi = rashiOf(input.sunLon);
  const dasha = vimshottari(input.moonLon, input.birthDate);
  const maha = dasha.current;
  const antar = dasha.currentAntar;
  const graha = (g: string) => (ml ? GRAHAS[g]?.ml ?? g : g);
  const sections: SummarySection[] = [];

  sections.push({
    title: ml ? 'നിങ്ങൾ ആരാണ്' : 'Who you are',
    text: ml
      ? `${name}, നിങ്ങളുടെ നാൾ ${star.ml} (പാദം ${janma.pada}), ജന്മരാശി ${moonRashi.ml}. ${star.ml} നാളുകാരെ പരമ്പരാഗതമായി പറയുന്നത്: ${NAKSHATRA_TRAITS[janma.index].ml}. ചന്ദ്രൻ ${moonRashi.ml} രാശിയിൽ നിന്നതിനാൽ മനസ്സിന്റെ രീതിയിൽ ${RASHI_TRAITS[moonRashiIdx].ml} കാണാം എന്നാണ് വായന.`
      : `${name}, your birth star is ${star.en} (pada ${janma.pada}) and your birth sign is ${moonRashi.en}. ${star.en} is traditionally described as: ${NAKSHATRA_TRAITS[janma.index].en}. With the Moon in ${moonRashi.en}, the reading sees ${RASHI_TRAITS[moonRashiIdx].en} in how your mind works.`,
  });

  if (input.ascendant != null) {
    const lagna = rashiOf(input.ascendant);
    const lagnaIdx = Math.floor(((input.ascendant % 360) + 360) % 360 / 30);
    sections.push({
      title: ml ? 'മറ്റുള്ളവർ നിങ്ങളെ കാണുന്ന രീതി' : 'How others meet you',
      text: ml
        ? `നിങ്ങളുടെ ലഗ്നം ${lagna.ml} — ജനിച്ച സമയത്ത് കിഴക്ക് ഉദിച്ച രാശി. അതുകൊണ്ട് ആളുകൾ ആദ്യം കാണുന്നത് ${RASHI_TRAITS[lagnaIdx].ml} ഉള്ള ഒരാളെയാണ്. സൂര്യൻ ${sunRashi.ml} രാശിയിലായിരുന്നതിനാൽ ഉള്ളിലെ ലക്ഷ്യബോധത്തിൽ ആ രാശിയുടെ നിറവും ഉണ്ട്.`
        : `Your Lagna is ${lagna.en} — the sign rising in the east when you were born. So people first meet someone with ${RASHI_TRAITS[lagnaIdx].en}. The Sun was in ${sunRashi.en}, colouring your inner sense of purpose.`,
    });
  } else {
    sections.push({
      title: ml ? 'മറ്റുള്ളവർ നിങ്ങളെ കാണുന്ന രീതി' : 'How others meet you',
      text: ml
        ? `ഇത് പറയാൻ ലഗ്നം വേണം, ലഗ്നത്തിന് ജനിച്ച കൃത്യസമയം വേണം. സമയം അറിയില്ലാത്തതിനാൽ Orbit അത് ഊഹിക്കുന്നില്ല — സമയം ചേർത്താൽ ഈ ഭാഗവും കിട്ടും. സൂര്യൻ ${sunRashi.ml} രാശിയിലായിരുന്നു എന്നത് മാത്രം ഇപ്പോൾ പറയാം.`
        : `This needs your Lagna, and Lagna needs an exact birth time. Without it Orbit will not guess — add the time and this part appears too. For now: your Sun was in ${sunRashi.en}.`,
    });
  }

  sections.push({
    title: ml ? 'ഇപ്പോഴത്തെ ജീവിതഘട്ടം' : 'Your current life phase',
    text: ml
      ? `ഇപ്പോൾ നിങ്ങൾക്ക് ${graha(maha.lord)} മഹാദശയാണ് (${maha.end.getFullYear()} വരെ), അതിനുള്ളിൽ ${graha(antar.lord)} അപഹാരം നടക്കുന്നു. അതായത് ${DASHA_PLAIN[maha.lord].ml}. ചെറിയ കാലമായ അപഹാരം ${DASHA_PLAIN[antar.lord].ml} എന്നതിലേക്ക് ശ്രദ്ധ തിരിക്കുന്നു.`
      : `You are in ${graha(maha.lord)} Mahadasha (until ${maha.end.getFullYear()}), with ${graha(antar.lord)} Antardasha inside it. That is ${DASHA_PLAIN[maha.lord].en}. The smaller sub-period turns attention to ${DASHA_PLAIN[antar.lord].en}.`,
  });

  if (input.todayNakshatraIndex != null) {
    const today = NAKSHATRAS[input.todayNakshatraIndex];
    const same = input.todayNakshatraIndex === janma.index;
    sections.push({
      title: ml ? 'ഇന്നത്തെ കുറിപ്പ്' : 'A note for today',
      text: same
        ? (ml
          ? `ഇന്ന് ചന്ദ്രൻ നിങ്ങളുടെ സ്വന്തം നാളായ ${star.ml}യിലാണ് — നിങ്ങളുടെ നാൾ ദിവസം. സ്വന്തം കാര്യങ്ങൾക്ക് ശ്രദ്ധ കൊടുക്കാൻ നല്ല ദിവസമായി പരമ്പരാഗതമായി പറയുന്നു.`
          : `Today the Moon is in your own birth star, ${star.en} — your star day, traditionally a good day to attend to your own matters.`)
        : (ml
          ? `ഇന്ന് ചന്ദ്രൻ ${today.ml} നക്ഷത്രത്തിലാണ്. ദിവസത്തിന്റെ മനോഭാവം അതിന്റെ രീതിയിലാകാം: ${NAKSHATRA_TRAITS[input.todayNakshatraIndex].ml}.`
          : `Today the Moon is in ${today.en}. The day’s mood may lean that way: ${NAKSHATRA_TRAITS[input.todayNakshatraIndex].en}.`),
    });
  }

  return {
    heading: ml ? 'നിങ്ങളെക്കുറിച്ച് ചുരുക്കത്തിൽ' : 'Your astrology in simple words',
    sections,
    note: ml
      ? 'പരമ്പരാഗത ജ്യോതിഷ വായനയാണ് ഇത് — സ്വയം മനസ്സിലാക്കാനുള്ള ഒരു കണ്ണാടി, ഭാവി ഉറപ്പിച്ചു പറയുന്നതല്ല.'
      : 'This is the traditional astrological reading — a mirror for self-understanding, not a guaranteed future.',
  };
}
