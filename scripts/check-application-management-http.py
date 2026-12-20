"""Check edit/trash/restore route guards without authentication or data writes."""
import argparse
import http.cookiejar
import json
import urllib.error
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--frontend-url', default='http://127.0.0.1:3000')
    parser.add_argument('--origin', default='http://localhost:3000')
    options = parser.parse_args()
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    checks = 0

    def expect(path, expected, method='GET', body=None, headers=None):
        nonlocal checks
        request = urllib.request.Request(options.frontend_url.rstrip('/') + path, data=body, method=method, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as failure:
            response = failure
        with response:
            content = response.read(1048577)
            assert response.status == expected, (method, path, response.status, expected)
        checks += 1
        print(f'PASS {method} {path}: {expected}', flush=True)
        return content

    application = str(uuid.uuid4())
    detail = '/api/applications/' + application
    expect('/applications/' + application + '/edit', 200)
    expect('/applications/trash', 200)
    expect('/applications/not-a-uuid/edit', 404)
    expect('/api/applications/trash?page=0&size=20', 401)
    for query in ['page=-1', 'page=2147483648', 'size=0', 'size=101', 'page=', 'page=0&page=1', 'sort=NEWEST']:
        expect('/api/applications/trash?' + query, 400)
    csrf = json.loads(expect('/api/auth/csrf', 200))
    trusted = {'Origin': options.origin, 'Content-Type': 'application/json', csrf['headerName']: csrf['token']}
    no_csrf = {'Origin': options.origin, 'Content-Type': 'application/json'}
    for path, method, body in [(detail, 'PUT', b'{}'), (detail + '?revision=0', 'DELETE', None), (detail + '/restore', 'POST', b'{}')]:
        expect(path, 403, method, body, no_csrf)
        expect(path, 401, method, body, trusted)
        expect(path, 403, method, body, {**trusted, 'Origin': 'https://foreign.example'})
    for query in ['', '?revision=-1', '?revision=', '?revision=0&revision=1', '?revision=9223372036854775808', '?revision=0&other=1']:
        expect(detail + query, 400, 'DELETE', headers=trusted)
    expect('/api/applications/not-a-uuid', 404, 'PUT', b'{}', trusted)
    expect(detail + '/restore/extra', 404, 'POST', b'{}', trusted)
    expect(detail, 413, 'PUT', b'x' * 1048577, trusted)
    print(f'{checks} management HTTP conditions passed; no login or application writes.')


if __name__ == '__main__':
    main()
