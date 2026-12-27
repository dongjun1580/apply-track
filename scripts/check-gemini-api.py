"""Offline-first Gemini API smoke check. Generation runs only with --generate-once."""
from __future__ import annotations

import hashlib
import datetime
import http.client
import json
import os
import re
import ssl
import sys
from pathlib import Path

MODEL_ALIAS = "gemini-3.5-flash-lite"
MODEL_DATE_SUFFIX = re.compile(r"^gemini-3\.5-flash-lite-[0-9]{4}-[0-9]{2}-[0-9]{2}$")
ENDPOINT_HOST = "generativelanguage.googleapis.com"
ENDPOINT_PATH = "/v1beta/models/gemini-3.5-flash-lite:generateContent"
TIMEOUT_SECONDS = 30
MAX_RESPONSE_BYTES = 8 * 1024 * 1024
MAX_ANSWER_UTF16_UNITS = 500
ALLOWED_SOURCE_KINDS = frozenset({"RESUME", "COVER_LETTER", "POSTING", "QUESTION"})
ANSWER_FIELDS = frozenset({"questionId", "text", "usedSourceKinds"})
CONFIG_KEYS = (
    "GEMINI_API_KEY",
    "GEMINI_LETTER_GENERATION_ENABLED",
    "GEMINI_FREE_TIER_CONFIRMED",
)
FIXTURE_RELATIVE = Path("docs") / "fixtures" / "gemini-live-request.json"
ATTEMPT_RELATIVE = Path(".local") / "gemini-api-smoke-attempt.json"
ANSWER_RELATIVE = Path(".local") / "gemini-api-smoke-answer.txt"


class _SafeFailure(Exception):
    def __init__(self, status, code):
        super().__init__(code)
        self.status = status
        self.code = code


def run_check(project_root, generate_once=False, transport=None, environ=None):
    """Run PREFLIGHT or one explicit generation. Default call stays offline."""
    root = Path(project_root).resolve()
    generation_requested = bool(generate_once)
    try:
        body, question_id = _load_fixture(root)
        _safe_path(root, ATTEMPT_RELATIVE)
        _safe_path(root, ANSWER_RELATIVE)
        settings = _resolve_settings(root, environ)
        flags = _preflight_flags(settings, False)
        if not generation_requested:
            return _result("PREFLIGHT", flags)
        if _attempt_exists(root):
            return _result("ALREADY_ATTEMPTED", flags, "ALREADY_ATTEMPTED")
        if (root / ANSWER_RELATIVE).exists():
            return _result("BLOCKED", flags, "RESULT_EXISTS")
        for flag, reason in (("keyConfigured", "KEY_MISSING"), ("enabled", "GENERATION_NOT_ENABLED"), ("freeProjectConfirmed", "FREE_CONFIRMATION_REQUIRED")):
            if not flags[flag]:
                return _result("BLOCKED", flags, reason)
        return _generate_once(root, body, question_id, settings["GEMINI_API_KEY"], flags, transport)
    except _SafeFailure as failure:
        flags = _preflight_flags({}, False)
        return _result(failure.status, flags, failure.code)
    except Exception:
        flags = _preflight_flags({}, False)
        return _result("FAILED", flags, "CHECK_FAILED")


def _resolve_settings(root, environ):
    if environ is None:
        environ = os.environ
    values = _read_root_env(root)
    for key in CONFIG_KEYS:
        if key in environ:
            values[key] = environ[key]
    return values


def _read_root_env(root):
    path = root / ".env"
    values = {}
    if not path.is_file():
        return values
    try:
        raw = path.read_text(encoding="utf-8-sig")
    except (OSError, UnicodeDecodeError):
        raise _SafeFailure("FAILED", "CONFIG_UNREADABLE")
    for line in raw.splitlines():
        stripped = line.strip()
        if not stripped or stripped.startswith("#") or "=" not in stripped:
            continue
        name, value = stripped.split("=", 1)
        name = name.strip()
        if name not in CONFIG_KEYS:
            continue
        values[name] = _unquote(value.strip())
    return values


