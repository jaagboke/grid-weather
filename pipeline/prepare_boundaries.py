import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "raw" / "dno_licence_areas.geojson"
OUT = ROOT / "data" / "interim" / "regions_tagged.geojson"
FRAMES = ROOT / "web" / "public" / "frames" / "2025-01-24.json"

# DNO licence area ID (MPAN distributor ID) -> Carbon Intensity API region ID
LICENCE_TO_REGION = {
    17: 1, 18: 2, 16: 3, 15: 4, 23: 5, 13: 6, 21: 7,
    14: 8, 11: 9, 10: 10, 22: 11, 20: 12, 12: 13, 19: 14,
}

gj = json.loads(SRC.read_text())

for f in gj["features"]:
    p = f["properties"]
    f["properties"] = {
        "region_id": LICENCE_TO_REGION[p["ID"]],
        "licence_id": p["ID"],
        "area": p["Area"],
        "dno": p["DNO"],
    }

region_ids = sorted(f["properties"]["region_id"] for f in gj["features"])
assert region_ids == list(range(1, 15)), f"region ids wrong: {region_ids}"

OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(gj))
print("wrote", OUT.relative_to(ROOT))
print()

api_names = json.loads(FRAMES.read_text())["region_names"]
for f in sorted(gj["features"], key=lambda f: f["properties"]["region_id"]):
    p = f["properties"]
    print(f"{p['region_id']:>2}  {api_names[str(p['region_id'])]:28} <- {p['area']} ({p['dno']})")