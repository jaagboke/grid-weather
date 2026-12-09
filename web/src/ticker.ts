import type { Frame } from "./types";

function partOfDay(local: string, forecast: boolean): string {
  const hour = Number(local.slice(0, 2));
  if (forecast) {
    if (hour < 5) return "EARLY HOURS";
    if (hour < 12) return "TOMORROW MORNING";
    if (hour < 17) return "TOMORROW AFTERNOON";
    if (hour < 21) return "TOMORROW EVENING";
    return "TOMORROW NIGHT";
  }
  if (hour < 5) return "OVERNIGHT";
  if (hour < 12) return "THIS MORNING";
  if (hour < 17) return "THIS AFTERNOON";
  if (hour < 21) return "THIS EVENING";
  return "TONIGHT";
}

function headline(mix: Record<string, number>, forecast: boolean): string {
  const supplying = forecast ? "expected to supply" : "is supplying";
  const wind = Math.round(mix.wind ?? 0);
  const solar = Math.round(mix.solar ?? 0);
  const gas = Math.round(mix.gas ?? 0);
  const nuclear = Math.round(mix.nuclear ?? 0);

  if (wind >= 40) return `Blustery: wind ${supplying} ${wind}% of Britain's power.`;
  if (solar >= 25) return `Sunny spells: solar ${supplying} ${solar}% of Britain's power.`;
  if (wind >= 20) return `Breezy: wind ${supplying} ${wind}%, gas ${gas}%.`;
  if (gas >= 35) return `Calm and gas-heavy: gas ${supplying} ${gas}% of Britain's power.`;
  return `Mixed picture: wind ${wind}%, gas ${gas}%, nuclear ${nuclear}%.`;
}

export function describe(
  frame: Frame,
  regionNames: Record<string, string>,
  forecast = false,
): { tag: string; text: string } {
  const parts = [headline(frame.gb?.mix ?? {}, forecast)];

  const regions = Object.entries(frame.regions).sort((a, b) => a[1].intensity - b[1].intensity);
  if (regions.length > 1) {
    const [cleanId, clean] = regions[0];
    const [dirtyId, dirty] = regions[regions.length - 1];
    parts.push(
      `Cleanest in ${regionNames[cleanId]} (${clean.intensity} g), dirtiest in ${regionNames[dirtyId]} (${dirty.intensity} g).`,
    );
  }

  if (frame.interconnectors.length === 0) {
    return { tag: partOfDay(frame.local, forecast), text: parts.join(" ") };
  }

  const netMw = frame.interconnectors.reduce((sum, ic) => sum + ic.flow_mw, 0);
  const importing = frame.interconnectors.filter((ic) => ic.state === "import").length;
  if (Math.abs(netMw) < 200) {
    parts.push("Interconnectors roughly balanced.");
  } else if (netMw > 0) {
    const from = importing === 1 ? "1 country" : `${importing} countries`;
    parts.push(`Importing ${(netMw / 1000).toFixed(1)} GW net from ${from}.`);
  } else {
    parts.push(`Exporting ${(-netMw / 1000).toFixed(1)} GW net to the continent and Ireland.`);
  }

  return { tag: partOfDay(frame.local, forecast), text: parts.join(" ") };
}
