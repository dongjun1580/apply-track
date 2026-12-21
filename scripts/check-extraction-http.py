"""Check extraction routes without signing in or writing business data."""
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
    args = parser.parse_args()
    client = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    checks = 0

    def expect(path, expected, method='GET', body=None, headers=None):
        nonlocal checks
        request = urllib.request.Request(args.frontend_url.rstrip('/') + path, data=body, method=method, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            content = response.read(1048577)
            assert response.status == expected, (method, path, response.status, expected)
        checks += 1
        print(f'PASS {method} {path}: {expected}', flush=True)
        return content

    version, job = str(uuid.uuid4()), str(uuid.uuid4())
    collection = '/api/document-versions/' + version + '/extractions'
    detail = '/api/extractions/' + job
    expect('/document-versions/' + version + '/extractions', 200)
    expect('/document-versions/not-a-uuid/extractions', 404)
    expect('/extractions/' + job, 200)
    expect('/extractions/not-a-uuid', 404)
    expect(collection + '?page=0&size=20', 401)
    expect(detail, 401)
    expect(detail + '/preview?page=0&size=20', 401)
    for path, max_size in [(collection, 100), (detail + '/preview', 50)]:
        for query in ['page=-1', f'size={max_size + 1}', 'page=0&page=1', 'size=', 'unknown=1']:
            expect(path + '?' + query, 400)
    csrf = json.loads(expect('/api/auth/csrf', 200))
    trusted = {'Origin': args.origin, 'Content-Type': 'application/json', csrf['headerName']: csrf['token']}
    no_csrf = {'Origin': args.origin, 'Content-Type': 'application/json'}
    for path, payload in [(collection, {'requestId': str(uuid.uuid4())}),
                          (detail + '/review', {'revision': 0, 'reviewed': True})]:
        valid_body = json.dumps(payload).encode('utf-8')
        expect(path, 403, 'POST', valid_body, no_csrf)
        expect(path, 401, 'POST', valid_body, trusted)
        expect(path, 403, 'POST', valid_body, {**trusted, 'Origin': 'https://foreign.example'})
        expect(path, 413, 'POST', b'x' * 1048577, trusted)
        expect(path + '?unexpected=1', 400, 'POST', b'{}', trusted)
    expect(detail + '?unexpected=1', 400)
    expect(collection + '/extra', 404)
    expect(detail + '/preview/extra', 404)
    expect(collection, 405, 'PUT', b'{}', trusted)
    expect(detail + '/review', 405)
    print(f'{checks} extraction HTTP conditions passed; no login or business data writes.')


if __name__ == '__main__':
    main()
