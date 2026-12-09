import requests
from collections import Counter

url = "https://data.elexon.co.uk/bmrs/api/v1/datasets/FUELHH"
params = {
    "settlementDateFrom": "2025-01-24",
    "settlementDateTo": "2025-01-24",
    "format": "json",
}

resp = requests.get(url, params=params, timeout=30)
resp.raise_for_status()
body = resp.json()
rows = body["data"] if isinstance(body, dict) else body

print("rows:", len(rows))
print("first row:", rows[0])
print()

fuels = Counter(r["fuelType"] for r in rows)
print("fuel types:", sorted(fuels))

periods = sorted({r["settlementPeriod"] for r in rows})
print("periods:", periods[0], "to", periods[-1], "count", len(periods))
print()

print("settlement period 36 (17:30-18:00):")
evening = [r for r in rows if r["settlementPeriod"] == 36]
for r in sorted(evening, key=lambda r: -r["generation"]):
    print(f"  {r['fuelType']:10} {r['generation']}")