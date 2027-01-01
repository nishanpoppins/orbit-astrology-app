import { describe, expect, it } from 'vitest';
import {
  aspectsBetween, birthToUTC, computeChart, lahiriAyanamsa, longitudeAt,
  moonPhase, signOf, tzOffsetMinutes,
} from '../src/services/astro';

describe('planetary longitudes (known fixtures)', () => {
  it('Sun is in Capricorn on 2 Jan and Cancer on 2 Jul', () => {
    expect(signOf(longitudeAt('Sun', new Date('2027-01-02T00:00Z')))).toBe('Capricorn');
    expect(signOf(longitudeAt('Sun', new Date('2027-07-02T00:00Z')))).toBe('Cancer');
  });
  it('Sun longitude at March equinox 2024 is ~0° Aries', () => {
    const lon = longitudeAt('Sun', new Date('2024-03-20T03:06Z'));
    expect(Math.min(lon, 360 - lon)).toBeLessThan(0.6);
  });
  it('Sun longitude at June solstice 2024 is ~90°', () => {
    const lon = longitudeAt('Sun', new Date('2024-06-20T20:51Z'));
    expect(Math.abs(lon - 90)).toBeLessThan(0.6);
  });
  it('Jupiter was in Taurus in April 2024 (entered Gemini 25 May), Saturn in Pisces', () => {
    expect(signOf(longitudeAt('Jupiter', new Date('2024-04-01T00:00Z')))).toBe('Taurus');
    expect(signOf(longitudeAt('Jupiter', new Date('2024-06-01T00:00Z')))).toBe('Gemini');
    expect(signOf(longitudeAt('Saturn', new Date('2024-06-01T00:00Z')))).toBe('Pisces');
  });
  it('Moon phase: new moon 8 Apr 2024 (eclipse), full moon 23 May 2024', () => {
    expect(moonPhase(new Date('2024-04-08T18:00Z')).illumination).toBeLessThan(0.05);
    expect(moonPhase(new Date('2024-05-23T14:00Z')).illumination).toBeGreaterThan(0.95);
  });
});

describe('timezone conversion', () => {
  it('Kochi is UTC+5:30', () => {
    expect(tzOffsetMinutes(new Date('1996-05-12T00:00Z'), 'Asia/Kolkata')).toBe(330);
  });
  it('London observes BST in July, GMT in January (historical)', () => {
    expect(tzOffsetMinutes(new Date('1990-07-01T12:00Z'), 'Europe/London')).toBe(60);
    expect(tzOffsetMinutes(new Date('1990-01-01T12:00Z'), 'Europe/London')).toBe(0);
  });
  it('birth 06:24 Kochi converts to 00:54 UTC', () => {
    const utc = birthToUTC({ date: '1996-05-12', time: '06:24', latitude: 9.93, longitude: 76.27, timeZone: 'Asia/Kolkata' });
    expect(utc.toISOString()).toBe('1996-05-12T00:54:00.000Z');
  });
});

describe('chart computation', () => {
  const birth = { date: '1996-05-12', time: '06:24', latitude: 9.9312, longitude: 76.2673, timeZone: 'Asia/Kolkata' };
  it('Sun in Taurus for 12 May; ascendant near sunrise sign', () => {
    const chart = computeChart(birth);
    expect(chart.placements.find((p) => p.planet === 'Sun')?.sign).toBe('Taurus');
    expect(chart.ascendant).not.toBeNull();
    // 06:24 in Kochi is just after sunrise: ascendant close to the Sun.
    const sun = chart.placements[0].longitude;
    const diff = Math.abs(((chart.ascendant! - sun + 540) % 360) - 180);
    expect(diff).toBeLessThan(25);
  });
  it('unknown birth time hides angles and houses', () => {
    const chart = computeChart({ ...birth, time: null });
    expect(chart.ascendant).toBeNull();
    expect(chart.placements.every((p) => p.house === null)).toBe(true);
  });
  it('sidereal shifts longitudes back by the Lahiri ayanamsa', () => {
    const trop = computeChart(birth);
    const sid = computeChart(birth, { system: 'sidereal' });
    const shift = ((trop.placements[0].longitude - sid.placements[0].longitude) % 360 + 360) % 360;
    expect(Math.abs(shift - lahiriAyanamsa(trop.utc))).toBeLessThan(0.01);
    expect(lahiriAyanamsa(new Date('2000-01-01T12:00Z'))).toBeCloseTo(23.85, 1);
  });
  it('all 12 house cusps exist and placements have houses 1–12', () => {
    const chart = computeChart(birth, { houseSystem: 'porphyry' });
    expect(chart.houseCusps).toHaveLength(12);
    for (const p of chart.placements) {
      expect(p.house).toBeGreaterThanOrEqual(1);
      expect(p.house).toBeLessThanOrEqual(12);
    }
  });
});

describe('aspects', () => {
  it('detects conjunction, square and trine with orbs', () => {
    const found = aspectsBetween([
      { planet: 'Sun', longitude: 10 }, { planet: 'Moon', longitude: 12 },
      { planet: 'Mars', longitude: 101 }, { planet: 'Venus', longitude: 131 },
    ]);
    const types = found.map((a) => a.type);
    expect(types).toContain('conjunction');
    expect(types).toContain('square');
    expect(types).toContain('trine');
  });
});
