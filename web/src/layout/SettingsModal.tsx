import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { X, User, BarChart3, Image as ImageIcon, Check, Upload } from "lucide-react";
import { api, BASE_URL } from "../lib/api";
import "./SettingsModal.css";

interface SettingsModalProps {
  onClose: () => void;
}

interface Profile {
  name: string;
  about: string;
}

const DEFAULT_DIM = 0.72;

export function SettingsModal({ onClose }: SettingsModalProps) {
  const [tab, setTab] = useState<"about" | "analytics" | "preferences">("about");

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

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
          <button type="button" className={tab === "about" ? "is-active" : ""} onClick={() => setTab("about")}>
            <User size={14} /> About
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

        {tab === "about" && <AboutTab />}
        {tab === "analytics" && <AnalyticsTab />}
        {tab === "preferences" && <PreferencesTab />}
      </div>
    </div>
  );
}

function AboutTab() {
  const { data } = useQuery({
    queryKey: ["settings", "profile"],
    queryFn: () => api.getSetting<Profile>("profile"),
  });

  const [name, setName] = useState("");
  const [about, setAbout] = useState("");
  const initialized = useRef(false);

  useEffect(() => {
    if (initialized.current || !data) return;
    setName(data.value?.name ?? "");
    setAbout(data.value?.about ?? "");
    initialized.current = true;
  }, [data]);

  // Debounced auto-save, same recipe as ItemDetailModal's notes field.
  const savedRef = useRef<Profile>({ name: "", about: "" });
  const valueRef = useRef<Profile>({ name, about });
  valueRef.current = { name, about };

  useEffect(() => {
    if (!initialized.current) return;
    const current = { name, about };
    if (current.name === savedRef.current.name && current.about === savedRef.current.about) return;
    const t = setTimeout(() => {
      savedRef.current = current;
      api.setSetting("profile", current);
    }, 600);
    return () => clearTimeout(t);
  }, [name, about]);

  useEffect(
    () => () => {
      const current = valueRef.current;
      if (current.name !== savedRef.current.name || current.about !== savedRef.current.about) {
        api.setSetting("profile", current);
      }
    },
    [],
  );

  return (
    <div className="settings-tab-body">
      <label className="modal-field">
        <span className="modal-label">Name</span>
        <input type="text" placeholder="Your name" value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="modal-field">
        <span className="modal-label">About</span>
        <textarea
          placeholder="A short note about you or this Nucleus…"
          value={about}
          onChange={(e) => setAbout(e.target.value)}
        />
      </label>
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
