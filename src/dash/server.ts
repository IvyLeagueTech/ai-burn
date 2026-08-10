#!/usr/bin/env bun
import { mkdirSync, unlinkSync, writeFileSync } from "node:fs";
import { join, resolve, sep } from "node:path";
import { openDb } from "../db.ts";
import { ingestCursorCsv } from "../ingest-csv.ts";
import { endSession, startSession } from "../sessions.ts";
import { dashboardPayload } from "./data.ts";

const port = Number(process.env.AI_BURN_DASH_PORT ?? "8787");
const publicDir = join(import.meta.dir, "public");
const fontSans = resolve(
  import.meta.dir,
  "../../node_modules/@fontsource/ibm-plex-sans",
);
const fontMono = resolve(
  import.meta.dir,
  "../../node_modules/@fontsource/ibm-plex-mono",
);
const MAX_CSV_BYTES = 50 * 1024 * 1024;

const db = openDb();

const securityHeaders = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Content-Security-Policy":
    "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'self'",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      ...securityHeaders,
      "Content-Type": "application/json; charset=utf-8",
    },
  });
}

function error(message: string, status = 400): Response {
  return json({ error: message }, status);
}

function withHeaders(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(securityHeaders)) {
    if (!headers.has(k)) headers.set(k, v);
  }
  return new Response(res.body, { status: res.status, headers });
}

console.log(`ai-burn dashboard → http://127.0.0.1:${port}`);

Bun.serve({
  port,
  hostname: "127.0.0.1",
  async fetch(req) {
    const url = new URL(req.url);

    if (url.pathname === "/api/summary" && req.method === "GET") {
      const raw = Number(url.searchParams.get("days") ?? "30");
      const days = Number.isFinite(raw) ? Math.min(Math.max(raw, 1), 3650) : 30;
      return json(dashboardPayload(db, days));
    }

    if (url.pathname === "/api/ingest/csv" && req.method === "POST") {
      let tmpPath: string | null = null;
      try {
        const form = await req.formData();
        const file = form.get("file");
        if (!(file instanceof File)) return error("CSV file required");
        if (file.size <= 0) return error("CSV file is empty");
        if (file.size > MAX_CSV_BYTES) {
          return error("CSV exceeds 50 MB limit");
        }
        const name = file.name.toLowerCase();
        if (!name.endsWith(".csv") && file.type !== "text/csv") {
          return error("File must be a .csv export");
        }
        const projectRaw = String(form.get("project") ?? "").trim();
        const project =
          projectRaw && /^[a-z0-9][a-z0-9._-]{0,63}$/i.test(projectRaw)
            ? projectRaw
            : undefined;
        if (projectRaw && !project) {
          return error("Invalid project id");
        }
        const tmpDir = join(process.env.TMPDIR ?? "/tmp", "ai-burn-uploads");
        mkdirSync(tmpDir, { recursive: true });
        tmpPath = join(tmpDir, `upload-${Date.now()}-${crypto.randomUUID()}.csv`);
        writeFileSync(tmpPath, Buffer.from(await file.arrayBuffer()));
        const result = ingestCursorCsv(db, tmpPath, {
          defaultProject: project,
        });
        return json(result);
      } catch (err) {
        return error(err instanceof Error ? err.message : String(err), 500);
      } finally {
        if (tmpPath) {
          try {
            unlinkSync(tmpPath);
          } catch {
            // ignore cleanup failures
          }
        }
      }
    }

    if (url.pathname === "/api/session" && req.method === "POST") {
      try {
        const body = (await req.json()) as {
          action?: string;
          projectId?: string;
          workItem?: string;
          humanMinutes?: number;
        };
        if (body.action === "start") {
          if (!body.projectId) return error("projectId required");
          if (!/^[a-z0-9][a-z0-9._-]{0,63}$/i.test(body.projectId)) {
            return error("Invalid project id");
          }
          return json(
            startSession(db, {
              projectId: body.projectId,
              workItem: body.workItem?.slice(0, 200),
            }),
          );
        }
        if (body.action === "end") {
          const minutes = body.humanMinutes;
          if (
            minutes != null &&
            (!Number.isFinite(minutes) || minutes < 0 || minutes > 24 * 60)
          ) {
            return error("humanMinutes out of range");
          }
          return json(
            endSession(db, {
              humanMinutes: minutes,
              outcome: "done",
            }),
          );
        }
        return error("action must be start|end");
      } catch (err) {
        return error(err instanceof Error ? err.message : String(err), 500);
      }
    }

    if (url.pathname.startsWith("/fonts/plex-sans/")) {
      return serveFont(
        fontSans,
        url.pathname.slice("/fonts/plex-sans/".length),
      );
    }
    if (url.pathname.startsWith("/fonts/plex-mono/")) {
      return serveFont(
        fontMono,
        url.pathname.slice("/fonts/plex-mono/".length),
      );
    }

    if (url.pathname === "/" || url.pathname === "/index.html") {
      return withHeaders(
        new Response(Bun.file(join(publicDir, "index.html")), {
          headers: { "Content-Type": "text/html; charset=utf-8" },
        }),
      );
    }
    if (url.pathname === "/dash.css") {
      return withHeaders(
        new Response(Bun.file(join(publicDir, "dash.css")), {
          headers: { "Content-Type": "text/css; charset=utf-8" },
        }),
      );
    }
    if (url.pathname === "/dash.js") {
      return withHeaders(
        new Response(Bun.file(join(publicDir, "dash.js")), {
          headers: { "Content-Type": "text/javascript; charset=utf-8" },
        }),
      );
    }

    return withHeaders(new Response("Not found", { status: 404 }));
  },
});

function serveFont(root: string, subpath: string): Response {
  const resolvedRoot = resolve(root);
  const candidate = resolve(root, subpath || "index.css");
  if (
    candidate !== resolvedRoot &&
    !candidate.startsWith(resolvedRoot + sep)
  ) {
    return withHeaders(new Response("Not found", { status: 404 }));
  }
  const file = Bun.file(candidate);
  const type = candidate.endsWith(".css")
    ? "text/css; charset=utf-8"
    : candidate.endsWith(".woff2")
      ? "font/woff2"
      : candidate.endsWith(".woff")
        ? "font/woff"
        : "application/octet-stream";
  return withHeaders(
    new Response(file, { headers: { "Content-Type": type } }),
  );
}
