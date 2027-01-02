import { useEffect, useState } from 'react';
import type { OrbitState, Person } from './types';

const KEY = 'orbit-state-v1';
export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export const demoPerson = (over: Partial<Person>): Person => ({
  id: uid(), name: '', relationship: 'Friend', date: '1996-05-12', time: '06:24',
  place: 'Kochi, Kerala, India', latitude: 9.9312, longitude: 76.2673,
  timeZone: 'Asia/Kolkata', color: '#F4A261', ...over,
});

export function demoState(): OrbitState {
  const today = new Date();
  const key = (daysAgo: number) => {
    const d = new Date(today); d.setDate(d.getDate() - daysAgo);
    return d.toISOString().slice(0, 10);
  };
  return {
    onboarded: true,
    me: demoPerson({ name: 'Mira', relationship: 'Self', color: '#E8B48C' }),
    email: 'mira@example.com',
    interests: ['Understanding myself', 'Daily guidance'],
    people: [
      demoPerson({ name: 'Arun', relationship: 'Partner', date: '1994-11-03', time: '21:10', color: '#D98E5F' }),
      demoPerson({ name: 'Lea', relationship: 'Friend', date: '1997-02-18', time: '08:05', place: 'Bengaluru, Karnataka, India', latitude: 12.9716, longitude: 77.5946, color: '#C9B8A3' }),
      demoPerson({ name: 'Sam', relationship: 'Friend', date: '1995-08-27', time: null, place: 'Dubai, Dubai, UAE', latitude: 25.2048, longitude: 55.2708, timeZone: 'Asia/Dubai', color: '#A8B5A0' }),
      demoPerson({ name: 'Priya', relationship: 'Family', date: '1999-01-09', time: '17:42', color: '#E3C7B8' }),
    ],
    journal: [
      { id: uid(), title: 'A slower morning', body: 'Tea on the balcony before the phone. The light did most of the work today; I just had to not rush past it.', dateKey: key(3), createdAt: Date.now() - 3 * 864e5, updatedAt: Date.now() - 3 * 864e5, mood: 'Calm', tags: ['morning'], favourite: true },
      { id: uid(), title: 'Dinner with friends', body: 'Arun cooked, Lea brought the story about the train. Laughed more than I have in weeks. Note to self: host more, plan less.', dateKey: key(5), createdAt: Date.now() - 5 * 864e5, updatedAt: Date.now() - 5 * 864e5, mood: 'Bright', tags: ['friends'], favourite: false },
      { id: uid(), title: 'What I am carrying', body: 'Work, mostly. And the feeling that rest has to be earned. Writing it down makes it smaller.', dateKey: key(8), createdAt: Date.now() - 8 * 864e5, updatedAt: Date.now() - 8 * 864e5, mood: 'Heavy', tags: ['work'], favourite: false },
    ],
    savedReadings: [],
    prefs: {
      system: 'tropical', houseSystem: 'whole', showDegrees: true, showAspects: true,
      dark: true, appearance: 'dark', notifications: false, language: 'ml', journalLock: false,
      plus: false, plusPlan: null, motion: true, chart3d: true, splash: true,
      tilt: true, haptics: true, reducedMotion: false, currentPlace: null,
      voiceGender: 'female', voiceRate: 0.95, subtitles: true, voiceHistory: true, floatingMic: false,
      localVoiceEnabled: false, localVoiceUrl: 'http://127.0.0.1:8080', localVoicePairing: '',
      localVoiceSpeaker: 'Anjali', localVoiceSpeed: 1,
    },
  };
}

function load(): OrbitState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as OrbitState;
    // merge newer preference defaults into older saved state
    parsed.prefs = { ...demoState().prefs, ...parsed.prefs };
    // migrate legacy language names to codes
    const lang = parsed.prefs.language as string;
    parsed.prefs.language = lang === 'en' || lang === 'English' ? 'en' : 'ml';
    return parsed;
  } catch { return null; }
}

export function useOrbitState() {
  const params = new URLSearchParams(location.search);
  const [state, setState] = useState<OrbitState | null>(() =>
    params.get('demo') === '1' ? demoState() : load());
  useEffect(() => {
    if (state) {
      try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full: keep in-memory */ }
    }
  }, [state]);
  const update = (fn: (s: OrbitState) => OrbitState) =>
    setState((s) => (s ? fn(structuredClone(s)) : s));
  const clear = () => { localStorage.removeItem(KEY); setState(null); };
  return { state, setState, update, clear };
}
