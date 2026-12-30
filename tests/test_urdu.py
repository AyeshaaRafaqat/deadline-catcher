import sys, unittest
from datetime import date
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import assistant, backup, orchestrator
from urdu import roman


class Urdu(unittest.TestCase):
    def test_spoken_urdu_becomes_roman(self):
        for urdu, want in {
            "کل صبح نو بجے سی این کا کوئز ہوگا": "kal subah 9 baje CN ka quiz hoga",
            "کل ڈی بی ایم ایس کا کوئز تھا": "kal DBMS ka quiz tha",
            "اے آئی پروجیکٹ بیس جنوری تک جمع کرنا ہے": "AI project 20 January tak jama karna hai",
            "پرسوں ایس ای کی پریزنٹیشن ہے۔": "parson SE ki presentation hai.",
            "CN quiz on Friday": "CN quiz on Friday",
        }.items():
            self.assertEqual(roman(urdu), want)

    def test_backup_rules_read_urdu_script(self):
        for urdu, want in {"کل سی این کا کوئز ہو گا": ("save", "2027-01-12"), "کل سی این کا کوئز تھا": ("ignore", None), "کل سی این کا کوئز": ("ask", None),
                           "اے آئی پروجیکٹ ۲۰ جنوری تک جمع کرنا ہے": ("save", "2027-01-20")}.items():
            out = orchestrator.handle({"type": "message", "text": urdu, "sent": "2027-01-11"}, None, {})["out"]
            self.assertEqual((out["action"], out["date"]), want, urdu)

    def test_voice_uses_the_browser_words_without_gemini(self):
        self.assertEqual(orchestrator.handle({"type": "speech", "audio": "", "lang": "ur", "heard": "میرا اگلا کوئز کب ہے"}, None, {})["text"], "mera agla quiz kab hai")
        self.assertIn("type", orchestrator.handle({"type": "speech", "audio": "", "lang": "en"}, None, {})["error"])

    def test_voice_tries_again_after_a_short_failure(self):
        for error, tries in {"500 internal": 2, "429 quota": 1}.items():
            with mock.patch.object(orchestrator, "listen", side_effect=[RuntimeError(error), "kal CN ka quiz hoga"]) as listen, mock.patch("time.sleep"):
                got = orchestrator.handle({"type": "speech", "audio": "", "lang": "ur"}, None, {}, ("client", "model"))
            self.assertEqual((listen.call_count, got.get("text")), (tries, "kal CN ka quiz hoga" if tries == 2 else None))

    def test_backup_answer_keeps_to_the_week(self):
        student = {"today": "2027-01-11", "plan": {}, "tasks": [{"name": "CN quiz", "due": "2027-01-12", "left": 3}, {"name": "AI project", "due": "2027-01-30", "left": 3}, {"name": "OS assignment", "due": "", "left": 3}]}
        week = assistant.backup_answer("What is due this week?", student)["answer"]
        self.assertIn("CN quiz", week); self.assertNotIn("AI project", week); self.assertIn("OS assignment: has no date yet", week)
        self.assertNotIn("AI project", assistant.backup_answer("When is my CN quiz?", student)["answer"])
        student["tasks"].pop()
        self.assertIn("Nothing", assistant.backup_answer("What is due today?", student)["answer"])


if __name__ == "__main__":
    unittest.main()
