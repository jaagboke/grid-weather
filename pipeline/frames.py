import json
import sys
from datetime import date
from pathlib import Path
from datetime import date, timedelta

from carbon import utc_bounds
from store import connect

OUT_DIR = Path(__file__).resolve().parent.parent / "web" / "public" / "frames"

FUEL_GROUPS = {
    "CCGT": "gas", "OCGT": "gas", "WIND": "wind", "NUCLEAR": "nuclear",
    "BIOMASS": "biomass", "NPSHYD": "hydro", "PS": "pumped_storage",
    "COAL": "coal", "OIL": "other", "OTHER": "other",
}
PCT_COLS = ["pct_biomass", "pct_coal", "pct_imports", "pct_gas", "pct_nuclear",
            "pct_other", "pct_hydro", "pct_solar", "pct_wind"]
GB_REGION = 18
IDLE_MW = 50


def build_day(con, day):
    start, end = utc_bounds(day)
    window = [start, end]

    carbon = con.execute("""
        SELECT * FROM carbon_regional
        WHERE period_start >= ? AND period_start < ?
        ORDER BY period_start, region_id
    """, window).df()

    gen = con.execute("""
        SELECT period_start, fuel, generation_mw FROM generation
        WHERE period_start >= ? AND period_start < ?
    """, window).df()
    gen["group"] = gen["fuel"].map(FUEL_GROUPS).fillna("other")

    flows = con.execute("""
        SELECT period_start, country, sum(flow_mw) AS flow_mw
        FROM interconnector_flows
        WHERE period_start >= ? AND period_start < ?
        GROUP BY period_start, country
    """, window).df()

    region_names = {
        int(r.region_id): r.region_name
        for r in carbon.drop_duplicates("region_id").itertuples()
        if r.region_id != GB_REGION
    }

    frames = []
    for ts, regions in carbon.groupby("period_start"):
        frame = {
            "t": ts.isoformat(),
            "local": ts.tz_convert("Europe/London").strftime("%H:%M"),
            "regions": {},
            "gb": None,
            "generation_gw": {},
            "interconnectors": [],
        }

        for r in regions.itertuples():
            entry = {
                "intensity": int(r.intensity),
                "mix": {col[4:]: float(getattr(r, col)) for col in PCT_COLS},
            }
            if r.region_id == GB_REGION:
                frame["gb"] = entry
            else:
                frame["regions"][str(r.region_id)] = entry

        totals = gen[gen["period_start"] == ts].groupby("group")["generation_mw"].sum()
        if totals.empty:
            print(f"  warning: no generation data for {ts}")
        frame["generation_gw"] = {fuel: round(mw / 1000, 2) for fuel, mw in totals.items()}

        for r in flows[flows["period_start"] == ts].itertuples():
            mw = int(r.flow_mw)
            if abs(mw) < IDLE_MW:
                state = "idle"
            elif mw > 0:
                state = "import"
            else:
                state = "export"
            frame["interconnectors"].append({"country": r.country, "flow_mw": mw, "state": state})

        frames.append(frame)

    return {
        "date": day.isoformat(),
        "periods": len(frames),
        "region_names": region_names,
        "frames": frames,
    }


def write_index():
    days = sorted(p.stem for p in OUT_DIR.glob("*.json") if p.stem != "index")
    (OUT_DIR / "index.json").write_text(json.dumps({"days": days}))
    return days


def main():
    start = date.fromisoformat(sys.argv[1])
    end = date.fromisoformat(sys.argv[2]) if len(sys.argv) == 3 else start

    con = connect()
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    day = start
    while day <= end:
        result = build_day(con, day)
        if result["periods"] == 0:
            print(f"{day}: nothing in the database, skipped (run run.py for it first)")
        else:
            path = OUT_DIR / f"{day.isoformat()}.json"
            path.write_text(json.dumps(result))
            print(f"{day}: {result['periods']} frames")
        day += timedelta(days=1)

    days = write_index()
    print(f"index.json: {len(days)} days, {days[0]} to {days[-1]}")
if __name__ == "__main__":
    main()