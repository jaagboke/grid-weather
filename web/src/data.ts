import type { Day, Frame, Interconnector, RegionState } from "./types";

// The browser builds each day's frames itself, straight from the public APIs.
// Same logic as pipeline/frames.py, so the Python pipeline is only needed for analysis.

const CARBON_API = "https://api.carbonintensity.org.uk/regional/intensity";
const ELEXON_API = import.meta.env.VITE_ELEXON_API ?? "https://data.elexon.co.uk/bmrs/api/v1";

const GB_REGION = 18;
const LAST_MAP_REGION = 14;
const IDLE_MW = 50;

const FUEL_GROUPS: Record<string, string> = {
  CCGT: "gas", OCGT: "gas", WIND: "wind", NUCLEAR: "nuclear", BIOMASS: "biomass",
  NPSHYD: "hydro", PS: "pumped_storage", COAL: "coal", OIL: "other", OTHER: "other",
};

const INTERCONNECTOR_COUNTRY: Record<string, string> = {
  INTFR: "France", INTIFA2: "France", INTELEC: "France",
  INTNED: "Netherlands", INTNEM: "Belgium", INTNSL: "Norway", INTVKL: "Denmark",
  INTIRL: "Northern Ireland", INTEW: "Ireland", INTGRNL: "Ireland",
};

export interface RawCarbonPeriod {
  from: string;
  regions: {
    regionid: number;
    shortname: string;
    intensity: { forecast: number };
    generationmix: { fuel: string; perc: number }[];
  }[];
}

export interface RawFuelRow {
  startTime: string;
  fuelType: string;
  generation: number;
}

// ---------- UK time ----------

const londonParts = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function partsOf(ms: number): Record<string, string> {
  return Object.fromEntries(londonParts.formatToParts(new Date(ms)).map((p) => [p.type, p.value]));
}

function londonOffsetMinutes(utcMs: number): number {
  const p = partsOf(utcMs);
  const asIfUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return Math.round((asIfUtc - utcMs) / 60000);
}

// UK midnight to midnight, as UTC milliseconds. Clocks change at 01:00 UTC,
// so the offset at UTC midnight is always the one in force at UK midnight.
export function ukDayBounds(isoDate: string): [number, number] {
  const [y, m, d] = isoDate.split("-").map(Number);
  const start = Date.UTC(y, m - 1, d);
  const end = Date.UTC(y, m - 1, d + 1);
  return [start - londonOffsetMinutes(start) * 60000, end - londonOffsetMinutes(end) * 60000];
}

export function ukDate(ms = Date.now()): string {
  const p = partsOf(ms);
  return `${p.year}-${p.month}-${p.day}`;
}

export function ukClock(ms: number): string {
  const p = partsOf(ms);
  return `${p.hour}:${p.minute}`;
}

// ---------- building frames ----------

