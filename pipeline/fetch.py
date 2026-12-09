import time
import requests

RETRY_STATUS = {429, 500, 502, 503, 504}


def get_json(url, params=None, headers=None, attempts=4):
    for attempt in range(1, attempts + 1):
        try:
            resp = requests.get(url, params=params, headers=headers, timeout=30)
            if resp.status_code in RETRY_STATUS:
                raise requests.HTTPError(f"status {resp.status_code}")
            resp.raise_for_status()
            return resp.json()
        except (requests.Timeout, requests.ConnectionError, requests.HTTPError) as err:
            if attempt == attempts:
                raise
            wait = 2 ** attempt
            print(f"  retry {attempt}/{attempts - 1} in {wait}s ({err})")
            time.sleep(wait)