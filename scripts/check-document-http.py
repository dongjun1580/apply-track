"""Read-only/unauthenticated HTTP checks against an already running local stack.

Uses Python's standard library. It never creates a production login or writes a document.
Authenticated file round trips are covered by DocumentWorkflowHttpTests with synthetic principals.
"""
import argparse
import http.cookiejar
import json
import urllib.error
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--frontend-url", default="http://localhost:3000")
    base = parser.parse_args().frontend_url.rstrip("/")
    jar = http.cookiejar.CookieJar()

    class NoRedirect(urllib.request.HTTPRedirectHandler):
        def redirect_request(self, req, fp, code, msg, headers, newurl):
            return None

    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(jar), NoRedirect())
    checks = 0

    def expect(path, expected, method="GET", body=None, headers=None, contains=None):
        nonlocal checks
        request = urllib.request.Request(base + path, method=method, data=body, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as failure:
            response = failure
        with response:
            content = response.read(1048577).decode("utf-8")
            assert response.status == expected, (method, path, response.status, expected)
            assert contains is None or contains in content, (path, "missing expected response")
        checks += 1
        print(f"PASS {method} {path}: {expected}")
        return content

    identifier = str(uuid.uuid4())
    document = "/api/documents/" + identifier
    submitted = "/api/applications/" + identifier + "/submitted-documents"
    expect("/documents", 200, contains="기본 서류")
    expect("/api/documents", 401, contains="AUTHENTICATION_REQUIRED")
    expect(document, 401)
    expect(document + "/versions", 401)
    expect(submitted, 401)
    expect("/api/files/" + identifier, 401, contains="AUTHENTICATION_REQUIRED")
    expect("/api/files/not-a-uuid", 404)
    expect("/api/documents/not-a-uuid", 404)
    expect("/api/documents?size=101", 400)
    expect("/api/files", 405)
    csrf = json.loads(expect("/api/auth/csrf", 200))
    trusted = {"Origin": base, csrf["headerName"]: csrf["token"]}
    json_headers = {**trusted, "Content-Type": "application/json"}
    expect("/api/documents", 403, "POST", b"{}", {"Content-Type": "application/json", "Origin": base})
    expect("/api/documents", 401, "POST", b"{}", json_headers)
    expect(document, 403, "DELETE", headers={"Origin": base})
    expect(document, 401, "DELETE", headers=trusted)
    expect(document, 403, "DELETE", headers={**trusted, "Origin": "https://foreign.example"})
    expect(submitted, 401, "POST", b"{}", json_headers)
    expect("/api/documents", 413, "POST", b"x" * 262145, json_headers)
    expect("/api/files", 400, "POST", b"{}", json_headers)
    boundary = "apply-track-synthetic-boundary"
    multipart = (
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"requestId\"\r\n\r\n{uuid.uuid4()}\r\n"
        f"--{boundary}\r\nContent-Disposition: form-data; name=\"file\"; filename=\"synthetic.pdf\"\r\n"
        f"Content-Type: application/pdf\r\n\r\n%PDF-1.7\nsynthetic\n%%EOF\r\n--{boundary}--\r\n"
    ).encode("utf-8")
    multipart_headers = {**trusted, "Content-Type": "multipart/form-data; boundary=" + boundary}
    expect("/api/files", 403, "POST", multipart, {"Origin": base, "Content-Type": multipart_headers["Content-Type"]})
    expect("/api/files", 401, "POST", multipart, multipart_headers, "AUTHENTICATION_REQUIRED")
    expect("/api/files", 403, "POST", multipart, {**multipart_headers, "Origin": "https://foreign.example"})
    expect("/api/files/" + identifier + "/extra", 404)
    print(f"{checks} document HTTP conditions passed; no login bypass or document writes.")


if __name__ == "__main__":
    main()
