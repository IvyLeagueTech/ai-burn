import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export type ProjectRecord = {
  id: string;
  tier: string;
  label: string;
};

const BUILTIN_MINIMAL: ProjectRecord[] = [
  { id: "unattributed", tier: "ops", label: "Unattributed (quarantine)" },
];

/** User config dir: ~/.config/ai-burn/projects.json */
export function userProjectsPath(): string {
  return (
    process.env.AI_BURN_PROJECTS_PATH ??
    join(homedir(), ".config/ai-burn/projects.json")
  );
}

function repoExamplePath(): string {
  return join(import.meta.dir, "..", "config", "projects.example.json");
}

function repoIltPath(): string {
  return join(import.meta.dir, "..", "config", "projects.ilt.json");
}

export function loadProjects(): ProjectRecord[] {
  const path = userProjectsPath();
  if (existsSync(path)) {
    return parseProjectsFile(path);
  }

  // Dogfood convenience: if ILT overlay exists beside the repo and no user
  // config yet, prefer it when AI_BURN_PROFILE=ilt (or auto-detect file).
  const profile = process.env.AI_BURN_PROFILE;
  if (profile === "ilt" && existsSync(repoIltPath())) {
    return parseProjectsFile(repoIltPath());
  }

  if (existsSync(repoExamplePath())) {
    return parseProjectsFile(repoExamplePath());
  }

  return BUILTIN_MINIMAL;
}

export function ensureUserProjectsFromExample(): string {
  const dest = userProjectsPath();
  if (existsSync(dest)) return dest;
  mkdirSync(dirname(dest), { recursive: true });
  const src = existsSync(repoExamplePath())
    ? repoExamplePath()
    : null;
  const body = src
    ? readFileSync(src, "utf8")
    : JSON.stringify(BUILTIN_MINIMAL, null, 2) + "\n";
  writeFileSync(dest, body, { mode: 0o600 });
  return dest;
}

export function installProfile(profile: "example" | "ilt"): string {
  const dest = userProjectsPath();
  mkdirSync(dirname(dest), { recursive: true });
  const src = profile === "ilt" ? repoIltPath() : repoExamplePath();
  if (!existsSync(src)) {
    throw new Error(`Missing profile file: ${src}`);
  }
  writeFileSync(dest, readFileSync(src, "utf8"), { mode: 0o600 });
  return dest;
}

function parseProjectsFile(path: string): ProjectRecord[] {
  const raw = JSON.parse(readFileSync(path, "utf8")) as unknown;
  if (!Array.isArray(raw)) {
    throw new Error(`Projects file must be a JSON array: ${path}`);
  }
  const projects: ProjectRecord[] = [];
  for (const row of raw) {
    if (
      !row ||
      typeof row !== "object" ||
      typeof (row as ProjectRecord).id !== "string" ||
      typeof (row as ProjectRecord).tier !== "string" ||
      typeof (row as ProjectRecord).label !== "string"
    ) {
      throw new Error(`Invalid project row in ${path}`);
    }
    projects.push({
      id: (row as ProjectRecord).id,
      tier: (row as ProjectRecord).tier,
      label: (row as ProjectRecord).label,
    });
  }
  if (!projects.some((p) => p.id === "unattributed")) {
    projects.push({
      id: "unattributed",
      tier: "ops",
      label: "Unattributed (quarantine)",
    });
  }
  return projects;
}
