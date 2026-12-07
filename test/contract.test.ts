import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Brandiz } from "../src/nodes/Brandiz/Brandiz.node";
import { THROUGH_SERVER } from "../src/nodes/Brandiz/transport";
import { fakeContext, type Call } from "./fake";

/**
 * Every call the node makes is a route of Brandiz.io's API (§147.5): each operation is run once
 * against the fake, and its method and path are looked up in the server's own route table
 * (`apps/web/lib/agent/api.ts` `ROUTES`, read as text). Skipped outside the monorepo.
 */

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const api = path.join(root, "..", "..", "apps", "web", "lib", "agent", "api.ts");

const POST = { id: "p_1", title: "t", kind: "poster", state: "draft", media: [] };
/** One answer that every handler can read. */
const ANY = {
  post: POST,
  posts: [POST],
  channels: [{ id: "c_ig", platform: "instagram", handle: "@x", label: "X" }],
  posters: [],
  reels: [],
  media: { id: "uploads/ws/a.jpg" },
  id: "uploads/ws/big.mp4",
  upload_url: "https://storage.example.test/put",
  method: "PUT",
  headers: {},
};

const small = { data: Buffer.from("jpeg"), mimeType: "image/jpeg", fileName: "a.jpg" };
const big = { data: Buffer.alloc(THROUGH_SERVER + 1), mimeType: "video/mp4", fileName: "b.mp4" };
const post = (operation: string, more: Record<string, unknown> = {}) => ({
  resource: "post",
  operation,
  postId: "p_1",
  ...more,
});

/** Every operation, with parameters that reach its calls (uploads both small and big). */
const RUNS: { params: Record<string, unknown>; binary?: Record<string, typeof small> }[] = [
  { params: { resource: "business", operation: "get" } },
  { params: { resource: "calendar", operation: "get", days: 7 } },
  { params: { resource: "channel", operation: "getMany" } },
  { params: { resource: "idea", operation: "getMany" } },
  { params: { resource: "package", operation: "get" } },
  { params: { resource: "results", operation: "get" } },
  {
    params: { resource: "media", operation: "upload", source: "binary", binaryPropertyName: "s" },
    binary: { s: small },
  },
  {
    params: { resource: "media", operation: "upload", source: "binary", binaryPropertyName: "b" },
    binary: { b: big },
  },
  {
    params: { resource: "media", operation: "upload", source: "url", url: "https://x.test/a.jpg" },
  },
  { params: { resource: "media", operation: "download", mediaId: "uploads/ws/a.jpg" } },
  {
    params: post("create", {
      kind: "poster",
      posterRecipe: "offer",
      title: "t",
      slides: { slide: [{ headline: "h" }] },
      caption: "c",
      picture: "p",
    }),
  },
  {
    params: post("createOwn", { caption: "c", mediaSource: "binary", binaryPropertyName: "s" }),
    binary: { s: small },
  },
  {
    params: post("ask", {
      about: "Our winter menu starts this Friday",
      additionalFields: { photoIds: "uploads/ws/a.jpg" },
    }),
  },
  { params: post("get") },
  { params: post("getMany") },
  { params: post("getStatus") },
  { params: post("makePoster") },
  { params: post("makeReel", { options: { look: "glass" } }) },
  { params: post("schedule", { when: "now", channels: ["c_ig"] }) },
  { params: post("stop") },
  { params: post("approve", { decisionOptions: { version: 2, by: "Ali" } }) },
  { params: post("askForChanges", { note: "Brighter." }) },
  { params: post("disapprove", { decisionOptions: { version: 1, reason: "No." } }) },
  { params: post("update", { updateFields: { title: "New" } }) },
  { params: { resource: "settings", operation: "get", guide: true } },
  { params: { resource: "settings", operation: "update", changes: '{"voice":"expert"}' } },
  { params: { resource: "working", operation: "getMany" } },
  {
    params: {
      resource: "working",
      operation: "makeOurVersion",
      workingPostId: "5f0c1a2b-3c4d-4e5f-8a9b-0c1d2e3f4a5b",
    },
  },
];

/** `POST /posts/{id}/poster` (or `/working/{id}/version`) from a recorded call to Brandiz.io. */
const routeOf = (c: Call) =>
  `${c.method} ${c.path
    .replace(/^\/api\/v1/, "")
    .replace(/^\/posts\/(?!(?:own|ask)$)[^/]+/, "/posts/{id}")
    .replace(/^\/working\/[^/]+(?=\/version$)/, "/working/{id}")}`;

describe.skipIf(!existsSync(api))("the API's routes", () => {
  it("has a route for every call the node makes", async () => {
    const text = readFileSync(api, "utf8");
    const routes = new Set(
      [...text.matchAll(/method:\s*"(GET|POST|PATCH)",\s*path:\s*"([^"]+)"/g)].map(
        (m) => `${m[1]} ${m[2]}`,
      ),
    );
    expect(routes.size).toBeGreaterThan(10);

    const used = new Set<string>();
    for (const r of RUNS) {
      const fake = fakeContext({
        params: r.params,
        ...(r.binary ? { binary: r.binary } : {}),
        routes: () => ({ body: ANY }),
      });
      await new Brandiz().execute.call(fake.ctx);
      for (const c of fake.calls) if (c.credential) used.add(routeOf(c));
    }
    const missing = [...used].filter((u) => !routes.has(u));
    expect(missing).toEqual([]);
    // Every route an n8n user needs is used (only /me is the credential's test).
    expect([...routes].filter((r) => !used.has(r)).sort()).toEqual(["GET /me"]);
  });
});
