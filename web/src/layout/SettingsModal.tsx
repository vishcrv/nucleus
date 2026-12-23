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
const MAX_BLUR = 24;

// A numeric setting driven by a slider: the query cache (and with it the live
// wallpaper) updates on every move; the save waits until dragging pauses.
function useSliderSetting(key: string, fallback: number) {
  const queryClient = useQueryClient();
  const { data } = useQuery({ queryKey: ["settings", key], queryFn: () => api.getSetting<number>(key) });
  const [pending, setPending] = useState<number | null>(null);
  useEffect(() => {
    if (pending === null) return;
    const t = setTimeout(() => api.setSetting(key, pending), 300);
    return () => clearTimeout(t);
  }, [key, pending]);
  const set = (value: number) => {
    setPending(value);
    queryClient.setQueryData(["settings", key], { value });
  };
  return [data?.value ?? fallback, set] as const;
}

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

// Press and hold a wallpaper slider: the app hides and only the wallpaper shows.
function useWallpaperPreview() {
  const [held, setHeld] = useState<string | null>(null);
  useEffect(() => {
    if (!held) return;
    const root = document.documentElement.classList;
    root.add("is-wallpaper-preview");
    const release = () => setHeld(null);
    window.addEventListener("pointerup", release);
    window.addEventListener("pointercancel", release);
    return () => {
      root.remove("is-wallpaper-preview");
      window.removeEventListener("pointerup", release);
      window.removeEventListener("pointercancel", release);
    };
  }, [held]);
  return {
    held,
    hold: (name: string) => ({ onPointerDown: () => setHeld(name) }),
  };
}

function PreferencesTab() {
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);

  const { data: wallpaper } = useQuery({
    queryKey: ["settings", "wallpaper"],
    queryFn: () => api.getSetting<string>("wallpaper"),
  });

  const activePath = wallpaper?.value ?? null;
  const isCustomActive = !!activePath;

  const [dim, setDim] = useSliderSetting("wallpaper_dim", DEFAULT_DIM);
  const [blur, setBlur] = useSliderSetting("wallpaper_blur", 0);
  const preview = useWallpaperPreview();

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

        {activePath && (
          <div className="settings-wallpaper-swatch is-active">
            <img src={`${BASE_URL}${activePath}`} alt="" />
            <span className="settings-wallpaper-check">
              <Check size={14} />
            </span>
            <span className="settings-wallpaper-label">Custom</span>
          </div>
        )}

        <button
          type="button"
          className="settings-wallpaper-swatch"
          onClick={() => inputRef.current?.click()}
          disabled={uploadMutation.isPending}
        >
          <span className="settings-wallpaper-placeholder">
            <Upload size={18} />
          </span>
          <span className="settings-wallpaper-label">{uploadMutation.isPending ? "Uploading…" : "Browse…"}</span>
        </button>

        <input ref={inputRef} type="file" accept="image/*" hidden onChange={handleFile} />
      </div>

      <label className={`modal-field settings-dim-field${preview.held === "brightness" ? " is-held" : ""}`}>
        <span className="modal-label">Brightness {Math.round((1 - dim) * 100)}%</span>
        <input
          type="range"
          min={0}
          max={1}
          step={0.01}
          value={1 - dim}
          {...preview.hold("brightness")}
          onChange={(e) => setDim(1 - Number(e.target.value))}
        />
      </label>

      <label className={`modal-field settings-dim-field${preview.held === "blur" ? " is-held" : ""}`}>
        <span className="modal-label">Blur {blur}px</span>
        <input type="range" min={0} max={MAX_BLUR} step={1} value={blur} {...preview.hold("blur")} onChange={(e) => setBlur(Number(e.target.value))} />
      </label>

      <p className="settings-hint">Hold a slider to preview the wallpaper without the app.</p>
    </div>
  );
}
