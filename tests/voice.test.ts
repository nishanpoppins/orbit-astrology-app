import { describe, expect, it } from 'vitest';
import { detectIntent, parseMalayalamTime, parseSpokenDate } from '../src/voice/intent';

describe('voice intents (ml / Manglish / en)', () => {
  it('understands Malayalam questions', () => {
    expect(detectIntent('എന്റെ നാൾ എന്താണ്?')).toBe('janmaNakshatra');
    expect(detectIntent('ഇപ്പോ എനിക്ക് ഏത് ദശയാണ്?')).toBe('dasha');
    expect(detectIntent('ഇന്നത്തെ രാഹുകാലം എപ്പോഴാ?')).toBe('rahukalam');
    expect(detectIntent('എന്റെ ജാതകം കാണിക്കൂ')).toBe('openJathakam');
    expect(detectIntent('ലൈറ്റ് മോഡിലേക്ക് മാറ്റൂ')).toBe('lightMode');
  });
  it('understands Manglish', () => {
    expect(detectIntent('Ente naal entha?')).toBe('janmaNakshatra');
    expect(detectIntent('Ippo enikk ethu dashaya?')).toBe('dasha');
    expect(detectIntent('Njangalude porutham engane und?')).toBe('porutham');
    expect(detectIntent('Innathe rahukalam eppozha?')).toBe('rahukalam');
  });
});

describe('Malayalam time parsing', () => {
  it('parses fractions and periods', () => {
    expect(parseMalayalamTime('രാവിലെ ആറര')).toBe('06:30');
    expect(parseMalayalamTime('വൈകിട്ട് അഞ്ചേകാൽ')).toBe('17:15');
    expect(parseMalayalamTime('രാത്രി പന്ത്രണ്ടര')).toBe('00:30');
    expect(parseMalayalamTime('പുലർച്ചെ നാലുമണി')).toBe('04:00');
    expect(parseMalayalamTime('ഏകദേശം രാത്രി ഒമ്പത് മണിക്ക്')).toBe('21:00');
    expect(parseMalayalamTime('6:30 am')).toBe('06:30');
  });
  it('parses spoken dates, rejects ambiguous', () => {
    expect(parseSpokenDate('1996 മേയ് 12')).toBe('1996-05-12');
    expect(parseSpokenDate('12 May 1996')).toBe('1996-05-12');
    expect(parseSpokenDate('മേയ് പന്ത്രണ്ട്')).toBeNull();
  });
});
