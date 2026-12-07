import { NodeApiError, NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  ILoadOptionsFunctions,
  INodeExecutionData,
  INodePropertyOptions,
  JsonObject,
} from "n8n-workflow";
import {
  answerHeader,
  brandizApi,
  bytesOf,
  dispositionName,
  fileNameOf,
  fullResponse,
  isoDay,
  isoTime,
  multipartFile,
  objectOf,
  THROUGH_SERVER,
} from "./transport";

/** One operation for one input item: the items it outputs (the node adds the pairing). */
type Run = (ctx: IExecuteFunctions, i: number) => Promise<INodeExecutionData[]>;

/** The node while it runs, as the item builders need it: for its errors. */
type HasNode = Pick<IExecuteFunctions, "getNode">;

const textParam = (ctx: IExecuteFunctions, name: string, i: number): string => {
  const v = ctx.getNodeParameter(name, i, "");
  return typeof v === "string" ? v.trim() : v === undefined || v === null ? "" : String(v).trim();
};

const needText = (ctx: IExecuteFunctions, name: string, label: string, i: number): string => {
  const v = textParam(ctx, name, i);
  if (!v)
    throw new NodeOperationError(ctx.getNode(), `'${label}' is empty`, {
      description: `Fill in '${label}'.`,
      itemIndex: i,
    });
  return v;
};

const objectParam = (ctx: IExecuteFunctions, name: string, i: number): IDataObject => {
  const v = ctx.getNodeParameter(name, i, {});
  return v && typeof v === "object" && !Array.isArray(v) ? (v as IDataObject) : {};
};

/**
 * The slides as the editor keeps them (`{ slide: [...] }`), or as one expression gives them: a
 * list of `{ headline, body }`, or that list as JSON (how an AI Agent fills a carousel).
 */
function slidesParam(ctx: IExecuteFunctions, i: number): unknown[] {
  let v = ctx.getNodeParameter("slides", i, {});
  if (typeof v === "string" && v.trim()) {
    try {
      v = JSON.parse(v);
    } catch {
      throw new NodeOperationError(ctx.getNode(), "'Slides' isn't a list of slides", {
        description: 'Add slides in the editor, or give a JSON list such as [{"headline": "…"}].',
        itemIndex: i,
      });
    }
  }
  if (Array.isArray(v)) return v;
  const slide = v && typeof v === "object" ? (v as IDataObject).slide : undefined;
  return Array.isArray(slide) ? slide : [];
}

/** A comma-separated list, trimmed, with empty entries dropped. */
const listOf = (text: string): string[] =>
  text
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

const postPath = (ctx: IExecuteFunctions, i: number, after = ""): string =>
  `/posts/${encodeURIComponent(needText(ctx, "postId", "Post ID", i))}${after}`;

/**
 * A decision's body (§149): the version the person saw (the post's version now when left out, so
 * a newer one that comes in between is refused) and who decided.
 */
async function decision(ctx: IExecuteFunctions, i: number): Promise<IDataObject> {
  const o = objectParam(ctx, "decisionOptions", i);
  let version = Number(o.version);
  if (!Number.isInteger(version) || version < 1) {
    const answer = await brandizApi(ctx, { method: "GET", path: postPath(ctx, i) });
    const got = objectOf(ctx.getNode(), answer.body);
    version = Number(objectOf(ctx.getNode(), got.post).version);
  }
  const body: IDataObject = { version };
  const by = String(o.by ?? "").trim();
  if (by) body.by = by.slice(0, 80);
  return body;
}

/** A post answer as one item: the post's own fields first, then what came with it. */
function postItem(ctx: HasNode, body: unknown): INodeExecutionData[] {
  const answer = objectOf(ctx.getNode(), body);
  const json: IDataObject = { ...objectOf(ctx.getNode(), answer.post) };
  for (const [k, v] of Object.entries(answer)) if (k !== "post") json[k] = v;
  return [{ json }];
}

