"""Tool registry for Thara (Orbit intelligence service).

Schemas are in Ollama's tool format. Calculation tools are executed by the
astrology service (POST {ASTROLOGY_URL}/tool/{name} with the user profile
injected server-side — the model never supplies or sees raw birth details
as tool arguments). UI tools (navigation, theme, language, reminder) are
returned to the client as visual.update events; createReminder always
requires explicit user confirmation in the client before anything is saved.
"""
from __future__ import annotations

_DATE = {"type": "string",
         "description": "Optional date, YYYY-MM-DD. Defaults to today."}
_PLACE = {"type": "object",
          "description": "Optional place override; defaults to the user's current place.",
          "properties": {
              "name": {"type": "string"},
              "latitude": {"type": "number"},
              "longitude": {"type": "number"},
              "timeZone": {"type": "string",
                           "description": "IANA timezone, e.g. Asia/Kolkata"}},
          "required": ["latitude", "longitude", "timeZone"]}


def _tool(name: str, description: str, properties: dict | None = None,
          required: list[str] | None = None) -> dict:
    return {"type": "function", "function": {
        "name": name,
        "description": description,
        "parameters": {"type": "object",
                       "properties": properties or {},
                       "required": required or []}}}


TOOLS: list[dict] = [
    _tool("getUserProfile",
          "The user's saved profile (name, birth date/time/place, birth star)."),
    _tool("getBirthChart",
          "Sidereal (Lahiri) birth chart: Lagna and navagraha placements with rashi, nakshatra, pada and house."),
    _tool("getJanmanakshatra",
          "The user's janma nakshatra (birth star) with pada, lord, gana and yoni."),
    _tool("getJanmarashi",
          "The user's janma rashi (Moon sign at birth)."),
    _tool("getLagna",
          "The user's Lagna (sidereal ascendant). Needs a known birth time."),
    _tool("getCurrentDasha",
          "Current Vimshottari mahadasha with start and end dates.",
          {"date": _DATE}),
    _tool("getAntardasha",
          "Current Vimshottari antardasha (sub-period) within the mahadasha.",
          {"date": _DATE}),
    _tool("getDailyPanchangam",
          "Full Panchangam for a date and place: vara, tithi, nakshatra, yoga, karana, sunrise/sunset, Rahukalam, Gulikakalam, Yamagandam, Malayalam date.",
          {"date": _DATE, "place": _PLACE}),
    _tool("getRahukalam",
          "Rahukalam (and Gulikakalam/Yamagandam) timings for a date and place.",
          {"date": _DATE, "place": _PLACE}),
    _tool("getSunriseSunset",
          "Sunrise and sunset times for a date and place.",
          {"date": _DATE, "place": _PLACE}),
    _tool("getPlanetaryPositions",
          "Current sidereal planetary positions (graha, rashi, nakshatra, degree, retrograde).",
          {"date": _DATE}),
    _tool("getMoonPhase",
          "Moon phase name, illumination and age for a date.",
          {"date": _DATE}),
    _tool("getNakshatraBirthday",
          "Next nakshatra birthday (janma nakshatra recurring in the birth Malayalam month)."),
    _tool("getPorutham",
          "10-factor Kerala porutham between the user and another person, by the other person's janma nakshatra index (0-26, Aswathi=0) or their profile.",
          {"otherNakshatraIndex": {"type": "integer", "minimum": 0, "maximum": 26},
           "otherProfile": {"type": "object",
                            "description": "Other person's profile in the same shape as the user profile."}}),
    _tool("getMalayalamDate",
          "Kollavarsham (Malayalam calendar) date for a date.",
          {"date": _DATE, "place": _PLACE}),
    _tool("getVisiblePlanets",
          "Planets above the horizon at a place and time (approximate altitudes).",
          {"date": _DATE, "place": _PLACE}),
    _tool("createReminder",
          "Ask the client to create a reminder. The user must confirm in the app before it is saved.",
          {"title": {"type": "string"},
           "datetime": {"type": "string",
                        "description": "ISO 8601 date-time for the reminder."},
           "note": {"type": "string"}},
          required=["title", "datetime"]),
    _tool("navigateToScreen",
          "Open a screen in the Orbit app.",
          {"screen": {"type": "string",
                      "enum": ["today", "chart", "bonds", "journal",
                               "panchangam", "profile"]}},
          required=["screen"]),
    _tool("changeTheme",
          "Change the app appearance.",
          {"theme": {"type": "string", "enum": ["dark", "light", "system"]}},
          required=["theme"]),
    _tool("changeLanguage",
          "Change the app language.",
          {"language": {"type": "string", "enum": ["ml", "en"]}},
          required=["language"]),
]

TOOL_NAMES = [t["function"]["name"] for t in TOOLS]

# Tools executed by the astrology service vs. actions for the client UI.
CALCULATION_TOOLS = frozenset(TOOL_NAMES) - {
    "createReminder", "navigateToScreen", "changeTheme", "changeLanguage"}
UI_TOOLS = frozenset(
    {"createReminder", "navigateToScreen", "changeTheme", "changeLanguage"})

# Calculation results worth also showing as a visual card in the client.
VISUAL_KINDS = {
    "getBirthChart": "birthChart",
    "getDailyPanchangam": "panchangam",
    "getRahukalam": "rahukalam",
    "getCurrentDasha": "dasha",
    "getAntardasha": "dasha",
    "getPorutham": "porutham",
    "getMoonPhase": "moonPhase",
    "getPlanetaryPositions": "planetaryPositions",
    "getNakshatraBirthday": "nakshatraBirthday",
}
