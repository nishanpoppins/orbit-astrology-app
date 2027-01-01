# Orbit astrology engine

## What is calculated, and how

`src/services/astro.ts` is a genuine calculation engine, not stored horoscope data:

- **Planets (Mercury–Pluto), Sun** — JPL Keplerian elements (Standish 1992, Table 1,
  valid 1800–2050). Heliocentric coordinates from orbital elements + Kepler's equation,
  converted to geocentric ecliptic longitude. Typical accuracy: arc-minutes for inner
  planets, a few tenths of a degree for outer planets.
- **Moon** — Meeus low-precision series (~0.3°). Good for sign/phase; treat exact degree
  near a sign boundary with care.
- **Ascendant / Midheaven** — from GMST, birth longitude/latitude and obliquity.
- **Houses** — Whole sign (default), Equal, Porphyry.
- **Nodes** — mean lunar node. **Retrograde** — from longitude derivative.
- **Aspects / synastry / transits** — major aspects with standard orbs (+2° for luminaries).
- **Moon phase** — from Sun–Moon elongation.
- **Sidereal** — Lahiri ayanamsa (linear approximation, arc-minute class) subtracted
  from tropical longitudes; labelled in the UI wherever it applies.
- **Timezones** — IANA zones via `Intl`, so historical offsets and DST at the birth
  moment are honoured (e.g. London BST in 1990, Kochi UTC+5:30).

Unknown birth time: ascendant, houses and rising sign are hidden/qualified — never invented.

## Upgrading to Swiss Ephemeris

For arc-second accuracy, swap `longitudeAt()` for Swiss Ephemeris
(`swe_calc_ut`) behind the same interface. Note the licence: Swiss Ephemeris is
AGPL or commercial — budget for the commercial licence in a closed-source store app,
or keep this engine. Nothing else in the app needs to change.

## Interpretation

`src/services/interpret.ts` is deliberately separate from astronomy. Default readings
are composed on-device from the calculated chart + transits (offline, private).
Set `VITE_AI_INSIGHTS_ENDPOINT` to your own server to use an AI model — the provider
key stays server-side, only structured chart data is sent, and journal content is
never sent. Astrology is presented as reflection/entertainment, never as medical,
financial or legal advice.
