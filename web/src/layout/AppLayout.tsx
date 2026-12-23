import { useEffect, useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { Sidebar } from "./Sidebar";
import { CommandPalette } from "./CommandPalette";
import { SettingsModal } from "./SettingsModal";
import { api, BASE_URL } from "../lib/api";
import { isTypingTarget } from "../lib/isTypingTarget";
import { useTransitionNavigate } from "../lib/routeTransition";
import "./AppLayout.css";

const STORAGE_KEY = "nc-sidebar-collapsed";

// Applies the Settings wallpaper preferences to :root as CSS custom
// properties so the wallpaper layer (index.css) updates live, without a
// reload. Brightness and blur apply to any wallpaper, the default included;
// with no custom wallpaper the URL property is removed so the CSS
// var(..., fallback) reverts to the built-in default.
function useWallpaperSync() {
  const { data: wallpaper } = useQuery({
    queryKey: ["settings", "wallpaper"],
    queryFn: () => api.getSetting<string>("wallpaper"),
  });
  const { data: dim } = useQuery({
    queryKey: ["settings", "wallpaper_dim"],
    queryFn: () => api.getSetting<number>("wallpaper_dim"),
  });
  const { data: blur } = useQuery({
    queryKey: ["settings", "wallpaper_blur"],
    queryFn: () => api.getSetting<number>("wallpaper_blur"),
  });

  useEffect(() => {
    const root = document.documentElement.style;
    const path = wallpaper?.value;
    if (path) root.setProperty("--nc-wallpaper-url", `url('${BASE_URL}${path}')`);
    else root.removeProperty("--nc-wallpaper-url");
    root.setProperty("--nc-wallpaper-dim", String(dim?.value ?? 0.72));
    root.setProperty("--nc-wallpaper-blur", `${blur?.value ?? 0}px`);
  }, [wallpaper?.value, dim?.value, blur?.value]);
}

export function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => {
    const stored = localStorage.getItem(STORAGE_KEY);
    return stored === null ? true : stored === "true";
  });
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const location = useLocation();
  const navigate = useTransitionNavigate();

  useWallpaperSync();

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, String(collapsed));
  }, [collapsed]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && (e.key === " ")) {
        e.preventDefault();
        setSearchOpen((o) => !o);
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey || isTypingTarget(e.target)) return;
      if (e.key === "s") {
        e.preventDefault();
        navigate(location.pathname === "/spaces" ? "/" : "/spaces");
      }
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [navigate, location.pathname]);

  return (
    <div className="app-shell">
      <Sidebar
        collapsed={collapsed}
        onToggleCollapsed={() => setCollapsed((c) => !c)}
        onOpenSearch={() => setSearchOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />
      <main className={`app-main${collapsed ? "" : " is-shifted"}`}>
        <Outlet />
      </main>
      {searchOpen && <CommandPalette onClose={() => setSearchOpen(false)} />}
      {settingsOpen && <SettingsModal onClose={() => setSettingsOpen(false)} />}
    </div>
  );
}