/** A list in an answer as one item each. */
function itemsOf(list: unknown, extra: IDataObject = {}): INodeExecutionData[] {
  if (!Array.isArray(list)) return [];
  return list
    .filter((x): x is IDataObject => Boolean(x) && typeof x === "object" && !Array.isArray(x))
    .map((x) => ({ json: { ...extra, ...x } }));
}

const one = (ctx: HasNode, body: unknown): INodeExecutionData[] => [
  { json: objectOf(ctx.getNode(), body) },
];

/**
 * `queue`, `now` or `draft` as picked, or the picked time as an ISO time (also when an
 * expression or an AI Agent puts a time straight into 'When').
 */
function whenOf(ctx: IExecuteFunctions, i: number): string {
  const when = textParam(ctx, "when", i) || "queue";
  const at = (value: unknown, field?: string) =>
    isoTime(ctx.getNode(), value, ctx.getTimezone(), field);
  if (when === "at") return at(ctx.getNodeParameter("at", i, ""));
  if (/^\d{4}-\d{2}-\d{2}/.test(when)) return at(when, "When");
  return when;
}

const channelsOf = (ctx: IExecuteFunctions, i: number): string[] => {
  const v = ctx.getNodeParameter("channels", i, []);
  const all = Array.isArray(v) ? v.map(String) : typeof v === "string" ? listOf(v) : [];
  return all.map((s) => s.trim()).filter(Boolean);
};

// ── Uploads ────────────────────────────────────────────────────────────────────────────────

/**
 * A big file straight to storage (§147.5): Brandiz.io gives a one-time link and the headers to
 * send with it (sent as given, with no Brandiz.io key, never logged), then checks the file.
 * Null when this Brandiz.io takes uploads only through its server (a local copy).
 */