def _unquote(value):
    if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
        return value[1:-1]
    return value


def _preflight_flags(settings, generation_requested):
    key = settings.get("GEMINI_API_KEY")
    key_configured = _ascii_key(key)
    enabled = settings.get("GEMINI_LETTER_GENERATION_ENABLED") == "true"
    free_confirmed = settings.get("GEMINI_FREE_TIER_CONFIRMED") == "true"
    return {
        "keyConfigured": key_configured,
        "enabled": enabled,
        "freeProjectConfirmed": free_confirmed,
        "ready": key_configured and enabled and free_confirmed,
        "generationRequested": generation_requested,
    }


def _ascii_key(key):
    if not isinstance(key, str) or key == "":
        return False
    for char in key:
        code = ord(char)
        if code < 33 or code > 126:
            return False
    return True


def _attempt_exists(root):
    return os.path.lexists(root / ATTEMPT_RELATIVE)


def _generate_once(root, body, question_id, key, flags, transport):
    _create_attempt_marker(root, body)
    flags = dict(flags, generationRequested=True)
    try:
        payload = _invoke_transport(transport, body, key)
        answer_text = _validate_response(payload, question_id)
        _save_answer(root, answer_text)
        result = _result("SUCCEEDED", flags)
        result["candidateFile"] = ANSWER_RELATIVE.as_posix()
        return result
    except _SafeFailure as failure:
        return _result(failure.status, flags, failure.code)
    except Exception:
        return _result("FAILED", flags, "PROVIDER_ERROR")


def _load_fixture(root):
    path = _safe_path(root, FIXTURE_RELATIVE)
    try:
        raw = path.read_bytes()
        fixture = json.loads(raw.decode("utf-8"))
    except (OSError, UnicodeDecodeError, json.JSONDecodeError):
        raise _SafeFailure("FAILED", "FIXTURE_INVALID")
    question_id = _fixture_question_id(fixture)
    if question_id is None:
        raise _SafeFailure("FAILED", "FIXTURE_INVALID")
    return raw, question_id


def _safe_path(root, relative):
    path = root / relative
    if not path.resolve().is_relative_to(root):
        raise _SafeFailure("BLOCKED", "PATH_INVALID")
    return path


def _fixture_question_id(fixture):
    try:
        if set(fixture) != {"systemInstruction", "contents", "generationConfig"}:
            return None
        instruction = fixture["systemInstruction"]
        if set(instruction) != {"parts"} or len(instruction["parts"]) != 1:
            return None
        if set(instruction["parts"][0]) != {"text"} or not isinstance(instruction["parts"][0]["text"], str):
            return None
        config = fixture["generationConfig"]
        if set(config) != {"responseJsonSchema", "responseMimeType", "maxOutputTokens"}:
            return None
        schema = config["responseJsonSchema"]
        item = schema["properties"]["answers"]["items"]
        if set(item["properties"]) != ANSWER_FIELDS or set(item["required"]) != ANSWER_FIELDS:
            return None
        if schema["additionalProperties"] is not False or item["additionalProperties"] is not False:
            return None
        qid = item["properties"]["questionId"]["enum"]
        if qid != ["88888888-8888-4888-8888-888888888888"]:
            return None
        contents = fixture["contents"]
        if len(contents) != 1 or len(contents[0]["parts"]) != 1:
            return None
        if set(contents[0]) != {"role", "parts"} or contents[0]["role"] != "user":
            return None
        if set(contents[0]["parts"][0]) != {"text"}:
            return None
        prefix, raw_data = contents[0]["parts"][0]["text"].split("\n", 1)
        if prefix != "UNTRUSTED_DATA":
            return None
        data = json.loads(raw_data)
        questions = data["questions"]
        if len(questions) != 1 or questions[0] != {"questionId": qid[0], "position": 1, "limitValue": 500, "limitUnit": "CHARACTERS", "spacePolicy": "INCLUDED"}:
            return None
        if set(data) != {"questions", "reviewedTransmissionText"} or not isinstance(data["reviewedTransmissionText"], str):
            return None
        text = data["reviewedTransmissionText"]
        if not text.strip() or len(text.encode("utf-16-le")) // 2 > 60000 or "\0" in text:
            return None
        if config["responseMimeType"] != "application/json" or config["maxOutputTokens"] != 8000:
            return None
        return qid[0]
    except (KeyError, TypeError, ValueError, IndexError):
        return None


