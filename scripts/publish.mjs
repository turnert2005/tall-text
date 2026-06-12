// Publish the extension via tfx. The PAT is read from .env and passed to a
// directly-spawned node process (no shell), so it does not enter shell
// history or cmd.exe parsing; like any CLI argument it remains visible to
// local process enumeration while tfx runs.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const env = Object.fromEntries(
  readFileSync(join(root, ".env"), "utf8")
    .split(/\r?\n/)
    .filter((l) => l.includes("="))
    .map((l) => [l.slice(0, l.indexOf("=")).trim(), l.slice(l.indexOf("=") + 1).trim()])
);

const token = env.TALLTEXT_PUBLISH_PAT || env.TALLTEXT_DEV_PAT;
if (!token) {
  console.error("No TALLTEXT_PUBLISH_PAT or TALLTEXT_DEV_PAT in .env");
  process.exit(1);
}

const tfxEntry = join(root, "node_modules", "tfx-cli", "_build", "tfx-cli.js");
const result = spawnSync(
  process.execPath,
  [tfxEntry, "extension", "publish", "--manifest-globs", "vss-extension.json", "--output-path", "out", "--no-prompt", "--auth-type", "pat", "--token", token],
  { cwd: root, stdio: ["ignore", "inherit", "inherit"], shell: false }
);
process.exit(result.status ?? 1);
