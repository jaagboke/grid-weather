import * as d3 from "d3";
import { carbonTint } from "./colours";
import type { Frame } from "./types";

const ICONS: Record<string, string> = {
  wind: '<svg viewBox="0 0 24 24" stroke="#3b82f6" aria-hidden="true"><path d="M12 12v10M12 12 7 4M12 12l8 3M12 12l-8 3"/></svg>',
  solar:
    '<svg viewBox="0 0 24 24" stroke="#eab308" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5 19 19M5 19l1.5-1.5M17.5 6.5 19 5"/></svg>',
  gas: '<svg viewBox="0 0 24 24" stroke="#ea580c" aria-hidden="true"><path d="M12 3c3 4 5 6 5 10a5 5 0 0 1-10 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 1-9z"/></svg>',
  nuclear:
    '<svg viewBox="0 0 24 24" stroke="#8b5cf6" aria-hidden="true"><circle cx="12" cy="12" r="2"/><ellipse cx="12" cy="12" rx="9" ry="3.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" transform="rotate(-60 12 12)"/></svg>',
};

const LABELS: Record<string, string> = {
  wind: "Windy",
  solar: "Sunny",
  gas: "Gas-heavy",
  nuclear: "Nuclear-led",
};

const gw = (value: number | undefined) => (value === undefined ? "–" : `${value.toFixed(1)} GW`);

export function updateNow(frame: Frame) {
  d3.select("#gb-intensity").text(frame.gb ? frame.gb.intensity : "–");

  const netMw = frame.interconnectors.reduce((sum, ic) => sum + ic.flow_mw, 0);
  const rows: [string, string][] = [
    ["Wind", gw(frame.generation_gw.wind)],
    ["Gas", gw(frame.generation_gw.gas)],
    ["Nuclear", gw(frame.generation_gw.nuclear)],
    ["Biomass", gw(frame.generation_gw.biomass)],
    ["Solar (est.)", `${Math.round(frame.gb?.mix.solar ?? 0)}%`],
    [netMw >= 0 ? "Net imports" : "Net exports", frame.interconnectors.length ? gw(Math.abs(netMw) / 1000) : "–"],
  ];

  const list = d3.select("#now-list");
  list.selectAll("*").remove();
  for (const [label, value] of rows) {
    list.append("dt").text(label);
    list.append("dd").text(value);
  }
}

function dominantSource(frame: Frame): string {
  const mix = frame.gb?.mix ?? {};
  return ["wind", "solar", "gas", "nuclear"].reduce((best, fuel) => ((mix[fuel] ?? 0) > (mix[best] ?? 0) ? fuel : best));
}

export function buildStrip(frames: Frame[], onPick: (index: number) => void) {
  const wanted = ["00:00", "03:00", "06:00", "09:00", "12:00", "15:00", "18:00", "21:00"];
  const slots = wanted
    .map((time) => frames.findIndex((f) => f.local === time))
    .filter((index) => index >= 0);

  const strip = d3.select("#strip");
  strip.selectAll("*").remove();

  const buttons = strip
    .selectAll<HTMLButtonElement, number>("button")
    .data(slots)
    .join("button")
    .attr("class", "slot")
    .attr("type", "button")
    .on("click", (_event, index) => onPick(index));

  buttons.append("span").attr("class", "slot-time").text((i) => frames[i].local);
  buttons.append("span").html((i) => ICONS[dominantSource(frames[i])]);
  buttons.append("span").attr("class", "slot-label").text((i) => LABELS[dominantSource(frames[i])]);
  buttons
    .append("span")
    .attr("class", "slot-chip")
    .style("background", (i) => carbonTint(frames[i].gb?.intensity ?? 0))
    .text((i) => `${frames[i].gb?.intensity ?? "–"} g`);

  return function highlight(currentIndex: number) {
    let active = -1;
    for (const index of slots) if (index <= currentIndex) active = index;
    buttons.classed("current", (index) => index === active);
  };
}
