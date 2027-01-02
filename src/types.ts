import type { HouseSystem, ZodiacSystem } from './services/astro';

export interface Person {
  id: string;
  name: string;
  relationship: 'Partner' | 'Friend' | 'Family' | 'Colleague' | 'Self';
  date: string;          // yyyy-mm-dd
  time: string | null;   // HH:mm or unknown
  place: string;
  latitude: number;
  longitude: number;
  timeZone: string;
  photo?: string;        // data URL, stored locally only
  color: string;         // avatar disc colour
  janmaNakshatra?: number | null; // manually known birth star (0-26)
}

export interface JournalEntry {
  id: string;
  title: string;
  body: string;
  dateKey: string;       // yyyy-mm-dd
  createdAt: number;
  updatedAt: number;
  mood: string;
  tags: string[];
  favourite: boolean;
  photo?: string;
  linkedReading?: string;
  seed?: number;         // sculpture seed, saved so the 3D form is stable
}

export interface Preferences {
  system: ZodiacSystem;
  houseSystem: HouseSystem;
  showDegrees: boolean;
  showAspects: boolean;
  dark: boolean;         // resolved appearance (kept in sync)
  appearance: 'dark' | 'light' | 'system';
  notifications: boolean;
  language: 'ml' | 'en';
  journalLock: boolean;
  plus: boolean;
  plusPlan: 'monthly' | 'annual' | null;
  motion: boolean;       // 3D idle motion + device tilt
  chart3d: boolean;      // interactive 3D chart vs minimal 2D
  splash: boolean;       // cinematic launch animation
  tilt: boolean;         // device tilt effects
  haptics: boolean;      // haptic feedback
  reducedMotion: boolean; // force reduced motion
  currentPlace: { name: string; latitude: number; longitude: number; timeZone: string } | null;
  voiceGender: 'female' | 'male';
  voiceRate: number;
  subtitles: boolean;
  voiceHistory: boolean;
  floatingMic: boolean;
  localVoiceEnabled: boolean; // self-hosted Thara server (zero paid APIs)
  localVoiceUrl: string;
  localVoicePairing: string;
  localVoiceSpeaker: 'Anjali' | 'Anju' | 'Harish';
  localVoiceSpeed: number;
}

export interface OrbitState {
  onboarded: boolean;
  me: Person;
  email: string;
  interests: string[];
  people: Person[];
  journal: JournalEntry[];
  savedReadings: string[];
  prefs: Preferences;
}

export const MOODS = ['Calm', 'Bright', 'Tender', 'Tired', 'Restless', 'Grateful', 'Heavy', 'Clear'];
export const INTERESTS = [
  'Understanding myself', 'Relationships', 'Career',
  'Personal growth', 'Emotional wellbeing', 'Daily guidance',
];
