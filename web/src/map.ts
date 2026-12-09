import * as d3 from "d3";
import { carbonColour, NO_DATA } from "./colours";
import type { Frame, Interconnector } from "./types";

// Stage is 1600 x 900 SVG units. Britain sits in the middle; overlays use the edges.
const MAP_EXTENT: [[number, number], [number, number]] = [[560, 30], [1040, 790]];

// Where each country's cables land in GB (British National Grid metres),
// and where its arrow starts out at sea, as a pixel offset from the landing point.
const LINKS: Record<string, { landfall: [number, number]; dx: number; dy: number }> = {
  Norway: { landfall: [432000, 582000], dx: 230, dy: -70 },
  Denmark: { landfall: [555000, 380000], dx: 230, dy: -20 },
  Netherlands: { landfall: [589000, 178000], dx: 230, dy: -50 },
  Belgium: { landfall: [634000, 162000], dx: 230, dy: 10 },
  France: { landfall: [612000, 138000], dx: 190, dy: 70 },
  "Northern Ireland": { landfall: [212000, 580000], dx: -200, dy: 10 },
  Ireland: { landfall: [306000, 383000], dx: -240, dy: 30 },
};

const WIND_STREAKS = [
  "M300 190 C380 160 460 170 560 220",
  "M260 300 C350 270 440 280 540 330",
  "M300 410 C390 385 470 395 560 440",
  "M240 520 C330 500 420 510 520 550",
  "M320 620 C400 600 470 610 560 650",
  "M380 120 C450 100 510 110 590 150",
];

const flowWidth = d3.scaleSqrt().domain([0, 3000]).range([2, 13]).clamp(true);

function regionKey(feature: GeoJSON.Feature): string {
  return String(feature.properties!.region_id);
}

export function createMap(svgEl: SVGSVGElement, regions: GeoJSON.FeatureCollection) {
  const svg = d3.select(svgEl);
  const projection = d3.geoIdentity().reflectY(true).fitExtent(MAP_EXTENT, regions);
  const path = d3.geoPath(projection);

  svg
    .append("defs")
    .append("marker")
    .attr("id", "arrowhead")
    .attr("viewBox", "0 0 10 10")
    .attr("refX", 6)
    .attr("refY", 5)
    .attr("markerWidth", 22)
    .attr("markerHeight", 22)
    .attr("markerUnits", "userSpaceOnUse")
    .attr("orient", "auto")
    .append("path")
    .attr("d", "M0 0 L10 5 L0 10 Z")
    .attr("fill", "#f8fafc");

  // wind streaks over the sea to the west
  const wind = svg.append("g").attr("class", "wind");
  wind
    .selectAll("path")
    .data(WIND_STREAKS)
    .join("path")
    .attr("class", "wind-streak")
    .attr("d", (d) => d)
    .attr("stroke-width", 4);
  const windLabel = wind.append("text").attr("class", "wind-label").attr("x", 250).attr("y", 720);

  // regions
  const regionPaths = svg
    .append("g")
    .selectAll<SVGPathElement, GeoJSON.Feature>("path")
    .data(regions.features)
    .join("path")
    .attr("class", "region")
    .attr("d", path)
    .attr("fill", NO_DATA);
  regionPaths.append("title");

  // interconnectors
  const linkLayer = svg.append("g");
  const linkGroups = linkLayer
    .selectAll<SVGGElement, string>("g")
    .data(Object.keys(LINKS))
    .join("g");

  const ends = new Map<string, { land: [number, number]; sea: [number, number] }>();
  for (const [country, link] of Object.entries(LINKS)) {
    const land = projection(link.landfall) as [number, number];
    ends.set(country, { land, sea: [land[0] + link.dx, land[1] + link.dy] });
  }

  const linkLines = linkGroups.append("path").attr("class", "link-line");
  const linkLabels = linkGroups
    .append("text")
    .attr("class", "link-label")
    .attr("x", (c) => ends.get(c)!.sea[0] + (LINKS[c].dx > 0 ? 10 : -10))
    .attr("y", (c) => ends.get(c)!.sea[1])
    .attr("text-anchor", (c) => (LINKS[c].dx > 0 ? "start" : "end"))
    .text((c) => c);
  const linkSubs = linkGroups
    .append("text")
    .attr("class", "link-sub")
    .attr("x", (c) => ends.get(c)!.sea[0] + (LINKS[c].dx > 0 ? 10 : -10))
    .attr("y", (c) => ends.get(c)!.sea[1] + 20)
    .attr("text-anchor", (c) => (LINKS[c].dx > 0 ? "start" : "end"));

  function update(frame: Frame, durationMs: number) {
    const fill = (d: GeoJSON.Feature) => {
      const region = frame.regions[regionKey(d)];
      return region ? carbonColour(region.intensity) : NO_DATA;
    };

    // d3.transition() and d3.interrupt() are called directly (not as selection methods)
    // so the production build doesn't tree-shake d3-transition away.
    if (durationMs > 0) {
      const t = d3.transition().duration(durationMs).ease(d3.easeLinear);
      regionPaths.transition(t).attr("fill", fill);
    } else {
      regionPaths.each(function () {
        d3.interrupt(this);
      });
      regionPaths.attr("fill", fill);
    }

    regionPaths.select("title").text((d) => {
      const region = frame.regions[regionKey(d)];
      return `${d.properties!.area}: ${region ? region.intensity : "no data"} g/kWh`;
    });

    // wind: stronger output = more visible, faster streaks.
    // Forecast days have no GW figures, so use NESO's forecast wind share instead.
    const windGw = frame.generation_gw.wind;
    const windShare = frame.gb?.mix.wind ?? 0;
    const strength = windGw !== undefined ? Math.min(windGw / 15, 1) : Math.min(windShare / 50, 1);
    wind
      .style("opacity", 0.15 + 0.85 * strength)
      .style("--wind-speed", `${(6 - 4.5 * strength).toFixed(2)}s`);
    windLabel.text(windGw !== undefined ? `Wind ${windGw.toFixed(1)} GW` : `Wind ${Math.round(windShare)}% (forecast)`);

    linkLayer.style("display", frame.interconnectors.length ? "inline" : "none");

    // interconnectors, merged by country
    const byCountry = new Map<string, Interconnector>();
    for (const ic of frame.interconnectors) byCountry.set(ic.country, ic);

    linkLines
      .attr("d", (c) => {
        const e = ends.get(c)!;
        const ic = byCountry.get(c);
        const [from, to] = ic && ic.state === "export" ? [e.land, e.sea] : [e.sea, e.land];
        return `M${from[0]} ${from[1]} L${to[0]} ${to[1]}`;
      })
      .attr("class", (c) => `link-line ${byCountry.get(c)?.state ?? "idle"}`)
      .attr("stroke-width", (c) => {
        const ic = byCountry.get(c);
        return ic && ic.state !== "idle" ? flowWidth(Math.abs(ic.flow_mw)) : 2;
      })
      .attr("marker-end", (c) => {
        const ic = byCountry.get(c);
        return ic && ic.state !== "idle" ? "url(#arrowhead)" : null;
      });

    linkLabels.style("opacity", (c) => (byCountry.get(c)?.state === "idle" || !byCountry.has(c) ? 0.55 : 1));

    linkSubs.text((c) => {
      const ic = byCountry.get(c);
      if (!ic) return "no data";
      if (ic.state === "idle") return "idle";
      return `${d3.format(",")(Math.abs(ic.flow_mw))} MW ${ic.state}`;
    });
  }

  return { update };
}
