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

// Applies the Settings wallpaper preference to :root as CSS custom
// properties so the body background (index.css) updates live, without a
// reload, the moment the setting changes. When there's no custom wallpaper,
// the properties are removed entirely so the CSS var(..., fallback) reverts
// to the built-in default exactly as before.
function useWallpaperSync() {
  const { data: wallpaper } = useQuery({
    queryKey: ["settings", "wallpaper"],
    queryFn: () => api.getSetting<string>("wallpaper"),
  });
  const { data: dim } = useQuery({
    queryKey: ["settings", "wallpaper_dim"],
    queryFn: () => api.getSetting<number>("wallpaper_dim"),
  });

  useEffect(() => {
    const root = document.documentElement.style;
    const path = wallpaper?.value;
    if (path) {
      root.setProperty("--nc-wallpaper-url", `url('${BASE_URL}${path}')`);
      root.setProperty("--nc-wallpaper-dim", String(dim?.value ?? 0.72));
    } else {
      root.removeProperty("--nc-wallpaper-url");
      root.removeProperty("--nc-wallpaper-dim");
    }
  }, [wallpaper?.value, dim?.value]);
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
