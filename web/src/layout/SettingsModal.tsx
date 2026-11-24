import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, Keyboard, BarChart3, Image as ImageIcon, Check, Upload } from "lucide-react";
import { api, BASE_URL } from "../lib/api";
import { useEscapeKey } from "../lib/useEscapeKey";
import "./SettingsModal.css";

interface SettingsModalProps {
  onClose: () => void;
}

const DEFAULT_DIM = 0.72;

export function SettingsModal({ onClose }: SettingsModalProps) {
  const [tab, setTab] = useState<"shortcuts" | "analytics" | "preferences">("shortcuts");

  useEscapeKey(onClose);

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="modal-dialog settings-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <h2 id="settings-title">Settings</h2>
          <button type="button" className="modal-close" aria-label="Close" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        <div className="add-modal-tabs">
          <button type="button" className={tab === "shortcuts" ? "is-active" : ""} onClick={() => setTab("shortcuts")}>
            <Keyboard size={14} /> Shortcuts
          </button>
          <button
            type="button"
            className={tab === "analytics" ? "is-active" : ""}
            onClick={() => setTab("analytics")}
          >
            <BarChart3 size={14} /> Analytics
          </button>
          <button
            type="button"
            className={tab === "preferences" ? "is-active" : ""}
            onClick={() => setTab("preferences")}
          >
            <ImageIcon size={14} /> Preferences
          </button>
        </div>

        {tab === "shortcuts" && <ShortcutsTab />}
        {tab === "analytics" && <AnalyticsTab />}
        {tab === "preferences" && <PreferencesTab />}
      </div>
    </div>
  );
}

const SHORTCUTS: { keys: string[]; label: string }[] = [
  { keys: ["Ctrl", "Space"], label: "Open search (⌘ on Mac)" },
  { keys: ["Ctrl", "/"], label: "Switch search between items and spaces" },
  { keys: ["S"], label: "Go to Spaces (again to return Home)" },
  { keys: ["/"], label: "Focus the paste-a-link bar" },
  { keys: ["Ctrl", "Click"], label: "Open an item's original link" },
  { keys: ["Scroll"], label: "Rotate the space wheel" },
  { keys: ["Click"], label: "Pick the highlighted space on the wheel" },
  { keys: ["Enter"], label: "Pick the highlighted space on the wheel" },
  { keys: ["Esc"], label: "Close a window or the wheel" },
];

function ShortcutsTab() {
  return (
    <div className="settings-tab-body">
      <ul className="settings-shortcuts">
        {SHORTCUTS.map(({ keys, label }) => (
          <li key={keys.join("+") + label}>
            <span>{label}</span>
            <span className="settings-shortcut-keys">
              {keys.map((k) => (
                <kbd key={k}>{k}</kbd>
              ))}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function AnalyticsTab() {
  const { data: stats, isLoading } = useQuery({ queryKey: ["settings", "stats"], queryFn: api.getStats });

  const tiles = [
    { label: "URLs", value: stats?.urls },
    { label: "Notes", value: stats?.notes },
    { label: "Spaces", value: stats?.spaces },
    { label: "Sub-spaces", value: stats?.sub_spaces },
    { label: "Folders", value: stats?.folders },
    { label: "Archived", value: stats?.archived },
  ];

  return (
    <div className="settings-tab-body">
      <div className="settings-stats-grid">
        {tiles.map((tile) => (
          <div key={tile.label} className="settings-stat-tile">
            <span className="settings-stat-value">{isLoading ? "—" : (tile.value ?? 0)}</span>
            <span className="settings-stat-label">{tile.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreferencesTab() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: wallpaper } = useQuery({
    queryKey: ["settings", "wallpaper"],
    queryFn: () => api.getSetting<string>("wallpaper"),
  });
  const { data: dimSetting } = useQuery({
    queryKey: ["settings", "wallpaper_dim"],
    queryFn: () => api.getSetting<number>("wallpaper_dim"),
  });

  const activePath = wallpaper?.value ?? null;
  const isCustomActive = !!activePath;

  const [localDim, setLocalDim] = useState<number | null>(null);
  const dim = localDim ?? dimSetting?.value ?? DEFAULT_DIM;

  // Save the dim value 300ms after the user stops dragging; the query cache
  // (and with it the live body background) is updated immediately below.
  useEffect(() => {
    if (localDim === null) return;
    const t = setTimeout(() => {
      api.setSetting("wallpaper_dim", localDim);
    }, 300);
    return () => clearTimeout(t);
  }, [localDim]);

  const uploadMutation = useMutation({
    mutationFn: (file: File) => api.uploadWallpaper(file),
    onSuccess: (result) => {
      queryClient.setQueryData(["settings", "wallpaper"], { value: result.value });
    },
  });

  const resetMutation = useMutation({
    mutationFn: () => api.resetWallpaper(),
    onSuccess: () => {
      queryClient.setQueryData(["settings", "wallpaper"], { value: null });
    },
  });

  function handleFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) uploadMutation.mutate(file);
  }

  function handleDimChange(value: number) {
    setLocalDim(value);
    queryClient.setQueryData(["settings", "wallpaper_dim"], { value });
  }

  return (
    <div className="settings-tab-body">
      <span className="modal-label">Wallpaper</span>
      <div className="settings-wallpaper-row">
        <button
          type="button"
          className={`settings-wallpaper-swatch${!isCustomActive ? " is-active" : ""}`}
          onClick={() => resetMutation.mutate()}
        >
          <img src="/assets/bg.webp" alt="" />
          {!isCustomActive && (
            <span className="settings-wallpaper-check">
              <Check size={14} />
            </span>
          )}
          <span className="settings-wallpaper-label">Default</span>
        </button>

        <button
          type="button"
          className={`settings-wallpaper-swatch${isCustomActive ? " is-active" : ""}`}
          onClick={() => inputRef.current?.click()}
          disabled={uploadMutation.isPending}
        >
          {activePath ? (
            <img src={`${BASE_URL}${activePath}`} alt="" />
          ) : (
            <span className="settings-wallpaper-placeholder">
              <Upload size={18} />
            </span>
          )}
          {isCustomActive && (
            <span className="settings-wallpaper-check">
              <Check size={14} />
            </span>
          )}
          <span className="settings-wallpaper-label">
            {uploadMutation.isPending ? "Uploading…" : activePath ? "Custom" : "Upload…"}
          </span>
        </button>

        <input ref={inputRef} type="file" accept="image/*" hidden onChange={handleFile} />
      </div>

      {isCustomActive && (
        <label className="modal-field settings-dim-field">
          <span className="modal-label">Dim {Math.round(dim * 100)}%</span>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={dim}
            onChange={(e) => handleDimChange(Number(e.target.value))}
          />
        </label>
      )}
    </div>
  );
}
