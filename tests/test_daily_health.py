import json
import sys
import tempfile
import unittest
from pathlib import Path
from types import SimpleNamespace

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from daily_health import notify_failure


class FailureAlertTests(unittest.TestCase):
    def test_push_failure_is_visible_and_persisted(self):
        with tempfile.TemporaryDirectory() as directory:
            local = Path(directory) / ".local"
            local.mkdir()
            (local / "publication-2026-12-04.json").write_text(json.dumps({
                "status": "failed", "failedStage": "pushing",
                "reason": "git push failed: connection closed",
            }))
            calls = []
            def fake_run(args, **kwargs):
                calls.append(args)
                return SimpleNamespace(returncode=0, stdout="button returned:知道了", stderr="")
            report = notify_failure(directory, "2026-12-04", "fallback", run=fake_run)
            self.assertIn("GitHub 推送", calls[0][-1])
            self.assertIn("connection closed", calls[0][-1])
            self.assertTrue(report["acknowledged"])
            self.assertTrue((local / "failure-alert-2026-12-04.json").exists())

    def test_notification_failure_is_not_reported_as_delivered(self):
        with tempfile.TemporaryDirectory() as directory:
            report = notify_failure(directory, "2026-12-04", "timeout",
                run=lambda *args, **kwargs: SimpleNamespace(returncode=1, stdout="", stderr="permission denied"))
            self.assertEqual(report["alertStatus"], "failed")
            self.assertFalse(report["acknowledged"])
            self.assertIn("permission denied", report["alertError"])


if __name__ == "__main__":
    unittest.main()
