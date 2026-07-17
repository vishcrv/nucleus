import OpenAI from "openai";
import type { Folder, Space } from "../types.js";
import { buildClassifierInput } from "./buildClassifierInput.js";

export interface ClassifyResult {
  matched: Space | null;
  matchedFolder: Folder | null;
  suggested: string | null;
}

let client: OpenAI | null = null;
function getClient(): OpenAI {
  const apiKey = process.env.API_KEY;
  const baseURL = process.env.API_URL;
  if (!apiKey || !baseURL) {
    throw new Error("API_KEY / API_URL are not configured");
  }
  if (!client) {
    client = new OpenAI({ apiKey, baseURL });
  }
  return client;
}

interface ClassifyJson {
  matched_space_name: string | null;
  matched_parent_name: string | null;
  matched_folder_name: string | null;
  suggested_space_name: string | null;
}

// Sub-space names are only unique within their parent (see idx_spaces_parent_name),
// so two different parents can share a sub-space name — disambiguate using the
// LLM's matched_parent_name hint rather than guessing.
function resolveMatch(parsed: ClassifyJson, spaces: Space[]): Space | null {
  if (!parsed.matched_space_name) return null;
  const candidates = spaces.filter((s) => s.name === parsed.matched_space_name);
  if (candidates.length <= 1) return candidates[0] ?? null;

  if (parsed.matched_parent_name) {
    const byParent = candidates.find((s) => {
      const parent = s.parent_space_id ? spaces.find((p) => p.id === s.parent_space_id) : null;
      return parent?.name === parsed.matched_parent_name;
    });
    if (byParent) return byParent;
  } else {
    // No parent hint means the model intends the top-level space of this name.
    const topLevelCandidate = candidates.find((s) => !s.parent_space_id);
    if (topLevelCandidate) return topLevelCandidate;
  }
  return null;
}

export async function classifySpace(
  caption: string,
  platform: string,
  mediaType: string,
  spaces: Space[],
  foldersBySpaceId: Map<string, Folder[]>,
): Promise<ClassifyResult> {
  const topLevel = spaces.filter((s) => !s.parent_space_id);
  const subByParent = new Map<string, Space[]>();
  for (const s of spaces) {
    if (s.parent_space_id) {
      const list = subByParent.get(s.parent_space_id) ?? [];
      list.push(s);
      subByParent.set(s.parent_space_id, list);
    }
  }

  const describe = (s: Space, indent: string) => {
    const folderNames = (foldersBySpaceId.get(s.id) ?? []).map((f) => f.name);
    const folders = folderNames.length ? ` [folders: ${folderNames.join(", ")}]` : "";
    return `${indent}${s.name}${s.description ? ` — ${s.description}` : ""}${folders}`;
  };

  const spaceList = topLevel.length
    ? topLevel
        .map((s) =>
          [describe(s, ""), ...(subByParent.get(s.id) ?? []).map((sub) => describe(sub, "  > "))].join("\n"),
        )
        .join("\n")
    : "(no spaces exist yet)";

  const messages = [
    {
      role: "system" as const,
      content:
        "Sort a saved post into the user's existing spaces (and a folder within, if one clearly fits). " +
        'Lines starting with "  > " are sub-spaces nested under the space above them — prefer a sub-space over its parent when it fits better. ' +
        'Reply with JSON only: {"matched_space_name": string|null, "matched_parent_name": string|null, "matched_folder_name": string|null, "suggested_space_name": string|null}. ' +
        "matched_parent_name: set only when matched_space_name is a sub-space, to its parent's name, else null. " +
        "Prefer matching an existing space; set matched_space_name null only if none fit, then give suggested_space_name as one Capitalized word (no spaces/punctuation) for a NEW top-level space. " +
        "Set matched_folder_name only when matched_space_name is set and a folder of that space clearly fits, else null.",
    },
    {
      role: "user" as const,
      content: `${buildClassifierInput(caption, platform, mediaType)}\n\nExisting spaces (each with its folders):\n${spaceList}`,
    },
  ];

  console.log("[classifySpace] request messages:", JSON.stringify(messages, null, 2));

  const response = await getClient().chat.completions.create({
    model: process.env.MODEL!,
    response_format: { type: "json_object" },
    messages,
  });

  const raw = response.choices[0]?.message?.content;
  console.log("[classifySpace] response content:", raw);
  console.log("[classifySpace] token usage:", JSON.stringify(response.usage));

  if (!raw) {
    return { matched: null, matchedFolder: null, suggested: null };
  }

  const parsed = JSON.parse(raw) as ClassifyJson;
  const matched = resolveMatch(parsed, spaces);

  const matchedFolder = matched && parsed.matched_folder_name
    ? ((foldersBySpaceId.get(matched.id) ?? []).find((f) => f.name === parsed.matched_folder_name) ?? null)
    : null;

  const suggested = matched ? null : (parsed.suggested_space_name?.trim().split(/\s+/)[0] ?? null);

  return { matched, matchedFolder, suggested };
}
