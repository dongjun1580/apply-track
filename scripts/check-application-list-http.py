"""Check list-query HTTP guards without signing in or creating application data."""
import argparse
import urllib.error
import urllib.request


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--frontend-url', default='http://127.0.0.1:3000')
    options = parser.parse_args()
    checks = 0

    def expect(path, expected):
        nonlocal checks
        try:
            response = urllib.request.urlopen(options.frontend_url.rstrip('/') + path, timeout=35)
        except urllib.error.HTTPError as failure:
            response = failure
        with response:
            content = response.read(1048576)
            assert response.status == expected, (path, response.status, expected)
        checks += 1
        print(f'PASS GET {path}: {expected}', flush=True)
        return content

    expect('/applications', 200)
    expect('/applications?submissionStatus=SUBMITTED&sort=NEWEST&deadline=ALL&page=0', 200)
    expect('/api/applications?submissionStatus=PREPARING&sort=DEADLINE&deadline=TODAY&page=0&size=20', 401)
    expect('/api/applications?submissionStatus=ALL&sort=NEWEST&deadline=SOON', 401)
    expect('/api/applications?page=00000000000&size=00000000000000000020', 401)
    invalid_page = expect('/applications?sort=INVALID', 200)
    assert '주소의 조회 조건을 확인할 수 없습니다.'.encode('utf-8') in invalid_page
    for query in [
        'submissionStatus=INVALID', 'submissionStatus=', 'sort=INVALID', 'sort=', 'deadline=INVALID', 'deadline=',
        'sort=NEWEST&sort=DEADLINE', 'submissionStatus=PREPARING&submissionStatus=SUBMITTED',
        'deadline=TODAY&deadline=SOON', 'page=0&page=1', 'size=20&size=10',
        'page=-1', 'page=2147483648', 'size=0', 'size=101', 'size=1.5',
        'page=%2B1', 'page=1e2', 'unknown=value', 'now=2026-12-21T00:00:00Z',
    ]:
        expect('/api/applications?' + query, 400)
    print(f'{checks} application-list HTTP conditions passed; no login or application writes.')


if __name__ == '__main__':
    main()
