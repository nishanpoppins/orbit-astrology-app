// Orbit astrology tool server — plain node:http, no dependencies.
//
// Wraps Orbit's real TypeScript engine (bundled to engine.mjs by build.mjs
// from src/services/astro.ts + kerala.ts + cities.ts). Every value returned
// here is computed by that engine; nothing is stored horoscope data.
//
//   GET  /health
//   POST /tool/:name   { profile, args } -> computed JSON
//
// Profile accepts both shapes:
//   spec:     { name, birthDate, birthTime, birthPlace: {name, latitude,
//               longitude, timeZone}, janmaNakshatra, currentPlace }
//   frontend: Person { name, date, time, place, latitude, longitude,
//               timeZone, janmaNakshatra } (+ currentPlace alongside)
//
// Run: npm run build && npm start   (PORT env, default 8104)
import { createServer } from 'node:http';

let E;
try {
  E = await import('./engine.mjs');
} catch {
  console.error('engine.mjs missing — run `node build.mjs` first ' +
    '(uses esbuild from the root node_modules).');
  process.exit(1);
}

const PORT = Number(process.env.PORT || 8104);
const GRAHA_ML = { Rahu: 'രാഹു', Ketu: 'കേതു',
  ...Object.fromEntries(Object.entries(E.GRAHAS).map(([k, v]) => [k, v.ml])) };
const GRAHA_ORDER = ['Sun', 'Moon', 'Mars', 'Mercury', 'Jupiter', 'Venus',
  'Saturn', 'North Node'];

class BadInput extends Error {}

const iso = (d) => (d instanceof Date ? d.toISOString() : d ?? null);
const round = (n, p = 3) => (n == null ? null : Math.round(n * 10 ** p) / 10 ** p);

function placeOf(raw, label) {
  if (!raw || typeof raw !== 'object') throw new BadInput(`${label} is required`);
  const latitude = Number(raw.latitude ?? raw.lat);
  const longitude = Number(raw.longitude ?? raw.lon ?? raw.lng);
  const timeZone = raw.timeZone ?? raw.tz ?? 'Asia/Kolkata';
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    throw new BadInput(`${label}.latitude must be a number in [-90, 90]`);
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    throw new BadInput(`${label}.longitude must be a number in [-180, 180]`);
  }
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    throw new BadInput(`${label}.timeZone is not a valid IANA timezone: ${timeZone}`);
  }
  return { name: raw.name ?? raw.place ?? null, latitude, longitude, timeZone };
}

function normaliseProfile(profile) {
  if (!profile || typeof profile !== 'object') {
    throw new BadInput('profile is required');
  }
  const birthDate = profile.birthDate ?? profile.date;
  const birthTime = profile.birthTime ?? profile.time ?? null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate ?? '')) {
    throw new BadInput('profile birth date must be YYYY-MM-DD');
  }
  if (birthTime !== null && !/^\d{2}:\d{2}$/.test(birthTime)) {
    throw new BadInput('profile birth time must be HH:mm or null');
  }
  const birthPlace = placeOf(
    profile.birthPlace ?? {
      name: profile.place, latitude: profile.latitude,
      longitude: profile.longitude, timeZone: profile.timeZone,
    }, 'birthPlace');
  const janmaNakshatra = profile.janmaNakshatra ?? null;
  if (janmaNakshatra !== null &&
      (!Number.isInteger(janmaNakshatra) || janmaNakshatra < 0 || janmaNakshatra > 26)) {
    throw new BadInput('janmaNakshatra must be an integer 0-26 or null');
  }
  return {
    name: profile.name ?? null,
    birthDate, birthTime, birthPlace, janmaNakshatra,
    currentPlace: profile.currentPlace ? placeOf(profile.currentPlace, 'currentPlace') : null,
  };
}

function birthInput(p) {
  return {
    date: p.birthDate, time: p.birthTime,
    latitude: p.birthPlace.latitude, longitude: p.birthPlace.longitude,
    timeZone: p.birthPlace.timeZone,
  };
}

function birthChart(p) {
  return E.computeChart(birthInput(p), { system: 'sidereal', houseSystem: 'whole' });
}

function moonSiderealAtBirth(p) {
  const utc = E.birthToUTC(birthInput(p));
  return { utc, lon: E.siderealLon('Moon', utc) };
}

