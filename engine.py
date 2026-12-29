"""Runs one message through the agents and returns one result shape for the page."""
import json
import threading
import time
from datetime import date

import deadline_mas as mas
import backup

LOCK = threading.Lock()   # the calendar tool keeps its calls in one place, so messages run one at a time
WAIT = 20                 # seconds to wait for another visitor's message before using backup mode


def gate_ok(out, calls):
    """The evidence gate: a date counts only if the calendar tool returned it as ok."""
    return out.get("date") in {c["dates"][0][:10] for c in calls if c["status"] == "ok"}


def run_backup(message, sent, reason=""):
    t = time.perf_counter()
    r = backup.run(message, sent)
    if r["out"]["action"] == "save" and not gate_ok(r["out"], r["calls"]):
        r["out"].update(action="ask", date=None, reply="I could not confirm the date. Which day is it due?")
        r.update(gated=True, gate_reason="the calendar tool did not confirm this date")
    return {**r, "mode": "backup", "reason": reason, "seconds": time.perf_counter() - t, "llm_calls": 0, "tokens": 0}


def run_agents(message, sent, llm):
    """The proposed system from the paper (E4 in deadline_mas.py), unchanged."""
    if not LOCK.acquire(timeout=WAIT):
        raise TimeoutError("busy with another visitor")
    try:
        mas.CTX["sent"] = sent
        mas.CTX["calls"].clear()
        t = time.perf_counter()
        out, steps, use, info = mas.e4(message, sent, llm)
        calls = [dict(c) for c in mas.CTX["calls"]]
    finally:
        LOCK.release()
    if mas.label(out) == "error":
        raise ValueError("the model gave an unusable answer")
    return {"out": out, "steps": [mas._json(s) or {"text": str(s)} for s in steps], "calls": calls, "rounds": info["rounds"],
            "gated": info["gated"], "gate_reason": info["gate_reason"], "mode": "agents", "reason": "", "seconds": time.perf_counter() - t,
            "llm_calls": use[2], "tokens": use[0] + use[1]}


def why_failed(e):
    s = str(e).lower()
    if "429" in s or "quota" in s or "resource_exhausted" in s:
        return "The free Gemini quota is used up for now."
    if "api key" in s or "api_key" in s or "401" in s or "403" in s or "permission" in s:
        return "Gemini did not accept the key."
    if "503" in s or "overloaded" in s or "high demand" in s:
        return "Gemini is overloaded at the moment. Try again shortly."
    if "busy" in s:
        return "The agents were busy with another visitor. Try again in a moment."
    if "timed out" in s or "timeout" in s:
        return "Gemini took too long to answer. Try again in a moment."
    return "Gemini did not give a usable answer."


def run(message, sent, llm=None):
    sent = date.fromisoformat(sent) if isinstance(sent, str) else sent
    if llm is None:
        return run_backup(message, sent, "No Gemini key is set.")
    try:
        return run_agents(message, sent, llm)
    except Exception as e:
        print("agents failed:", type(e).__name__, str(e)[:300])   # goes to the private app log, not the page
        return {**run_backup(message, sent, why_failed(e)), "detail": f"{type(e).__name__}: {str(e)[:300]}"}
