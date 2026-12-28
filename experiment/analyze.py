"""Turns raw results into the paper's tables. Every number in the tables is computed here from the logs."""
import csv, math, os, sys
from collections import defaultdict

NAMES = {"keyword": "B1 Keyword rules", "rule_agent": "B2 Rule-based agent", "single": "E1 Single agent", "single_tool": "E2 Single agent + tool", "two_agent": "E3 Two agents", "proposed": "E4 Proposed (three agents)"}


def load(p):
    return list(csv.DictReader(open(p, newline="", encoding="utf-8"))) if os.path.exists(p) else []


def wilson(k, n, z=1.96):
    p = k / n; d = 1 + z * z / n; c = p + z * z / (2 * n); h = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))
    return (c - h) / d, (c + h) / d


def mcnemar(b, c):
    n = b + c
    return min(1.0, 2 * sum(math.comb(n, i) for i in range(min(b, c) + 1)) / 2 ** n) if n else 1.0


def is_date(x): return x[:2] == "20"


def score(rows):
    n = len(rows); hit = sum(r["label"] == r["gold"] for r in rows)
    saves = [r for r in rows if is_date(r["label"])]; good = sum(r["label"] == r["gold"] for r in saves)
    dates = [r for r in rows if is_date(r["gold"])]; asks = [r for r in rows if r["gold"] == "ask"]
    p = good / len(saves) if saves else 0; rec = good / len(dates) if dates else 0
    s = {"n": n, "hit": hit, "acc": hit / n, "ci": wilson(hit, n), "wrong": len(saves) - good, "p": p, "r": rec,
         "f1": 2 * p * rec / (p + rec) if p + rec else 0, "asked": sum(r["label"] == "ask" for r in asks), "asks": len(asks),
         "needless": sum(r["label"] == "ask" and r["gold"] != "ask" for r in rows), "err": sum(r["label"] == "error" for r in rows)}
    for c in ("clear", "unclear", "not_deadline"):
        g = [r for r in rows if r["category"] == c]; s[c] = (sum(r["label"] == r["gold"] for r in g), len(g))
    if rows[0].get("seconds"):
        s["sec"] = sum(float(r["seconds"]) for r in rows) / n
        s["tin"] = sum(int(r["tokens_in"]) for r in rows) / n; s["tout"] = sum(int(r["tokens_out"]) for r in rows) / n
        s["calls"] = sum(int(r["llm_calls"]) for r in rows) / n
    return s


def main(files, judge_file, outdir, price_in, price_out):
    by = defaultdict(list)
    for p in files:
        for r in load(p):
            by[r["system"]].append(r)
    S = {k: score(by[k]) for k in NAMES if by[k]}
    J = defaultdict(list)
    for r in load(judge_file):
        J[r["system"]].append(int(r["score"]))
    os.makedirs(outdir, exist_ok=True)
    head = "% Written by analyze.py from the raw logs. Do not edit by hand.\n"
    t1, t2, t3 = [], [], []
    for k, name in NAMES.items():
        s = S.get(k); pend = "\\pending"
        t1.append(f"{name} & " + (f"{100*s['acc']:.1f} [{100*s['ci'][0]:.0f}, {100*s['ci'][1]:.0f}] & {s['wrong']} & {s['p']:.2f} & {s['r']:.2f} & {s['f1']:.2f} & {s['asked']}/{s['asks']} & {s['needless']}" if s else " & ".join([pend] * 7)) + r" \\")
        t2.append(f"{name} & " + (" & ".join(f"{s[c][0]}/{s[c][1]}" for c in ("clear", "unclear", "not_deadline")) if s else " & ".join([pend] * 3)) + r" \\")
        if k in ("keyword", "rule_agent"):
            continue
        cost = (s["tin"] * price_in + s["tout"] * price_out) / 1000 if s else 0   # US$ per 1,000 messages, prices per 1M tokens
        jj = f"{sum(J[k])/len(J[k]):.2f} & {100*sum(x >= 4 for x in J[k])/len(J[k]):.0f}" if J[k] else f"{pend} & {pend}"
        t3.append(f"{name} & " + (f"{s['sec']:.2f} & {s['calls']:.1f} & {s['tin']+s['tout']:.0f} & {cost:.2f} & {s['err']}" if s else " & ".join([pend] * 5)) + f" & {jj}" + r" \\")
    for name, t in (("tab_main", t1), ("tab_category", t2), ("tab_cost", t3)):
        open(f"{outdir}/{name}.tex", "w").write(head + "\n".join(t) + "\n")
    print(f"{'':28}acc    95% CI      wrong saves  F1    asked   needless asks")
    for k, s in S.items():
        print(f"{NAMES[k]:28}{100*s['acc']:.1f}%  [{100*s['ci'][0]:.0f}, {100*s['ci'][1]:.0f}]   {s['wrong']:>3}/{s['n']}       {s['f1']:.2f}  {s['asked']}/{s['asks']}   {s['needless']}")
    ref = "proposed" if S.get("proposed") else "rule_agent"
    A = {r["id"]: r["label"] == r["gold"] for r in by[ref]}
    for k in S:
        if k != ref:
            B = {r["id"]: r["label"] == r["gold"] for r in by[k]}; ids = A.keys() & B.keys()
            b = sum(A[i] and not B[i] for i in ids); c = sum(B[i] and not A[i] for i in ids)
            print(f"McNemar {ref} vs {k}: only {ref} right {b}, only {k} right {c}, p = {mcnemar(b, c):.4f}")
    if by["proposed"]:
        g = [r for r in by["proposed"] if r["gated"] == "True"]
        saved = sum(r["pre_gate"].split(":")[-1] != r["gold"] for r in g)
        print(f"Evidence gate fired {len(g)} times: blocked {saved} wrong dates and {len(g)-saved} correct ones. Second round used on {sum(r['rounds'] == '2' for r in by['proposed'])} messages.")
    return S


if __name__ == "__main__":
    main(sys.argv[2:], "judge.csv", sys.argv[1], 0.25, 1.50)
