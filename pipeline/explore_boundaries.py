import json
from pathlib import Path

path = Path("data/raw/dno_licence_areas.geojson")
gj = json.loads(path.read_text())

print("file size:", round(path.stat().st_size / 1_000_000, 1), "MB")
print("crs:", gj.get("crs"))
print("features:", len(gj["features"]))
print()

for f in gj["features"]:
    print(f["properties"], "|", f["geometry"]["type"])

coords = gj["features"][0]["geometry"]["coordinates"]
while isinstance(coords[0], list):
    coords = coords[0]
print()
print("sample point:", coords)