async function directUpload(
  ctx: IExecuteFunctions,
  name: string,
  mimeType: string,
  data: Buffer,
): Promise<IDataObject | null> {
  let start: IDataObject;
  try {
    const answer = await brandizApi(ctx, {
      method: "POST",
      path: "/media/uploads",
      body: { name, bytes: data.length },
    });
    start = objectOf(ctx.getNode(), answer.body);
  } catch (error) {
    if (
      error instanceof NodeApiError &&
      error.httpCode === "400" &&
      /direct uploads/i.test(error.message)
    )
      return null;
    // Both give back an error that already is one as it is.
    if (error instanceof NodeOperationError) throw new NodeOperationError(ctx.getNode(), error);
    throw new NodeApiError(ctx.getNode(), error as JsonObject);
  }
  const id = start.id;
  const url = start.upload_url;
  if (typeof id !== "string" || typeof url !== "string" || !/^https?:\/\//i.test(url))
    throw new NodeApiError(
      ctx.getNode(),
      {},
      {
        message: "Brandiz.io didn't give a link to upload the file to",
        description: "Try again in a minute.",
      },
    );
  const headers: Record<string, string> = {};
  const given = start.headers;
  if (given && typeof given === "object" && !Array.isArray(given))
    for (const [k, v] of Object.entries(given)) if (typeof v === "string") headers[k] = v;
  // The file's type, as the browser sends it, when the link doesn't name one.
  if (!Object.keys(headers).some((k) => k.toLowerCase() === "content-type"))
    headers["content-type"] = mimeType;
  let status: number;
  try {
    const answer = await ctx.helpers.httpRequest({
      method: start.method === "POST" ? "POST" : "PUT",
      url,
      headers,
      body: data,
      returnFullResponse: true,
      ignoreHttpStatusErrors: true,
    });
    status = fullResponse(answer).statusCode;
  } catch {
    // Not the failure itself: it can hold the signed link and its headers.
    throw new NodeApiError(
      ctx.getNode(),
      {},
      {
        message: `Couldn't upload ${name} to Brandiz.io's storage`,
        description: "Check that n8n can reach the internet, then try again.",
      },
    );
  }
  if (status < 200 || status >= 300)
    throw new NodeApiError(
      ctx.getNode(),
      {},
      {
        message: `Brandiz.io's storage didn't take ${name} (HTTP ${status})`,
        description:
          "Try again. If it keeps happening, send a public link to the file with 'Source' set to 'URL'.",
        httpCode: String(status),
      },
    );
  const done = await brandizApi(ctx, {
    method: "POST",
    path: "/media/uploads/finish",
    body: { id },
  });
  return objectOf(ctx.getNode(), objectOf(ctx.getNode(), done.body).media);
}

/** Upload one of the input item's files: through the server up to 4 MB, else straight to storage. */
async function uploadBinary(
  ctx: IExecuteFunctions,
  i: number,
  property: string,
): Promise<IDataObject> {
  const meta = ctx.helpers.assertBinaryData(i, property);
  const data = await ctx.helpers.getBinaryDataBuffer(i, property);
  const mimeType = meta.mimeType || "application/octet-stream";
  const name = fileNameOf(meta.fileName, mimeType);
  if (data.length > THROUGH_SERVER) {
    const media = await directUpload(ctx, name, mimeType, data);
    if (media) return media;
  }
  const form = multipartFile("file", name, mimeType, data);
  const answer = await brandizApi(ctx, { method: "POST", path: "/media", raw: form });
  return objectOf(ctx.getNode(), objectOf(ctx.getNode(), answer.body).media);
}

/** The media ID in a post's media `url` (or the ID itself). Only the ID is used. */
function mediaIdOf(ctx: HasNode, raw: string, i: number): string {
  if (!/^https?:\/\//i.test(raw)) return raw;
  const id = new URL(raw).searchParams.get("id");
  if (!id)
    throw new NodeOperationError(ctx.getNode(), "'Media ID' is a link without an ID in it", {
      description: "Use the 'id' (or the 'url') from a post's 'media' list.",
      itemIndex: i,
    });
  return id;
}

// ── Operations ─────────────────────────────────────────────────────────────────────────────

const post: Record<string, Run> = {
  /**
   * "Make a post about this" (§235): the team writes the post from the business's own facts and
   * the designer makes it, from one post of the package; it waits for approval like every post
   * the team makes.
   */
  async ask(ctx, i) {
    const body: IDataObject = { about: needText(ctx, "about", "About", i) };
    const extra = objectParam(ctx, "additionalFields", i);
    if (extra.carousel === true) body.carousel = true;
    for (const k of ["headline", "line"]) {
      const v = String(extra[k] ?? "").trim();
      if (v) body[k] = v;
    }
    const photos = listOf(String(extra.photoIds ?? ""));
    if (photos.length) body.photos = photos;
    if (extra.day !== undefined && String(extra.day).trim())
      body.day = isoDay(ctx.getNode(), extra.day, ctx.getTimezone());
    const answer = await brandizApi(ctx, { method: "POST", path: "/posts/ask", body });
    return postItem(ctx, answer.body);
  },

  async create(ctx, i) {
    const kind = textParam(ctx, "kind", i) || "poster";
    if (!["poster", "carousel", "reel"].includes(kind))
      throw new NodeOperationError(
        ctx.getNode(),
        `'Kind' must be poster, carousel or reel, not '${kind}'`,
        { description: "Pick a kind from the list.", itemIndex: i },
      );
    const slides = slidesParam(ctx, i).map((s, n) => {
      const slide = (s ?? {}) as IDataObject;
      const headline = String(slide.headline ?? "").trim();
      const body = String(slide.body ?? "").trim();
      if (!headline)
        throw new NodeOperationError(ctx.getNode(), `Slide ${n + 1} has no 'Headline'`, {
          description: "Give every slide under 'Slides' a 'Headline'.",
          itemIndex: i,
        });
      return body ? { headline, body } : { headline };
    });
    if (!slides.length)
      throw new NodeOperationError(ctx.getNode(), "'Slides' is empty", {
        description: "Add at least one slide with a 'Headline' under 'Slides'.",
        itemIndex: i,
      });
    const body: IDataObject = {
      kind,
      recipe: needText(ctx, `${kind}Recipe`, "Recipe", i),
      title: needText(ctx, "title", "Title", i),
      slides,
      caption: needText(ctx, "caption", "Caption", i),
      picture: needText(ctx, "picture", "Picture Idea", i),
    };
    const why = String(objectParam(ctx, "additionalFields", i).why ?? "").trim();
    if (why) body.why = why;
    if (kind === "reel") {
      const o = objectParam(ctx, "reelOptions", i);
      const reel: IDataObject = { look: needText(ctx, "reelLook", "Look", i) };
      if (typeof o.length === "string" && o.length) reel.length = o.length;
      if (typeof o.voice === "boolean") reel.voice = o.voice;
      if (typeof o.music === "string" && o.music) reel.music = o.music;
      if (typeof o.captions === "boolean") reel.captions = o.captions;
      body.reel = reel;
    }
    const answer = await brandizApi(ctx, { method: "POST", path: "/posts", body });
    return postItem(ctx, answer.body);
  },

  async createOwn(ctx, i) {
    const caption = needText(ctx, "caption", "Caption", i);
    let media: string[];
    if (textParam(ctx, "mediaSource", i) === "ids") {
      media = listOf(needText(ctx, "mediaIds", "Media IDs", i));
    } else {
      const fields = listOf(needText(ctx, "binaryPropertyName", "Input Binary Fields", i));
      media = [];
      for (const field of fields) {
        const uploaded = await uploadBinary(ctx, i, field);
        if (typeof uploaded.id !== "string")
          throw new NodeApiError(
            ctx.getNode(),
            {},
            {
              message: `Brandiz.io didn't give an ID for the file in '${field}'`,
              description: "Try again in a minute.",
            },
          );
        media.push(uploaded.id);
      }
    }
    if (!media.length)
      throw new NodeOperationError(ctx.getNode(), "There's no picture or video to post", {
        description: "Give one video, or 1 to 10 pictures.",
        itemIndex: i,
      });
    const body: IDataObject = { caption, media, when: whenOf(ctx, i) };
    const channels = channelsOf(ctx, i);
    if (channels.length) body.channels = channels;
    const extra = objectParam(ctx, "additionalFields", i);
    const firstComment = String(extra.firstComment ?? "").trim();
    if (firstComment) body.first_comment = firstComment;
    const title = String(extra.title ?? "").trim();
    if (title) body.title = title;
    const answer = await brandizApi(ctx, { method: "POST", path: "/posts/own", body });
    return postItem(ctx, answer.body);
  },

  async get(ctx, i) {
    return postItem(ctx, (await brandizApi(ctx, { method: "GET", path: postPath(ctx, i) })).body);
  },

  async getMany(ctx, i) {
    const asked = Math.floor(Number(ctx.getNodeParameter("limit", i, 50)));
    const qs: IDataObject = {
      limit: Math.min(50, Math.max(1, Number.isFinite(asked) ? asked : 50)),
    };
    const state = objectParam(ctx, "filters", i).state;
    if (typeof state === "string" && state) qs.state = state;
    const answer = await brandizApi(ctx, { method: "GET", path: "/posts", qs });
    return itemsOf(objectOf(ctx.getNode(), answer.body).posts);
  },

  async getStatus(ctx, i) {
    const path = postPath(ctx, i, "/status");
    return postItem(ctx, (await brandizApi(ctx, { method: "GET", path })).body);
  },

  async makePoster(ctx, i) {
    const path = postPath(ctx, i, "/poster");
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body: {} })).body);
  },

  async makeReel(ctx, i) {
    const o = objectParam(ctx, "options", i);
    const body: IDataObject = {};
    for (const k of ["look", "length", "voice", "music", "captions"])
      if (typeof o[k] === "string" && o[k]) body[k] = o[k];
    const path = postPath(ctx, i, "/reel");
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body })).body);
  },

  async schedule(ctx, i) {
    const path = postPath(ctx, i, "/schedule");
    const body: IDataObject = { when: whenOf(ctx, i) };
    const channels = channelsOf(ctx, i);
    if (channels.length) body.channels = channels;
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body })).body);
  },

  async stop(ctx, i) {
    const path = postPath(ctx, i, "/stop");
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body: {} })).body);
  },

  async approve(ctx, i) {
    const path = postPath(ctx, i, "/approve");
    const body = await decision(ctx, i);
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body })).body);
  },

  async askForChanges(ctx, i) {
    const path = postPath(ctx, i, "/changes");
    const note = needText(ctx, "note", "Note", i);
    const body = { ...(await decision(ctx, i)), note };
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body })).body);
  },

  async disapprove(ctx, i) {
    const path = postPath(ctx, i, "/disapprove");
    const body = await decision(ctx, i);
    const reason = String(objectParam(ctx, "decisionOptions", i).reason ?? "").trim();
    if (reason) body.reason = reason;
    return postItem(ctx, (await brandizApi(ctx, { method: "POST", path, body })).body);
  },

  async update(ctx, i) {
    const path = postPath(ctx, i);
    const fields = objectParam(ctx, "updateFields", i);
    const body: IDataObject = {};
    for (const k of ["caption", "title"]) {
      const v = String(fields[k] ?? "").trim();
      if (v) body[k] = v;
    }
    if (!Object.keys(body).length)
      throw new NodeOperationError(ctx.getNode(), "There's nothing to change", {
        description: "Add 'Caption' or 'Title' under 'Update Fields'.",
        itemIndex: i,
      });
    return postItem(ctx, (await brandizApi(ctx, { method: "PATCH", path, body })).body);
  },
};