function janmaIndex(p) {
  if (p.janmaNakshatra !== null) return { index: p.janmaNakshatra, source: 'manual' };
  return { index: E.nakshatraOf(moonSiderealAtBirth(p).lon).index, source: 'computed' };
}

function nakshatraJson(index, pada) {
  const n = E.NAKSHATRAS[index];
  return {
    index, pada: pada ?? null,
    ml: n.ml, en: n.en, sanskrit: n.sanskrit,
    lord: n.lord, lordMl: GRAHA_ML[n.lord] ?? null,
    gana: n.gana, yoni: n.yoni, symbol: n.symbol, symbolMl: n.symbolMl,
  };
}

function rashiJson(siderealLongitude) {
  const r = E.rashiOf(siderealLongitude);
  return { ml: r.ml, en: r.en, western: r.western, lord: r.lord,
           lordMl: GRAHA_ML[r.lord] ?? null };
}

function placementJson(placement) {
  const nak = E.nakshatraOf(placement.longitude);
  return {
    planet: placement.planet,
    grahaMl: E.GRAHAS[placement.planet]?.ml ?? null,
    grahaEn: E.GRAHAS[placement.planet]?.en ?? placement.planet,
    longitude: round(placement.longitude),
    rashi: rashiJson(placement.longitude),
    degreeInRashi: round(placement.degreeInSign, 2),
    nakshatra: nakshatraJson(nak.index, nak.pada),
    navamsaRashi: (() => { const r = E.navamsaRashi(placement.longitude);
      return { ml: r.ml, en: r.en }; })(),
    house: placement.house,
    retrograde: placement.retrograde,
    speedDegPerDay: placement.speed,
  };
}

function navagrahaPlacements(chart) {
  const byPlanet = new Map(chart.placements.map((pl) => [pl.planet, pl]));
  const out = GRAHA_ORDER.map((name) => placementJson(byPlanet.get(name)));
  // Ketu is exactly opposite Rahu (mean node) in this engine.
  const rahu = byPlanet.get('North Node');
  const ketuLon = E.norm360(rahu.longitude + 180);
  out.push(placementJson({
    planet: 'South Node', longitude: ketuLon,
    degreeInSign: ketuLon % 30,
    house: rahu.house ? ((rahu.house + 5) % 12) + 1 : null,
    retrograde: true, speed: rahu.speed,
  }));
  return out;
}

/** Instant for a YYYY-MM-DD arg (local noon in tz) or now. */
function dateArg(args, timeZone) {
  if (args?.date == null) return new Date();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(args.date)) {
    throw new BadInput('args.date must be YYYY-MM-DD');
  }
  return E.birthToUTC({ date: args.date, time: '12:00', latitude: 0, longitude: 0, timeZone });
}

function placeArg(p, args) {
  if (args?.place) return placeOf(args.place, 'args.place');
  return p?.currentPlace ?? p?.birthPlace ??
    { name: 'Kochi', latitude: 9.9312, longitude: 76.2673, timeZone: 'Asia/Kolkata' };
}

function panchangamJson(p, args) {
  const place = placeArg(p, args);
  const date = dateArg(args, place.timeZone);
  const pan = E.panchangam(date, place.latitude, place.longitude, place.timeZone);
  const range = (r) => (r ? { start: iso(r[0]), end: iso(r[1]) } : null);
  return {
    place, date: iso(date), timeZone: place.timeZone,
    vara: pan.vara,
    tithi: { index: pan.tithi.index, ml: pan.tithi.ml, en: pan.tithi.en,
             pakshaMl: pan.tithi.pakshaMl, pakshaEn: pan.tithi.pakshaEn,
             endsAt: iso(pan.tithi.endsAt) },
    nakshatra: { ...nakshatraJson(pan.nakshatra.index, pan.nakshatra.pada),
                 endsAt: iso(pan.nakshatra.endsAt) },
    yoga: { ml: pan.yoga.ml, endsAt: iso(pan.yoga.endsAt) },
    karana: { ml: pan.karana.ml, endsAt: iso(pan.karana.endsAt) },
    moonRashi: { ml: pan.moonRashi.ml, en: pan.moonRashi.en },
    sunrise: iso(pan.sunrise), sunset: iso(pan.sunset),
    rahukalam: range(pan.rahukalam),
    gulikakalam: range(pan.gulikakalam),
    yamagandam: range(pan.yamagandam),
    kollavarsham: kollavarshamJson(pan.kollavarsham),
  };
}

