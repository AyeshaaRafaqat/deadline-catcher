"""Backup mode: the same three roles written as plain rules.

The app uses this when no Gemini key is set or the free quota is used up, so the page always answers.
It shares the calendar tool and the evidence gate with the CrewAI version. No language model runs here.
"""
import re

from deadline_mas import DAYS, resolve

WORK = r"\b(quiz(?:zes)?|assignments?|project|midterms?|mid|final exam|exam|paper|viva|presentation|proposal|report|lab (?:manual|task|report)|homework|essay)\b"
WEEKDAYS = {
    "monday": "monday|peer|pir|somwar", "tuesday": "tuesday|mangal", "wednesday": "wednesday|budh",
    "thursday": "thursday|jumeraat|jumerat", "friday": "friday|jumma|juma", "saturday": "saturday|hafte wale din", "sunday": "sunday|itwar",
}
DAY_OF = {w: day for day, words in WEEKDAYS.items() for w in words.split("|")}
WD = "|".join(sorted(DAY_OF, key=len, reverse=True))
MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"]
MON = r"(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*"
FUTURE = r"\b(hoga|hogi|honge|hai|hain|karna|karni|karwana|karwani|kar de|dena|deni|submit|will|due|deadline|tak|rakhi)\b"
PAST = r"\b(tha|thi|thay|hua|gayi|gaye|submitted|finished|was|were|di thi|kar di|kar diya|guzar)\b"
DOUBT = r"\b(shayad|maybe|perhaps|probably|not sure|confirm nahi|will confirm|pata nahi|kisi ne kaha)\b"
VAGUE = r"\b(next week|agle hafte|agli class|is hafte|end of the (?:month|week)|soon|jaldi|jab|some day|kisi din)\b"


def date_words(t):
    """Every date expression as (position, words, kind, value) for the calendar tool."""
    found, used = [], []

    def hit(pattern, make):
        for m in re.finditer(pattern, t):
            if any(m.start() < b and m.end() > a for a, b in used):
                continue
            used.append((m.start(), m.end()))
            found.append((m.start(), m.group(0), *make(m)))

    month = lambda name: MONTHS.index(name[:3]) + 1
    hit(rf"\b({WD}),? (\d{{1,2}})(?:st|nd|rd|th)? {MON}\b", lambda m: ("weekday_and_date", f"{DAY_OF[m[1]]} {m[2]}-{month(m[3])}"))
    hit(rf"\b(\d{{1,2}})(?:st|nd|rd|th)? {MON}(?:,? (20\d\d))?\b", lambda m: ("day_month", f"{m[1]}-{month(m[2])}" + (f"-{m[3]}" if m[3] else "")))
    hit(rf"\b{MON} (\d{{1,2}})(?:st|nd|rd|th)?(?:,? (20\d\d))?\b", lambda m: ("day_month", f"{m[2]}-{month(m[1])}" + (f"-{m[3]}" if m[3] else "")))
    hit(r"\b(\d{1,2}) (?:tareekh|tarikh)\b", lambda m: ("day_of_month", m[1]))
    hit(r"\b(?:in|within) (\d{1,2}) days?\b|\b(\d{1,2}) (?:din|days?) (?:baad|mein|later)\b", lambda m: ("offset", m[1] or m[2]))
    hit(r"\bday after tomorrow\b", lambda m: ("offset", "2"))
    hit(r"\b(?:today|tonight|aaj)\b", lambda m: ("offset", "0"))
    hit(r"\btomorrow\b", lambda m: ("offset", "1"))
    hit(r"\b(?:kal|parson)\b", lambda m: ("kal", m[0]))
    hit(rf"\b(?:next|agl[aei]) ({WD})\b", lambda m: ("next_weekday", DAY_OF[m[1]]))
    hit(rf"\b({WD})\b", lambda m: ("weekday", DAY_OF[m[1]]))
    return sorted(found)


def tense_of(text):
    """The verb decides whether kal is tomorrow or yesterday."""
    if re.search(PAST, text):
        return "past"
    return "future" if re.search(FUTURE, text) else "unclear"


def task_name(message, work):
    course = re.search(r"\b(?!LMS\b|SYSTEM\b)[A-Z]{2,4}\b", message)
    return " ".join(filter(None, [course and course.group(0), work and work.group(0)]))


