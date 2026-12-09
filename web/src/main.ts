import * as d3 from "d3";
import "./style.css";
import { loadDay, loadForecastDay, loadRegions, ukClock, ukDate } from "./data";
import { createMap } from "./map";
import { buildStrip, greenestWindow, updateNow } from "./panel";
import { describe } from "./ticker";
import type { Frame } from "./types";

const LIVE_REFRESH_MS = 5 * 60 * 1000;

function formatDate(isoDate: string): string {
  return new Date(`${isoDate}T12:00:00Z`)
    .toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", year: "numeric" })
    .toUpperCase();
}

const DAY_MS = 24 * 60 * 60 * 1000;

function yesterday(): string {
  return ukDate(Date.now() - DAY_MS);
}

function tomorrow(): string {
  return ukDate(Date.now() + DAY_MS);
}

function showError(message: string) {
  const el = document.querySelector<HTMLParagraphElement>("#error")!;
  el.textContent = message;
  el.hidden = false;
}

async function showFamousDays() {
  let famous: { date: string; label: string }[] = [];
  try {
    famous = (await d3.json<{ date: string; label: string }[]>("/famous.json")) ?? [];
  } catch {
    return;
  }
  d3.select(".famous").attr("hidden", famous.length ? null : true);
  d3.select("#famous")
    .selectAll("a")
    .data(famous)
    .join("a")
    .attr("class", "chip")
    .attr("href", (f) => `?date=${f.date}`)
    .text((f) => f.label);
}

async function main() {
  const params = new URLSearchParams(location.search);
  const forecast = params.has("forecast");
  const live = !forecast && !params.has("date");
  const date = forecast ? tomorrow() : live ? ukDate() : params.get("date")!;

  // header tabs and mode label
  document.querySelector<HTMLAnchorElement>("#tab-replay")!.href = `?date=${yesterday()}`;
  const activeTab = forecast ? "#tab-forecast" : live ? "#tab-live" : "#tab-replay";
  d3.select(activeTab).classed("active", true).attr("aria-current", "page");
  d3.select("#mode").text(forecast ? "FORECAST" : live ? "LIVE" : "REPLAY");
  d3.select(".live-dot").attr("hidden", live ? null : true);
  d3.select("#date").text(formatDate(date));

  const dayInput = document.querySelector<HTMLInputElement>("#day")!;
  dayInput.value = date;
  if (!forecast) dayInput.max = ukDate();
  dayInput.addEventListener("change", () => {
    if (dayInput.value) location.search = `?date=${dayInput.value}`;
  });

  showFamousDays();
  d3.select("#ticker-text").text(forecast ? "Loading NESO's forecast…" : "Loading data from NESO and Elexon…");

  let regions: GeoJSON.FeatureCollection | undefined;
  let frames: Frame[] = [];
  let regionNames: Record<string, string> = {};
  try {
    const [geo, day] = await Promise.all([loadRegions(), forecast ? loadForecastDay(date) : loadDay(date)]);
    regions = geo;
    frames = day.frames;
    regionNames = day.region_names;
  } catch (err) {
    console.error(err);
    const blocked = err instanceof TypeError;
    showError(
      blocked
        ? "Couldn't reach the data APIs from this browser (no connection, or the request was blocked)."
        : `Couldn't load ${date}: ${(err as Error).message}`,
    );
    d3.select("#ticker-text").text("No data.");
    return;
  }
  if (!regions) {
    showError("Couldn't load the map.");
    return;
  }
  if (frames.length === 0) {
    showError(`No data for ${date}. The regional carbon data only goes back a few years.`);
    d3.select("#ticker-text").text("No data.");
    return;
  }

  const map = createMap(document.querySelector<SVGSVGElement>("#map")!, regions);

  const playButton = document.querySelector<HTMLButtonElement>("#play")!;
  const iconPlay = document.querySelector<SVGElement>("#icon-play")!;
  const iconPause = document.querySelector<SVGElement>("#icon-pause")!;
  const scrub = document.querySelector<HTMLInputElement>("#scrub")!;
  const speed = document.querySelector<HTMLSelectElement>("#speed")!;

  let index = 0;
  let stepMs = Number(speed.value);
  let timer: number | undefined;
  let highlightStrip = (_i: number) => {};

  function setTimeline() {
    scrub.max = String(frames.length - 1);
    if (live) {
      d3.select(".ticks").html(`<span>00:00</span><span>Now · ${frames[frames.length - 1].local}</span>`);
    }
    highlightStrip = buildStrip(frames, (i) => {
      pause();
      render(i, false);
    });
  }

  function render(i: number, animate: boolean) {
    index = i;
    const frame = frames[i];

    map.update(frame, animate ? stepMs : 0);
    updateNow(frame, forecast);

    const story = describe(frame, regionNames, forecast);
    d3.select("#ticker-tag").text(live && i === frames.length - 1 ? "LIVE" : story.tag);
    d3.select("#ticker-text").text(story.text);

    d3.select("#clock").text(frame.local);
    scrub.value = String(i);
    highlightStrip(i);
  }

  function setPlaying(playing: boolean) {
    iconPlay.classList.toggle("off", playing);
    iconPause.classList.toggle("off", !playing);
    playButton.setAttribute("aria-label", playing ? "Pause" : "Play");
  }

  function pause() {
    clearInterval(timer);
    timer = undefined;
    setPlaying(false);
  }

  function play() {
    if (index >= frames.length - 1) render(0, false);
    setPlaying(true);
    timer = window.setInterval(() => {
      if (index >= frames.length - 1) {
        pause();
        return;
      }
      render(index + 1, true);
    }, stepMs);
  }

  function toggle() {
    if (timer === undefined) play();
    else pause();
  }

  playButton.addEventListener("click", toggle);

  scrub.addEventListener("input", () => {
    pause();
    render(Number(scrub.value), false);
  });

  speed.addEventListener("change", () => {
    stepMs = Number(speed.value);
    if (timer !== undefined) {
      pause();
      play();
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.code === "Space") {
      e.preventDefault();
      toggle();
    } else if (e.code === "ArrowRight") {
      pause();
      render(Math.min(index + 1, frames.length - 1), true);
    } else if (e.code === "ArrowLeft") {
      pause();
      render(Math.max(index - 1, 0), true);
    }
  });

  setTimeline();
  render(live ? frames.length - 1 : 0, false);

  d3.select("#glance-title").text(
    forecast ? "Tomorrow at a glance, every three hours" : "The day at a glance, every three hours",
  );
  const best = live ? null : greenestWindow(frames);
  if (best) {
    d3.select("#greenest")
      .attr("hidden", null)
      .text(`Greenest 3 hours${forecast ? " tomorrow" : ""}: ${best.from}–${best.to} · avg ${best.average} g/kWh`);
  }

  if (live) {
    window.setInterval(async () => {
      if (ukDate() !== date) {
        location.reload();
        return;
      }
      try {
        const fresh = await loadDay(date);
        if (fresh.frames.length <= frames.length) return;
        const wasAtLatest = index === frames.length - 1;
        frames = fresh.frames;
        setTimeline();
        if (wasAtLatest && timer === undefined) render(frames.length - 1, true);
        else highlightStrip(index);
        console.info(`live: updated to ${ukClock(Date.parse(frames[frames.length - 1].t))}`);
      } catch (err) {
        console.warn("live refresh failed, will try again", err);
      }
    }, LIVE_REFRESH_MS);
  }
}

main().catch((err) => {
  console.error(err);
  showError(`Something went wrong: ${err.message}`);
});
