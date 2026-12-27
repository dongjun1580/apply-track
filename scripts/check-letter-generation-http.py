"""Check unauthenticated generation routes without provider calls or business writes."""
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
    count = 0

    def expect(path, status, method='GET', body=None, headers=None):
        nonlocal count
        request = urllib.request.Request(args.frontend_url.rstrip('/') + path, data=body,
                                         method=method, headers=headers or {})
        try:
            response = client.open(request, timeout=35)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            content = response.read(1048577)
            assert response.status == status, (method, path, response.status, status)
        count += 1
        print(f'PASS {method} {path}: {status}', flush=True)
        return content

    application, job = (str(uuid.uuid4()) for _ in range(2))
    base = f'/api/applications/{application}/letter-generations'
    expect(base, 401)
    expect(base + '?page=0&size=20', 401)
    expect(base + '/capability', 401)
    expect(base + '/' + job, 401)
    for query in ['page=-1', 'page=2147483648', 'size=0', 'size=101', 'page=', 'size=',
                  'page=0&page=1', 'size=20&size=20', 'unknown=1', 'size=+20']:
        expect(base + '?' + query, 400)
    expect(base + '/capability?unknown=1', 400)
    expect(base + '/' + job + '?unknown=1', 400)
    expect('/api/applications/not-a-uuid/letter-generations', 404)
    expect(base + '/not-a-uuid', 404)
    csrf = json.loads(expect('/api/auth/csrf', 200))
    trusted = {'Origin': args.origin, 'Content-Type': 'application/json',
               csrf['headerName']: csrf['token']}
    request = {
        'requestId': str(uuid.uuid4()), 'applicationRevision': 0, 'preparationRevision': 0,
        'inputs': [{'kind': kind, 'documentVersionId': str(uuid.uuid4()),
                    'extractionId': str(uuid.uuid4()), 'reviewRevision': 1}
                   for kind in ['RESUME', 'COVER_LETTER']],
        'incompleteSourceAcknowledged': True, 'externalTransmissionConfirmed': True,
        'policyVersion': 'http-validation-only', 'retryOf': None,
        'possibleDuplicateCostAcknowledged': False,
    }
    payload = json.dumps(request).encode('utf-8')
    expect(base, 403, 'POST', payload, {'Origin': args.origin, 'Content-Type': 'application/json'})
    expect(base, 403, 'POST', payload, {**trusted, 'Origin': 'https://foreign.example'})
    expect(base, 401, 'POST', payload, trusted)
    bound = {**request, 'expectedProviderName': 'test-provider', 'expectedModelName': 'test-model'}
    expect(base, 401, 'POST', json.dumps(bound).encode('utf-8'), trusted)
    for invalid_target in [
        {**request, 'expectedProviderName': 'test-provider'},
        {**request, 'expectedModelName': 'test-model'},
        {**bound, 'expectedProviderName': None},
        {**bound, 'expectedProviderName': ' test-provider'},
        {**bound, 'expectedModelName': 'model\nname'},
        {**bound, 'expectedModelName': 'x' * 65},
        {**bound, 'expectedModelName': 123},
    ]:
        expect(base, 400, 'POST', json.dumps(invalid_target).encode('utf-8'), trusted)
    expect(base + '?unknown=1', 400, 'POST', payload, trusted)
    expect(base, 400, 'POST', b'{"requestId":"bad"}', trusted)
    expect(base, 413, 'POST', b'x' * 1048577, trusted)
    imported = json.dumps({'requestId': str(uuid.uuid4())}).encode('utf-8')
    expect(base + '/' + job + '/import', 401, 'POST', imported, trusted)
    expect(base + '/' + job + '/import', 400, 'POST', b'{"requestId":"bad"}', trusted)
    expect(base, 405, 'PUT', payload, trusted)
    expect(base + '/' + job, 405, 'POST', payload, trusted)
    expect('/applications/' + application + '/letter-generations', 200)
    expect('/applications/not-a-uuid/letter-generations', 404)
    assert json.loads(expect('/api/health', 200)).get('status') == 'UP'
    print(f'{count} generation HTTP conditions passed; no login, provider calls or business writes.')


if __name__ == '__main__':
    main()
