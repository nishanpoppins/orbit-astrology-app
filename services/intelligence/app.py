"""Orbit intelligence service: Thara, backed by a local Ollama model.

POST /chat streams NDJSON events:
  {"type": "token", "text": ...}
  {"type": "tool.started", "name": ...}
  {"type": "tool.completed", "name": ..., "result_summary": ...}
  {"type": "visual.update", "kind": ..., "data": ...}
  {"type": "final", "text": ...}
  {"type": "error", "error": ..., "detail": ...}

Calculation tools run on the astrology service; UI tools become
visual.update events. If Ollama is unreachable or the model is not pulled,
the service fails honestly with HTTP 503 — it never fabricates a reply and
never silently falls back to another engine (the frontend's on-device mode
is an explicit user choice, not a hidden fallback).

Env: OLLAMA_HOST (default http://127.0.0.1:11434),
     OLLAMA_MODEL (default qwen3:4b),
     ASTROLOGY_URL (default http://127.0.0.1:8104)

Run:  uvicorn app:app --host 127.0.0.1 --port 8103
"""
from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, AsyncIterator

import httpx
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, StreamingResponse
from pydantic import BaseModel, Field

from tool_registry import CALCULATION_TOOLS, TOOLS, UI_TOOLS, VISUAL_KINDS

OLLAMA_HOST = os.environ.get("OLLAMA_HOST", "http://127.0.0.1:11434").rstrip("/")
OLLAMA_MODEL = os.environ.get("OLLAMA_MODEL", "qwen3:4b")
ASTROLOGY_URL = os.environ.get("ASTROLOGY_URL", "http://127.0.0.1:8104").rstrip("/")
MAX_TOOL_ROUNDS = 5

SYSTEM_PROMPT = (Path(__file__).parent / "system_prompt.txt").read_text(
    encoding="utf-8").strip()
TOOL_INSTRUCTION = (
    "\n\nFor any factual astrology or astronomy information (birth chart, "
    "nakshatra, rashi, Lagna, dasha, Panchangam, Rahukalam, sunrise/sunset, "
    "planetary positions, Moon phase, porutham, Malayalam date, visible "
    "planets) you must call the matching tool and answer only from its "
    "result. If a tool fails, say so plainly instead of guessing.\n/no_think")

app = FastAPI(title="Orbit intelligence (Thara)")


class ChatMessage(BaseModel):
    role: str
    content: str


class ChatRequest(BaseModel):
    messages: list[ChatMessage] = Field(min_length=1)
    profile: dict[str, Any] | None = None
    language: str = "ml"


async def _ollama_status() -> tuple[bool, bool]:
    """(reachable, model_present)"""
    try:
        async with httpx.AsyncClient(timeout=3.0) as client:
            resp = await client.get(f"{OLLAMA_HOST}/api/tags")
            resp.raise_for_status()
            names = [m.get("name", "") for m in resp.json().get("models", [])]
    except Exception:
        return False, False
    present = any(n == OLLAMA_MODEL or n.split(":")[0] == OLLAMA_MODEL.split(":")[0]
                  and ":" not in OLLAMA_MODEL for n in names) \
        or OLLAMA_MODEL in names
    return True, present


@app.get("/health")
async def health() -> dict:
    reachable, present = await _ollama_status()
    return {
        "status": "ok" if reachable and present else "unavailable",
        "ollama_reachable": reachable,
        "ollama_host": OLLAMA_HOST,
        "model": OLLAMA_MODEL,
        "model_present": present,
        "astrology_url": ASTROLOGY_URL,
    }


def _event(payload: dict) -> str:
    return json.dumps(payload, ensure_ascii=False) + "\n"


def _summarise(result: Any, limit: int = 240) -> str:
    text = json.dumps(result, ensure_ascii=False, default=str)
    return text if len(text) <= limit else text[:limit] + "…"


