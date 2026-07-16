import OpenAI from "openai";
import { buildClassifierInput } from "../src/core/buildClassifierInput.js";

// Ad-hoc eval: compares the OLD verbose prompt vs the NEW compact prompt for
// classifySpace, on real + synthetic captions. Reports prompt_tokens and the
// space each prompt routes to. Run: tsx --env-file=.env scripts/eval-classify.ts

const client = new OpenAI({ apiKey: process.env.API_KEY!, baseURL: process.env.API_URL! });
const MODEL = process.env.MODEL!;

const spaces = [
  { name: "Speak", description: "Public speaking & communication skills", folders: [] as string[] },
  { name: "Claude", description: "practices related claude, skills, claude code", folders: [] },
  { name: "design", description: "ui, frontend", folders: ["components", "tools"] },
  { name: "Movies", description: null as string | null, folders: [] },
];

const OLD_SYSTEM =
  'You classify saved social posts into the user\'s existing organizational "spaces", and optionally into a folder within that space. ' +
  'Respond with strict JSON only: {"matched_space_name": string | null, "matched_folder_name": string | null, "suggested_space_name": string | null}. ' +
  "Try hard to fit the item into one of the existing spaces — err toward matching rather than suggesting a new one. " +
  "Only return null for matched_space_name if the item genuinely does not fit any existing space. " +
  "When matched_space_name is null, suggest a new space name in suggested_space_name: exactly one word, capitalized, no spaces or punctuation. " +
  "If matched_space_name is set and that space has folders, also try to fit the item into one of that space's folders in matched_folder_name — only if it clearly belongs there; otherwise leave matched_folder_name null so the item sits directly in the space. " +
  "Never set matched_folder_name if matched_space_name is null.";

const NEW_SYSTEM =
  "Sort a saved post into the user's existing spaces (and a folder within, if one clearly fits). " +
  'Reply with JSON only: {"matched_space_name": string|null, "matched_folder_name": string|null, "suggested_space_name": string|null}. ' +
  "Prefer matching an existing space; set matched_space_name null only if none fit, then give suggested_space_name as one Capitalized word (no spaces/punctuation). " +
  "Set matched_folder_name only when matched_space_name is set and a folder of that space clearly fits, else null.";

const oldSpaceList = spaces
  .map((s) => `- ${s.name}${s.description ? `: ${s.description}` : ""}\n  folders: ${s.folders.length ? s.folders.join(", ") : "(none)"}`)
  .join("\n");
const newSpaceList = spaces
  .map((s) => `${s.name}${s.description ? ` — ${s.description}` : ""}${s.folders.length ? ` [folders: ${s.folders.join(", ")}]` : ""}`)
  .join("\n");

function oldUser(caption: string, platform: string, mediaType: string) {
  return `A user saved a ${mediaType} from ${platform} with this caption:\n"""\n${caption}\n"""\n\nTheir existing spaces (folders for organizing saved content), each with any sub-folders listed beneath it:\n${oldSpaceList}`;
}
function newUser(caption: string, platform: string, mediaType: string) {
  return `${buildClassifierInput(caption, platform, mediaType)}\n\nExisting spaces (each with its folders):\n${newSpaceList}`;
}

async function run(system: string, user: string) {
  const res = await client.chat.completions.create({
    model: MODEL,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  });
  const parsed = JSON.parse(res.choices[0]?.message?.content ?? "{}");
  return { space: parsed.matched_space_name ?? `(new: ${parsed.suggested_space_name})`, tokens: res.usage?.prompt_tokens ?? 0 };
}

const MENTALIST_FULL =
  "The Mentalist is a gripping crime drama that blends psychological insight with detective work. The story follows Patrick Jane, a former psychic medium who now works as a consultant for the California Bureau of Investigation (CBI).\n\n" +
  "Patrick isn't actually psychic—he uses his sharp observational skills, understanding of human behavior, and mastery of manipulation to solve complex cases. His charm, wit, and unconventional methods often clash with the more by-the-book approach of law enforcement, especially with agent Teresa Lisbon, who leads the team he assists.\n\n" +
  "Behind his playful and confident personality lies a darker motive: Patrick is driven by a personal vendetta against Red John, a serial killer responsible for the murder of his wife and daughter.\n\n" +
  "Known for its clever storytelling, character-driven plots, and psychological twists, The Mentalist stands out as a unique take on the crime genre—where the mind is the most powerful weapon.\n\nCreds/menjane_\n\n#thementalist #patrickjane #psychology #crime #tvseries";

const cases = [
  { name: "Mentalist FULL (long, hashtags, subject in s1)", expect: "Movies", caption: MENTALIST_FULL, platform: "Instagram", mediaType: "Short-form video" },
  { name: "Batman (medium, no hashtags)", expect: "Movies", caption: "The Batman: Part II is officially back in the spotlight as DC Studios and Matt Reeves have unveiled the film's official first-look logo, reigniting excitement for Robert Pattinson's return as the Dark Knight.", platform: "Instagram", mediaType: "Short-form video" },
  { name: "Subject in sentence 2 + hashtags", expect: "Claude", caption: "Ever wondered how to get more out of your AI tools? This clip walks through building custom Claude Code skills and slash commands to automate your dev workflow end to end.\n\n#claude #claudecode #ai #devtools #automation", platform: "Instagram", mediaType: "Short-form video" },
  { name: "All hashtags, no prose", expect: "design", caption: "#ui #uidesign #frontend #figma #components #designsystem", platform: "Instagram", mediaType: "Image" },
  { name: "Public speaking (short)", expect: "Speak", caption: "Three ways to open a talk so the room actually listens. Practice these before your next presentation.\n\n#publicspeaking #communication #speaking", platform: "Instagram", mediaType: "Short-form video" },
];

const rows: any[] = [];
for (const c of cases) {
  const [oldR, newR] = await Promise.all([
    run(OLD_SYSTEM, oldUser(c.caption, c.platform, c.mediaType)),
    run(NEW_SYSTEM, newUser(c.caption, c.platform, c.mediaType)),
  ]);
  rows.push({
    case: c.name,
    expect: c.expect,
    old_space: oldR.space,
    new_space: newR.space,
    old_tok: oldR.tokens,
    new_tok: newR.tokens,
    saved: `${(100 * (1 - newR.tokens / oldR.tokens)).toFixed(0)}%`,
    old_ok: oldR.space === c.expect,
    new_ok: newR.space === c.expect,
  });
}

console.table(rows);
const oldAcc = rows.filter((r) => r.old_ok).length;
const newAcc = rows.filter((r) => r.new_ok).length;
const oldTot = rows.reduce((a, r) => a + r.old_tok, 0);
const newTot = rows.reduce((a, r) => a + r.new_tok, 0);
console.log(`\nAccuracy   old ${oldAcc}/${rows.length}   new ${newAcc}/${rows.length}`);
console.log(`Tokens     old ${oldTot}   new ${newTot}   saved ${(100 * (1 - newTot / oldTot)).toFixed(1)}%`);
