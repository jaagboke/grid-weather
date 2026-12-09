import requests
from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

UK = ZoneInfo("Europe/London")
UTC = ZoneInfo("UTC")
API = "https://api.carbonintensity.org.uk/regional/intensity"
MAP_REGIONS = range(1, 15)
GB_REGION = 18

def utc_bounds(day):
    start = datetime.combine(day, time(0), tzinfo=UK).astimezone(UTC)
    end = datetime.combine(day + timedelta(days=1), time(0), tzinfo=UK).astimezone(UTC)
    return start, end

def fetch_carbon_day(day):
    start_utc, end_utc = utc_bounds(day)
    start = start_utc.strftime("%Y-%m-%dT%H:%MZ")
    end = end_utc.strftime("%Y-%m-%dT%H:%MZ")

    resp = requests.get(f"{API}/{start}/{end}", headers={"Accept": "application/json"}, timeout=30)
    resp.raise_for_status()

    rows = []
    for period in resp.json()["data"]:
        if period["from"] < start:
            continue
        for region in period["regions"]:
            rid = region["regionid"]
            if rid not in MAP_REGIONS and rid != GB_REGION:
                continue
            row = {
                "period_start": period["from"],
                "region_id": rid,
                "region_name": region["shortname"],
                "intensity": region["intensity"]["forecast"],
            }
            for item in region["generationmix"]:
                row[f"pct_{item['fuel']}"] = item["perc"]
            rows.append(row)
    return rows


if __name__ == "__main__":
    rows = fetch_carbon_day(date(2025, 1, 24))
    print(len(rows), "rows")
    print(rows[0])