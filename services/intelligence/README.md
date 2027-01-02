# Orbit intelligence — Thara (local Ollama)

Thara, Orbit's AI voice companion, backed by a local **Ollama** model
(default `qwen3:4b`). No paid APIs. Factual astrology/astronomy answers come
from tool calls to the astrology service — the model is instructed never to
invent chart calculations, planetary positions or Panchangam timings
(see `system_prompt.txt`, used verbatim, plus a tool-use instruction).

If Ollama is unreachable or the model is not pulled, `/chat` fails honestly
with HTTP 503. There is no silent fallback to another engine; the frontend's
on-device mode remains an explicit user choice.

## Setup

```bash
ollama serve
ollama pull qwen3:4b

cd services/intelligence
pip install -r requirements.txt
uvicorn app:app --host 127.0.0.1 --port 8103
```

Env: `OLLAMA_HOST` (default `http://127.0.0.1:11434`),
`OLLAMA_MODEL` (default `qwen3:4b`),
`ASTROLOGY_URL` (default `http://127.0.0.1:8104`).

The astrology service (`services/astrology`) should be running for
calculation tools; if it is down, tool results carry an explicit error and
Thara is instructed to say so rather than guess.

## API

- `GET /health` → `{status, ollama_reachable, ollama_host, model,
  model_present, astrology_url}`
- `POST /chat` with JSON `{messages: [{role, content}], profile, language}`
  streams NDJSON events, one JSON object per line:

  ```json
  {"type": "token", "text": "…"}
  {"type": "tool.started", "name": "getRahukalam"}
  {"type": "visual.update", "kind": "rahukalam", "data": {…}}
  {"type": "tool.completed", "name": "getRahukalam", "result_summary": "…"}
  {"type": "final", "text": "…"}
  {"type": "error", "error": "ollama_unreachable", "detail": "…"}
  ```

  Thinking is disabled (`think: false` + `/no_think`). Generation stops when
  the client disconnects. Tool rounds are capped at 5.

## Tools (`tool_registry.py`)

Calculation tools — executed by `POST {ASTROLOGY_URL}/tool/{name}` with the
user `profile` injected server-side (the model never supplies birth details
as arguments): `getUserProfile`, `getBirthChart`, `getJanmanakshatra`,
`getJanmarashi`, `getLagna`, `getCurrentDasha`, `getAntardasha`,
`getDailyPanchangam`, `getRahukalam`, `getSunriseSunset`,
`getPlanetaryPositions`, `getMoonPhase`, `getNakshatraBirthday`,
`getPorutham`, `getMalayalamDate`, `getVisiblePlanets`.

UI tools — returned to the client as `visual.update` events:
`navigateToScreen` (`navigation`), `changeTheme` (`theme`),
`changeLanguage` (`language`), and `createReminder`
(`reminder.pending` with `confirmationRequired: true` — nothing is saved
until the user confirms in the app).
