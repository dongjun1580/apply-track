"""Read-only capture history BFF checks without login or business writes."""
import argparse
import json
import urllib.error
import urllib.request
import uuid


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--frontend-url', default='http://127.0.0.1:3000')
    args = parser.parse_args()
    count = 0

    def expect(path, expected, method='GET'):
        nonlocal count
        request = urllib.request.Request(args.frontend_url.rstrip('/') + path, method=method)
        try:
            response = urllib.request.urlopen(request, timeout=35)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read(1048577)
            assert response.status == expected, (path, response.status, expected)
        count += 1
        print(f'PASS {method} {path}: {expected}', flush=True)
        return body

    app = str(uuid.uuid4())
    base = '/api/applications/' + app + '/preparation/capture-history'
    expect(base, 401)
    expect(base + '?page=0&size=20', 401)
    expect(base + '?page=2147483647&size=100', 401)
    for query in ['page=-1', 'page=2147483648', 'size=0', 'size=101', 'page=', 'size=',
                  'page=0&page=1', 'size=20&size=20', 'unknown=1', 'captureId=' + str(uuid.uuid4()),
                  'page=1.5', 'size=+20']:
        expect(base + '?' + query, 400)
    expect('/api/applications/not-a-uuid/preparation/capture-history', 404)
    expect(base + '/extra', 404)
    expect(base, 405, 'POST')
    expect(base, 405, 'DELETE')
    expect('/applications/' + app + '/preparation/capture-history', 200)
    expect('/applications/not-a-uuid/preparation/capture-history', 404)
    preparation = expect('/applications/' + app + '/preparation', 200).decode('utf-8')
    assert '/preparation/capture-history' in preparation and '캡처 판독 이력' in preparation
    health = json.loads(expect('/api/health', 200))
    assert health.get('status') == 'UP'
    print(f'{count} capture history HTTP conditions passed; no login or business writes.')


if __name__ == '__main__':
    main()
