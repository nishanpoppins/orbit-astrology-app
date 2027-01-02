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

## Interactive 3D (Three.js)

Every hero illustration is a real-time Three.js glass sculpture, lazy-loaded
so the first paint stays light:

- **Today** — amber glass sphere behind a procedural ribbed-glass panel.
  Drag it (spring return), tap for a light pulse + haptic, long-press for
  today's main influence. Colour/lighting interpolate through the day
  (morning peach → afternoon gold → evening terracotta → night smoky).
  Scrolling sinks it behind the ribbed glass.
- **Chart** — 3D astronomical sculpture: central sphere, concentric rings
  with measurement ticks, planets at their calculated longitudes, aspect
  lines, sign labels, animated reveal under two seconds. Drag to rotate,
  pinch/wheel to zoom, tap a planet (camera moves in, others dim, bottom
  sheet opens), double-tap to reset. Toggle with the minimal 2D chart.
- **Bonds** — two glass discs (amber + smoky, tinted per profile). Drag
  either disc; tap a disc for that person's Sun/Moon/Venus, tap the
  overlap for a shared insight. Resting distance follows the balance of
  soft vs hard synastry contacts — a visual metaphor, never a score.
- **Journal** — each entry gets a procedural glass sculpture from its
  mood + a saved seed, so it is identical on every reopen and morphs when
  the mood changes. Drag to rotate with inertia. List thumbnails stay
  lightweight 2D renders of the same seed (no multiple WebGL canvases).
- **Onboarding** — welcome sphere with tap ripple, date ring, birth-time
  lighting, glass globe that rotates to the birthplace with a marker,
  chart generation (planets fly to their real positions), Big Three reveal.

Implementation notes (`src/three/`): custom GLSL glass shader (fresnel rim,
two studio lights, peach absorption, subtle chromatic dispersion) instead
of transmission materials — no extra render pass, blends into the ivory
background, holds 60fps on mid-range phones. Adaptive pixel ratio,
rendering pauses off-screen/in background, one canvas at a time, full GPU
disposal on unmount, `prefers-reduced-motion` respected, motion + device
tilt can be disabled in Profile settings (tilt asks permission on iOS from
a user gesture). If WebGL is unavailable or the context is lost, the
original SVG artwork renders instead and the app stays fully usable.

This is the web/PWA build, so the 3D layer is plain Three.js + React
wrappers rather than React Three Fiber / Expo GL; the scene modules are
platform-shaped so a native port can reuse the materials, palettes and
interaction model. Screen transitions use shared-material continuity
(matching glass, scale/opacity morph ~450ms) rather than one persistent
canvas, keeping navigation instant and interruptible.

### Launch splash

Every cold launch plays a ~4s cinematic Three.js journey on ivory:
tilted glass solar system (all eight planets, Saturn's ring, elliptical
orbit paths) → CatmullRom camera flight to Earth → procedural-shader
Earth (muted oceans, sage continents, clouds, atmosphere) rotating to
the saved birth location with an amber marker and ripple (no marker for
new users, no GPS) → Earth morphs into the amber dashboard sphere as
the ribbed panel rises and the dashboard fades in. Tap skips. Resuming
after backgrounding plays a shortened Earth→home version on the same
screen; tab switches never replay it. Profile settings include a
"Launch animation" toggle, reduced-motion disables it, a static ivory
splash in `index.html` matches the first frame while the scene loads,
and any WebGL failure fades straight into the app. `?splashFreeze=2.95`
freezes the timeline for screenshot QA.

### Appearance — dark signature theme

Dark is Orbit's primary/default appearance for every new installation
(deep charcoal `#101010`, warm ivory `#F5F1EB`, amber `#FF945C`), with
the original warm ivory design preserved as the Light option and a
System option that follows the device only when explicitly selected.
Profile → Appearance shows miniature previews of each theme with an
amber outline + checkmark on the selected one, plus launch animation,
interactive 3D, device tilt, reduced motion and haptic preferences.
Switching is instant (~400ms colour interpolation, same screen/scroll),
updates the status-bar theme colour, and re-lights every Three.js
scene (dark studio glass: deeper absorption, golden rim, stronger key
light; graphite orbit paths; silver chart rings with ivory labels).
The choice persists locally, is restored before first paint (inline
script in `index.html`, no white flash), and drives the splash,
onboarding, sheets and offline launches. Semantic tokens live in
`src/theme/theme.ts` and mirror the CSS variables in `styles.css`.

### Kerala-first experience (Malayalam + English)

Orbit is now Kerala-first: language selection (മലയാളം / English) with an
abstract nilavilakku glass sculpture opens onboarding, followed by birth
star, Gregorian date with Kollavarsham equivalent, exact/approximate/
nazhika/unknown birth time, Kerala-first birthplace search, current
location, interests, animated calculation and a Janmanakshatram reveal.
Navigation is ഇന്ന് · ജാതകം · പൊരുത്തം · പഞ്ചാംഗം (Journal lives on
Today/Profile, entries preserved). Dark palette is deep green-charcoal
`#0E0F0E` with kasavu gold `#D6B477` and warm amber `#F29B58`; Malayalam
uses Noto Serif/Sans Malayalam.

