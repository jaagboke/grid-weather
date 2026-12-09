import requests

API = "https://data.elexon.co.uk/bmrs/api/v1/datasets/FUELHH"

INTERCONNECTORS = {
    "INTFR": ("IFA", "France"),
    "INTIFA2": ("IFA2", "France"),
    "INTELEC": ("ElecLink", "France"),
    "INTNED": ("BritNed", "Netherlands"),
    "INTNEM": ("Nemo", "Belgium"),
    "INTNSL": ("North Sea Link", "Norway"),
    "INTVKL": ("Viking", "Denmark"),
    "INTIRL": ("Moyle", "Northern Ireland"),
    "INTEW": ("East West", "Ireland"),
    "INTGRNL": ("Greenlink", "Ireland"),
}


def fetch_fuel_day(day):
    params = {
        "settlementDateFrom": day.isoformat(),
        "settlementDateTo": day.isoformat(),
        "format": "json",
    }
    resp = requests.get(API, params=params, timeout=30)
    resp.raise_for_status()
    body = resp.json()
    records = body["data"] if isinstance(body, dict) else body

    generation = []
    flows = []
    unknown = set()

    for r in records:
        code = r["fuelType"]
        if code.startswith("INT"):
            name, country = INTERCONNECTORS.get(code, (code, "Unknown"))
            if country == "Unknown":
                unknown.add(code)
            flows.append({
                "period_start": r["startTime"],
                "code": code,
                "name": name,
                "country": country,
                "flow_mw": r["generation"],
            })
        else:
            generation.append({
                "period_start": r["startTime"],
                "fuel": code,
                "generation_mw": r["generation"],
            })

    if unknown:
        print("warning: unknown interconnectors:", sorted(unknown))

    return generation, flows


if __name__ == "__main__":
    from datetime import date

    generation, flows = fetch_fuel_day(date(2025, 1, 24))
    print(len(generation), "generation rows")
    print(len(flows), "flow rows")

    evening = [f for f in flows if f["period_start"].startswith("2025-01-24T17:30")]
    for f in sorted(evening, key=lambda f: f["flow_mw"]):
        direction = "export" if f["flow_mw"] < 0 else "import"
        print(f"  {f['country']:17} {f['name']:15} {f['flow_mw']:>6} MW  {direction}")