export interface RegionState {
  intensity: number;
  mix: Record<string, number>;
}

export interface Interconnector {
  country: string;
  flow_mw: number;
  state: "import" | "export" | "idle";
}

export interface Frame {
  t: string;
  local: string;
  regions: Record<string, RegionState>;
  gb: RegionState | null;
  generation_gw: Record<string, number>;
  interconnectors: Interconnector[];
}

export interface Day {
  date: string;
  periods: number;
  region_names: Record<string, string>;
  frames: Frame[];
  forecast: boolean;
}