Calculation (`src/services/kerala.ts`): sidereal Nirayana positions,
Lahiri ayanamsa, Nakshatra 13°20′ / Pada 3°20′ / Rashi 30° / Tithi 12°,
Panchangam five elements with numerically solved end times, sunrise/
sunset (NOAA), Rahukalam/Gulikakalam/Yamagandam segments, Kollavarsham
from sidereal sankranti, Vimshottari Mahadasha/Antardasha, Navamsa,
South Indian fixed-sign Jathakam, 10-factor Porutham (Dina, Gana,
Mahendra, Sthree Deergha, Yoni, Rasi, Rasyadhipa, Vasya, Rajju, Vedha)
plus Chovva Dosham in Jathaka mode, star birthday, and a rule-based
Ask Orbit (Malayalam/English/Manglish) answering from calculated data.
Astronomy (ഇന്നത്തെ ആകാശം) is kept separate from astrological
interpretation. Regional Panchangam conventions vary; native Malayalam
editorial + Jyothisham domain review is still recommended before a
production release, and some deeper sections (weekly/monthly readings,
full festival date engine, sky explorer) remain future work.

### Orbit Voice — ചോദിക്കാം

Full-screen conversational voice assistant from the Today mic button
(or optional floating mic). Audio-reactive Three.js amber glass sphere
(vertex-shader liquid deformation driven by live microphone amplitude
and speech pulses) with idle / listening (കേൾക്കുന്നു...) / thinking
(ഒന്ന് നോക്കട്ടെ...) / calculating (ഗ്രഹനില കണക്കാക്കുന്നു..., orbital
rings) / speaking states, live subtitles, mute / end / text / audio /
history controls, and visual cards (Rahukalam timeline, Dasha timeline,
Moon phase, chart/Porutham summary). Malayalam, English and Manglish
intents (`src/voice/intent.ts`, unit-tested) map to structured tools —
Janmanakshatram, Jathakam, Dasha, Rahukalam, star birthday, Porutham,
Panchangam, Moon/planets, full moon — plus voice actions (open screens,
light/dark mode, language switch). Interruption stops speech and
listens. Voice onboarding after language selection collects name, date,
time (രാവിലെ ആറര, വൈകിട്ട് അഞ്ചേകാൽ, രാത്രി പന്ത്രണ്ടര…) and place
conversationally with a confirmation card. Settings → ശബ്ദവും ഭാഷയും:
female/male voice, speed, preview, subtitles, floating mic, history
on/off + delete. Privacy: mic only while listening on the voice screen,
no raw audio stored, history local-only, journal never read.

Speech pipeline: device/browser speech recognition (ml-IN/en-IN) +
speech synthesis with echo cancellation/noise suppression — no API keys
in the client. A realtime speech-to-speech provider (e.g. OpenAI
Realtime over WebRTC with short-lived server-issued session tokens) can
replace this pipeline behind the same UI once credentials and Malayalam
quality evaluation are in place; Malayalam voice quality depends on the
device's installed voices.

### Orbit Live — Thara (താര)

Gemini Live-inspired continuous conversation replacing the sphere
screen: full-screen fluid amber light field (original GLSL fbm waves,
audio-reactive from real mic amplitude + speech pulses; idle/listening/
thinking/calculating/speaking/interrupted/muted/onHold/ended states),
top bar (minimise chevron, Orbit Live + AI·Thara, CC captions, text),
bottom controls (mic, hold/resume, camera, red end), live captions with
partial transcription, session context (follow-ups stay on topic),
intelligent interruption (sustained user voice cancels Thara's speech),
dismissible visual panels (Rahukalam timeline, Dasha, Moon, chart/
Porutham), minimised floating pill while browsing the app, auto-hold
in background, end summary with delete, camera capture for handwritten
Jathakam photos (confirmation-first; automatic OCR reading arrives
with a vision provider — nothing is invented). First conversation:
"നമസ്കാരം, ഞാൻ താര…" — returning users start listening immediately.
Continuous recognition auto-restarts; no push-to-talk, no send button.

### Gemini-inspired redesign (Material 3 Expressive)

Complete visual redesign preserving all Kerala features: Gemini dark
palette (#131314 / #1E1F20 / #282A2C, accent #A8C7FA, violet #C4B5FD)
and light palette (#FFFFFF / #F0F4F9, accent #0B57D0), signature
blue-violet-pink gradient, Plus Jakarta Sans + Noto Sans Malayalam,
ambient drifting light formations behind content, Gemini home
(spark brand top bar, gradient greeting, "ഇന്ന് എന്താണ് അറിയേണ്ടത്?",
contextual suggestion chips), floating pill command bar (ask Thara,
camera, gradient Live button) above M3 pill-indicator bottom nav,
tonal 26px cards, 30px bottom sheets with drag handle, rounded inputs,
blue-violet Orbit Live fluid field, springy screen transitions.

### Self-hosted Thara (zero paid APIs)

Orbit Live can run entirely on your own computer: RustVani voice
backend (`services/orbit-voice`, local features only), AI4Bharat
IndicConformer Malayalam STT, Ollama + Qwen3, AI4Bharat Indic
Parler-TTS, and Orbit's own calculation engine as tools. No paid
or cloud inference API is used, and there is no silent fallback to
one. Setup: `npm run orbit:setup`, start: `npm run orbit:start`,
check: `npm run orbit:doctor`. Full guide, hardware profiles,
pairing/LAN mode and offline verification:
[docs/SELF_HOSTED_VOICE.md](docs/SELF_HOSTED_VOICE.md). Enable it in
Profile → Voice & Language → "Thara on my server".