export function buildDay(
  isoDate: string,
  carbon: RawCarbonPeriod[],
  fuel: RawFuelRow[],
  nowMs = Date.now(),
  forecast = false,
): Day {
  const [start, end] = ukDayBounds(isoDate);

  const generation = new Map<number, Record<string, number>>();
  const flows = new Map<number, Map<string, number>>();

  for (const row of fuel) {
    const t = Date.parse(row.startTime);
    if (row.fuelType.startsWith("INT")) {
      const country = INTERCONNECTOR_COUNTRY[row.fuelType] ?? row.fuelType;
      const byCountry = flows.get(t) ?? new Map<string, number>();
      byCountry.set(country, (byCountry.get(country) ?? 0) + row.generation);
      flows.set(t, byCountry);
    } else {
      const group = FUEL_GROUPS[row.fuelType] ?? "other";
      const totals = generation.get(t) ?? {};
      totals[group] = (totals[group] ?? 0) + row.generation;
      generation.set(t, totals);
    }
  }

  const regionNames: Record<string, string> = {};
  const frames: Frame[] = [];

  for (const period of carbon) {
    const t = Date.parse(period.from);
    if (t < start || t >= end || (!forecast && t > nowMs)) continue;

    const regions: Record<string, RegionState> = {};
    let gb: RegionState | null = null;

    for (const r of period.regions) {
      const state: RegionState = {
        intensity: r.intensity.forecast,
        mix: Object.fromEntries(r.generationmix.map((m) => [m.fuel, m.perc])),
      };
      if (r.regionid === GB_REGION) {
        gb = state;
      } else if (r.regionid >= 1 && r.regionid <= LAST_MAP_REGION) {
        regions[String(r.regionid)] = state;
        regionNames[String(r.regionid)] = r.shortname;
      }
    }

    const totals = generation.get(t) ?? {};
    const generation_gw = Object.fromEntries(
      Object.entries(totals).map(([fuelName, mw]) => [fuelName, Math.round(mw / 10) / 100]),
    );

    const interconnectors: Interconnector[] = [...(flows.get(t) ?? new Map<string, number>())].map(
      ([country, mw]) => ({
        country,
        flow_mw: mw,
        state: Math.abs(mw) < IDLE_MW ? "idle" : mw > 0 ? "import" : "export",
      }),
    );

    frames.push({ t: new Date(t).toISOString(), local: ukClock(t), regions, gb, generation_gw, interconnectors });
  }

  frames.sort((a, b) => a.t.localeCompare(b.t));

  // Elexon publishes a little later than NESO, so the newest half-hour of a live day
  // can be missing its generation data. Drop it until it arrives.
  while (!forecast && frames.length > 1 && Object.keys(frames[frames.length - 1].generation_gw).length === 0) {
    frames.pop();
  }

  return { date: isoDate, periods: frames.length, region_names: regionNames, frames, forecast };
}

// ---------- fetching ----------

const stamp = (ms: number) => new Date(ms).toISOString().slice(0, 16) + "Z";

async function getJson(url: string) {
  const resp = await fetch(url, { headers: { Accept: "application/json" } });
  const host = new URL(url, location.href).host || url;
  if (!resp.ok) throw new Error(`${host} returned ${resp.status}`);
  const text = await resp.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${host} sent back a web page instead of data (${url})`);
  }
}

export async function loadRegions(): Promise<GeoJSON.FeatureCollection> {
  const resp = await fetch("/regions.geojson");
  const text = await resp.text();
  if (!resp.ok || text.trimStart().startsWith("<")) {
    throw new Error("public/regions.geojson is missing - regenerate it with mapshaper (see HOW-TO-INSTALL.md)");
  }
  return JSON.parse(text);
}

export async function loadDay(isoDate: string, nowMs = Date.now()): Promise<Day> {
  const [start, end] = ukDayBounds(isoDate);
  const carbonUrl = `${CARBON_API}/${stamp(start)}/${stamp(end)}`;
  const fuelUrl = `${ELEXON_API}/datasets/FUELHH?settlementDateFrom=${isoDate}&settlementDateTo=${isoDate}&format=json`;

  const [carbonBody, fuelBody] = await Promise.all([getJson(carbonUrl), getJson(fuelUrl)]);
  const fuelRows: RawFuelRow[] = Array.isArray(fuelBody) ? fuelBody : (fuelBody.data ?? []);
  return buildDay(isoDate, carbonBody.data ?? [], fuelRows, nowMs);
}

// Tomorrow: NESO's regional carbon forecast only. Elexon has no fuel-by-fuel or
// interconnector forecast, so those parts of the screen use NESO's forecast mix instead.
export async function loadForecastDay(isoDate: string): Promise<Day> {
  const [start, end] = ukDayBounds(isoDate);
  const body = await getJson(`${CARBON_API}/${stamp(start)}/${stamp(end)}`);
  return buildDay(isoDate, body.data ?? [], [], Date.now(), true);
}
