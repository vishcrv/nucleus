import type { Item, Skill, Space } from "../types";

export const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? "http://localhost:3000";

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    throw new Error(`${options?.method ?? "GET"} ${path} failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  getSpaces: () => request<Space[]>("/api/spaces"),

  createSpace: (data: { name: string; emoji?: string; description?: string }) =>
    request<Space>("/api/spaces", { method: "POST", body: JSON.stringify(data) }),

  updateSpace: (id: string, data: Partial<Pick<Space, "name" | "emoji" | "description">>) =>
    request<Space>(`/api/spaces/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  deleteSpace: (id: string) => request<void>(`/api/spaces/${id}`, { method: "DELETE" }),

  getItems: (params?: { space_id?: string; status?: string }) => {
    const query = new URLSearchParams(params).toString();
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

  updateItem: (
    id: string,
    data: { caption?: string; notes?: string; space_id?: string; status?: "saved" | "archived" },
  ) => request<Item>(`/api/items/${id}`, { method: "PATCH", body: JSON.stringify(data) }),

  deleteItem: (id: string) => request<void>(`/api/items/${id}`, { method: "DELETE" }),

  getSkills: () => request<Skill[]>("/api/skills"),

  createSkill: (data: { name: string; description?: string; content: string; tags?: string[] }) =>
    request<Skill>("/api/skills", { method: "POST", body: JSON.stringify(data) }),

  deleteSkill: (id: string) => request<void>(`/api/skills/${id}`, { method: "DELETE" }),

  getAutoMode: () => request<{ value: boolean }>("/api/settings/auto_mode"),

  setAutoMode: (value: boolean) =>
    request<{ value: boolean }>("/api/settings/auto_mode", {
      method: "PATCH",
      body: JSON.stringify({ value }),
    }),
};
