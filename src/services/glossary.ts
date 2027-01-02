/**
 * Plain-language glossary — every technical Jyothisham term Orbit shows,
 * explained in simple spoken Malayalam (and English). One line under the
 * label everywhere; `more` is for tap-to-explain sheets.
 */
import type { Lang } from './kerala';

export interface GlossaryEntry {
  /** one-line simple meaning shown under the term */
  plain: { ml: string; en: string };
  /** slightly deeper explanation for sheets */
  more: { ml: string; en: string };
}

const E = (ml: string, en: string, moreMl: string, moreEn: string): GlossaryEntry => ({
  plain: { ml, en }, more: { ml: moreMl, en: moreEn },
});

export const GLOSSARY = {
  janmanakshatra: E(
    'നിങ്ങൾ ജനിച്ച സമയത്ത് ചന്ദ്രൻ നിന്ന നക്ഷത്രം — നിങ്ങളുടെ "നാൾ"',
    'The star the Moon was in when you were born — your birth star',
    'ആകാശത്തെ ചന്ദ്രന്റെ വഴി 27 ഭാഗങ്ങളായി തിരിച്ചതാണ് നക്ഷത്രങ്ങൾ. ജനിച്ച നിമിഷം ചന്ദ്രൻ ഏത് ഭാഗത്തായിരുന്നോ, അതാണ് നിങ്ങളുടെ നാൾ. കേരളത്തിൽ ഒരാളുടെ ജാതകം പറയുമ്പോൾ ആദ്യം പറയുന്നത് ഈ നാളാണ്.',
    'The Moon’s path across the sky is divided into 27 parts called nakshatras. Whichever part the Moon was in at your birth moment is your birth star — the first thing a Kerala chart is known by.'),
  todaysNakshatra: E(
    'ഇന്ന് ചന്ദ്രൻ നിൽക്കുന്ന നക്ഷത്രം',
    'The star the Moon is in today',
    'ചന്ദ്രൻ ഓരോ ദിവസവും ഓരോ നക്ഷത്രത്തിലൂടെ സഞ്ചരിക്കുന്നു; ഏകദേശം 27 ദിവസം കൊണ്ട് ഒരു വട്ടം പൂർത്തിയാകും. ഇന്നത്തെ നക്ഷത്രം ദിവസത്തിന്റെ മനോഭാവം പറയാൻ ഉപയോഗിക്കുന്നു.',
    'The Moon moves through one nakshatra roughly each day, completing the circle in about 27 days. Today’s nakshatra is read for the mood of the day.'),
  janmarashi: E(
    'ജനിച്ച സമയത്ത് ചന്ദ്രൻ നിന്ന രാശി',
    'The sign the Moon was in when you were born',
    'ആകാശത്തെ 12 രാശികളിൽ, ജനിച്ച സമയത്ത് ചന്ദ്രൻ ഏതിലായിരുന്നോ അതാണ് ജന്മരാശി. മനസ്സിന്റെയും വികാരങ്ങളുടെയും രീതിയെ ഇത് കാണിക്കുന്നു എന്നാണ് പരമ്പരാഗത വായന.',
    'Of the 12 signs of the zodiac, the one the Moon occupied at your birth. Traditionally read as the sign of your mind and feelings.'),
  lagna: E(
    'ജനിച്ച സമയത്ത് കിഴക്ക് ഉദിച്ച രാശി; മറ്റുള്ളവർ നിങ്ങളെ ആദ്യം കാണുന്ന രീതി',
    'The sign rising in the east at your birth; how others first meet you',
    'ജനിച്ച കൃത്യസമയത്തും സ്ഥലത്തും കിഴക്കൻ ചക്രവാളത്തിൽ ഉദിച്ചുകൊണ്ടിരുന്ന രാശിയാണ് ലഗ്നം. ഏകദേശം രണ്ട് മണിക്കൂർ കൂടുമ്പോൾ ഇത് മാറും, അതുകൊണ്ട് ജനനസമയം കൃത്യമായി വേണം. ശരീരത്തെയും ആദ്യ മതിപ്പിനെയും ഇത് കാണിക്കുന്നു എന്നാണ് പരമ്പരാഗത വായന.',
    'The sign that was rising on the eastern horizon at your exact birth time and place. It changes roughly every two hours, so an exact birth time matters. Traditionally read for the body and first impressions.'),
  pada: E(
    'നക്ഷത്രത്തിന്റെ നാല് ഭാഗങ്ങളിൽ ഒന്ന് (1–4)',
    'One of the four quarters of a nakshatra (1–4)',
    'ഓരോ നക്ഷത്രത്തെയും നാല് ചെറിയ ഭാഗങ്ങളായി തിരിച്ചിരിക്കുന്നു; അതിലൊന്നാണ് പാദം. ഒരേ നാളായാലും പാദം മാറുമ്പോൾ ജന്മരാശി മാറാം.',
    'Each nakshatra is split into four small quarters called padas. Same birth star, different pada, can mean a different birth sign.'),
  rashi: E(
    'ആകാശത്തെ 12 ഭാഗങ്ങളിൽ ഒന്ന് (മേടം മുതൽ മീനം വരെ)',
    'One of the 12 signs of the zodiac (Medam to Meenam)',
    'സൂര്യൻ ഒരു വർഷം കൊണ്ട് സഞ്ചരിക്കുന്ന വഴിയെ 12 തുല്യ ഭാഗങ്ങളാക്കിയതാണ് രാശികൾ. ഗ്രഹം ഏത് രാശിയിൽ നിൽക്കുന്നു എന്ന് നോക്കിയാണ് ജാതകം വായിക്കുന്നത്.',
    'The Sun’s yearly path divided into 12 equal signs. A chart is read by noting which sign each graha sits in.'),
  graha: E(
    'ജാതകത്തിൽ നോക്കുന്ന സൂര്യൻ, ചന്ദ്രൻ തുടങ്ങിയ ഒമ്പത് "ഗ്രഹങ്ങൾ"',
    'The nine bodies read in a chart, from the Sun and Moon onwards',
    'സൂര്യൻ, ചന്ദ്രൻ, ചൊവ്വ, ബുധൻ, വ്യാഴം, ശുക്രൻ, ശനി എന്നിവയും രാഹു-കേതു എന്ന രണ്ട് ഗണിത ബിന്ദുക്കളും ചേർന്നതാണ് നവഗ്രഹങ്ങൾ. രാഹു-കേതുക്കൾ ഭൗതിക ഗ്രഹങ്ങളല്ല.',
    'Sun, Moon, Mars, Mercury, Jupiter, Venus, Saturn, plus Rahu and Ketu — two calculated points, not physical planets. Together they are the nine grahas.'),
  dasha: E(
    'ജീവിതത്തിലെ ഒരു കാലഘട്ടം; ഓരോ കാലത്തും ഒരു ഗ്രഹം മുന്നിൽ നിൽക്കും',
    'A life period; in each period one graha takes the lead',
    'ജനിച്ച നാളിൽ നിന്ന് കണക്കാക്കുന്ന കാലക്രമമാണ് ദശ. ആകെ 120 വർഷത്തെ ചക്രത്തിൽ ഒമ്പത് ഗ്രഹങ്ങൾക്കും ഓരോ കാലമുണ്ട്. ഇപ്പോൾ ഏത് ഗ്രഹത്തിന്റെ കാലമാണോ, ആ ഗ്രഹത്തിന്റെ വിഷയങ്ങൾ ജീവിതത്തിൽ മുന്നിൽ വരും എന്നാണ് പരമ്പരാഗത വായന.',
    'A timeline counted from your birth star: a 120-year cycle where each of the nine grahas leads for a stretch. Traditionally, the leading graha’s themes come to the front of life in its period.'),
  mahadasha: E(
    'ഇപ്പോൾ നടക്കുന്ന വലിയ ദശാകാലം',
    'The main life period you are in now',
    'ദശാചക്രത്തിലെ വലിയ ഘട്ടമാണ് മഹാദശ — 6 മുതൽ 20 വർഷം വരെ നീളാം. ഈ കാലത്തിന്റെ പൊതുവായ നിറം ഈ ഗ്രഹം തീരുമാനിക്കുന്നു എന്നാണ് വായന.',
    'The big chapter of the dasha cycle — 6 to 20 years long. Traditionally it sets the general colour of those years.'),
  apaharam: E(
    'മഹാദശയ്ക്കുള്ളിലെ ചെറിയ ഉപകാലം',
    'A smaller sub-period inside the main period',
    'ഓരോ മഹാദശയ്ക്കുള്ളിലും ഒമ്പത് ചെറിയ കാലങ്ങളുണ്ട്; അതാണ് അപഹാരം (അന്തർദശ). കുറച്ച് മാസങ്ങൾ മുതൽ കുറച്ച് വർഷങ്ങൾ വരെ നീളും.',
    'Inside every main period are nine smaller ones — antardashas — lasting months to a few years.'),
  panchangam: E(
    'ഒരു ദിവസത്തെ അഞ്ച് കാര്യങ്ങൾ പറയുന്ന കലണ്ടർ',
    'The calendar that gives five things about each day',
    'വാരം (ആഴ്ചദിവസം), തിഥി, നക്ഷത്രം, യോഗം, കരണം — ഈ അഞ്ചും ചേർന്നതാണ് പഞ്ചാംഗം. ക്ഷേത്രാചാരങ്ങളും വിശേഷദിവസങ്ങളും ഇതനുസരിച്ചാണ് നിശ്ചയിക്കുന്നത്.',
    'Weekday, tithi, nakshatra, yoga and karana — five elements for each day. Temple observances and special days are fixed by it.'),
  vara: E(
    'ആഴ്ചയിലെ ദിവസം (ഞായർ, തിങ്കൾ…)',
    'The day of the week',
    'ഓരോ ദിവസത്തിനും ഒരു ഗ്രഹത്തിന്റെ പേരാണ്: ഞായർ സൂര്യൻ, തിങ്കൾ ചന്ദ്രൻ, ചൊവ്വ ചൊവ്വഗ്രഹം എന്നിങ്ങനെ.',
    'Each weekday is named for a graha: Sunday for the Sun, Monday for the Moon, and so on.'),
  tithi: E(
    'ചന്ദ്രന്റെ വളർച്ചയും കുറവും അനുസരിച്ചുള്ള ദിവസം',
    'The lunar day, counted by the Moon’s waxing and waning',
    'സൂര്യനും ചന്ദ്രനും തമ്മിലുള്ള അകലം അനുസരിച്ചാണ് തിഥി. പൗർണമിയും അമാവാസിയും ഏകാദശിയും എല്ലാം തിഥികളാണ്. ഒരു തിഥി ഒരു ദിവസത്തിൽ താഴെയോ കൂടുതലോ ആകാം.',
    'Counted from the angle between Sun and Moon. Full moon, new moon and Ekadashi are all tithis. A tithi can be shorter or longer than a civil day.'),
  paksha: E(
    'ചന്ദ്രൻ വളരുന്ന പകുതിയോ കുറയുന്ന പകുതിയോ',
    'The bright half (Moon growing) or dark half (Moon shrinking)',
    'അമാവാസി മുതൽ പൗർണമി വരെ ചന്ദ്രൻ വളരുന്ന കാലം ശുക്ലപക്ഷം; പൗർണമി മുതൽ അമാവാസി വരെ കുറയുന്ന കാലം കൃഷ്ണപക്ഷം.',
    'From new moon to full moon the Moon grows — Shukla Paksha. From full moon back to new moon it shrinks — Krishna Paksha.'),
  yoga: E(
    'സൂര്യന്റെയും ചന്ദ്രന്റെയും സ്ഥാനം ചേർത്തുള്ള ഒരു കണക്ക്',
    'A figure from the Sun’s and Moon’s positions added together',
    'പഞ്ചാംഗത്തിലെ അഞ്ച് കാര്യങ്ങളിൽ ഒന്ന്. സൂര്യന്റെയും ചന്ദ്രന്റെയും സ്ഥാനങ്ങൾ കൂട്ടി 27 ഭാഗങ്ങളാക്കിയതാണ് യോഗങ്ങൾ. ദിവസത്തിന്റെ പൊതുസ്വഭാവം പറയാൻ ഉപയോഗിക്കുന്നു.',
    'One of the five panchangam elements: Sun and Moon positions added and divided into 27. Used to describe the general feel of a day.'),
  karana: E(
    'തിഥിയുടെ പകുതി',
    'Half of a tithi',
    'ഓരോ തിഥിയെയും രണ്ട് പകുതികളാക്കിയതാണ് കരണം. പഞ്ചാംഗത്തിലെ അഞ്ച് കാര്യങ്ങളിൽ ഒന്ന്.',
    'Each tithi split in two. One of the five panchangam elements.'),
  rahukalam: E(
    'പകലിലെ ഒന്നര മണിക്കൂറോളം വരുന്ന, പുതിയ കാര്യങ്ങൾ തുടങ്ങാൻ ഒഴിവാക്കാറുള്ള സമയം',
    'A roughly 1½-hour stretch of the day traditionally avoided for starting new things',
    'സൂര്യോദയം മുതൽ അസ്തമയം വരെയുള്ള സമയത്തെ എട്ടായി തിരിച്ചതിൽ ഒന്നാണ് രാഹുകാലം; ഏത് ഭാഗമാണെന്ന് ആഴ്ചദിവസം അനുസരിച്ച് മാറും. പുതിയ സംരംഭങ്ങൾ ഈ സമയത്ത് തുടങ്ങാറില്ല എന്നാണ് പതിവ് — നടന്നുകൊണ്ടിരിക്കുന്ന കാര്യങ്ങൾക്ക് തടസ്സമില്ല.',
    'Daylight divided into eight parts; which part is Rahukalam depends on the weekday. Custom avoids beginning new ventures then — ongoing work is unaffected.'),
  gulikakalam: E(
    'രാഹുകാലം പോലെ, പകലിലെ മറ്റൊരു പ്രത്യേക സമയം',
    'Another special stretch of the day, like Rahukalam',
    'പകലിനെ എട്ടായി തിരിച്ചതിൽ ഗുളികന് വരുന്ന ഭാഗം. ചിലർ ഈ സമയത്ത് തുടങ്ങുന്ന കാര്യങ്ങൾ ആവർത്തിക്കും എന്ന് പറയാറുണ്ട്.',
    'The eighth-part of daylight assigned to Gulika. Some traditions say things begun then tend to repeat.'),
  yamagandam: E(
    'പകലിലെ, യാത്രകൾക്ക് ഒഴിവാക്കാറുള്ള സമയം',
    'A stretch of the day traditionally avoided for journeys',
    'പകലിനെ എട്ടായി തിരിച്ചതിൽ യമന് വരുന്ന ഭാഗം. യാത്ര തുടങ്ങാൻ ഈ സമയം ഒഴിവാക്കാറുണ്ട് എന്നാണ് പതിവ്.',
    'The eighth-part of daylight assigned to Yama; custom avoids starting journeys then.'),
  gocharam: E(
    'ഗ്രഹങ്ങൾ ഇപ്പോൾ ആകാശത്ത് എവിടെ നിൽക്കുന്നു എന്നത്',
    'Where the grahas are in the sky right now',
    'ജനിച്ച സമയത്തെ സ്ഥാനമല്ല, ഇന്നത്തെ യഥാർത്ഥ സ്ഥാനമാണ് ഗോചാരം. വ്യാഴം രാശി മാറുന്ന "വ്യാഴമാറ്റം" ഇതിന്റെ ഉദാഹരണമാണ്.',
    'Not birth positions but today’s real positions. Jupiter changing sign — Vyazhamattam — is one example.'),
  navamsa: E(
    'രാശിയെ ഒമ്പതായി തിരിച്ച ചെറിയ ചാർട്ട്; ഉള്ളിലെ സ്വഭാവം നോക്കാൻ',
    'A finer chart dividing each sign into nine; read for the inner self',
    'ഓരോ രാശിയെയും ഒമ്പത് ഭാഗങ്ങളാക്കി ഉണ്ടാക്കുന്ന രണ്ടാമത്തെ ചാർട്ടാണ് നവാംശം. വിവാഹത്തെയും ഉള്ളിലെ ശക്തിയെയും കുറിച്ച് വായിക്കാൻ പരമ്പരാഗതമായി ഉപയോഗിക്കുന്നു.',
    'A second chart made by dividing each sign into nine. Traditionally read for marriage and inner strength.'),
  porutham: E(
    'രണ്ട് പേരുടെ നാളുകൾ തമ്മിൽ ചേരുമോ എന്ന് നോക്കുന്ന പരമ്പരാഗത രീതി',
    'The traditional way of checking how two birth stars fit together',
    'വിവാഹത്തിന് മുമ്പ് വധൂവരന്മാരുടെ നാളുകൾ പത്ത് കാര്യങ്ങളിൽ താരതമ്യം ചെയ്യുന്നതാണ് നക്ഷത്രപ്പൊരുത്തം. ഇത് ഒരു സൂചന മാത്രമാണ് — ബന്ധം വിജയിക്കുമോ എന്ന് ഇത് തീരുമാനിക്കുന്നില്ല.',
    'Before marriage, the couple’s birth stars are compared on ten points. It is one indication only — it never decides whether a relationship will succeed.'),
  chovvaDosham: E(
    'ചൊവ്വ ചില ഭാവങ്ങളിൽ നിന്നാൽ പറയുന്ന ഒരു കാര്യം',
    'A traditional note when Mars sits in certain houses',
    'ജാതകത്തിൽ ചൊവ്വ 1, 2, 4, 7, 8, 12 ഭാവങ്ങളിൽ ഒന്നിൽ നിന്നാൽ "ചൊവ്വാദോഷം" എന്ന് പറയാറുണ്ട്. പല ജാതകങ്ങളിലും ഇതിന് പരിഹാരഘടകങ്ങൾ ഉണ്ടാകും; ഒറ്റയ്ക്ക് നോക്കി പേടിക്കേണ്ട കാര്യമല്ല.',
    'When Mars sits in the 1st, 2nd, 4th, 7th, 8th or 12th house it is called Chovva Dosham. Many charts carry cancelling factors; it is not something to fear on its own.'),
  nakshatraBirthday: E(
    'നിങ്ങളുടെ നാൾ വീണ്ടും വരുന്ന ദിവസം — കേരളത്തിലെ "പിറന്നാൾ"',
    'The day your birth star comes round again — the Kerala birthday',
    'ജനിച്ച മലയാളമാസത്തിൽ നിങ്ങളുടെ നാൾ വീണ്ടും വരുന്ന ദിവസമാണ് നക്ഷത്രപ്പിറന്നാൾ. കേരളത്തിൽ പലരും ഇംഗ്ലീഷ് തീയതിയെക്കാൾ ഈ ദിവസമാണ് പിറന്നാളായി ആഘോഷിക്കുന്നത്.',
    'In your birth Malayalam month, the day your birth star returns. Many in Kerala celebrate this over the English date.'),
  kollavarsham: E(
    'കേരളത്തിന്റെ സ്വന്തം കലണ്ടർ; ചിങ്ങം ഒന്നിന് പുതുവർഷം',
    'Kerala’s own calendar; the new year begins on Chingam 1',
    'ചിങ്ങം മുതൽ കർക്കടകം വരെ 12 മാസങ്ങൾ. സൂര്യൻ ഓരോ രാശിയിലേക്ക് കടക്കുമ്പോൾ പുതിയ മാസം തുടങ്ങും. ഇപ്പോൾ കൊല്ലവർഷം 1202 നടക്കുന്നു.',
    'Twelve months from Chingam to Karkidakam; a new month begins as the Sun enters each sign. The current Kollam year is 1202.'),
  jathakam: E(
    'ജനിച്ച സമയത്തെ ഗ്രഹനിലയുടെ ചിത്രം',
    'The map of where the grahas stood at your birth',
    'ജനിച്ച തീയതി, സമയം, സ്ഥലം എന്നിവ വെച്ച് അന്നത്തെ ആകാശം വരച്ചതാണ് ജാതകം. ഓരോ ഗ്രഹവും ഏത് രാശിയിൽ നിന്നു എന്ന് ഇതിൽ കാണാം.',
    'Drawn from your birth date, time and place: the sky as it was then, showing which sign each graha occupied.'),
  ganam: E(
    'നാളുകളെ മൂന്ന് സ്വഭാവക്കൂട്ടങ്ങളായി തിരിച്ചത്',
    'Birth stars grouped into three temperaments',
    'ദേവഗണം, മനുഷ്യഗണം, രാക്ഷസഗണം എന്ന് മൂന്ന് കൂട്ടങ്ങൾ. പൊരുത്തം നോക്കുമ്പോൾ സ്വഭാവം ചേരുമോ എന്നറിയാൻ ഉപയോഗിക്കുന്നു.',
    'Deva, Manushya and Rakshasa groups, used in matching to compare temperament.'),
  yoni: E(
    'ഓരോ നാളിനും ഒരു മൃഗചിഹ്നം',
    'An animal symbol given to each birth star',
    'പൊരുത്തം നോക്കുമ്പോൾ ശാരീരിക-മാനസിക അടുപ്പം അളക്കാൻ ഉപയോഗിക്കുന്ന പരമ്പരാഗത ചിഹ്നം.',
    'A traditional symbol used in matching for instinctive closeness.'),
  bhava: E(
    'ജാതകത്തിലെ 12 "വീടുകൾ"; ഓരോന്നും ജീവിതത്തിലെ ഓരോ മേഖല',
    'The 12 “houses” of a chart; each is an area of life',
    'ലഗ്നം മുതൽ എണ്ണുന്ന 12 ഭാഗങ്ങളാണ് ഭാവങ്ങൾ: ഒന്നാം ഭാവം ശരീരം, ഏഴാം ഭാവം പങ്കാളി, പത്താം ഭാവം ജോലി എന്നിങ്ങനെ.',
    'Twelve divisions counted from the Lagna: 1st for the body, 7th for the partner, 10th for work, and so on.'),
  ayanamsa: E(
    'പാശ്ചാത്യ രാശിയും കേരള രാശിയും തമ്മിലുള്ള വ്യത്യാസം',
    'The gap between Western and Kerala sign positions',
    'ഭൂമിയുടെ അച്ചുതണ്ട് പതുക്കെ തിരിയുന്നതിനാൽ നക്ഷത്രങ്ങളുടെ സ്ഥാനം നൂറ്റാണ്ടുകൾ കൊണ്ട് മാറി. കേരള ജ്യോതിഷം യഥാർത്ഥ നക്ഷത്രസ്ഥാനം (നിരയനം) ഉപയോഗിക്കുന്നു; ആ വ്യത്യാസമാണ് അയനാംശം, ഇപ്പോൾ ഏകദേശം 24°.',
    'Earth’s axis slowly wobbles, so star positions have shifted over centuries. Kerala astrology uses the real star positions (sidereal); the difference, about 24° now, is the ayanamsa.'),
} as const;

export type TermKey = keyof typeof GLOSSARY;

export const gloss = (key: TermKey, lang: Lang): string => GLOSSARY[key].plain[lang];
export const glossMore = (key: TermKey, lang: Lang): string => GLOSSARY[key].more[lang];
