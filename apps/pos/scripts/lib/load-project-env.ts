import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

let loaded = false;

export function getProjectRoot(): string {
  try {
    const here = dirname(fileURLToPath(import.meta.url));
    return resolve(here, "..", "..");
  } catch {
    return "/home/Jaki/kasir";
  }
}

export function loadProjectEnv(): void {
  if (loaded) return;
  loaded = true;

  const root = getProjectRoot();
  const candidates = [`${root}/.env.local`, `${root}/.env`];

  for (const file of candidates) {
    if (!existsSync(file)) continue;
    const contents = safeRead(file);
    if (!contents) continue;
    applyEnv(contents);
  }
}

function safeRead(path: string): string | null {
  try {
    return readFileSync(path, "utf8");
  } catch {
    return null;
  }
}

function applyEnv(contents: string): void {
  for (const rawLine of contents.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const equalsIndex = line.indexOf("=");
    if (equalsIndex <= 0) continue;
    const key = line.slice(0, equalsIndex).trim();
    if (!key || /[^A-Z0-9_]/i.test(key)) continue;
    if (process.env[key] !== undefined && process.env[key] !== "") continue;

    let value = line.slice(equalsIndex + 1).trim();
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.slice(1, -1).replace(/\\n/g, "\n").replace(/\\"/g, '"');
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.slice(1, -1);
    }
    process.env[key] = value;
  }
}
