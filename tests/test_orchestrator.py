"""Run with: python -m unittest discover tests   (no key needed)"""
import sys, unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
import explainer
import orchestrator
from orchestrator import handle

DATA = [{"id": "1", "message": "kal quiz hoga", "sent": "2027-01-13", "gold": "2027-01-14"}]


class Tests(unittest.TestCase):
    def test_message_goes_to_the_crew_and_finds_its_expected_answer(self):
        r = handle({"type": "message", "text": " kal  quiz hoga ", "sent": "2027-01-13"}, None, {}, DATA)
        self.assertEqual((r["out"]["action"], r["out"]["date"], r["gold"], r["mode"]), ("save", "2027-01-14", "2027-01-14", "backup"))

    def test_likely_questions_find_the_right_notes(self):
        for q, title in {"What is your research question?": "Research question", "What problem are you solving?": "Problem statement", "How do the agents communicate?": "Communication between agents",
                         "What does the evidence gate do?": "Evidence gate", "Which architecture did you use and why?": "Architecture", "What are the limitations?": "Limitations",
                         "Why three agents and not one?": "Agent-based modelling and multi-agent systems", "What does the verifier do?": "Verifier agent", "Which dataset did you use?": "Dataset"}.items():
            self.assertEqual(explainer.search(q)[0]["title"], title, q)

    def test_question_without_a_model_reads_the_notes(self):
        r = handle({"type": "question", "text": "What does the evidence gate do?"}, None, {}, DATA)
        self.assertEqual(r["mode"], "backup")
        self.assertIn("ordinary code", r["answer"])
        self.assertIn("do not cover", explainer.backup_answer("zzz qqq")["answer"])

    def test_limits(self):
        used = {"compare": orchestrator.LIMITS["compare"]}
        self.assertIn("used its comparisons", handle({"type": "compare", "text": "x", "sent": "2027-01-13"}, object(), used, DATA)["error"])
        self.assertIn("error", handle({"type": "delete"}, None, {}, DATA))

    def test_bad_input_is_an_error_and_not_a_crash(self):
        self.assertIn("error", handle({"type": "message", "text": "quiz", "sent": "not a date"}, None, {}, DATA))


if __name__ == "__main__":
    unittest.main()
