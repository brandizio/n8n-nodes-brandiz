import { NodeConnectionTypes } from "n8n-workflow";
import { describe, expect, it } from "vitest";
import { BrandizApi } from "../credentials/BrandizApi.credentials";
import type { INodeProperties, INodePropertyCollection, INodePropertyOptions } from "n8n-workflow";
import { Brandiz } from "../nodes/Brandiz/Brandiz.node";
import { OPERATIONS } from "../nodes/Brandiz/operations";

/**
 * The node's description is well formed: every operation has its handler and every parameter
 * shows only for its resource and operation, plus the rules n8n's community-node checks hold
 * (sorted lists, "Whether" booleans, the Limit and dynamic-list wording, sentence and title case).
 */

const node = new Brandiz();
const { properties } = node.description;
const resourceParam = properties.find((p) => p.name === "resource")!;
const operationParams = properties.filter((p) => p.name === "operation");
const fields = properties.filter((p) => p.name !== "resource" && p.name !== "operation");

const optionsOf = (p: INodeProperties) => (p.options ?? []) as INodePropertyOptions[];
const resources = optionsOf(resourceParam).map((o) => String(o.value));
const operationsOf = (resource: string) =>
  optionsOf(operationParams.find((p) => p.displayOptions?.show?.resource?.[0] === resource)!);

/** Every parameter, nested ones included, with where it sits. */
function walk(list: INodeProperties[], path = ""): { p: INodeProperties; at: string }[] {
  return list.flatMap((p) => {
    const at = `${path}${p.name}`;
    const nested = (p.options ?? []).flatMap((o) => {
      if ("values" in o) return walk((o as INodePropertyCollection).values, `${at}.${o.name}.`);
      if ("type" in o) return walk([o as INodeProperties], `${at}.`);
      return [];
    });
    return [{ p, at }, ...nested];
  });
}
const everything = walk(properties);

