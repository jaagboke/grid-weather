import duckdb
import pandas as pd
from pathlib import Path

DB_PATH = Path(__file__).resolve().parent.parent / "data" / "grid.duckdb"

SCHEMA = """
CREATE TABLE IF NOT EXISTS carbon_regional (
    period_start TIMESTAMPTZ,
    region_id INTEGER,
    region_name VARCHAR,
    intensity INTEGER,
    pct_biomass DOUBLE, pct_coal DOUBLE, pct_imports DOUBLE,
    pct_gas DOUBLE, pct_nuclear DOUBLE, pct_other DOUBLE,
    pct_hydro DOUBLE, pct_solar DOUBLE, pct_wind DOUBLE,
    PRIMARY KEY (period_start, region_id)
);
CREATE TABLE IF NOT EXISTS generation (
    period_start TIMESTAMPTZ,
    fuel VARCHAR,
    generation_mw INTEGER,
    PRIMARY KEY (period_start, fuel)
);
CREATE TABLE IF NOT EXISTS interconnector_flows (
    period_start TIMESTAMPTZ,
    code VARCHAR,
    name VARCHAR,
    country VARCHAR,
    flow_mw INTEGER,
    PRIMARY KEY (period_start, code)
);
"""


def connect():
    DB_PATH.parent.mkdir(exist_ok=True)
    con = duckdb.connect(str(DB_PATH))
    con.execute("SET TimeZone = 'UTC'")
    con.execute(SCHEMA)
    return con


def replace_rows(con, table, rows):
    if not rows:
        return 0

    df = pd.DataFrame(rows)
    df["period_start"] = pd.to_datetime(df["period_start"], utc=True)
    start = df["period_start"].min().to_pydatetime()
    end = df["period_start"].max().to_pydatetime()
    cols = ", ".join(df.columns)

    con.execute("BEGIN")
    try:
        con.execute(f"DELETE FROM {table} WHERE period_start BETWEEN ? AND ?", [start, end])
        con.register("incoming", df)
        con.execute(f"INSERT INTO {table} ({cols}) SELECT {cols} FROM incoming")
        con.unregister("incoming")
        con.execute("COMMIT")
    except Exception:
        con.execute("ROLLBACK")
        raise

    return len(df)


if __name__ == "__main__":
    from datetime import date
    from carbon import fetch_carbon_day
    from elexon import fetch_fuel_day

    day = date(2025, 1, 24)
    con = connect()

    generation, flows = fetch_fuel_day(day)
    print("carbon:", replace_rows(con, "carbon_regional", fetch_carbon_day(day)))
    print("generation:", replace_rows(con, "generation", generation))
    print("flows:", replace_rows(con, "interconnector_flows", flows))
    print()

    for table in ["carbon_regional", "generation", "interconnector_flows"]:
        count = con.execute(f"SELECT count(*) FROM {table}").fetchone()[0]
        print(f"{table}: {count} rows in db")