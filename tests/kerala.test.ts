import { describe, expect, it } from 'vitest';
import {
  NAKSHATRAS, kollavarsham, nakshatraOf, panchangam, porutham, vimshottari,
} from '../src/services/kerala';

describe('nakshatra boundaries', () => {
  it('all 27 nakshatras and 108 padas map correctly', () => {
    for (let i = 0; i < 27; i++) {
      for (let p = 0; p < 4; p++) {
        const lon = i * (360 / 27) + p * (360 / 108) + 0.01;
        const r = nakshatraOf(lon);
        expect(r.index).toBe(i);
        expect(r.pada).toBe(p + 1);
      }
    }
    expect(NAKSHATRAS[3].ml).toBe('രോഹിണി');
    expect(NAKSHATRAS[21].en).toBe('Thiruvonam');
  });
});

describe('kollavarsham', () => {
  it('2 Jan 2027 is Dhanu 1202', () => {
    const k = kollavarsham(new Date('2027-01-02T09:41:00+05:30'));
    expect(k.month.en).toBe('Dhanu');
    expect(k.year).toBe(1202);
    expect(k.day).toBeGreaterThanOrEqual(17);
    expect(k.day).toBeLessThanOrEqual(19);
  });
  it('17 Aug 2026 is Chingam 1, 1202 (approx)', () => {
    const k = kollavarsham(new Date('2026-08-18T09:00:00+05:30'));
    expect(k.month.en).toBe('Chingam');
    expect(k.year).toBe(1202);
  });
});

describe('panchangam', () => {
  it('computes elements with end times for Kochi', () => {
    const p = panchangam(new Date('2027-01-02T09:41:00+05:30'), 9.93, 76.27, 'Asia/Kolkata');
    expect(p.vara.en).toBe('Saturday');
    expect(p.tithi.index).toBeGreaterThanOrEqual(0);
    expect(p.tithi.endsAt.getTime()).toBeGreaterThan(Date.parse('2027-01-02T09:41:00+05:30'));
    expect(p.nakshatra.endsAt.getTime()).toBeGreaterThan(Date.parse('2027-01-02T09:41:00+05:30'));
    expect(p.sunrise).not.toBeNull();
    expect(p.rahukalam).not.toBeNull();
    // Saturday rahukalam is the 3rd segment: morning
    expect(p.rahukalam![0].getTime()).toBeGreaterThan(p.sunrise!.getTime());
  });
});

describe('vimshottari', () => {
  it('Rohini Moon starts Moon dasha with balance', () => {
    const lon = 3 * (360 / 27) + 5; // Rohini
    const v = vimshottari(lon, new Date('1996-05-12T00:54:00Z'));
    expect(v.birthNakshatra.nakshatra.en).toBe('Rohini');
    expect(v.periods[0].lord).toBe('Moon');
    expect(v.balanceYears).toBeGreaterThan(0);
    expect(v.balanceYears).toBeLessThan(10);
    expect(v.periods).toHaveLength(9);
  });
});

describe('porutham', () => {
  it('returns 10 documented factors, Rajju caution for same group', () => {
    const f = porutham(0, 9); // Aswathi-Makam same Rajju (Pada)
    expect(f).toHaveLength(10);
    expect(f.find((x) => x.en === 'Rajju Porutham')?.status).toBe('caution');
    expect(porutham(3, 21).find((x) => x.en === 'Vedha Porutham')?.status).toBe('good');
  });
});
