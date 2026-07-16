export interface Space {
  id: string;
  name: string;
  emoji: string | null;
  created_at: string;
  // Not part of the current backend schema (spec.md) — optional so the UI
  // degrades gracefully until the backend grows these fields.
  description?: string | null;
  updated_at?: string;
  parent_space_id?: string | null;
}

export interface Folder {
  id: string;
  space_id: string;
  name: string;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Skill {
  id: string;
  name: string;
  description: string | null;
  content: string;
  tags: string[];
  created_at: string;
}

export interface Item {
  id: string;
  url: string;
  platform: string;
  media_type: string;
  caption: string | null;
  author: string | null;
  description: string | null;
  notes: string | null;
  space_id: string | null;
  folder_id: string | null;
  thumbnail: string | null;
  suggested_space: string | null;
  status: "saved" | "pending_space" | "archived";
  saved_at: string;
}