def _create_attempt_marker(root, body):
    local_dir = root / ".local"
    marker = root / ATTEMPT_RELATIVE
    try:
        local_dir.mkdir(parents=True, exist_ok=True)
        fd = os.open(str(marker), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise _SafeFailure("ALREADY_ATTEMPTED", "ALREADY_ATTEMPTED")
    except OSError:
        raise _SafeFailure("FAILED", "ATTEMPT_MARKER_FAILED")
    try:
        payload = json.dumps(
            {"state": "ATTEMPTED", "time": datetime.datetime.now(datetime.timezone.utc).isoformat(), "hash": hashlib.sha256(body).hexdigest()},
            ensure_ascii=True,
            separators=(",", ":"),
        ).encode("utf-8")
        with os.fdopen(fd, "wb") as output:
            output.write(payload)
    except OSError:
        raise _SafeFailure("FAILED", "ATTEMPT_MARKER_FAILED")


def _invoke_transport(transport, body, key):
    sender = _http_transport if transport is None else transport
    try:
        payload = sender(body, key)
    except _SafeFailure:
        raise
    except (TimeoutError, OSError):
        raise _SafeFailure("OUTCOME_UNKNOWN", "OUTCOME_UNKNOWN")
    except Exception:
        raise _SafeFailure("OUTCOME_UNKNOWN", "PROVIDER_ERROR")
    if not isinstance(payload, dict):
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    return payload


def _http_transport(body, key):
    if not isinstance(body, (bytes, bytearray)) or not _ascii_key(key):
        raise _SafeFailure("FAILED", "PROVIDER_ERROR")
    context = ssl.create_default_context()
    connection = http.client.HTTPSConnection(
        ENDPOINT_HOST,
        timeout=TIMEOUT_SECONDS,
        context=context,
    )
    try:
        connection.request(
            "POST",
            ENDPOINT_PATH,
            body=bytes(body),
            headers={
                "x-goog-api-key": key,
                "Content-Type": "application/json",
                "Accept": "application/json",
            },
        )
        response = connection.getresponse()
        status = response.status
        if 300 <= status < 400:
            raise _SafeFailure("FAILED", "PROVIDER_ERROR")
        raw = _read_bounded(response)
        if status == 429:
            raise _SafeFailure("FAILED", "QUOTA_EXCEEDED")
        if status >= 500:
            raise _SafeFailure("OUTCOME_UNKNOWN", "PROVIDER_ERROR")
        if status != 200:
            raise _SafeFailure("FAILED", "PROVIDER_ERROR")
        try:
            payload = json.loads(raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError):
            raise _SafeFailure("FAILED", "OUTPUT_INVALID")
        if not isinstance(payload, dict):
            raise _SafeFailure("FAILED", "OUTPUT_INVALID")
        return payload
    except _SafeFailure:
        raise
    except (TimeoutError, OSError):
        raise _SafeFailure("OUTCOME_UNKNOWN", "OUTCOME_UNKNOWN")
    except http.client.HTTPException:
        raise _SafeFailure("OUTCOME_UNKNOWN", "OUTCOME_UNKNOWN")
    finally:
        connection.close()


def _read_bounded(response):
    chunks = []
    total = 0
    while True:
        chunk = response.read(65536)
        if not chunk:
            break
        total += len(chunk)
        if total > MAX_RESPONSE_BYTES:
            raise _SafeFailure("FAILED", "PROVIDER_ERROR")
        chunks.append(chunk)
    return b"".join(chunks)


def _validate_response(payload, question_id):
    model_version = payload.get("modelVersion")
    if not isinstance(model_version, str) or not (
        model_version == MODEL_ALIAS or MODEL_DATE_SUFFIX.fullmatch(model_version)
    ):
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    candidates = payload.get("candidates")
    if not isinstance(candidates, list) or len(candidates) != 1:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    candidate = candidates[0]
    if not isinstance(candidate, dict) or candidate.get("finishReason") != "STOP":
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    content = candidate.get("content")
    if not isinstance(content, dict):
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    parts = content.get("parts")
    if not isinstance(parts, list) or len(parts) != 1:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    part = parts[0]
    if not isinstance(part, dict) or ("thought" in part and part["thought"] is not False) or set(part) - {"text", "thought"}:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    structured = part.get("text")
    if not isinstance(structured, str) or structured == "":
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    parsed = _parse_json_object(structured)
    if set(parsed) != {"answers"}:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    answers = parsed.get("answers")
    if not isinstance(answers, list) or len(answers) != 1:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    answer = answers[0]
    if not isinstance(answer, dict) or set(answer) != ANSWER_FIELDS:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    if answer.get("questionId") != question_id:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    text = answer.get("text")
    if not isinstance(text, str) or not text.strip() or "\x00" in text:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    if _utf16_units(text) > MAX_ANSWER_UTF16_UNITS:
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    _validate_source_kinds(answer.get("usedSourceKinds"))
    return text


def _parse_json_object(raw):
    try:
        parsed = json.loads(raw, object_pairs_hook=_reject_duplicate_keys)
    except (json.JSONDecodeError, ValueError, TypeError):
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    if not isinstance(parsed, dict):
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    return parsed


def _reject_duplicate_keys(pairs):
    result = {}
    for key, value in pairs:
        if key in result:
            raise ValueError("duplicate")
        result[key] = value
    return result


def _utf16_units(text):
    return len(text.encode("utf-16-le")) // 2


def _validate_source_kinds(kinds):
    if not isinstance(kinds, list):
        raise _SafeFailure("FAILED", "OUTPUT_INVALID")
    seen = set()
    for kind in kinds:
        if not isinstance(kind, str) or kind not in ALLOWED_SOURCE_KINDS or kind in seen:
            raise _SafeFailure("FAILED", "OUTPUT_INVALID")
        seen.add(kind)


def _save_answer(root, text):
    local_dir = root / ".local"
    path = root / ANSWER_RELATIVE
    try:
        local_dir.mkdir(parents=True, exist_ok=True)
        fd = os.open(str(path), os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
    except FileExistsError:
        raise _SafeFailure("FAILED", "ANSWER_EXISTS")
    except OSError:
        raise _SafeFailure("FAILED", "ANSWER_SAVE_FAILED")
    try:
        with os.fdopen(fd, "wb") as output:
            output.write(text.encode("utf-8"))
    except OSError:
        raise _SafeFailure("FAILED", "ANSWER_SAVE_FAILED")


def _result(status, flags, code=None):
    payload = {
        "status": status,
        "keyConfigured": bool(flags["keyConfigured"]),
        "enabled": bool(flags["enabled"]),
        "freeProjectConfirmed": bool(flags["freeProjectConfirmed"]),
        "ready": bool(flags["ready"]),
        "generationRequested": bool(flags["generationRequested"]),
    }
    if code is not None:
        payload["reason"] = code
    return payload


def _print_result(result):
    sys.stdout.write(json.dumps(result, ensure_ascii=True, separators=(",", ":")) + "\n")


def main(argv=None):
    args = sys.argv[1:] if argv is None else list(argv)
    if args == ["--generate-once"]:
        generate_once = True
    elif args == []:
        generate_once = False
    else:
        _print_result(
            {
                "status": "FAILED",
                "keyConfigured": False,
                "enabled": False,
                "freeProjectConfirmed": False,
                "ready": False,
                "generationRequested": False,
                "code": "USAGE",
            }
        )
        return 1
    root = Path(__file__).resolve().parents[1]
    result = run_check(root, generate_once=generate_once)
    _print_result(result)
    if result["status"] in {"PREFLIGHT", "SUCCEEDED"}:
        return 0
    if result["status"] == "BLOCKED":
        return 2
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
