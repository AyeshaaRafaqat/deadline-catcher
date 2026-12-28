"""Runs every system on every message. Safe to stop and start again: finished rows are kept."""
import csv, os, time
from deadline_mas import SYSTEMS, process

MIN_CALLS = {"single": 1, "single_tool": 2, "two_agent": 3, "proposed": 4}
FIELDS = ["system", "id", "gold", "category", "label", "seconds", "tokens_in", "tokens_out", "llm_calls", "rounds", "pre_gate", "gated", "gate_reason", "reply", "steps", "tool_calls", "model", "when"]


def load(path):
    with open(path, newline="", encoding="utf-8") as f:
        return list(csv.DictReader(f))


def run(data, results, llm, model, rpm=10, systems=SYSTEMS, limit=None):
    rows = load(data)[:limit]
    done = {(r["system"], r["id"]) for r in load(results)} if os.path.exists(results) else set()
    if os.path.exists(results) and any(r["model"] != model for r in load(results)):
        raise SystemExit("This results file came from another model. Use a new file name.")
    new, failed = not os.path.exists(results), 0
    with open(results, "a", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, FIELDS)
        if new:
            w.writeheader()
        for row in rows:                 # message by message, so an early stop still leaves paired data
            for s in systems:
                if (s, row["id"]) in done:
                    continue
                for attempt in range(4):
                    try:
                        r = process(s, row["message"], row["sent"], llm)
                        break
                    except Exception as e:
                        print(f"  {s} #{row['id']}: {str(e)[:140]}")
                        time.sleep(20 * (attempt + 1))
                else:
                    failed += 1
                    if failed >= 3:
                        print("Stopped: the API keeps refusing. If the daily limit is used up, run this cell again tomorrow.")
                        return
                    continue
                failed = 0
                w.writerow({**r, "system": s, "id": row["id"], "gold": row["gold"], "category": row["category"], "model": model, "when": time.strftime("%Y-%m-%dT%H:%M:%S")})
                f.flush()
                print(f"#{row['id']:>2} {s:<12} {r['label']:<11} gold {row['gold']:<11} {r['seconds']:.1f}s")
                time.sleep(max(0, max(r["llm_calls"], MIN_CALLS[s]) * 60 / rpm - r["seconds"]))   # stay under the request limit; not part of latency


JUDGE = """You grade a deadline assistant. Compare its answer with the correct answer.
5 = same action and same date, nothing invented. 3 = partly right. 1 = wrong or invented.
Answer with one digit from 1 to 5 and nothing else.

Message sent on {sent}: {message}
Correct answer: {gold} (a date means save that date, ask means ask the student, none means save nothing)
Assistant's answer: {label}
Assistant's words: {reply}"""


def judge(data, results, out, llm, rpm=10):
    """LLM-as-a-judge on the 15 marked messages, as in the lecture. The judge does not see which system answered."""
    import re
    rows = {r["id"]: r for r in load(data) if r["judge"] == "1"}
    done = {(r["system"], r["id"]) for r in load(out)} if os.path.exists(out) else set()
    new = not os.path.exists(out)
    with open(out, "a", newline="", encoding="utf-8") as f:
        w = csv.writer(f)
        if new:
            w.writerow(["system", "id", "score"])
        for r in load(results):
            if r["id"] in rows and (r["system"], r["id"]) not in done:
                m = re.search(r"[1-5]", str(llm.call(JUDGE.format(**{**rows[r["id"]], "label": r["label"], "reply": r["reply"]}))))
                if m:
                    w.writerow([r["system"], r["id"], m.group(0)]); f.flush()
                time.sleep(60 / rpm)
