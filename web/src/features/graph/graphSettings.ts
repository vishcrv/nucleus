// Live-tunable settings for the graph view, persisted to localStorage so
// they survive a reload (see GraphPage.tsx / GraphSettingsPanel.tsx).
export interface GraphSettings {
  chargeStrength: number;
  linkDistance: number;
  running: boolean;
  sizeByItemCount: boolean;
  sizeScale: number;
  showFolders: boolean;
  showLabels: boolean;
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  chargeStrength: -120,
  linkDistance: 80,
  running: true,
  sizeByItemCount: true,
  sizeScale: 1,
  showFolders: true,
  showLabels: true,
};

const STORAGE_KEY = "nc-graph-settings";

export function loadGraphSettings(): GraphSettings {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return DEFAULT_GRAPH_SETTINGS;
    return { ...DEFAULT_GRAPH_SETTINGS, ...JSON.parse(stored) };
  } catch {
    return DEFAULT_GRAPH_SETTINGS;
  }
}

export function saveGraphSettings(settings: GraphSettings) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
}
