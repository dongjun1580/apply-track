"""Check local source-selection and manual-letter routes without creating a login or writing data."""
import argparse
import http.cookiejar
import json
import urllib.error
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--frontend-url", default="http://127.0.0.1:3000")
    parser.add_argument("--origin", default="http://localhost:3000")
    options = parser.parse_args()
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    checks = 0

    def expect(path, expected, method="GET", body=None, headers=None):
        nonlocal checks
        request = urllib.request.Request(options.frontend_url.rstrip("/") + path, data=body,
                                         method=method, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as failure:
            response = failure
        with response:
            content = response.read(8388609)
            assert response.status == expected, (method, path, response.status, expected)
        checks += 1
        print(f"PASS {method} {path}: {expected}", flush=True)
        return content

    app, letter = str(uuid.uuid4()), str(uuid.uuid4())
    sources = "/api/applications/" + app + "/preparation/sources"
    letters = "/api/applications/" + app + "/letters"
    detail = letters + "/" + letter
    expect("/applications/" + app + "/preparation/sources", 200)
    expect("/applications/" + app + "/letters", 200)
    expect("/applications/" + app + "/letters/" + letter, 200)
    expect("/applications/not-a-uuid/preparation/sources", 404)
    expect("/applications/" + app + "/letters/not-a-uuid", 404)
    expect(sources, 401)
    expect(letters, 401)
    expect(detail, 401)
    expect(letters + "?size=101", 400)
    expect("/api/applications/not-a-uuid/letters", 404)
    csrf = json.loads(expect("/api/auth/csrf", 200))
    trusted = {"Origin": options.origin, "Content-Type": "application/json", csrf["headerName"]: csrf["token"]}
    no_csrf = {"Origin": options.origin, "Content-Type": "application/json"}
    for path, method in [(sources, "PUT"), (letters, "POST"), (detail + "/answers", "PUT")]:
        expect(path, 403, method, b"{}", no_csrf)
        expect(path, 401, method, b"{}", trusted)
        expect(path, 403, method, b"{}", {**trusted, "Origin": "https://foreign.example"})
    expect(sources, 413, "PUT", b"x" * 1048577, trusted)
    expect(detail + "/answers", 413, "PUT", b"x" * 8388609, trusted)
    expect(detail, 405, "POST", b"{}", trusted)
    expect(detail + "/answers/extra", 404, "PUT", b"{}", trusted)
    for action in ["confirmation", "fork"]:
        path = detail + "/" + action
        expect(path, 403, "POST", b"{}", no_csrf)
        expect(path, 401, "POST", b"{}", trusted)
        expect(path, 403, "POST", b"{}", {**trusted, "Origin": "https://foreign.example"})
        expect(path, 405)
        expect(path + "/extra", 404, "POST", b"{}", trusted)
    expect(detail + "/confirmation", 413, "POST", b"x" * 8388609, trusted)
    print(f"{checks} source/letter HTTP conditions passed; no authenticated application writes.")


if __name__ == "__main__":
    main()
