"""Unauthenticated capture OCR BFF checks; no accounts or business writes."""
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
        request = urllib.request.Request(args.frontend_url.rstrip('/') + path, data=body,
                                         method=method, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            response.read(1048577)
            assert response.status == expected, (method, path, response.status, expected)
        checks += 1
        print(f'PASS {method} {path}: {expected}', flush=True)

    app, capture, job = (str(uuid.uuid4()) for _ in range(3))
    base = '/api/applications/' + app + '/preparation'
    create = base + '/captures/' + capture + '/extractions'
    collection = base + '/extractions'
    detail = collection + '/' + job
    expect(collection + '?captureId=' + capture, 401)
    expect(detail, 401)
    expect(detail + '/preview?page=0&size=20', 401)
    for query in ['', 'captureId=bad', 'captureId=' + capture + '&page=-1',
                  'captureId=' + capture + '&size=101',
                  'captureId=' + capture + '&captureId=' + capture,
                  'captureId=' + capture + '&unknown=1']:
        expect(collection + ('?' + query if query else ''), 400)
    for query in ['page=-1', 'size=51', 'page=0&page=1', 'unknown=1']:
        expect(detail + '/preview?' + query, 400)
    expect(detail + '?unknown=1', 400)
    request = urllib.request.Request(args.frontend_url.rstrip('/') + '/api/auth/csrf')
    with client.open(request, timeout=35) as response:
        csrf = json.load(response)
    trusted = {'Origin': args.origin, 'Content-Type': 'application/json', csrf['headerName']: csrf['token']}
    payload = json.dumps({'requestId': str(uuid.uuid4())}).encode()
    expect(create, 403, 'POST', payload, {'Origin': args.origin, 'Content-Type': 'application/json'})
    expect(create, 401, 'POST', payload, trusted)
    expect(create, 403, 'POST', payload, {**trusted, 'Origin': 'https://foreign.example'})
    expect(create, 413, 'POST', b'x' * 1048577, trusted)
    expect(create + '?unknown=1', 400, 'POST', payload, trusted)
    expect(create, 400, 'POST', b'{"requestId":"bad"}', trusted)
    expect(create, 405, 'PUT', payload, trusted)
    expect(detail + '/review', 404, 'POST', b'{}', trusted)
    print(f'{checks} capture OCR HTTP conditions passed; no login or business writes.')


if __name__ == '__main__':
    main()
