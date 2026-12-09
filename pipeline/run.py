import sys
import time
from datetime import date, timedelta

from carbon import fetch_carbon_day, utc_bounds
from elexon import fetch_fuel_day
from store import connect, replace_rows

MAP_REGIONS_PLUS_GB = 15
NON_INT_FUELS = 10


def load_day(con, day):
    carbon = fetch_carbon_day(day)
    generation, flows = fetch_fuel_day(day)

    n_carbon = replace_rows(con, "carbon_regional", carbon)
    n_gen = replace_rows(con, "generation", generation)
    n_flows = replace_rows(con, "interconnector_flows", flows)

    start_utc, end_utc = utc_bounds(day)
    periods = int((end_utc - start_utc).total_seconds() // 1800)

    print(f"{day}: {periods} periods | carbon {n_carbon} | generation {n_gen} | flows {n_flows}")

    if n_carbon != periods * MAP_REGIONS_PLUS_GB:
        print(f"  warning: expected {periods * MAP_REGIONS_PLUS_GB} carbon rows")
    if n_gen != periods * NON_INT_FUELS:
        print(f"  warning: expected {periods * NON_INT_FUELS} generation rows")


def main():
    if len(sys.argv) not in (2, 3):
        print("usage: python pipeline/run.py START_DATE [END_DATE]")
        sys.exit(1)

    start = date.fromisoformat(sys.argv[1])
    end = date.fromisoformat(sys.argv[2]) if len(sys.argv) == 3 else start

    con = connect()
    day = start
    while day <= end:
        load_day(con, day)
        day += timedelta(days=1)
        time.sleep(1)


if __name__ == "__main__":
    main()