const SMALL = new Set([
  "a",
  "an",
  "and",
  "as",
  "at",
  "by",
  "for",
  "from",
  "in",
  "of",
  "on",
  "or",
  "the",
  "to",
  "vs",
  "with",
]);
const titleCased = (s: string) =>
  s
    .replace(/[(),→]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .every((w, n) => (n > 0 && SMALL.has(w)) || /^[A-Z0-9]/.test(w));
const sentences = (s: string) => s.split(/(?<=[.!?])\s+(?=[A-Z'])/).length;

describe("the node", () => {
  it("is a regular node n8n's AI Agent can use as a tool", () => {
    expect(node.description).toMatchObject({
      name: "brandiz",
      displayName: "Brandiz",
      icon: { light: "file:brandiz.svg", dark: "file:brandiz.svg" },
      version: 1,
      inputs: [NodeConnectionTypes.Main],
      outputs: [NodeConnectionTypes.Main],
      usableAsTool: true,
      credentials: [{ name: "brandizApi", required: true }],
    });
    expect(node.description.subtitle).toContain('$parameter["operation"]');
  });

  it("has the resources of §147.6, What's Working (§154) and Settings (§178), singular and sorted", () => {
    expect(resources).toEqual([
      "business",
      "calendar",
      "channel",
      "idea",
      "media",
      "package",
      "post",
      "results",
      "settings",
      "working",
    ]);
    expect(resourceParam.noDataExpression).toBe(true);
  });

  it("has a handler for every operation, and an operation for every handler", () => {
    const listed = resources.flatMap((r) => operationsOf(r).map((o) => `${r}:${String(o.value)}`));
    expect(listed.sort()).toEqual(Object.keys(OPERATIONS).sort());
    expect(listed).toHaveLength(26);
  });

  it("gives every operation an action and a description, as n8n words them", () => {
    for (const p of operationParams) {
      expect(p.noDataExpression).toBe(true);
      expect(optionsOf(p).map((o) => o.value)).toContain(p.default);
      for (const o of optionsOf(p)) {
        expect(o.action, String(o.value)).toBeTruthy();
        expect(o.description, String(o.value)).toBeTruthy();
        expect(o.action![0]).toMatch(/[A-Z]/);
        expect(o.action!.slice(1)).toBe(o.action!.slice(1).toLowerCase());
        if (o.name === "Get Many") {
          expect(o.action).toMatch(/^Get many /);
          expect(o.description).toMatch(/many/);
        }
      }
    }
  });

  it("shows every field only for its resource and operations, with unique names in each", () => {
    for (const p of fields) {
      const show = p.displayOptions?.show;
      expect(show?.resource, p.name).toHaveLength(1);
      const resource = String(show!.resource![0]);
      const ops = operationsOf(resource).map((o) => o.value);
      expect(show?.operation?.length, p.name).toBeGreaterThan(0);
      for (const op of show!.operation!) expect(ops, `${p.name} ${String(op)}`).toContain(op);
    }
    for (const r of resources)
      for (const op of operationsOf(r)) {
        const here = fields.filter(
          (p) =>
            p.displayOptions?.show?.resource?.[0] === r &&
            p.displayOptions?.show?.operation?.includes(op.value),
        );
        const names = here.map((p) => p.name);
        expect(new Set(names).size, `${r}:${String(op.value)} ${names.join(", ")}`).toBe(
          names.length,
        );
      }
  });

  it("follows the community-node checks on every parameter", () => {
    for (const { p, at } of everything) {
      expect(p.displayName.trim(), at).toBe(p.displayName);
      if (p.type !== "notice")
        expect(titleCased(p.displayName), `${at}: ${p.displayName}`).toBe(true);
      expect(p, at).toHaveProperty("default");
      if (p.type === "boolean") {
        expect(typeof p.default, at).toBe("boolean");
        expect(p.description, at).toMatch(/^Whether /);
      }
      if (p.type === "options")
        expect(
          optionsOf(p).map((o) => o.value),
          at,
        ).toContain(p.default);
      if (p.type === "multiOptions" || p.type === "collection" || p.type === "fixedCollection")
        expect(p.default, at).toEqual(p.type === "multiOptions" ? [] : {});
      if (p.typeOptions?.password) expect(p.type).toBe("string");
      if (p.placeholder && /url|https?:/i.test(p.placeholder))
        expect(p.placeholder).toMatch(/^e\.g\. /);
      for (const text of [p.description, p.hint].filter((t): t is string => Boolean(t))) {
        expect(text.trim(), at).toBe(text);
        expect(text[0], at).toMatch(/[A-Z'<]/);
        expect(text, at).not.toMatch(/\s{2,}|<br|\be\.g\.|\bi\.e\./);
        if (!text.startsWith("Choose from the list"))
          expect(text.endsWith("."), `${at}: ${text}`).toBe(sentences(text) > 1);
      }
      if (p.type === "options" || p.type === "multiOptions") {
        const names = optionsOf(p).map((o) => o.name);
        expect(new Set(names).size, at).toBe(names.length);
        expect(new Set(optionsOf(p).map((o) => o.value)).size, at).toBe(names.length);
        for (const n of names) expect(titleCased(n), `${at}: ${n}`).toBe(true);
        if (names.length >= 5)
          expect(names, `${at} sorted`).toEqual(
            [...names].sort((a, b) => a.localeCompare(b, "en")),
          );
        for (const o of optionsOf(p))
          if (o.description) {
            expect(o.description).not.toBe(o.name);
            expect(o.description.endsWith("."), `${at}: ${o.description}`).toBe(
              sentences(o.description) > 1,
            );
          }
      }
      if (p.type === "collection") {
        const names = (p.options as INodeProperties[]).map((o) => o.name);
        if (names.length >= 5) expect(names).toEqual([...names].sort());
        for (const o of p.options as INodeProperties[])
          expect(o.required, `${at}.${o.name}`).toBeUndefined();
      }
    }
  });

  it("words Limit, the dynamic channel list and Update Fields as n8n asks", () => {
    const limit = fields.find((p) => p.name === "limit")!;
    expect(limit).toMatchObject({
      displayName: "Limit",
      type: "number",
      default: 50,
      description: "Max number of results to return",
    });
    expect(limit.typeOptions).toEqual({ minValue: 1 });
    for (const p of fields.filter((f) => f.typeOptions?.loadOptionsMethod)) {
      expect(p.displayName).toMatch(/Names or IDs$/);
      expect(p.description).toBe(
        'Choose from the list, or specify IDs using an <a href="https://docs.n8n.io/code/expressions/">expression</a>',
      );
      expect(node.methods.loadOptions).toHaveProperty(p.typeOptions!.loadOptionsMethod!);
    }
    expect(
      fields.find((p) => p.displayOptions?.show?.operation?.[0] === "update")?.displayName,
    ).toBe("Update Fields");
  });

  it("tells that a version of a post that worked is an idea that uses nothing from the package", () => {
    const version = operationsOf("working").find((o) => o.value === "makeOurVersion")!;
    expect(version.description).toContain("Ideas board");
    expect(version.description).toContain("Uses nothing from the package.");
    const notice = fields.find((p) => p.name === "workingNotice")!;
    expect(notice.type).toBe("notice");
    expect(notice.displayName).toContain("never the post's");
  });

  it("tells that posts wait for the owner's Approve unless the key may post", () => {
    const post = operationsOf("post");
    for (const op of ["createOwn", "schedule"])
      expect(post.find((o) => o.value === op)?.description).toContain(
        "'Let it schedule and post for me'",
      );
  });
});

describe("the credential", () => {
  const cred = new BrandizApi();

  it("is an API key sent as the Bearer, tested on /api/v1/me", () => {
    expect(cred.name).toBe("brandizApi");
    expect(cred.displayName).toBe("Brandiz API");
    expect(cred.documentationUrl).toBe("https://www.brandiz.io/agents/n8n");
    expect(cred.authenticate).toEqual({
      type: "generic",
      properties: { headers: { Authorization: "=Bearer {{$credentials.apiKey}}" } },
    });
    expect(cred.test).toEqual({
      request: { baseURL: "={{$credentials.baseUrl}}", url: "/api/v1/me", method: "GET" },
    });
  });

  it("hides the key and defaults the Base URL", () => {
    const [key, base] = cred.properties;
    expect(key).toMatchObject({
      name: "apiKey",
      type: "string",
      typeOptions: { password: true },
      required: true,
    });
    expect(base).toMatchObject({
      name: "baseUrl",
      default: "https://www.brandiz.io",
      placeholder: "e.g. https://www.brandiz.io",
    });
  });
});
