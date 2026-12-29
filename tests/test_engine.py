"""Run with: python -m unittest discover tests   (no key needed)"""
import sys, unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import engine
from deadline_mas import resolve, tense_proven, weekday_clash

WED = date(2027, 1, 13)


class Tests(unittest.TestCase):
    def act(self, text, sent=WED):
        out = engine.run(text, sent)["out"]
        return out["action"], out["date"]

    def test_kal_follows_the_verb(self):
        self.assertEqual(self.act("kal quiz hoga"), ("save", "2027-01-14"))
        self.assertEqual(self.act("kal quiz tha"), ("ignore", None))
        self.assertEqual(self.act("kal OOP viva"), ("ask", None))

    def test_tool_reports_doubt(self):
        self.assertEqual(resolve("weekday", "wednesday", WED)["status"], "ambiguous")
        self.assertEqual(resolve("day_month", "30-2", WED)["status"], "invalid")
        self.assertEqual(resolve("weekday_and_date", "friday 21-1", WED)["status"], "ambiguous")

    def test_gate_checks_the_weekday_beside_the_date(self):
        for m, day in {"CN viva Monday 15 Jan 2027": "monday", "quiz peer 15/1 ko": "peer", "viva 15th January, Mon": "mon", "quiz jumeraat 15 january": "jumeraat"}.items():
            self.assertEqual(weekday_clash(m, "2027-01-15"), day, m)
        for m in ("CN viva Friday 15 Jan 2027", "quiz jumma 15/1", "viva 15 January", "Monday class off, quiz 15 January", "Friday 5 Jan ka quiz ab 15 January"):
            self.assertEqual(weekday_clash(m, "2027-01-15"), "", m)

    def test_gate_needs_a_confirmed_date(self):
        call = {"status": "ok", "dates": ["2027-01-14 (thursday)"]}
        self.assertTrue(engine.gate_ok({"date": "2027-01-14"}, [call]))
        self.assertFalse(engine.gate_ok({"date": "2027-01-15"}, [call]))
        self.assertFalse(engine.gate_ok({"date": "2027-01-14"}, [{**call, "status": "ambiguous"}]))

    def test_kal_needs_a_verb_from_the_message(self):
        offset = [{"kind": "offset", "status": "ok", "dates": ["2027-01-14 (thursday)"]}]
        weekday = [{"kind": "weekday", "status": "ok", "dates": ["2027-01-14 (thursday)"]}]
        ok = lambda m, verb, calls: tense_proven(m, {"verb": verb}, "2027-01-14", calls)
        self.assertTrue(ok("kal quiz hoga", "hoga", offset))
        self.assertFalse(ok("kal OOP viva", "", offset))
        self.assertFalse(ok("kal OOP viva", "hogi", offset))      # invented by the model
        self.assertTrue(ok("kal jo assignment di thi wo jumeraat tak", "", weekday))
        self.assertTrue(ok("quiz tomorrow", "", offset))

    def test_model_failure_falls_back(self):
        old, engine.run_agents = engine.run_agents, lambda *a: (_ for _ in ()).throw(RuntimeError("429 quota"))
        try:
            r = engine.run("kal quiz hoga", WED, llm=object())
        finally:
            engine.run_agents = old
        self.assertEqual((r["mode"], r["out"]["action"]), ("backup", "save"))
        self.assertIn("quota", r["reason"])


if __name__ == "__main__":
    unittest.main()
