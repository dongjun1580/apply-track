"""Offline checks for the manual Gemini smoke runner. Never uses real credentials."""
import copy
import importlib.util
import io
import json
import os
from pathlib import Path
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from unittest.mock import patch


REPO = Path(__file__).resolve().parents[2]
SPEC = importlib.util.spec_from_file_location("gemini_api_check", REPO / "scripts/check-gemini-api.py")
RUNNER = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(RUNNER)
FIXTURE = (REPO / "docs/fixtures/gemini-live-request.json").read_bytes()
KEY = "offline-synthetic-key-not-a-real-credential"
MODEL = "gemini-3.5-flash-lite"
QUESTION_ID = "88888888-8888-4888-8888-888888888888"
ANSWER = "가상 학습 경험을 바탕으로 업무를 배우고 싶습니다."


def response():
    answer = {"answers": [{"questionId": QUESTION_ID, "text": ANSWER, "usedSourceKinds": ["RESUME", "POSTING"]}]}
    return {"modelVersion": MODEL, "candidates": [{"finishReason": "STOP", "content": {
        "parts": [{"text": json.dumps(answer, ensure_ascii=False)}]
    }}]}


class SmokeTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="gemini-smoke-offline-")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        fixture = self.root / "docs/fixtures/gemini-live-request.json"
        fixture.parent.mkdir(parents=True)
        fixture.write_bytes(FIXTURE)
        self.settings()

    def settings(self, key=KEY, enabled="true", free="true"):
        (self.root / ".env").write_text(
            f"GEMINI_API_KEY={key}\nGEMINI_LETTER_GENERATION_ENABLED={enabled}\n"
            f"GEMINI_FREE_TIER_CONFIRMED={free}\n", encoding="utf-8")

    def run_check(self, generate=False, transport=None, environ=None):
        return RUNNER.run_check(self.root, generate_once=generate, transport=transport,
                                environ={} if environ is None else environ)

    def assert_no_secret(self, result):
        self.assertNotIn(KEY, json.dumps(result))

    def test_preflight_never_calls_transport_or_creates_files_even_when_ready(self):
        def forbidden(*args):
            self.fail("Preflight must never send a request")
        result = self.run_check(transport=forbidden)
        self.assertEqual(result["status"], "PREFLIGHT")
        self.assertTrue(result["ready"])
        self.assertFalse(result["generationRequested"])
        self.assertFalse((self.root / ".local").exists())
        self.assert_no_secret(result)

    def test_each_missing_gate_blocks_before_attempt_or_network(self):
        cases = [("", "true", "true", "KEY_MISSING"),
                 (KEY, "false", "true", "GENERATION_NOT_ENABLED"),
                 (KEY, "true", "false", "FREE_CONFIRMATION_REQUIRED")]
        for key, enabled, free, reason in cases:
            with self.subTest(reason=reason):
                self.settings(key, enabled, free)
                result = self.run_check(True, lambda *args: self.fail("Gate bypassed"))
                self.assertEqual(result["status"], "BLOCKED")
                self.assertEqual(result["reason"], reason)
                self.assertFalse(result["generationRequested"])
                self.assertFalse((self.root / ".local").exists())
                self.assert_no_secret(result)

    def test_environment_false_overrides_file_confirmation(self):
        result = self.run_check(True, lambda *args: self.fail("Override ignored"),
                                {"GEMINI_FREE_TIER_CONFIRMED": "false"})
        self.assertEqual(result["reason"], "FREE_CONFIRMATION_REQUIRED")
        self.assertFalse((self.root / ".local").exists())

    def test_empty_explicit_environment_does_not_read_process_credentials(self):
        with patch.dict(os.environ, {"GEMINI_API_KEY": "different-env-only-key",
                                     "GEMINI_FREE_TIER_CONFIRMED": "false"}):
            result = self.run_check()
        self.assertTrue(result["ready"])
        self.assert_no_secret(result)

    def test_success_uses_fixed_fixture_stores_only_answer_and_refuses_repeat(self):
        calls = []
        def transport(body, key):
            calls.append(json.loads(body))
            self.assertEqual(key, KEY)
            return response()
        result = self.run_check(True, transport)
        self.assertEqual(result["status"], "SUCCEEDED")
        self.assertTrue(result["generationRequested"])
        self.assertEqual(calls, [json.loads(FIXTURE)])
        self.assertEqual((self.root / result["candidateFile"]).read_text(encoding="utf-8"), ANSWER)
        marker = self.root / ".local/gemini-api-smoke-attempt.json"
        self.assertTrue(marker.exists())
        self.assertNotIn(KEY, marker.read_text(encoding="utf-8"))
        self.assertNotIn("reviewedTransmissionText", marker.read_text(encoding="utf-8"))
        repeated = self.run_check(True, transport)
        self.assertEqual(repeated["status"], "ALREADY_ATTEMPTED")
        self.assertEqual(len(calls), 1)
        self.assert_no_secret(result)

    def test_unknown_transport_keeps_attempt_and_never_prints_exception(self):
        calls = []
        def transport(*args):
            calls.append(1)
            raise TimeoutError("exception-must-not-appear " + KEY)
        result = self.run_check(True, transport)
        self.assertEqual(result["status"], "OUTCOME_UNKNOWN")
        self.assertTrue((self.root / ".local/gemini-api-smoke-attempt.json").exists())
        self.assertNotIn("exception-must-not-appear", json.dumps(result))
        self.assert_no_secret(result)
        self.assertEqual(self.run_check(True, transport)["status"], "ALREADY_ATTEMPTED")
        self.assertEqual(len(calls), 1)

    def test_wrong_model_keeps_attempt_without_candidate(self):
        wrong = response()
        wrong["modelVersion"] = "different-model"
        result = self.run_check(True, lambda *args: wrong)
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(result["reason"], "OUTPUT_INVALID")
        self.assertFalse((self.root / ".local/gemini-api-smoke-answer.txt").exists())
        self.assertTrue((self.root / ".local/gemini-api-smoke-attempt.json").exists())

    def test_invalid_answers_are_rejected_before_writing_candidate(self):
        invalid = []
        for name in ("foreign_id", "duplicate", "too_long_utf16", "bad_kind", "duplicate_kind"):
            item = response()
            parsed = json.loads(item["candidates"][0]["content"]["parts"][0]["text"])
            answer = parsed["answers"][0]
            if name == "foreign_id": answer["questionId"] = "99999999-9999-4999-8999-999999999999"
            if name == "duplicate": parsed["answers"].append(copy.deepcopy(answer))
            if name == "too_long_utf16": answer["text"] = "\U0001f642" * 251
            if name == "bad_kind": answer["usedSourceKinds"] = ["FILE"]
            if name == "duplicate_kind": answer["usedSourceKinds"] = ["RESUME", "RESUME"]
            item["candidates"][0]["content"]["parts"][0]["text"] = json.dumps(parsed)
            invalid.append((name, item))
        for name, item in invalid:
            with self.subTest(name=name), tempfile.TemporaryDirectory(prefix="gemini-invalid-") as folder:
                root = Path(folder)
                (root / "docs/fixtures").mkdir(parents=True)
                (root / "docs/fixtures/gemini-live-request.json").write_bytes(FIXTURE)
                (root / ".env").write_bytes((self.root / ".env").read_bytes())
                result = RUNNER.run_check(root, generate_once=True, transport=lambda *args: item, environ={})
                self.assertEqual(result["status"], "FAILED")
                self.assertEqual(result["reason"], "OUTPUT_INVALID")
                self.assertFalse((root / ".local/gemini-api-smoke-answer.txt").exists())

    def test_existing_corrupt_marker_fails_closed_without_network(self):
        (self.root / ".local").mkdir()
        marker = self.root / ".local/gemini-api-smoke-attempt.json"
        marker.write_text("not-valid-json", encoding="utf-8")
        result = self.run_check(True, lambda *args: self.fail("Repeated attempt"))
        self.assertEqual(result["status"], "ALREADY_ATTEMPTED")
        self.assertEqual(marker.read_text(encoding="utf-8"), "not-valid-json")

    def test_existing_candidate_is_preserved_without_network(self):
        (self.root / ".local").mkdir()
        candidate = self.root / ".local/gemini-api-smoke-answer.txt"
        candidate.write_text("keep-existing-result", encoding="utf-8")
        result = self.run_check(True, lambda *args: self.fail("Existing result ignored"))
        self.assertEqual(result["status"], "BLOCKED")
        self.assertEqual(result["reason"], "RESULT_EXISTS")
        self.assertEqual(candidate.read_text(encoding="utf-8"), "keep-existing-result")

    def test_missing_or_malformed_fixture_never_makes_request(self):
        (self.root / "docs/fixtures/gemini-live-request.json").write_text("{bad", encoding="utf-8")
        result = self.run_check(transport=lambda *args: self.fail("Invalid fixture sent"))
        self.assertIn(result["status"], ("FAILED", "BLOCKED"))
        self.assertEqual(result["reason"], "FIXTURE_INVALID")
        self.assertFalse((self.root / ".local").exists())

    def test_second_process_is_blocked_while_first_is_in_flight(self):
        entered = threading.Event()
        release = threading.Event()
        calls = []
        def transport(*args):
            calls.append(1)
            entered.set()
            if not release.wait(5): raise TimeoutError("offline synchronization")
            return response()
        with ThreadPoolExecutor(max_workers=2) as executor:
            first = executor.submit(self.run_check, True, transport)
            self.assertTrue(entered.wait(5))
            try:
                second = self.run_check(True, transport)
                self.assertEqual(second["status"], "ALREADY_ATTEMPTED")
            finally:
                release.set()
            self.assertEqual(first.result(timeout=5)["status"], "SUCCEEDED")
        self.assertEqual(len(calls), 1)

    def fake_http(self, status, raw):
        calls = []
        closed = []
        class Response:
            def __init__(self):
                self.status = status
                self.body = io.BytesIO(raw)
            def read(self, count):
                return self.body.read(count)
        class Connection:
            def __init__(self, host, **kwargs):
                calls.append({"host": host, "timeout": kwargs.get("timeout")})
            def request(self, method, path, body, headers):
                calls.append({"method": method, "path": path, "body": body, "headers": headers})
            def getresponse(self):
                return Response()
            def close(self):
                closed.append(True)
        with patch.object(RUNNER.http.client, "HTTPSConnection", Connection):
            result = self.run_check(True)
        return result, calls, closed

    def test_http_quota_failure_is_single_attempt_and_does_not_log_error_body(self):
        result, calls, closed = self.fake_http(429, json.dumps({"error": {"message": KEY}}).encode())
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(result["reason"], "QUOTA_EXCEEDED")
        self.assertEqual(calls[0]["host"], "generativelanguage.googleapis.com")
        self.assertEqual(calls[0]["timeout"], 30)
        self.assertEqual(calls[1]["method"], "POST")
        self.assertEqual(calls[1]["path"], "/v1beta/models/gemini-3.5-flash-lite:generateContent")
        self.assertNotIn("?", calls[1]["path"])
        self.assertEqual(calls[1]["headers"]["x-goog-api-key"], KEY)
        self.assertEqual(len(calls), 2)
        self.assertEqual(closed, [True])
        self.assert_no_secret(result)
        self.assertTrue((self.root / ".local/gemini-api-smoke-attempt.json").exists())

    def test_http_redirect_is_not_followed(self):
        result, calls, closed = self.fake_http(302, b"not read")
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(len(calls), 2)
        self.assertEqual(closed, [True])

    def test_server_failure_is_unknown_and_preserves_attempt(self):
        result, calls, closed = self.fake_http(503, b"{}")
        self.assertEqual(result["status"], "OUTCOME_UNKNOWN")
        self.assertEqual(len(calls), 2)
        self.assertEqual(closed, [True])
        self.assertEqual(self.run_check(True)["status"], "ALREADY_ATTEMPTED")

    def test_response_size_limit_closes_connection(self):
        with patch.object(RUNNER, "MAX_RESPONSE_BYTES", 64):
            result, calls, closed = self.fake_http(200, b"x" * 65)
        self.assertEqual(result["status"], "FAILED")
        self.assertEqual(result["reason"], "PROVIDER_ERROR")
        self.assertEqual(closed, [True])
        self.assertFalse((self.root / ".local/gemini-api-smoke-answer.txt").exists())

    def test_fixture_with_extra_file_input_is_rejected_without_attempt(self):
        fixture = json.loads(FIXTURE)
        fixture["contents"][0]["parts"][0]["fileData"] = {"fileUri": "https://example.invalid/private"}
        (self.root / "docs/fixtures/gemini-live-request.json").write_text(json.dumps(fixture), encoding="utf-8")
        result = self.run_check(True, lambda *args: self.fail("Extra file input sent"))
        self.assertEqual(result["reason"], "FIXTURE_INVALID")
        self.assertFalse(result["generationRequested"])
        self.assertFalse((self.root / ".local").exists())

    def test_utf8_bom_and_quoted_config_are_supported_without_evaluation(self):
        (self.root / ".env").write_text(
            f'GEMINI_API_KEY="{KEY}"\nGEMINI_LETTER_GENERATION_ENABLED=\'true\'\n'
            'GEMINI_FREE_TIER_CONFIRMED="true"\n', encoding="utf-8-sig")
        result = self.run_check(transport=lambda *args: self.fail("Offline preflight sent"))
        self.assertTrue(result["ready"])
        self.assert_no_secret(result)


if __name__ == "__main__":
    unittest.main()
