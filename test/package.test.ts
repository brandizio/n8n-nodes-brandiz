import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  CAPTIONS,
  CAROUSEL_RECIPES,
  LOOKS,
  MUSIC,
  POSTER_RECIPES,
  REEL_RECIPES,
  VOICES,
} from "../nodes/Brandiz/description";
import { VERSION } from "../nodes/Brandiz/transport";

/**
 * The package as n8n installs it: package.json's `n8n` field, a CommonJS build that loads with
 * plain `require` and needs nothing but `n8n-workflow`, which n8n supplies (no other package),
 * the icon and codex beside the node, and the lists kept in step with Brandiz.io.
 */

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
  name: string;
  version: string;
  author: { name: string; email?: string; url: string };
  license: string;
  private?: boolean;
  keywords: string[];
  files: string[];
  dependencies?: object;
  peerDependencies: Record<string, string>;
  peerDependenciesMeta: Record<string, { optional: boolean }>;
  n8n: { n8nNodesApiVersion: number; credentials: string[]; nodes: string[] };
};
const out = path.join(root, "test", ".scratch-build");
const filesIn = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const full = path.join(dir, n);
    return statSync(full).isDirectory() ? filesIn(full) : [full];
  });
/** Every source file the build compiles, in n8n's own layout. */
const sources = () => [
  ...filesIn(path.join(root, "credentials")),
  ...filesIn(path.join(root, "nodes")),
];

describe("package.json", () => {
  it("is a public n8n community package with no dependencies", () => {
    expect(pkg).toMatchObject({
      name: "n8n-nodes-brandiz",
      version: "0.2.3",
      repository: { type: "git", url: "git+https://github.com/brandizio/n8n-nodes-brandiz.git" },
      license: "MIT",
      files: ["dist"],
    });
    expect(pkg.private).toBeUndefined();
    expect(pkg.keywords).toContain("n8n-community-node-package");
    expect(pkg.dependencies).toBeUndefined();
    // n8n's scan wants exactly this peer; n8n supplies its own copy, so npm never adds one.
    expect(pkg.peerDependencies).toEqual({ "n8n-workflow": "*" });
    expect(pkg.peerDependenciesMeta["n8n-workflow"]?.optional).toBe(true);
    expect(pkg.n8n).toEqual({
      n8nNodesApiVersion: 1,
      credentials: ["dist/credentials/BrandizApi.credentials.js"],
      nodes: ["dist/nodes/Brandiz/Brandiz.node.js"],
    });
    expect(VERSION).toBe(pkg.version);
    // n8n's creator portal reads the author's email from npm: it refused 0.2.0, which had none.
    expect(pkg.author).toMatchObject({ name: "Brandiz.io", url: "https://www.brandiz.io" });
    expect(pkg.author.email).toMatch(/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/);
  });

  it("keeps each node's and credential's source where n8n's verification looks for it", () => {
    // n8n's creator portal maps dist/credentials/X.js to credentials/X.ts at the repo's root: it
    // refused 0.2.1 ("Can't find credential file in repo"), whose sources were under src/.
    for (const built of [...pkg.n8n.credentials, ...pkg.n8n.nodes]) {
      const source = built.replace(/^dist\//, "").replace(/\.js$/, ".ts");
      expect(existsSync(path.join(root, source)), source).toBe(true);
    }
  });

  it("imports nothing but its own files and n8n-workflow in the source", () => {
    const src = sources().filter((f) => f.endsWith(".ts"));
    expect(src.length).toBeGreaterThan(4);
    for (const file of src) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/^import\s+[^;]*?from\s+["']([^"']+)["']/gms))
        expect(m[1], `${file} imports ${m[1]}`).toMatch(/^(\.\.?\/|n8n-workflow$)/);
    }
  });

  it("throws only n8n's own errors, and no string connection types", () => {
    // What n8n's scan for verified nodes asks: errors n8n shows with their status and item, and
    // NodeConnectionTypes for inputs and outputs.
    for (const file of sources().filter((f) => f.endsWith(".ts"))) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/\bthrow\s+new\s+(\w+)/g))
        expect(m[1], `${file} throws ${m[1]}`).toMatch(/^Node(Api|Operation)Error$/);
      expect(text, file).not.toMatch(/\b(inputs|outputs):\s*\[\s*["']/);
    }
  });
});

