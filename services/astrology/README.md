# Orbit astrology tool server

Plain `node:http`, **zero dependencies**. It wraps Orbit's real TypeScript
calculation engine — `src/services/astro.ts` (JPL Keplerian ephemeris,
Lahiri ayanamsa) and `src/services/kerala.ts` (nakshatra, Panchangam,
Vimshottari dasha, porutham, Kollavarsham, sunrise/sunset) — bundled by
`build.mjs` with the esbuild already in the root `node_modules` (via Vite).
The same code the frontend runs; no reimplementation, no stored horoscope data.

## Setup

```bash
# from the repository root, once: npm install   (provides esbuild via Vite)
cd services/astrology
npm run build    # writes engine.mjs (generated, gitignored)
npm start        # PORT env, default 8104, binds 127.0.0.1
```

Re-run `npm run build` whenever `src/services/*.ts` changes.

## API

- `GET /health` → `{status, engine, tools}`
- `POST /tool/:name` with JSON `{profile, args}` → computed JSON.
  Bad input → `400 {"error": "bad_input", "detail": …}`;
  unknown tool → `404 {"error": "unknown_tool", …}`.

Profile accepts both shapes:

```json
{"name": "Mira", "birthDate": "1996-05-12", "birthTime": "06:24",
 "birthPlace": {"name": "Kochi", "latitude": 9.97, "longitude": 76.28,
                "timeZone": "Asia/Kolkata"},
 "janmaNakshatra": null,
 "currentPlace": {"name": "Kochi", "latitude": 9.97, "longitude": 76.28,
                  "timeZone": "Asia/Kolkata"}}
```

or the frontend `Person` shape (`date`, `time`, `place`, `latitude`,
`longitude`, `timeZone`, `janmaNakshatra`, plus `currentPlace`).
`janmaNakshatra` (0–26) is the manually known birth star; when set it is
used and reported with `source: "manual"`, otherwise the star is computed
from the Moon's sidereal longitude (`source: "computed"`).

## Tools

`getUserProfile`, `getBirthChart` (sidereal, whole-sign houses, navagrahas
incl. Ketu opposite Rahu), `getJanmanakshatra`, `getJanmarashi`, `getLagna`
(honest `available: false` when birth time is unknown), `getCurrentDasha`,
`getAntardasha`, `getDailyPanchangam`, `getRahukalam`, `getSunriseSunset`,
`getPlanetaryPositions`, `getMoonPhase`, `getNakshatraBirthday`,
`getPorutham` (args: `otherNakshatraIndex` 0–26 or `otherProfile`),
`getMalayalamDate`, `getVisiblePlanets` (approximate altitudes from
ecliptic longitude, stated in the result).

Date/place tools accept `args.date` (`YYYY-MM-DD`, default today) and
`args.place` (`{name, latitude, longitude, timeZone}`; default the
profile's `currentPlace`, then birth place).

UI tools (`createReminder`, `navigateToScreen`, `changeTheme`,
`changeLanguage`) are normally intercepted by the intelligence service and
sent to the client as `visual.update` events; called directly here they
return an honest `pending_confirmation` / `pending_client_action` status —
this server never pretends a reminder was saved or a screen was opened.
