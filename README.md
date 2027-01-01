# Orbit

A premium, minimalist astrology and self-reflection mobile application.
Warm ivory, burnt orange, editorial serif, abstract glass sculptures — no purple
galaxies, no mystical clip-art.

**Today** (personalised daily reading) · **Chart** (interactive natal wheel) ·
**Bonds** (synastry without fake scores) · **Journal** (private reflection)

## Stack — and one honest deviation

The brief preferred React Native + Expo. This build environment has no Xcode or
Android SDK to verify a native build, so per the brief's own fallback clause Orbit
is built as a **responsive React + TypeScript PWA** (Vite) with the exact mobile
design (393×852-first, safe areas, bottom navigation), **Capacitor-ready** for
native iOS/Android packaging (`capacitor.config.ts`). Everything else follows the
brief: Supabase schema + RLS, modular AI interpretation service, Orbit Plus
subscription screen (sandbox), real astronomy engine.

| Layer | Choice |
|---|---|
| UI | React 18 + TypeScript, custom design tokens (`src/theme/styles.css`) |
| Astronomy | JPL Keplerian elements + Meeus Moon (`src/services/astro.ts`) |
| Interpretation | On-device writer, optional AI server endpoint (`src/services/interpret.ts`) |
| Data | Local-first (localStorage) + optional Supabase sync |
| Backend | Supabase Postgres, migrations in `supabase/migrations/` |
| Native | Capacitor wrapper around `dist/`; RevenueCat for billing in production |
| Tests | Vitest (`tests/astro.test.ts`) |

## Run locally

```bash
npm install
npm run dev          # http://localhost:5173
```

Open it on a phone-sized viewport. First launch runs onboarding; choose
“I already have an account — explore the demo” (or append `?demo=1`) for the
Mira demo profile from the design reference. Deep links: `#/today`, `#/chart`,
`#/bonds`, `#/journal`, `#/profile`.

```bash
npm run typecheck    # TypeScript
npm test             # astronomy fixtures (equinox, solstice, Moon phase, timezones…)
npm run build        # production PWA in dist/
npm run preview      # serve the production build
```

## Features

- **Onboarding** — welcome, name, birth date/time (unknown supported), birthplace
  autocomplete with coordinates + historical timezone, interests, animated chart
  generation, Sun/Moon/Rising reveal, guest/email account step.
- **Today** — time-of-day greeting and glass atmosphere, daily reading generated
  from your chart + transits, detail page with yesterday/today/tomorrow, save,
  share, add to journal, Moon sign/phase, love/career/money/wellbeing, tomorrow
  preview, weekly overview (Plus).
- **Chart** — interactive wheel (tap planets, drag to rotate, zoom, reset),
  aspect lines, Big Three, placements, houses, aspects, element/modality balance,
  strengths/growth, current retrogrades; settings for tropical vs sidereal
  (Lahiri), house system, degrees, aspect visibility.
- **Bonds** — profile selector, overlapping glass discs, nine interpretation
  sections from real synastry, add/edit/delete people (partner/friend/family/
  colleague), unknown birth time handled, elegant empty state. No scores.
- **Journal** — week selector + monthly calendar, daily prompt, editor with
  autosave, mood, tags, photo, favourite, search + mood/favourite filters,
  monthly reflection, JSON export, optional lock. Journal content never leaves
  the device unless you enable sync.
- **Profile & settings** — birth details, astrology system, notifications,
  language, warm dark mode, privacy, Orbit Plus, help, terms, data export,
  sign out, delete account.
- **Orbit Plus** — monthly/annual plans, configurable pricing, restore purchases,
  cancel; sandbox mode until RevenueCat keys are added. Free: daily reading,
  basic chart, one bond, journal.

## Environment

Copy `.env.example` to `.env.local`. All variables are optional — the app runs
fully in local/guest mode with none set.

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` | Supabase sync (anon key is public by design; RLS protects rows) |
| `VITE_AI_INSIGHTS_ENDPOINT` | Your server that calls an AI provider — key stays server-side |
| `VITE_ORBIT_PLUS_MONTHLY_INR`, `VITE_ORBIT_PLUS_ANNUAL_INR` | Display pricing |
| `VITE_REVENUECAT_IOS_KEY`, `VITE_REVENUECAT_ANDROID_KEY` | Native billing |

Never commit real `.env` files, service-role keys or provider API keys.

## Supabase setup

1. Create a project at supabase.com.
2. Run the migration: `supabase link --project-ref <ref> && supabase db push`
   (or paste `supabase/migrations/*.sql` into the SQL editor).
3. Put the project URL + anon key in `.env.local`.
4. Enable Email / Google / Apple auth providers as needed.

Tables: profiles, birth_details, birth_charts, planetary_positions, daily_readings,
saved_readings, relationship_profiles, compatibility_readings, journal_entries,
mood_logs, user_preferences, notification_preferences, subscriptions — all with
row-level security (`auth.uid() = user_id`).

## Astrology engine

See [docs/ASTROLOGY_ENGINE.md](docs/ASTROLOGY_ENGINE.md) for accuracy, the Lahiri
ayanamsa, timezone handling, and how to swap in Swiss Ephemeris (mind its
AGPL/commercial licence).

## Native builds (Android / iOS)

```bash
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/ios @capacitor/android
npx cap add ios && npx cap add android
npx cap sync
npx cap open ios       # Xcode: signing, RevenueCat, submit
npx cap open android   # Android Studio: signing, Play Console
```

App icon: `public/assets/icon.svg` (amber sphere + orbital line on ivory).
Generate store icon sets from it with your usual tooling.

## Known limitations

- Astronomy is arc-minute/tenths-of-a-degree class, not arc-second (see engine doc).
- Birthplace gazetteer is a built-in offline list (~45 cities); swap
  `searchCities()` for a geocoding API for full coverage.
- Apple/Google sign-in, push notifications and store billing activate in the
  native build / with Supabase + RevenueCat configured; the UI flows are complete
  and clearly labelled as sandbox/demo where they are.
- Legal text is a template — review before public launch.
- Screenshots of the four main screens are delivered with the project handover
  (binary images are not committed via the snapshot push used for this repo).

## Licence notes

Orbit source: all rights reserved by the owner unless a LICENSE file says otherwise.
Third-party: React, Vite, Supabase JS (MIT). JPL orbital elements are public data.
Swiss Ephemeris is **not** bundled (AGPL/commercial) — see engine doc.
