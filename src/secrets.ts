import { homedir } from "node:os";

/**
 * Resolve Cursor Admin API key without ever printing it.
 * Order: process env → .env in cwd → Keychain service CURSOR_ADMIN_API_KEY
 */
export function resolveCursorApiKey(): string | null {
  const fromEnv = process.env.CURSOR_ADMIN_API_KEY?.trim();
  if (fromEnv) return fromEnv;

  try {
    const proc = Bun.spawnSync(
      [
        "security",
        "find-generic-password",
        "-a",
        Bun.env.USER ?? homedir().split("/").pop() ?? "",
        "-s",
        "CURSOR_ADMIN_API_KEY",
        "-w",
      ],
      { stdout: "pipe", stderr: "pipe" },
    );
    if (proc.exitCode === 0) {
      const key = new TextDecoder().decode(proc.stdout).trim();
      if (key) return key;
    }
  } catch {
    // Keychain unavailable in some sandboxes — fall through
  }

  return null;
}

export function keychainSetupHint(): string {
  return [
    "Store the Cursor Admin API key (Dashboard → API Keys) in Keychain:",
    `  security add-generic-password -a "$USER" -s "CURSOR_ADMIN_API_KEY" -w "<paste-key-here>" -U`,
    "Or export CURSOR_ADMIN_API_KEY for a single shell session.",
    "Never paste the key into chat or commit it.",
  ].join("\n");
}
