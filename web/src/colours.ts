import * as d3 from "d3";

export const NO_DATA = "#475569";

export const carbonColour = d3
  .scaleLinear<string>()
  .domain([0, 100, 200, 300])
  .range(["#16a34a", "#a3e635", "#f97316", "#dc2626"])
  .clamp(true);

export function carbonTint(intensity: number): string {
  const c = d3.color(carbonColour(intensity))!;
  c.opacity = 0.28;
  return c.formatRgb();
}
