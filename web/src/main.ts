import * as d3 from "d3";
import "./style.css";

interface RegionState {
  intensity: number;
  mix: Record<string, number>;
}

interface Frame {
  t: string;
  local: string;
  regions: Record<string, RegionState>;
  gb: RegionState;
  generation_gw: Record<string, number>;
  interconnectors: { country: string; flow_mw: number; state: string }[];
}

interface Day {
  date: string;
  periods: number;
  region_names: Record<string, string>;
  frames: Frame[];
}

const WIDTH = 600;
const HEIGHT = 800;

const carbonColour = d3
  .scaleLinear<string>()
  .domain([0, 100, 200, 300])
  .range(["#16a34a", "#a3e635", "#f97316", "#dc2626"])
  .clamp(true);

async function main() {
  const [regions, day] = await Promise.all([
    d3.json<GeoJSON.FeatureCollection>("/regions.geojson"),
    d3.json<Day>("/frames/2025-01-24.json"),
  ]);
  if (!regions || !day) throw new Error("failed to load data");

  const projection = d3.geoIdentity().reflectY(true).fitSize([WIDTH, HEIGHT], regions);
  const path = d3.geoPath(projection);

  const frame = day.frames.find((f) => f.local === "17:30")!;

  const svg = d3
    .select("#map")
    .append("svg")
    .attr("viewBox", `0 0 ${WIDTH} ${HEIGHT}`);

  svg
    .selectAll("path")
    .data(regions.features)
    .join("path")
    .attr("d", path)
    .attr("fill", (d) => carbonColour(frame.regions[String(d.properties!.region_id)].intensity))
    .attr("stroke", "#0c2340")
    .attr("stroke-width", 1)
    .append("title")
    .text((d) => {
      const id = String(d.properties!.region_id);
      return `${d.properties!.area}: ${frame.regions[id].intensity} g/kWh`;
    });

  const dateLabel = new Date(`${day.date}T12:00:00Z`)
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .toUpperCase();

  d3.select("#date").text(dateLabel);
  d3.select("#clock").text(frame.local);
}

main();