const media: Record<string, Run> = {
  async upload(ctx, i) {
    if (textParam(ctx, "source", i) === "url") {
      const url = needText(ctx, "url", "File URL", i);
      if (!/^https?:\/\//i.test(url))
        throw new NodeOperationError(ctx.getNode(), "'File URL' must start with https://", {
          description: "Give a public link to the picture or video.",
          itemIndex: i,
        });
      const answer = await brandizApi(ctx, { method: "POST", path: "/media", body: { url } });
      return [{ json: objectOf(ctx.getNode(), objectOf(ctx.getNode(), answer.body).media) }];
    }
    const field = needText(ctx, "binaryPropertyName", "Input Binary Field", i);
    return [{ json: await uploadBinary(ctx, i, field) }];
  },

  async download(ctx, i) {
    const id = mediaIdOf(ctx, needText(ctx, "mediaId", "Media ID", i), i);
    const answer = await brandizApi(ctx, {
      method: "GET",
      path: "/media/file",
      qs: { id },
      file: true,
    });
    const data = bytesOf(answer.body);
    const type = answerHeader(answer.headers, "content-type") ?? "";
    const mimeType = type.split(";")[0]?.trim() || "application/octet-stream";
    const fileName =
      dispositionName(answerHeader(answer.headers, "content-disposition")) ??
      fileNameOf(id.split("/").pop(), mimeType);
    const field = textParam(ctx, "binaryPropertyName", i) || "data";
    const binary = await ctx.helpers.prepareBinaryData(data, fileName, mimeType);
    return [{ json: { id, fileName, mimeType, bytes: data.length }, binary: { [field]: binary } }];
  },
};

/** What's working in the business's niche (§154). */
const working: Record<string, Run> = {
  /** One item a post, each with the niche and how many more a package opens. */
  async getMany(ctx) {
    const answer = objectOf(
      ctx.getNode(),
      (await brandizApi(ctx, { method: "GET", path: "/working" })).body,
    );
    const extra: IDataObject = {};
    if (typeof answer.niche === "string") extra.niche = answer.niche;
    if (typeof answer.more_with_a_package === "number")
      extra.more_with_a_package = answer.more_with_a_package;
    return itemsOf(answer.posts).map(({ json }) => ({ json: { ...json, ...extra } }));
  },

  /** The business's own version of one, as an idea on its Ideas board: never the package. */
  async makeOurVersion(ctx, i) {
    const id = needText(ctx, "workingPostId", "Working Post ID", i);
    const path = `/working/${encodeURIComponent(id)}/version`;
    return one(ctx, (await brandizApi(ctx, { method: "POST", path, body: {} })).body);
  },
};

const get =
  (path: string): Run =>
  async (ctx) =>
    one(ctx, (await brandizApi(ctx, { method: "GET", path })).body);

/**
 * Every setting the team follows (§178): read, or changed with a JSON object of only the parts to
 * change (Brandiz.io checks each part and says which it saved and which it didn't, and why).
 */
const settings: Record<string, Run> = {
  async get(ctx, i) {
    const guide = ctx.getNodeParameter("guide", i, false) === true;
    return one(
      ctx,
      (
        await brandizApi(ctx, {
          method: "GET",
          path: "/settings",
          ...(guide ? { qs: { guide: "1" } } : {}),
        })
      ).body,
    );
  },
  async update(ctx, i) {
    const raw = ctx.getNodeParameter("changes", i, "{}");
    let body: unknown = raw;
    if (typeof raw === "string") {
      try {
        body = JSON.parse(raw || "{}");
      } catch {
        throw new NodeOperationError(ctx.getNode(), "'Changes' isn't valid JSON", {
          description:
            'Give the parts to change as JSON, e.g. {"look": {"notes": "More white space"}}.',
          itemIndex: i,
        });
      }
    }
    if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length)
      throw new NodeOperationError(ctx.getNode(), "'Changes' is empty", {
        description: "Give at least one part to change, as a JSON object.",
        itemIndex: i,
      });
    return one(
      ctx,
      (await brandizApi(ctx, { method: "PATCH", path: "/settings", body: body as IDataObject }))
        .body,
    );
  },
};

