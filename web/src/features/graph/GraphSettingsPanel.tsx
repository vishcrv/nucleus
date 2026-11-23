import { Maximize2, Pause, Play, RotateCcw, Search, SlidersHorizontal, X } from "lucide-react";
import type { GraphSettings } from "./graphSettings";

interface GraphSettingsPanelProps {
  settings: GraphSettings;
  onPatch: (patch: Partial<GraphSettings>) => void;
  search: string;
  onSearchChange: (value: string) => void;
  onReheat: () => void;
  onZoomToFit: () => void;
  collapsed: boolean;
  onToggleCollapsed: () => void;
}

export function GraphSettingsPanel({
  settings,
  onPatch,
  search,
  onSearchChange,
  onReheat,
  onZoomToFit,
  collapsed,
  onToggleCollapsed,
}: GraphSettingsPanelProps) {
  if (collapsed) {
    return (
      <button type="button" className="graph-panel-reopen" onClick={onToggleCollapsed} title="Graph settings">
        <SlidersHorizontal size={16} />
      </button>
    );
  }

  return (
    <div className="graph-panel">
      <div className="graph-panel-header">
        <span>
          <SlidersHorizontal size={15} /> Graph settings
        </span>
        <button type="button" className="graph-panel-close" onClick={onToggleCollapsed} title="Hide panel">
          <X size={15} />
        </button>
      </div>

      <div className="graph-panel-search">
        <Search size={14} />
        <input
          type="text"
          placeholder="Highlight nodes by name"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
        />
      </div>

      <div className="graph-panel-actions">
        <button type="button" onClick={() => onPatch({ running: !settings.running })}>
          {settings.running ? <Pause size={14} /> : <Play size={14} />}
          {settings.running ? "Pause" : "Resume"}
        </button>
        <button type="button" onClick={onReheat}>
          <RotateCcw size={14} /> Reheat
        </button>
        <button type="button" onClick={onZoomToFit}>
          <Maximize2 size={14} /> Zoom to fit
        </button>
      </div>

      <section className="graph-panel-section">
        <h3>Physics</h3>
        <label className="graph-panel-field">
          <span>Repulsion strength</span>
          <input
            type="range"
            min={-500}
            max={-10}
            step={10}
            value={settings.chargeStrength}
            onChange={(e) => onPatch({ chargeStrength: Number(e.target.value) })}
          />
        </label>
        <label className="graph-panel-field">
          <span>Link distance</span>
          <input
            type="range"
            min={20}
            max={280}
            step={5}
            value={settings.linkDistance}
            onChange={(e) => onPatch({ linkDistance: Number(e.target.value) })}
          />
        </label>
      </section>

      <section className="graph-panel-section">
        <h3>Node size</h3>
        <label className="graph-panel-toggle">
          <span>Size by item count</span>
          <input
            type="checkbox"
            checked={settings.sizeByItemCount}
            onChange={(e) => onPatch({ sizeByItemCount: e.target.checked })}
          />
        </label>
        <label className="graph-panel-field">
          <span>Size multiplier</span>
          <input
            type="range"
            min={0.2}
            max={3}
            step={0.1}
            disabled={!settings.sizeByItemCount}
            value={settings.sizeScale}
            onChange={(e) => onPatch({ sizeScale: Number(e.target.value) })}
          />
        </label>
      </section>

      <section className="graph-panel-section">
        <h3>Display</h3>
        <label className="graph-panel-toggle">
          <span>Show folders</span>
          <input
            type="checkbox"
            checked={settings.showFolders}
            onChange={(e) => onPatch({ showFolders: e.target.checked })}
          />
        </label>
        <label className="graph-panel-toggle">
          <span>Show labels</span>
          <input
            type="checkbox"
            checked={settings.showLabels}
            onChange={(e) => onPatch({ showLabels: e.target.checked })}
          />
        </label>
      </section>
    </div>
  );
}
