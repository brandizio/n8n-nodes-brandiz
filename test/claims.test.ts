import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { BrandizApi } from "../credentials/BrandizApi.credentials";
import type { INodeProperties, INodePropertyOptions } from "n8n-workflow";
import { Brandiz } from "../nodes/Brandiz/Brandiz.node";

/**
 * Every word this package publishes (the README on npm, the node's labels and help in n8n,
 * package.json's description) passes Brandiz.io's claims guard (CLAUDE.md "Content truth"):
 * no invented numbers, rankings, guarantees or social proof. The guard is the monorepo's own
 * `@dss/claims`, loaded by name so the published package lists no internal dependency; outside
 * the monorepo this test is skipped.
 */

type Facts = {
  name?: string;
  approved: string[];
  banned: { re: string; why: string }[];
  careful: { re: string; why: string }[];
};
type Guard = {
  checkAll: (
    facts: Facts,
    texts: readonly string[],
  ) => { errors: { why: string }[]; warnings: { why: string }[] };
};

const GUARD = "@dss/claims";
const guard = (await import(/* @vite-ignore */ GUARD).catch(() => null)) as Guard | null;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

/** The node's words: labels, help, hints, notices and every option's name and description. */
function words(list: INodeProperties[]): string[] {
  return list.flatMap((p) => [
    p.displayName,
    p.description ?? "",
    p.hint ?? "",
    p.placeholder ?? "",
    ...(p.options ?? []).flatMap((o) => {
      if ("values" in o) return [o.displayName, ...words(o.values)];
      if ("type" in o) return words([o]);
      const opt = o as INodePropertyOptions;
      return [opt.name, opt.description ?? "", opt.action ?? ""];
    }),
  ]);
}

describe.skipIf(!guard)("the claims guard", () => {
  it("passes every published word: no invented numbers, rankings, guarantees or social proof", () => {
    const facts: Facts = {
      name: "Brandiz.io",
      // The API's and the studio's own rules (§147.5, the post kinds), not claims.
      approved: [
        "up to 120 characters",
        "3 to 7",
        "1 to 4 scenes",
        "20 to 35 seconds",
        "up to 60",
        "at most 50 posts",
        "up to 100 MB",
        "the last 30 days",
        "120 requests a minute",
        "1 to 10 pictures",
        // §235: what POST /posts/ask takes (`TeamAsk` in apps/web/lib/agent/api.ts).
        "up to 600 characters",
        "up to 80 characters",
        "up to 160 characters",
        // The oldest n8n whose n8n-workflow (1.83.0) has `NodeConnectionTypes`.
        "n8n 1.85 or later",
        "0.2.3",
        "0.2.2",
        "0.2.1",
        "0.2.0",
        "0.1.1",
        "0.1.0",
      ],
      banned: [
        { re: "#1|number one|best[- ]in[- ]class", why: "No ranking claims" },
        { re: "guarantee", why: "No guarantees" },
        { re: "award", why: "No awards" },
        { re: "trusted by|loved by", why: "No social proof we can't show" },
        { re: "\\b\\d(\\.\\d)?\\s*(/\\s*5|stars?)\\b", why: "No ratings" },
      ],
      careful: [],
    };
    // Quoted words are examples or what someone types, not our claims.
    const unquoted = (t: string) => t.replace(/"[^"\n]*"/g, '""');
    const pkg = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")) as {
      description: string;
    };
    const texts = [
      unquoted(readFileSync(path.join(root, "README.md"), "utf8")),
      pkg.description,
      new Brandiz().description.description,
      ...words(new Brandiz().description.properties),
      ...words(new BrandizApi().properties),
    ].filter(Boolean);
    const r = guard!.checkAll(facts, texts);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });
});