function kollavarshamJson(k) {
  return {
    day: k.day, monthMl: k.month.ml, monthEn: k.month.en,
    monthIndex: k.monthIndex, year: k.year,
    labelMl: `${k.month.ml} ${k.day}, ${k.year}`,
    sankranti: iso(k.sankranti),
  };
}

function dashaJson(period) {
  return {
    lord: period.lord, lordMl: GRAHA_ML[period.lord] ?? period.lord,
    start: iso(period.start), end: iso(period.end),
  };
}

function currentPeriod(periods, at) {
  return periods.find((x) => at >= x.start.getTime() && at < x.end.getTime())
    ?? periods[periods.length - 1];
}

const TOOLS = {
  getUserProfile(p) {
    return {
      name: p.name, birthDate: p.birthDate, birthTime: p.birthTime,
      birthPlace: p.birthPlace, currentPlace: p.currentPlace,
      janmaNakshatra: p.janmaNakshatra,
      janmaNakshatraName: p.janmaNakshatra !== null
        ? nakshatraJson(p.janmaNakshatra) : null,
    };
  },

  getBirthChart(p) {
    const chart = birthChart(p);
    return {
      system: 'sidereal (Lahiri ayanamsa)', houseSystem: 'whole sign',
      birthUtc: iso(chart.utc), timeKnown: chart.timeKnown,
      ayanamsa: round(chart.ayanamsa),
      lagna: chart.ascendant === null ? null : {
        longitude: round(chart.ascendant), rashi: rashiJson(chart.ascendant),
        degreeInRashi: round(chart.ascendant % 30, 2),
        nakshatra: (() => { const n = E.nakshatraOf(chart.ascendant);
          return nakshatraJson(n.index, n.pada); })(),
      },
      placements: navagrahaPlacements(chart),
    };
  },

  getJanmanakshatra(p) {
    const { utc, lon } = moonSiderealAtBirth(p);
    const computed = E.nakshatraOf(lon);
    const { index, source } = janmaIndex(p);
    return {
      ...nakshatraJson(index, source === 'computed' ? computed.pada : null),
      source, birthUtc: iso(utc), moonSiderealLongitude: round(lon),
      moonRashi: rashiJson(lon),
      computedIndex: computed.index,
    };
  },

  getJanmarashi(p) {
    const { lon } = moonSiderealAtBirth(p);
    return { ...rashiJson(lon), moonSiderealLongitude: round(lon),
             degreeInRashi: round(lon % 30, 2) };
  },

  getLagna(p) {
    if (!p.birthTime) {
      return { available: false,
               reason: 'Birth time is unknown, so Lagna cannot be calculated.' };
    }
    const chart = birthChart(p);
    const nak = E.nakshatraOf(chart.ascendant);
    return {
      available: true, longitude: round(chart.ascendant),
      rashi: rashiJson(chart.ascendant),
      degreeInRashi: round(chart.ascendant % 30, 2),
      nakshatra: nakshatraJson(nak.index, nak.pada),
    };
  },

  getCurrentDasha(p, args) {
    const { utc, lon } = moonSiderealAtBirth(p);
    const v = E.vimshottari(lon, utc);
    const at = dateArg(args, p.birthPlace.timeZone).getTime();
    return {
      current: dashaJson(currentPeriod(v.periods, at)),
      birthNakshatra: nakshatraJson(v.birthNakshatra.index, v.birthNakshatra.pada),
      balanceYearsAtBirth: round(v.balanceYears, 2),
      periods: v.periods.map(dashaJson),
    };
  },

  getAntardasha(p, args) {
    const { utc, lon } = moonSiderealAtBirth(p);
    const v = E.vimshottari(lon, utc);
    const at = dateArg(args, p.birthPlace.timeZone).getTime();
    const maha = currentPeriod(v.periods, at);
    // Recompute antardashas for the mahadasha containing `at` (the engine's
    // own currentAntar is anchored to Date.now()).
    const lords = ['Ketu', 'Venus', 'Sun', 'Moon', 'Mars', 'Rahu',
      'Jupiter', 'Saturn', 'Mercury'];
    const span = maha.end.getTime() - maha.start.getTime();
    let cursor = maha.start.getTime();
    const antardashas = lords.map((_, i) => {
      const lord = lords[(lords.indexOf(maha.lord) + i) % 9];
      const dur = span * (E.DASHA_YEARS[lord] / 120);
      const period = { lord, start: new Date(cursor), end: new Date(cursor + dur) };
      cursor += dur;
      return period;
    });
    return {
      mahadasha: dashaJson(maha),
      current: dashaJson(currentPeriod(antardashas, at)),
      antardashas: antardashas.map(dashaJson),
    };
  },

  getDailyPanchangam: (p, args) => panchangamJson(p, args),

  getRahukalam(p, args) {
    const pan = panchangamJson(p, args);
    return {
      place: pan.place, date: pan.date, vara: pan.vara,
      sunrise: pan.sunrise, sunset: pan.sunset,
      rahukalam: pan.rahukalam, gulikakalam: pan.gulikakalam,
      yamagandam: pan.yamagandam,
    };
  },

  getSunriseSunset(p, args) {
    const place = placeArg(p, args);
    const date = dateArg(args, place.timeZone);
    const { sunrise, sunset } = E.sunTimes(date, place.latitude, place.longitude);
    return { place, date: iso(date), sunrise: iso(sunrise), sunset: iso(sunset) };
  },

  getPlanetaryPositions(p, args) {
    const date = dateArg(args, p?.birthPlace.timeZone ?? 'Asia/Kolkata');
    const chart = { placements: E.transitsAt(date, 'sidereal') };
    return { at: iso(date), system: 'sidereal (Lahiri ayanamsa)',
             ayanamsa: round(E.lahiriAyanamsa(date)),
             placements: navagrahaPlacements(chart) };
  },

  getMoonPhase(p, args) {
    const date = dateArg(args, p?.birthPlace.timeZone ?? 'Asia/Kolkata');
    const phase = E.moonPhase(date);
    const moonLon = E.siderealLon('Moon', date);
    const nak = E.nakshatraOf(moonLon);
    return {
      at: iso(date), name: phase.name,
      illumination: round(phase.illumination, 3),
      ageDays: round(phase.ageDays, 1),
      moonRashi: rashiJson(moonLon),
      nakshatra: nakshatraJson(nak.index, nak.pada),
    };
  },

  getNakshatraBirthday(p) {
    const { index, source } = janmaIndex(p);
    const birthUtc = E.birthToUTC(birthInput(p));
    const birthMonthIdx = E.kollavarsham(birthUtc, p.birthPlace.timeZone).monthIndex;
    const next = E.nextStarBirthday(index, birthMonthIdx);
    return {
      nakshatra: nakshatraJson(index), source,
      date: iso(next.date), inBirthMonth: next.inBirthMonth,
      kollavarsham: kollavarshamJson(
        E.kollavarsham(next.date, p.birthPlace.timeZone)),
    };
  },

  getPorutham(p, args) {
    const a = janmaIndex(p).index;
    let b;
    if (Number.isInteger(args?.otherNakshatraIndex)) {
      b = args.otherNakshatraIndex;
      if (b < 0 || b > 26) throw new BadInput('otherNakshatraIndex must be 0-26');
    } else if (args?.otherProfile) {
      b = janmaIndex(normaliseProfile(args.otherProfile)).index;
    } else {
      throw new BadInput(
        'getPorutham needs args.otherNakshatraIndex (0-26) or args.otherProfile');
    }
    const factors = E.porutham(a, b);
    return {
      personA: nakshatraJson(a), personB: nakshatraJson(b),
      factors,
      summary: {
        good: factors.filter((f) => f.status === 'good').length,
        mid: factors.filter((f) => f.status === 'mid').length,
        caution: factors.filter((f) => f.status === 'caution').length,
        total: factors.length,
      },
      note: 'Traditional nakshatra matching factors; not a guarantee about a relationship.',
    };
  },

  getMalayalamDate(p, args) {
    const place = placeArg(p, args);
    const date = dateArg(args, place.timeZone);
    return { place, date: iso(date),
             kollavarsham: kollavarshamJson(E.kollavarsham(date, place.timeZone)) };
  },

  getVisiblePlanets(p, args) {
    const place = placeArg(p, args);
    const date = args?.date ? dateArg(args, place.timeZone) : new Date();
    // Altitude from ecliptic longitude (ecliptic latitude taken as 0 —
    // arc-minute class approximation, stated in the result).
    const rad = Math.PI / 180;
    const eps = 23.4392911 * rad;
    const { ramc } = E.ascendantMC(date, place.latitude, place.longitude);
    const sunLon = E.longitudeAt('Sun', date);
    const bodies = ['Sun', 'Moon', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn'];
    const visible = [];
    for (const name of bodies) {
      const lon = E.longitudeAt(name, date) * rad;
      const ra = Math.atan2(Math.sin(lon) * Math.cos(eps), Math.cos(lon)) / rad;
      const dec = Math.asin(Math.sin(eps) * Math.sin(lon));
      const hourAngle = ((ramc - ((ra % 360) + 360) % 360 + 540) % 360 - 180) * rad;
      const altitude = Math.asin(
        Math.sin(place.latitude * rad) * Math.sin(dec) +
        Math.cos(place.latitude * rad) * Math.cos(dec) * Math.cos(hourAngle)) / rad;
      const elongation = Math.abs(((E.longitudeAt(name, date) - sunLon + 540) % 360) - 180);
      if (altitude > 0) {
        visible.push({
          planet: name, grahaMl: E.GRAHAS[name]?.ml ?? name,
          altitudeDeg: round(altitude, 1),
          elongationFromSunDeg: round(elongation, 1),
          // rough naked-eye guide: clear of the Sun's glare
          nakedEyeLikely: name !== 'Sun' && elongation > 15,
        });
      }
    }
    return {
      place, at: iso(date), visible,
      note: 'Approximate altitudes from ecliptic longitude (ecliptic ' +
        'latitude ignored); weather and light pollution not considered.',
    };
  },

  // UI actions: the intelligence service intercepts these and turns them
  // into visual.update events. Direct callers get an honest pending status.
  createReminder: (p, args) => ({
    status: 'pending_confirmation', confirmationRequired: true, ...args }),
  navigateToScreen: (p, args) => ({ status: 'pending_client_action', ...args }),
  changeTheme: (p, args) => ({ status: 'pending_client_action', ...args }),
  changeLanguage: (p, args) => ({ status: 'pending_client_action', ...args }),
};

const PROFILE_TOOLS = new Set(Object.keys(TOOLS).filter((name) =>
  !['getDailyPanchangam', 'getRahukalam', 'getSunriseSunset',
    'getPlanetaryPositions', 'getMoonPhase', 'getMalayalamDate',
    'getVisiblePlanets', 'createReminder', 'navigateToScreen',
    'changeTheme', 'changeLanguage'].includes(name)));

function send(res, status, body) {
  const text = JSON.stringify(body);
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' });
  res.end(text);
}

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/health') {
      return send(res, 200, {
        status: 'ok', engine: 'orbit-typescript (astro.ts + kerala.ts)',
        tools: Object.keys(TOOLS),
      });
    }
    const match = url.pathname.match(/^\/tool\/([A-Za-z]+)$/);
    if (req.method === 'POST' && match) {
      const name = match[1];
      if (!(name in TOOLS)) {
        return send(res, 404, { error: 'unknown_tool', detail: name,
                                tools: Object.keys(TOOLS) });
      }
      let raw = '';
      for await (const chunk of req) raw += chunk;
      let body = {};
      if (raw.trim()) {
        try { body = JSON.parse(raw); } catch {
          return send(res, 400, { error: 'bad_json' });
        }
      }
      const profile = body.profile ? normaliseProfile(body.profile)
        : PROFILE_TOOLS.has(name)
          ? (() => { throw new BadInput(`profile is required for ${name}`); })()
          : null;
      const result = TOOLS[name](profile, body.args ?? {});
      return send(res, 200, result);
    }
    return send(res, 404, { error: 'not_found', detail: url.pathname });
  } catch (err) {
    if (err instanceof BadInput) {
      return send(res, 400, { error: 'bad_input', detail: err.message });
    }
    console.error(err);
    return send(res, 500, { error: 'internal', detail: String(err?.message ?? err) });
  }
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Orbit astrology tool server on http://127.0.0.1:${PORT}`);
});
