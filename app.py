"""DeadlineCatcher: the web page. Start it with: streamlit run app.py

The interface is in frontend/. This file only connects it to the orchestrator.
"""
import csv
import os
import sys
from pathlib import Path

import streamlit as st
import streamlit.components.v1 as components

st.set_page_config(page_title="DeadlineCatcher", page_icon="📌", layout="wide", initial_sidebar_state="collapsed")

from crewai import LLM   # imported after set_page_config, which Streamlit wants first
from google import genai
from google.genai.types import HttpOptions

HERE = Path(__file__).resolve().parent
# Streamlit keeps imported files in memory after an update, so load our own files again when one of them has changed.
OURS = sorted([*HERE.glob("*.py"), *(HERE / "experiment").glob("*.py")])
STAMP = tuple((p.name, p.stat().st_mtime_ns) for p in OURS)
if getattr(sys.modules.get("orchestrator"), "STAMP", None) != STAMP:
    for name, module in list(sys.modules.items()):
        if name != "__main__" and Path(getattr(module, "__file__", None) or "/none") in OURS:
            del sys.modules[name]
import orchestrator
orchestrator.STAMP = STAMP

page = components.declare_component("deadlinecatcher", path=str(HERE / "frontend"))

st.markdown("""<style>
header[data-testid="stHeader"], footer {display: none}
.block-container {padding: 0 !important; max-width: none !important}
[data-testid="stVerticalBlock"] {gap: 0}
.stApp, [data-testid="stMain"] {overflow: hidden}
[data-testid="stElementContainer"]:has(style) {display: none}
iframe[title*="deadlinecatcher"] {height: 100dvh !important; width: 100% !important; display: block; border: 0}
</style>""", unsafe_allow_html=True)


def secret(name, default=""):
    try:
        return st.secrets.get(name, "") or os.environ.get(name, default)
    except Exception:            # no secrets file on this computer
        return os.environ.get(name, default)


@st.cache_resource
def get_llm(key, model, job):
    """One model object for each kind of job, so their token counts do not mix."""
    # A request that hangs would block the page for everyone, so give up after 12 seconds and use backup mode.
    return LLM(model=model, api_key=key, temperature=0, client_params={"http_options": HttpOptions(timeout=12_000)})


@st.cache_resource
def get_speech(key):
    return genai.Client(api_key=key, http_options=HttpOptions(timeout=25_000))


def rows(name):
    with open(HERE / "experiment" / name, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


@st.cache_data
def experiments(version):
    """The marked test messages and the logged results of every system on them."""
    tests = [r for r in rows("dataset.csv") if r["judge"] == "1"]
    ids = {t["id"] for t in tests}
    keep = ("system", "id", "label", "seconds", "tokens_in", "tokens_out", "score", "model", "when")
    return {"tests": tests, "results": [{k: r[k] for k in keep} for r in rows("llm_15_results.csv") if r["id"] in ids]}


KEY, MODEL = secret("GEMINI_API_KEY"), secret("GEMINI_MODEL", "gemini/gemini-3.1-flash-lite")
state = st.session_state
state.setdefault("reply", None)
state.setdefault("last", None)
state.setdefault("used", {})

known = experiments(sum(p.stat().st_mtime_ns for p in (HERE / "experiment").glob("*.csv")))
job = page(reply=state.reply, experiments=known, model=MODEL.split("/")[-1] if KEY else "", key="page", default=None)

if job and job.get("id") != state.last:
    state.last = job["id"]
    llm = None
    if KEY:
        kind = "question" if job.get("type") == "question" else "message"
        llm = get_llm(KEY, MODEL, kind)
    speech = (get_speech(KEY), MODEL.split("/")[-1]) if KEY else None
    state.reply = {"id": job["id"], **orchestrator.handle(job, llm, state.used, speech)}
    st.rerun()