describe("the build", () => {
  beforeAll(() => {
    execFileSync(process.execPath, [path.join(root, "scripts", "build.mjs"), "--out", out], {
      cwd: root,
      stdio: "pipe",
    });
  }, 60_000);
  afterAll(() => rmSync(out, { recursive: true, force: true }));

  const built = (p: string) => path.join(out, p.replace(/^dist\//, ""));

  it("puts the node, the credential, the icon and the codex where package.json says", () => {
    for (const p of [...pkg.n8n.nodes, ...pkg.n8n.credentials])
      expect(existsSync(built(p)), p).toBe(true);
    expect(existsSync(path.join(out, "nodes/Brandiz/brandiz.svg"))).toBe(true);
    const codex = JSON.parse(
      readFileSync(path.join(out, "nodes/Brandiz/Brandiz.node.json"), "utf8"),
    );
    expect(codex.node).toBe("n8n-nodes-brandiz.brandiz");
  });

  it("requires nothing but itself and n8n-workflow, so n8n loads it with no dependencies", () => {
    for (const file of filesIn(out).filter((f) => f.endsWith(".js"))) {
      const text = readFileSync(file, "utf8");
      for (const m of text.matchAll(/require\(\s*["']([^"']+)["']\s*\)/g))
        expect(m[1], `${file} requires ${m[1]}`).toMatch(/^(\.\.?\/|n8n-workflow$)/);
      expect(text, file).not.toMatch(/\bimport\s*\(|^import\s|^export\s/m);
      // n8n's checks for verified nodes: no environment variables, no files read or written.
      expect(text, file).not.toMatch(/process\.env|readFileSync|writeFileSync|\bfs\./);
    }
  });

  it("loads with plain require, as n8n loads it", () => {
    const load = createRequire(path.join(out, "index.js"));
    const { Brandiz } = load(built(pkg.n8n.nodes[0]!)) as {
      Brandiz: new () => { description: { name: string } };
    };
    const { BrandizApi } = load(built(pkg.n8n.credentials[0]!)) as {
      BrandizApi: new () => { name: string };
    };
    expect(new Brandiz().description.name).toBe("brandiz");
    expect(new BrandizApi().name).toBe("brandizApi");
  });
});

/**
 * The lists in the node follow Brandiz.io's own: a recipe, look, voice, music feel or caption
 * style added or renamed in the app shows up here as a failing test. (Skipped outside the
 * monorepo, where the app isn't beside the package.)
 */
const web = path.join(root, "..", "..", "apps", "web", "lib");
describe.skipIf(!existsSync(web))("in step with Brandiz.io", () => {
  const read = (f: string) => readFileSync(path.join(web, f), "utf8");
  const values = (list: { value: unknown }[]) => list.map((o) => String(o.value)).sort();
  const between = (text: string, from: string, to: string) => {
    const a = text.indexOf(from);
    const b = text.indexOf(to, a + from.length);
    expect(a, from).toBeGreaterThanOrEqual(0);
    return text.slice(a, b < 0 ? undefined : b);
  };
  /** A list's entries, after its type annotation. */
  const list = (text: string, name: string) => {
    const block = between(text, `export const ${name}`, "];");
    return block.slice(block.indexOf("= ["));
  };
  const quoted = (text: string, key: string) =>
    [...text.matchAll(new RegExp(`${key}:\\s*"([^"]*)"`, "g"))].map((m) => m[1]!);

  it("has the app's recipes for each kind", () => {
    const kinds = read("post-kinds.ts");
    const recipes = (from: string, to: string) => quoted(between(kinds, from, to), "recipe").sort();
    expect(values(POSTER_RECIPES)).toEqual(recipes('id: "still"', 'id: "carousel"'));
    expect(values(CAROUSEL_RECIPES)).toEqual(recipes('id: "carousel"', 'id: "short_video"'));
    expect(values(REEL_RECIPES)).toEqual(recipes('id: "short_video"', 'id: "text"'));
  });

  it("has the app's looks, voices, music feels and caption styles", () => {
    const looks = read("look-options.ts");
    const lookIds = quoted(list(looks, "LOOK_CHOICES"), "id").filter((id) => id !== "auto");
    expect(values(LOOKS)).toEqual(lookIds.sort());
    const voiceIds = quoted(list(looks, "VOICE_CHOICES"), "id").map((id) => id || "none");
    expect(values(VOICES)).toEqual(voiceIds.sort());

    const recipes = read("reel-recipes.ts");
    const strings = (from: string) =>
      [...between(recipes, from, "]").matchAll(/"([^"]+)"/g)].map((m) => m[1]!).sort();
    expect(values(MUSIC)).toEqual(strings("export const MUSIC_FEELS"));
    expect(values(CAPTIONS)).toEqual(strings("export const REEL_CAPTIONS"));
  });
});
