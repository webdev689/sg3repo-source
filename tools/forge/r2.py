"""R2, where the forge's renders live: objects named by the SHA-256 of their bytes, so a published object never changes
and is cached for good. Uploads use CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID, the repository's secrets; the
publisher imports this (publish.py)."""
import hashlib
import http.client
import os
import sys
import time
import urllib.error
import urllib.request

BUCKET = 'overlook-forge'
PUBLIC = 'https://pub-d12f498b9e8d40e7a180531f21e17c18.r2.dev/'


def fetch(method, url, data=None, kind='application/octet-stream', signed=False):
    """One HTTP request's answer: its status and bytes, a refusal included."""
    # Cloudflare refuses Python's own user agent, so the script names itself.
    headers = {'content-type': kind, 'user-agent': 'stargrim-publish'}
    request = urllib.request.Request(url, data=data, method=method, headers=headers)
    token = os.environ.get('CLOUDFLARE_API_TOKEN')
    if signed and token:
        request.add_header('authorization', f'Bearer {token}')
    try:
        # The wait is each read's or write's, not the whole upload's: a slow line still finishes.
        with urllib.request.urlopen(request, timeout=120) as answer:
            return answer.status, answer.read()
    except urllib.error.HTTPError as error:
        return error.code, error.read()
    except urllib.error.URLError as error:
        # No answer at all (no network, a bad host): status 0, and the reason, for the caller's refusal.
        return 0, str(error.reason).encode()
    except (OSError, http.client.HTTPException) as error:
        # A line dropped or timed out while the answer came (urlopen wraps only the sending): no answer either.
        return 0, repr(error).encode()


def api():
    """The bucket's objects' address on Cloudflare's API, for the account the secrets name."""
    account = os.environ.get('CLOUDFLARE_ACCOUNT_ID')
    if not account or not os.environ.get('CLOUDFLARE_API_TOKEN'):
        sys.exit('set CLOUDFLARE_API_TOKEN and CLOUDFLARE_ACCOUNT_ID to publish to R2')
    return f'https://api.cloudflare.com/client/v4/accounts/{account}/r2/buckets/{BUCKET}/objects/'


def put(data, folder, extension, kind):
    """Uploads bytes under their hash unless R2 already serves them; gives the key."""
    key = f'{folder}/{hashlib.sha256(data).hexdigest()}.{extension}'
    if fetch('HEAD', PUBLIC + key)[0] == 200:
        return key
    # Cloudflare answers a passing fault of its own with a 5xx, and too many uploads with a 429, each asking to try
    # again, as a dropped line answers none.
    for wait in (5, 20, 60, None):
        status, body = fetch('PUT', api() + key, data, kind, signed=True)
        if status == 200 or not (status in (0, 429) or status >= 500) or wait is None:
            break
        print(f'upload of {key} answered {status}; trying again in {wait} s', flush=True)
        time.sleep(wait)
    if status != 200:
        sys.exit(f'upload of {key} refused ({status}): {body[:300]!r}')
    print(f'uploaded {key} ({len(data) / 2 ** 20:.1f} MiB)', flush=True)
    return key


def served(key):
    """The status R2 serves `key` with: a passing fault, or an object not served yet, is asked again after a wait."""
    for wait in (5, 20, 60, None):
        status = fetch('HEAD', PUBLIC + key)[0]
        if status == 200 or wait is None:
            return status
        time.sleep(wait)
