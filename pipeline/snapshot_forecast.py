import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

from carbon import utc_bounds
from fetch import get_json

ROOT = Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / "forecasts"
API = "https://api.carbonintensity.org.uk"
UK = ZoneInfo("Europe/London")
HEADERS = {"Accept": "application/json"}


def snapshot(target):
    start, end = utc_bounds(target)
    s = start.strftime("%Y-%m-%dT%H:%MZ")
    e = end.strftime("%Y-%m-%dT%H:%MZ")

    regional = []
    for period in get_json(f"{API}/regional/intensity/{s}/{e}", headers=HEADERS)["data"]:
        if period["from"] < s:
            continue
        for region in period["regions"]:
            rid = region["regionid"]
            if rid > 14 and rid != 18:
                continue
            mix = {m["fuel"]: m["perc"] for m in region["generationmix"]}
            regional.append({
                "from": period["from"],
                "region_id": rid,
                "intensity": region["intensity"]["forecast"],
                "wind": mix.get("wind"),
                "solar": mix.get("solar"),
                "gas": mix.get("gas"),
            })

    national = []
    for period in get_json(f"{API}/intensity/{s}/{e}", headers=HEADERS)["data"]:
        if period["from"] < s:
            continue
        national.append({"from": period["from"], "forecast": period["intensity"]["forecast"]})

    return {
        "target_date": target.isoformat(),
        "captured_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "regional": regional,
        "national": national,
    }


def main():
    if len(sys.argv) == 2:
        target = date.fromisoformat(sys.argv[1])
    else:
        target = datetime.now(UK).date() + timedelta(days=1)

    path = OUT_DIR / f"{target.isoformat()}.json"
    if path.exists():
        print(f"{path.name} already saved, keeping the first capture")
        return

    data = snapshot(target)
    OUT_DIR.mkdir(exist_ok=True)
    path.write_text(json.dumps(data, indent=1))
    print(f"saved {path.name}: {len(data['regional'])} regional rows, {len(data['national'])} national periods")


if __name__ == "__main__":
    main()