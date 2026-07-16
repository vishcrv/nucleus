import OpenAI from "openai";
import Database from "better-sqlite3";
import { buildClassifierInput } from "../src/core/buildClassifierInput.js";

const db = new Database("./nucleus.db");
const item = db.prepare("SELECT * FROM items ORDER BY saved_at DESC LIMIT 1").get() as any;

// Stored caption is the split first-sentence; rejoin with description to
// reconstruct the full original caption the classifier originally saw.
const fullCaption = item.description ? `${item.caption}\n\n${item.description}` : item.caption;

const spaces = db.prepare("SELECT id,name,description FROM spaces ORDER BY created_at").all() as any[];
const folders = db.prepare("SELECT space_id,name FROM folders ORDER BY created_at").all() as any[];
const foldersBy = new Map<string, string[]>();
for (const f of folders) foldersBy.set(f.space_id, [...(foldersBy.get(f.space_id) ?? []), f.name]);

const spaceList = spaces
  .map((s) => {
    const fl = foldersBy.get(s.id) ?? [];
    return `${s.name}${s.description ? ` — ${s.description}` : ""}${fl.length ? ` [folders: ${fl.join(", ")}]` : ""}`;
  })
  .join("\n");

const system =
  "Sort a saved post into the user's existing spaces (and a folder within, if one clearly fits). " +
  'Reply with JSON only: {"matched_space_name": string|null, "matched_folder_name": string|null, "suggested_space_name": string|null}. ' +
  "Prefer matching an existing space; set matched_space_name null only if none fit, then give suggested_space_name as one Capitalized word (no spaces/punctuation). " +
  "Set matched_folder_name only when matched_space_name is set and a folder of that space clearly fits, else null.";

const user = `${buildClassifierInput(fullCaption, item.platform, item.media_type)}\n\nExisting spaces (each with its folders):\n${spaceList}`;

console.log("=== URL ===\n" + item.url);
console.log("\n=== NEW compact SYSTEM message ===\n" + system);
console.log("\n=== NEW compact USER message ===\n" + user);

const client = new OpenAI({ apiKey: process.env.API_KEY!, baseURL: process.env.API_URL! });
const res = await client.chat.completions.create({
  model: process.env.MODEL!,
  response_format: { type: "json_object" },
  messages: [
    { role: "system", content: system },
    { role: "user", content: user },
  ],
});
console.log("\n=== response ===\n" + res.choices[0]?.message?.content);
console.log("\n=== token usage ===\n" + JSON.stringify(res.usage));
