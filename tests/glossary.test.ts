import { describe, expect, it } from 'vitest';
import { GLOSSARY, gloss, glossMore } from '../src/services/glossary';
import {
  DASHA_PLAIN, NAKSHATRA_TRAITS, RASHI_TRAITS, personalSummary,
} from '../src/services/summary';
import { computeChart } from '../src/services/astro';

describe('glossary', () => {
  it('every term has plain + deeper text in Malayalam and English', () => {
    const keys = Object.keys(GLOSSARY);
    expect(keys.length).toBeGreaterThanOrEqual(25);
    for (const k of keys as (keyof typeof GLOSSARY)[]) {
      for (const lang of ['ml', 'en'] as const) {
        expect(gloss(k, lang).length).toBeGreaterThan(10);
        expect(glossMore(k, lang).length).toBeGreaterThan(gloss(k, lang).length);
      }
      // Malayalam text really is Malayalam script
      expect(gloss(k, 'ml')).toMatch(/[ഀ-ൿ]/);
    }
  });
  it('covers the terms shown in the app', () => {
    for (const k of ['janmanakshatra', 'janmarashi', 'lagna', 'pada', 'dasha',
      'mahadasha', 'apaharam', 'panchangam', 'tithi', 'yoga', 'karana',
      'rahukalam', 'gulikakalam', 'yamagandam', 'gocharam', 'navamsa',
      'porutham', 'chovvaDosham', 'nakshatraBirthday', 'kollavarsham', 'paksha'] as const) {
      expect(GLOSSARY[k]).toBeDefined();
    }
  });
});

describe('personal summary', () => {
  it('trait tables are complete', () => {
    expect(NAKSHATRA_TRAITS).toHaveLength(27);
    expect(RASHI_TRAITS).toHaveLength(12);
    expect(Object.keys(DASHA_PLAIN)).toHaveLength(9);
    for (const t of [...NAKSHATRA_TRAITS, ...RASHI_TRAITS]) {
      expect(t.ml).toMatch(/[ഀ-ൿ]/);
      expect(t.en.length).toBeGreaterThan(5);
    }
  });

  const mira = () => {
    const chart = computeChart(
      { date: '1996-05-12', time: '06:24', latitude: 9.9312, longitude: 76.2673, timeZone: 'Asia/Kolkata' },
      { system: 'sidereal' });
    return {
      moonLon: chart.placements.find((p) => p.planet === 'Moon')!.longitude,
      sunLon: chart.placements.find((p) => p.planet === 'Sun')!.longitude,
      ascendant: chart.ascendant,
    };
  };

  it('Malayalam summary from the real chart (Mira demo)', () => {
    const s = personalSummary({
      lang: 'ml', name: 'Mira', ...mira(),
      birthDate: new Date('1996-05-12T06:24:00+05:30'),
      todayNakshatraIndex: 14,
    });
    expect(s.heading).toBe('നിങ്ങളെക്കുറിച്ച് ചുരുക്കത്തിൽ');
    expect(s.sections).toHaveLength(4);
    const all = s.sections.map((x) => x.text).join(' ');
    expect(all).toContain('പൂരുരുട്ടാതി'); // Mira's real janmanakshatra
    expect(all).toContain('ലഗ്നം');
    expect(all).toMatch(/മഹാദശ/);
    expect(all).toMatch(/20\d\d വരെ/); // dasha end year
    expect(s.note).toMatch(/പരമ്പരാഗത/);
    // no scores / guarantees
    expect(all).not.toMatch(/%|ഉറപ്പായും സംഭവിക്കും/);
  });

  it('English summary works too', () => {
    const s = personalSummary({
      lang: 'en', name: 'Mira', ...mira(),
      birthDate: new Date('1996-05-12T06:24:00+05:30'),
    });
    expect(s.heading).toBe('Your astrology in simple words');
    expect(s.sections).toHaveLength(3);
    expect(s.sections[0].text).toContain('Pooruruttathi');
  });

  it('unknown birth time skips Lagna and says why, simply', () => {
    const s = personalSummary({
      lang: 'ml', name: 'Sam', moonLon: 100, sunLon: 200, ascendant: null,
      birthDate: new Date('1995-08-27T12:00:00+04:00'),
    });
    const lagna = s.sections[1];
    expect(lagna.text).toContain('ജനിച്ച കൃത്യസമയം വേണം');
    expect(lagna.text).toContain('ഊഹിക്കുന്നില്ല');
  });
});
