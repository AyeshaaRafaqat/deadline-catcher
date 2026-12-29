"""Run with: python -m unittest discover tests   (no key needed)"""
import sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import assistant
import orchestrator
from orchestrator import handle

TASKS = {"today": "2027-01-12", "tasks": [{"name": "OS quiz", "due": "2027-01-14", "left": 2}, {"name": "AI project", "due": "", "left": 5}], "plan": {"2027-01-12": [{"name": "OS quiz", "h": 2}]}}


class FakeAgents:
    """Stands in for CrewAI, so that the Assistant's tools can be tested without a model."""
    def __init__(self, use):
        self.use = use

    def __enter__(self):
        class Crew:
            def __init__(me, agents, **k): me.tools = {t.name: t for t in agents[0].tools}
            def kickoff(me):
                me.out = self.use(me.tools)
                return type("R", (), {"raw": "ok"})
        self.old = assistant.Agent, assistant.Task, assistant.Crew, assistant.mas._usage
        assistant.Agent = assistant.Task = lambda **k: type("A", (), k)
        assistant.Crew, assistant.mas._usage = Crew, lambda llm: [0, 0, 0]

    def __exit__(self, *a):
        assistant.Agent, assistant.Task, assistant.Crew, assistant.mas._usage = self.old


class Tests(unittest.TestCase):
    def test_message_goes_to_the_crew(self):
        r = handle({"type": "message", "text": " kal  quiz hoga ", "sent": "2027-01-13"}, None, {})
        self.assertEqual((r["out"]["action"], r["out"]["date"], r["mode"]), ("save", "2027-01-14", "backup"))

    def test_likely_questions_find_the_right_notes(self):
        for q, title in {"What is your research question?": "Research question", "What problem are you solving?": "Problem statement", "How do the agents communicate?": "Communication between agents",
                         "What does the evidence gate do?": "Evidence gate", "Which architecture did you use and why?": "Architecture", "What are the limitations?": "Limitations",
                         "Why three agents and not one?": "Agent-based modelling and multi-agent systems", "What does the verifier do?": "Verifier agent", "Which dataset did you use?": "Dataset", "How do I use the app?": "How to use the app"}.items():
            self.assertEqual(assistant.search(q)[0]["title"], title, q)

    def test_without_a_model_questions_still_get_an_answer(self):
        self.assertIn("ordinary code", handle({"type": "question", "text": "What does the evidence gate do?", **TASKS}, None, {})["answer"])
        due = handle({"type": "question", "text": "What is due this week?", **TASKS}, None, {})
        self.assertIn("OS quiz: due Thursday 14 January 2027, in 2 days", due["answer"])
        self.assertIn("AI project: has no date yet", due["answer"])
        self.assertIn("do not have an answer", assistant.backup_answer("zzz qqq")["answer"])

    def test_a_change_needs_a_confirmed_date_and_a_real_task(self):
        seen = []
        def use(tools):
            change = lambda **k: seen.append(tools["suggest_change"].run(**k))
            change(action="move", task="OS quiz", new_date="2027-01-15")            # no calendar call yet
            change(action="done", task="Maths")
            tools["resolve_date"].run(kind="weekday", value="friday")
            change(action="move", task="os quiz", new_date="2027-01-15")
        with FakeAgents(use):
            r = handle({"type": "question", "text": "move OS quiz to Friday", **TASKS}, object(), {})
        self.assertEqual([s.split(".")[0] for s in seen], ["Refused", "Refused", "Shown to the student as a button"])
        self.assertEqual(r["change"], {"action": "move", "task": "OS quiz", "date": "2027-01-15"})

    def test_an_experiment_is_measured_and_judged(self):
        class Judge:
            def call(self, prompt): return "5"
        old, orchestrator.mas.process = orchestrator.mas.process, lambda *a: {"label": "ask", "reply": "Which day?", "seconds": 1.0, "tokens_in": 5, "tokens_out": 1, "llm_calls": 1}
        try:
            job = {"type": "experiment", "text": "kal OOP viva", "sent": "2027-01-13", "system": "single"}
            self.assertEqual(handle({**job, "gold": "ask"}, Judge(), {})["score"], 5)
            self.assertEqual(handle(job, Judge(), {})["score"], "")
            self.assertIn("Unknown", handle({**job, "system": "other"}, Judge(), {})["error"])
            self.assertIn("used its experiments", handle(job, Judge(), {"experiment": orchestrator.LIMITS["experiment"]})["error"])
        finally:
            orchestrator.mas.process = old

    def test_limits_and_bad_input_are_errors_and_not_crashes(self):
        used = {"message": orchestrator.LIMITS["message"]}
        self.assertIn("used its agent runs", handle({"type": "message", "text": "x", "sent": "2027-01-13"}, object(), used)["reason"])
        for job in ({"type": "delete"}, {"type": "message", "text": "quiz", "sent": "not a date"}, {"type": "question", "text": "hi", "today": "soon"}):
            self.assertIn("error", handle(job, None, {}))


if __name__ == "__main__":
    unittest.main()