async def _execute_tool(name: str, args: dict, profile: dict | None,
                        emit: list[dict]) -> Any:
    """Run one tool; append any visual.update events to ``emit``."""
    if name in UI_TOOLS:
        if name == "createReminder":
            emit.append({"type": "visual.update", "kind": "reminder.pending",
                         "data": {**args, "confirmationRequired": True}})
            return {"status": "pending_confirmation",
                    "detail": "Reminder shown to the user for confirmation; "
                              "it is not saved yet."}
        kind = {"navigateToScreen": "navigation",
                "changeTheme": "theme",
                "changeLanguage": "language"}[name]
        emit.append({"type": "visual.update", "kind": kind, "data": args})
        return {"status": "sent_to_client", **args}
    if name not in CALCULATION_TOOLS:
        return {"error": "unknown_tool", "detail": f"No such tool: {name}"}
    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(f"{ASTROLOGY_URL}/tool/{name}",
                                     json={"profile": profile, "args": args})
        if resp.status_code != 200:
            return {"error": "astrology_service_error",
                    "status": resp.status_code,
                    "detail": resp.text[:300]}
        result = resp.json()
    except Exception as exc:
        return {"error": "astrology_service_unreachable", "detail": str(exc)}
    if name in VISUAL_KINDS:
        emit.append({"type": "visual.update", "kind": VISUAL_KINDS[name],
                     "data": result})
    return result


async def _chat_stream(req: ChatRequest, request: Request) -> AsyncIterator[str]:
    messages: list[dict] = [
        {"role": "system", "content": SYSTEM_PROMPT + TOOL_INSTRUCTION}]
    messages += [{"role": m.role, "content": m.content} for m in req.messages]
    final_text = ""

    for _round in range(MAX_TOOL_ROUNDS + 1):
        payload = {
            "model": OLLAMA_MODEL,
            "messages": messages,
            "tools": TOOLS,
            "stream": True,
            "think": False,
        }
        tool_calls: list[dict] = []
        round_text = ""
        try:
            async with httpx.AsyncClient(timeout=None) as client:
                async with client.stream(
                        "POST", f"{OLLAMA_HOST}/api/chat", json=payload) as resp:
                    if resp.status_code != 200:
                        body = (await resp.aread()).decode("utf-8", "replace")
                        yield _event({"type": "error",
                                      "error": "ollama_error",
                                      "detail": body[:300]})
                        return
                    async for line in resp.aiter_lines():
                        if await request.is_disconnected():
                            return  # client went away: stop generation
                        if not line.strip():
                            continue
                        chunk = json.loads(line)
                        message = chunk.get("message", {})
                        content = message.get("content", "")
                        if content:
                            round_text += content
                            yield _event({"type": "token", "text": content})
                        for call in message.get("tool_calls") or []:
                            tool_calls.append(call)
                        if chunk.get("done"):
                            break
        except httpx.HTTPError as exc:
            yield _event({"type": "error", "error": "ollama_unreachable",
                          "detail": str(exc)})
            return

        if not tool_calls:
            final_text = round_text
            break

        messages.append({"role": "assistant", "content": round_text,
                         "tool_calls": tool_calls})
        for call in tool_calls:
            fn = call.get("function", {})
            name = fn.get("name", "")
            args = fn.get("arguments") or {}
            if isinstance(args, str):
                try:
                    args = json.loads(args)
                except json.JSONDecodeError:
                    args = {}
            yield _event({"type": "tool.started", "name": name})
            emit: list[dict] = []
            result = await _execute_tool(name, args, req.profile, emit)
            for visual in emit:
                yield _event(visual)
            yield _event({"type": "tool.completed", "name": name,
                          "result_summary": _summarise(result)})
            messages.append({"role": "tool", "name": name,
                             "content": json.dumps(result, ensure_ascii=False,
                                                   default=str)})
    else:
        yield _event({"type": "error", "error": "tool_round_limit",
                      "detail": f"Stopped after {MAX_TOOL_ROUNDS} tool rounds."})
        return

    yield _event({"type": "final", "text": final_text})


@app.post("/chat")
async def chat(req: ChatRequest, request: Request):
    reachable, present = await _ollama_status()
    if not reachable:
        return JSONResponse(status_code=503, content={
            "error": "ollama_unreachable",
            "detail": f"Ollama is not reachable at {OLLAMA_HOST}. Start it "
                      f"(ollama serve) and pull the model: "
                      f"ollama pull {OLLAMA_MODEL}"})
    if not present:
        return JSONResponse(status_code=503, content={
            "error": "model_not_downloaded",
            "detail": f"Model {OLLAMA_MODEL} is not pulled. Run: "
                      f"ollama pull {OLLAMA_MODEL}"})
    return StreamingResponse(_chat_stream(req, request),
                             media_type="application/x-ndjson")
