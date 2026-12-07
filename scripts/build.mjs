// Builds the package n8n loads: TypeScript to CommonJS in dist/ (or --out <dir>), then the icon
// and the node's codex file beside the compiled node. No bundler: n8n requires each file itself.
import { execFileSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const at = process.argv.indexOf("--out");
const out = path.resolve(root, at > 0 && process.argv[at + 1] ? process.argv[at + 1] : "dist");

rmSync(out, { recursive: true, force: true });
const tsc = createRequire(import.meta.url).resolve("typescript/bin/tsc");
execFileSync(
  process.execPath,
  [tsc, "-p", path.join(root, "tsconfig.build.json"), "--outDir", out],
  {
    cwd: root,
    stdio: "inherit",
  },
);

// The sources sit where n8n's verification looks for them: package.json's
// dist/credentials/X.js is credentials/X.ts at the root, dist/nodes/… is nodes/….
const SOURCES = ["credentials", "nodes"];
const assets = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) return assets(full);
    return /\.svg$|\.node\.json$/.test(name) ? [full] : [];
  });
for (const file of SOURCES.flatMap((dir) => assets(path.join(root, dir)))) {
  const to = path.join(out, path.relative(root, file));
  mkdirSync(path.dirname(to), { recursive: true });
  cpSync(file, to);
}
