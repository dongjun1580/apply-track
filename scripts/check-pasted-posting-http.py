"""Read-only checks for the local pasted-posting entry point."""
import argparse
import json
import urllib.error
import urllib.request


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--frontend-url', default='http://127.0.0.1:3000')
    args = parser.parse_args()
    checks = 0

    def expect(path, status):
        nonlocal checks
        try:
            response = urllib.request.urlopen(args.frontend_url.rstrip('/') + path, timeout=35)
        except urllib.error.HTTPError as error:
            response = error
        with response:
            body = response.read(1048577)
            assert response.status == status, (path, response.status, status)
        checks += 1
        print(f'PASS GET {path}: {status}', flush=True)
        return body

    html = expect('/applications/new', 200).decode('utf-8')
    assert 'id="pasted-posting-body"' in html
    assert 'id="pasted-posting-preview"' in html
    assert '공고 본문 붙여넣기' in html and 'id="companyName"' in html
    assert 'id="pasted-posting-apply"' not in html
    expect('/api/auth/session', 401)
    assert json.loads(expect('/api/health', 200)).get('status') == 'UP'
    print(f'{checks} pasted posting HTTP conditions passed; no login or business writes.')


if __name__ == '__main__':
    main()
