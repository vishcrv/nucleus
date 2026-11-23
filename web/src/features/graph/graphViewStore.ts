import { create } from "zustand";

interface NodePosition {
  x: number;
  y: number;
}

interface GraphCamera {
  x: number;
  y: number;
  zoom: number;
}

interface GraphViewState {
  nodePositions: Record<string, NodePosition>;
  camera: GraphCamera | null;
  saveView: (nodePositions: Record<string, NodePosition>, camera: GraphCamera) => void;
}

// In-memory only (not persisted to localStorage) — "stay where I left it"
// only needs to survive navigating away and back within the same session,
// not a full page reload.
export const useGraphViewStore = create<GraphViewState>((set) => ({
  nodePositions: {},
  camera: null,
  saveView: (nodePositions, camera) => set({ nodePositions, camera }),
}));
