"""Unauthenticated preparation route checks. Does not create accounts or edit application data."""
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
    total = 0

    def expect(path, expected, method="GET", body=None, headers=None):
        nonlocal total
        request = urllib.request.Request(options.frontend_url.rstrip("/") + path, method=method,
                                         data=body, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as failure:
            response = failure
        with response:
            content = response.read(1048577)
            assert response.status == expected, (method, path, response.status, expected)
        total += 1
        print(f"PASS {method} {path}: {expected}", flush=True)
        return content

    app = str(uuid.uuid4())
    base = "/api/applications/" + app + "/preparation"
    capture = base + "/captures/" + str(uuid.uuid4())
    expect("/applications/" + app + "/preparation", 200)
    expect("/applications/not-a-uuid/preparation", 404)
    expect(base, 401)
    expect("/api/applications/not-a-uuid/preparation", 404)
    csrf = json.loads(expect("/api/auth/csrf", 200))
    trusted = {"Origin": options.origin, "Content-Type": "application/json", csrf["headerName"]: csrf["token"]}
    without_csrf = {"Origin": options.origin, "Content-Type": "application/json"}
    expect(base + "/questions", 403, "PUT", b"{}", without_csrf)
    expect(base + "/questions", 401, "PUT", b"{}", trusted)
    expect(base + "/questions", 403, "PUT", b"{}", {**trusted, "Origin": "https://foreign.example"})
    expect(base + "/questions", 405, "POST", b"{}", trusted)
    expect(base + "/captures", 403, "POST", b"{}", without_csrf)
    expect(base + "/captures", 401, "POST", b"{}", trusted)
    expect(capture + "?revision=0", 403, "DELETE", headers=without_csrf)
    expect(capture + "?revision=0", 401, "DELETE", headers=trusted)
    expect(capture + "?revision=-1", 400, "DELETE", headers=trusted)
    expect(base + "/questions/extra", 404, "PUT", b"{}", trusted)
    expect(base + "/questions", 413, "PUT", b"x" * 1048577, trusted)
    print(f"{total} preparation HTTP conditions passed; no document or application writes.")


if __name__ == "__main__":
    main()
