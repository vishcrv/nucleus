import OpenAI from "openai";
import type { Space } from "../types.js";

export interface ClassifyResult {
  matched: Space | null;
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
  suggested_space_name: string | null;
}

export async function classifySpace(
  caption: string,
  platform: string,
  mediaType: string,
  spaces: Space[],
): Promise<ClassifyResult> {
  const spaceList = spaces.length
    ? spaces.map((s) => `- ${s.name}${s.description ? `: ${s.description}` : ""}`).join("\n")
    : "(no spaces exist yet)";

  const response = await getClient().chat.completions.create({
    model: process.env.MODEL!,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content:
          'You classify saved social posts into the user\'s existing organizational "spaces". ' +
          'Respond with strict JSON only: {"matched_space_name": string | null, "suggested_space_name": string | null}. ' +
          "Try hard to fit the item into one of the existing spaces — err toward matching rather than suggesting a new one. " +
          "Only return null for matched_space_name if the item genuinely does not fit any existing space. " +
          "When matched_space_name is null, suggest a new space name in suggested_space_name: exactly one word, capitalized, no spaces or punctuation.",
      },
      {
        role: "user",
        content: `A user saved a ${mediaType} from ${platform} with this caption:\n"""\n${caption}\n"""\n\nTheir existing spaces (folders for organizing saved content):\n${spaceList}`,
      },
    ],
  });

  const raw = response.choices[0]?.message?.content;
  if (!raw) {
    return { matched: null, suggested: null };
  }

  const parsed = JSON.parse(raw) as ClassifyJson;
  const matched = parsed.matched_space_name
    ? (spaces.find((s) => s.name === parsed.matched_space_name) ?? null)
    : null;

  const suggested = matched ? null : (parsed.suggested_space_name?.trim().split(/\s+/)[0] ?? null);

  return { matched, suggested };
}