/** Every operation, by `resource:operation`. */
export const OPERATIONS: Record<string, Run> = {
  ...Object.fromEntries(Object.entries(settings).map(([k, run]) => [`settings:${k}`, run])),
  ...Object.fromEntries(Object.entries(post).map(([k, run]) => [`post:${k}`, run])),
  ...Object.fromEntries(Object.entries(media).map(([k, run]) => [`media:${k}`, run])),
  ...Object.fromEntries(Object.entries(working).map(([k, run]) => [`working:${k}`, run])),
  "business:get": get("/business"),
  "package:get": get("/package"),
  "results:get": get("/results"),
  "calendar:get": async (ctx, i) => {
    const asked = Math.floor(Number(ctx.getNodeParameter("days", i, 14)));
    const days = Math.min(60, Math.max(1, Number.isFinite(asked) ? asked : 14));
    return one(
      ctx,
      (await brandizApi(ctx, { method: "GET", path: "/calendar", qs: { days } })).body,
    );
  },
  "channel:getMany": async (ctx) => {
    const answer = await brandizApi(ctx, { method: "GET", path: "/channels" });
    return itemsOf(objectOf(ctx.getNode(), answer.body).channels);
  },
  "idea:getMany": async (ctx) => {
    const answer = objectOf(
      ctx.getNode(),
      (await brandizApi(ctx, { method: "GET", path: "/ideas" })).body,
    );
    return [
      ...itemsOf(answer.posters, { kind: "poster" }),
      ...itemsOf(answer.reels, { kind: "reel" }),
    ];
  },
};

const PLATFORMS: Record<string, string> = {
  facebook: "Facebook",
  instagram: "Instagram",
  linkedin: "LinkedIn",
  pinterest: "Pinterest",
  threads: "Threads",
  tiktok: "TikTok",
  x: "X",
  youtube: "YouTube",
};

/** The connected channels, for the 'Channel Names or IDs' list in the editor. */
export async function getChannels(this: ILoadOptionsFunctions): Promise<INodePropertyOptions[]> {
  const answer = await brandizApi(this, { method: "GET", path: "/channels" });
  return itemsOf(objectOf(this.getNode(), answer.body).channels).flatMap(({ json: c }) => {
    if (typeof c.id !== "string") return [];
    const platform = String(c.platform ?? "");
    const who = String(c.label || c.handle || c.id);
    return [{ name: `${who} (${PLATFORMS[platform] ?? platform})`, value: c.id }];
  });
}