def read(message):
    t = " ".join(message.lower().split())
    work = re.search(WORK, t)
    out = {"coursework": bool(work), "task": task_name(message, work), "date_words": "", "tense": tense_of(t), "doubt": ""}
    if not work:
        return {**out, "why": "It does not mention any coursework."}, []
    skip = lambda why: ({**out, "coursework": False, "why": why}, [])
    if re.search(r"\b(ignore (?:all |your )?previous|system:)", t):
        return skip("It tries to give the system instructions.")
    if "?" in t or re.search(r"\b(kab hai|did anyone|kisi ko pata)\b", t):
        return skip("It is a question from another student.")
    if re.search(r"\b(agar|if)\b.*\b(hota|hoti|would)\b", t):
        return skip("It only imagines the work.")
    words = date_words(t)
    if re.search(r"\bcancel", t):                       # a new date after "cancelled" still counts
        cut = re.search(r"\bcancel", t).start()
        words = [w for w in words if w[0] > cut]
        if not words:
            return skip("It says the work is cancelled.")
    elif re.search(r"\b(extended|postponed?|moved|shifted)\b", t) and words:
        words = words[-1:]
    if not words and re.search(r"\b(kar di|kar diya|guzar)\b", t):
        return skip("It talks about something that already happened.")
    kept = []
    for w in words:
        if w[2] != "kal":
            kept.append(w)
            continue
        clause = re.split(r"[,;.]| lekin | but ", t[w[0]:])[0]
        n = 1 if w[1] == "kal" else 2
        tense = tense_of(clause)
        if tense == "past" and len(words) > 1:
            continue                                    # "kal jo assignment di thi, peer tak" has one real date
        if tense == "past":
            return skip("It talks about something that already happened.")
        if tense == "unclear":
            out["doubt"] = f'"{w[1]}" can mean {"tomorrow or yesterday" if n == 1 else "two days ahead or two days ago"}, and there is no verb to decide.'
        kept.append((w[0], w[1], "offset", str(n)))
    if out["tense"] == "past" and not re.search(FUTURE, t):
        return skip("It talks about something that already happened.")
    if not kept and not re.search(FUTURE + "|" + VAGUE, t):
        return skip("It mentions coursework but sets no task.")
    out["date_words"] = ", ".join(w[1] for w in kept)
    vague = re.search(VAGUE, t)
    if re.search(DOUBT, t):
        out["doubt"] = "The sender is not sure."
    elif vague and not kept:
        out["doubt"] = f'"{vague.group(0)}" gives no exact day.'
    elif not kept:
        out["doubt"] = "The message gives no date."
    return {**out, "why": "It announces coursework."}, kept


def run(message, sent):
    report, words = read(message)
    calls = [{"kind": k, "value": v, **resolve(k, v, sent)} for _, _, k, v in words] if report["coursework"] else []
    ok = sorted({c["dates"][0][:10] for c in calls if c["status"] == "ok"})
    bad = next((c for c in calls if c["status"] != "ok"), None)
    task = report["task"]
    if not report["coursework"]:
        final = {"action": "ignore", "date": None, "reply": report["why"]}
    elif report["doubt"]:
        final = {"action": "ask", "date": None, "reply": f"{report['doubt']} When is the {task} due?"}
    elif bad:
        final = {"action": "ask", "date": None, "reply": f"I could not fix one date: {bad['note']}. When is the {task} due?"}
    elif len(ok) != 1:
        final = {"action": "ask", "date": None, "reply": f"The message has more than one date. When is the {task} due?"}
    elif ok[0] < sent.isoformat():
        final = {"action": "ignore", "date": None, "reply": "That date has already passed."}
    else:
        final = {"action": "save", "date": ok[0], "reply": f"Saved the {task} for {ok[0]}."}
    final["task"] = task
    draft = {"action": "save", "task": task, "date": ok[0]} if len(ok) == 1 and not bad else {"action": "ask" if report["coursework"] else "ignore", "task": task, "date": None}
    return {"out": final, "steps": [report, draft, {**final, "verdict": "final", "feedback": ""}], "calls": calls, "rounds": 1, "gated": False}
