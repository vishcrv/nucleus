import type { Folder, Item, ItemImage, PluginInfo, SkillDetail, SkillSummary, Space } from "../types";

export type SkillBulkAction = "tag-add" | "tag-remove" | "hide" | "unhide" | "archive" | "unarchive";

export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`${options?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json() as Promise<T>;
}

export const api = {
  getSpaces: (params?: { parent_space_id?: string }) => {
    const query = params?.parent_space_id ? `?parent_space_id=${params.parent_space_id}` : "";
    return request<Space[]>(`/api/spaces${query}`);
  },

  createSpace: (data: {
    name: string;
    emoji?: string;
    description?: string;
    parent_space_id?: string;
    color?: string | null;
    pattern?: string | null;
  }) => request<Space>("/api/spaces", { method: "POST", body: JSON.stringify(data) }),

  updateSpace: (
    id: string,
    data: Partial<Pick<Space, "name" | "emoji" | "description" | "color" | "pattern">> & { parent_space_id?: string | null },
  ) => request<Space>(`/api/spaces/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  deleteSpace: (id: string) => request<void>(`/api/spaces/${id}`, { method: "DELETE" }),

  reorderSpaces: (ids: string[]) =>
    request<{ ok: boolean }>("/api/spaces/reorder", { method: "POST", body: JSON.stringify({ ids }) }),

  getFolders: (spaceId: string) => request<Folder[]>(`/api/folders?space_id=${spaceId}`),

  getAllFolders: () => request<Folder[]>("/api/folders"),

  createFolder: (data: { space_id: string; name: string; description?: string }) =>
    request<Folder>("/api/folders", { method: "POST", body: JSON.stringify(data) }),

  updateFolder: (id: string, data: { name?: string; description?: string; space_id?: string }) =>
    request<Folder>(`/api/folders/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  deleteFolder: (id: string) => request<void>(`/api/folders/${id}`, { method: "DELETE" }),

  getItems: (params?: { space_id?: string; status?: string; q?: string }) => {
    const query = new URLSearchParams(
      Object.entries(params ?? {}).filter(([, v]) => v != null) as [string, string][],
    ).toString();
    return request<Item[]>(`/api/items${query ? `?${query}` : ""}`);
  },

  saveUrl: (url: string, spaceId?: string) =>
    request<Item & { duplicate?: boolean }>("/api/save", {
      method: "POST",
      body: JSON.stringify(spaceId ? { url, space_id: spaceId } : { url }),
    }),

  resolveItem: (
    id: string,
    body:
      | { action: "accept" }
      | { action: "custom"; spaceName: string }
      | { action: "existing"; spaceId: string }
      | { action: "decline" },
  ) => request<Item>(`/api/items/${id}/resolve`, { method: "POST", body: JSON.stringify(body) }),

  classifyItem: (id: string) => request<Item>(`/api/items/${id}/classify`, { method: "POST" }),

  updateItem: (
    id: string,
    data: {
      caption?: string;
      description?: string;
      notes?: string;
      space_id?: string;
      folder_id?: string | null;
      status?: "saved" | "archived";
    },
  ) => request<Item>(`/api/items/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  createNote: (data: { space_id?: string; folder_id?: string | null }) =>
    request<Item>("/api/items/note", { method: "POST", body: JSON.stringify(data) }),

  uploadItemImages: async (id: string, files: File[]) => {
    const form = new FormData();
    files.forEach((f) => form.append("files", f));
    const res = await fetch(`${BASE_URL}/api/items/${id}/images`, { method: "POST", body: form });
    if (!res.ok) {
      throw new Error(`POST /api/items/${id}/images failed: ${res.status}`);
    }
    return res.json() as Promise<ItemImage[]>;
  },

  deleteItemImage: (id: string, imageId: string) =>
    request<void>(`/api/items/${id}/images/${imageId}`, { method: "DELETE" }),

  deleteItem: (id: string) => request<void>(`/api/items/${id}`, { method: "DELETE" }),

  reorderItems: (ids: string[]) =>
    request<{ ok: boolean }>("/api/items/reorder", { method: "POST", body: JSON.stringify({ ids }) }),

  uploadItemThumbnail: async (id: string, file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${BASE_URL}/api/items/${id}/thumbnail`, { method: "POST", body: form });
    if (!res.ok) {
      throw new Error(`POST /api/items/${id}/thumbnail failed: ${res.status}`);
    }
    return res.json() as Promise<Item>;
  },

  getSkills: () => request<SkillSummary[]>("/api/skills"),

  getArchivedSkills: () => request<SkillSummary[]>("/api/skills/archived"),

  getSkill: (name: string, archived = false) =>
    request<SkillDetail>(`/api/skills/${encodeURIComponent(name)}${archived ? "?archived=1" : ""}`),

  saveSkill: (name: string, raw: string, expectedMtime: number) =>
    request<SkillDetail>(`/api/skills/${encodeURIComponent(name)}`, {
      method: "PUT",
      body: JSON.stringify({ raw, expectedMtime }),
    }),

  /** Tag, hide or archive many skills at once. Keys are skill names or "<plugin>:<skill>". */
  bulkSkills: (keys: string[], action: SkillBulkAction, tag?: string) =>
    request<{ done: number; failed: { key: string; reason: string }[] }>("/api/skills/bulk", {
      method: "POST",
      body: JSON.stringify({ keys, action, tag }),
    }),

  setPluginEnabled: (id: string, enabled: boolean) =>
    request<{ id: string; enabled: boolean }>(`/api/plugins/${encodeURIComponent(id)}/enabled`, {
      method: "PUT",
      body: JSON.stringify({ enabled }),
    }),

  getPlugins: () => request<PluginInfo[]>("/api/plugins"),

  getPluginSkill: (id: string, path: string) =>
    request<{ name: string; description: string; body: string }>(
      `/api/plugins/${encodeURIComponent(id)}/skill?path=${encodeURIComponent(path)}`,
    ),

  getSetting: <T>(key: string) => request<{ value: T | null }>(`/api/settings/${key}`),

  setSetting: <T>(key: string, value: T) =>
    request<{ value: T }>(`/api/settings/${key}`, { method: "PATCH", body: JSON.stringify({ value }) }),

  getStats: () =>
    request<{
      urls: number;
      notes: number;
      spaces: number;
      sub_spaces: number;
      folders: number;
      archived: number;
    }>("/api/settings/stats"),

  uploadWallpaper: async (file: File) => {
    const form = new FormData();
    form.append("file", file);
    const res = await fetch(`${BASE_URL}/api/settings/wallpaper`, { method: "POST", body: form });
    if (!res.ok) {
      throw new Error(`POST /api/settings/wallpaper failed: ${res.status}`);
    }
    return res.json() as Promise<{ value: string }>;
  },

  resetWallpaper: () =>
    request<{ value: null }>("/api/settings/wallpaper", { method: "DELETE" }),
};
