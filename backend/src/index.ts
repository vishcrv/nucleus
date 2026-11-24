import { serve } from "@hono/node-server";
import { serveStatic } from "@hono/node-server/serve-static";
import { Hono } from "hono";
import { cors } from "hono/cors";
import { migrate } from "./db/migrate.js";
import { errorResponse } from "./lib/errors.js";
import { spaces } from "./routes/spaces.js";
import { folders } from "./routes/folders.js";
import { items } from "./routes/items.js";
import { save } from "./routes/save.js";
import { settings } from "./routes/settings.js";
import { skills, plugins } from "./routes/skills.js";

for (const key of ["APIFY_API_TOKEN"]) {
  if (!process.env[key]) {
    console.error(`Missing required env var ${key}. Set it in backend/.env before starting.`);
    process.exit(1);
  }
}

migrate();

const app = new Hono();

app.use(
  "*",
  cors({
    origin: (process.env.CORS_ORIGIN ?? "http://localhost:48213").split(","),
  }),
);

app.onError((err, c) => errorResponse(c, err));

app.get("/health", (c) => c.json({ ok: true }));
// Locally cached preview images (see core/cacheImage.ts).
app.use("/media/*", serveStatic({ root: "./" }));
app.route("/api/spaces", spaces);
app.route("/api/folders", folders);
app.route("/api/items", items);
app.route("/api/save", save);
app.route("/api/settings", settings);
app.route("/api/skills", skills);
app.route("/api/plugins", plugins);

const port = Number(process.env.PORT ?? 3000);

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`nucleus backend listening on http://localhost:${info.port}`);
});
