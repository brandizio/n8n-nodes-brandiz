import { NodeApiError, NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  IHttpRequestMethods,
  IHttpRequestOptions,
  ILoadOptionsFunctions,
  INode,
} from "n8n-workflow";

/** The credential this node signs in with. */
export const CREDENTIAL = "brandizApi";
/** Sent as the user agent, so Brandiz.io can tell n8n's calls apart. Kept equal to package.json. */
export const VERSION = "0.2.3";
const USER_AGENT = `n8n-nodes-brandiz/${VERSION}`;
/** Files up to this size go through Brandiz.io's server; bigger ones straight to storage. */
export const THROUGH_SERVER = 4 * 1024 * 1024;

/*
 * What went wrong, as n8n shows it: n8n's own errors, the message saying what happened and the
 * description how to get unstuck. A problem with what the node was given is a NodeOperationError;
 * Brandiz.io's answer, or the way to it, a NodeApiError with the HTTP status and, as its answer,
 * the API's code and message. Each is made from our own words and the API's, so none ever carries
 * a header, the key or a signed link.
 */

/** How to get unstuck after each of the API's answers (§147.5). */
function nextStep(code: string | undefined, status: number, retryAfter: string | null): string {
  switch (code ?? "") {
    case "unauthorized":
      return "Check the API key in the Brandiz credential. Make a new one in Brandiz.io under Connect AI if it was disconnected.";
    case "limit":
      return "This month's package is used up. The owner can add more in Brandiz.io under Billing, or try again next month.";
    case "forbidden":
      return "The person who made this API key can't do this in the business. Ask the owner in Brandiz.io.";
    case "not_found":
      return "Check the ID. Use 'Get Many' to see the IDs this business has.";
    case "not_ready":
      return "The studio is still making it. Use 'Get Status' and try again once 'being_made' is false.";
    case "too_big":
      return "The file is too big for Brandiz.io. Send a smaller one, or a public link to it with 'Source' set to 'URL'.";
    case "rate_limited":
      return `Brandiz.io takes 120 requests a minute for each key. Wait ${retryAfter ?? "a minute"} seconds and try again, or slow the workflow down.`;
    case "invalid":
      return "Change the parameters as the message says and try again.";
    default:
      return status >= 500
        ? "Brandiz.io couldn't finish this just now. Try again in a minute."
        : "Check the node's parameters and try again.";
  }
}

/** The Base URL from the credential, without a trailing slash or `/api/v1`. */
export function baseOf(node: INode, raw: unknown): string {
  const text = typeof raw === "string" && raw.trim() ? raw.trim() : "https://www.brandiz.io";
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    throw new NodeOperationError(
      node,
      "The 'Base URL' in the Brandiz credential isn't a web address",
      { description: "Set it to https://www.brandiz.io in the Brandiz credential." },
    );
  }
  if (url.protocol !== "https:" && url.protocol !== "http:")
    throw new NodeOperationError(
      node,
      "The 'Base URL' in the Brandiz credential must start with https://",
      { description: "Set it to https://www.brandiz.io in the Brandiz credential." },
    );
  return `${url.origin}${url.pathname}`.replace(/\/+$/, "").replace(/\/api\/v1$/, "");
}

const headerOf = (headers: Record<string, unknown> | undefined, name: string): string | null => {
  for (const [k, v] of Object.entries(headers ?? {}))
    if (k.toLowerCase() === name) return Array.isArray(v) ? String(v[0]) : String(v);
  return null;
};

const isBytes = (v: unknown): v is Uint8Array | ArrayBuffer =>
  v instanceof Uint8Array || v instanceof ArrayBuffer;

/** Bytes, as a Buffer, whatever shape the request helper answered with. */
export function bytesOf(v: unknown): Buffer {
  if (Buffer.isBuffer(v)) return v;
  if (v instanceof ArrayBuffer) return Buffer.from(v);
  if (v instanceof Uint8Array) return Buffer.from(v.buffer, v.byteOffset, v.byteLength);
  if (typeof v === "string") return Buffer.from(v, "binary");
  return Buffer.from(JSON.stringify(v ?? null));
}

/** The answer's JSON, whatever shape it came in. */
function jsonOf(v: unknown): unknown {
  if (isBytes(v)) v = bytesOf(v).toString("utf8");
  if (typeof v === "string") {
    try {
      return JSON.parse(v);
    } catch {
      return v;
    }
  }
  return v;
}

/**
 * An answer that isn't a success, as n8n's API error: the API's message, what to do next, the
 * HTTP status, and the API's code and message kept as the error's answer (nothing else from it).
 */
function apiError(
  node: INode,
  status: number,
  body: unknown,
  headers: Record<string, unknown>,
): NodeApiError {
  const parsed = jsonOf(body) as { error?: { code?: unknown; message?: unknown } } | null;
  const err = parsed && typeof parsed === "object" ? parsed.error : undefined;
  const code = typeof err?.code === "string" ? err.code : undefined;
  const message =
    typeof err?.message === "string" && err.message.trim()
      ? err.message.trim()
      : `Brandiz.io answered with HTTP ${status}`;
  return new NodeApiError(
    node,
    { error: code ? { code, message } : { message } },
    {
      message,
      description: nextStep(code, status, headerOf(headers, "retry-after")),
      httpCode: String(status),
    },
  );
}

/** Brandiz.io's code for what went wrong (`limit`, `not_found`…), from an error's answer. */
export function apiCodeOf(error: NodeApiError | NodeOperationError): string | undefined {
  const answer = error.errorResponse as { error?: { code?: unknown } } | undefined;
  return typeof answer?.error?.code === "string" ? answer.error.code : undefined;
}

/** Who can call: the node while it runs, or the node filling a list in the editor. */
type Caller = IExecuteFunctions | ILoadOptionsFunctions;

export type ApiRequest = {
  method: IHttpRequestMethods;
  /** The path after `/api/v1`, e.g. `/posts`. */
  path: string;
  qs?: IDataObject;
  /** A JSON body. */
  body?: IDataObject;
  /** A body sent as it is, with its own content type (a multipart upload). */
  raw?: { data: Buffer; contentType: string };
  /** The answer is a file: give its bytes back instead of JSON. */
  file?: boolean;
};

export type ApiAnswer = { body: unknown; headers: Record<string, unknown> };

/** One call to the Brandiz.io API, signed by n8n with the credential's key. */
export async function brandizApi(ctx: Caller, req: ApiRequest): Promise<ApiAnswer> {
  const credentials = await ctx.getCredentials<{ baseUrl?: unknown }>(CREDENTIAL);
  const base = baseOf(ctx.getNode(), credentials.baseUrl);
  const headers: Record<string, string> = {
    accept: req.file ? "*/*" : "application/json",
    "user-agent": USER_AGENT,
  };
  const options: IHttpRequestOptions = {
    method: req.method,
    url: `${base}/api/v1${req.path}`,
    headers,
    returnFullResponse: true,
    ignoreHttpStatusErrors: true,
  };
  if (req.qs && Object.keys(req.qs).length) options.qs = req.qs;
  if (req.body !== undefined) {
    headers["content-type"] = "application/json";
    options.body = req.body;
    options.json = true;
  } else if (req.raw) {
    headers["content-type"] = req.raw.contentType;
    options.body = req.raw.data;
  }
  if (req.file) options.encoding = "arraybuffer";

  let answer: unknown;
  try {
    answer = await ctx.helpers.httpRequestWithAuthentication.call(ctx, CREDENTIAL, options);
  } catch (error) {
    // Only the failure's own message: the request helper's error can hold the request's headers.
    const why = error instanceof Error ? error.message : String(error);
    throw new NodeApiError(
      ctx.getNode(),
      { message: why },
      {
        message: `Couldn't reach Brandiz.io at ${new URL(base).host}`,
        description: `Check the 'Base URL' in the Brandiz credential and that n8n can reach the internet (${why}).`,
      },
    );
  }
  const full = fullResponse(answer);
  if (full.statusCode < 200 || full.statusCode >= 300)
    throw apiError(ctx.getNode(), full.statusCode, full.body, full.headers);
  return { body: req.file ? full.body : jsonOf(full.body), headers: full.headers };
}

/** What `httpRequest` answers with `returnFullResponse: true`. */
type FullResponse = { body: unknown; headers: Record<string, unknown>; statusCode: number };

/** The helper's answer as a full response (some n8n versions give the body alone). */
export function fullResponse(answer: unknown): FullResponse {
  const a = answer as Partial<FullResponse> | null;
  if (a && typeof a === "object" && typeof a.statusCode === "number")
    return { body: a.body, headers: a.headers ?? {}, statusCode: a.statusCode };
  return { body: answer, headers: {}, statusCode: 200 };
}

/** A header's value from an answer, or null. */
export const answerHeader = headerOf;

/** The API's JSON answer as an object, or a clear message when it isn't one. */
export function objectOf(node: INode, body: unknown): IDataObject {
  if (body && typeof body === "object" && !Array.isArray(body) && !isBytes(body))
    return body as IDataObject;
  throw new NodeApiError(
    node,
    {},
    {
      message: "Brandiz.io answered with something this node didn't expect",
      description: "Check that the 'Base URL' in the Brandiz credential is https://www.brandiz.io.",
    },
  );
}

// ── Files ──────────────────────────────────────────────────────────────────────────────────

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "video/mp4": "mp4",
  "video/quicktime": "mov",
  "video/webm": "webm",
};

/** A file's name safe for a form header, with an extension from its type when it has none. */
export function fileNameOf(name: string | undefined, mimeType: string): string {
  const clean = (name ?? "")
    .replace(/[\r\n"\\/]+/g, "_")
    .replace(/[^\w.\- ()]+/g, "_")
    .trim()
    .slice(0, 120);
  if (clean && /\.[A-Za-z0-9]{2,5}$/.test(clean)) return clean;
  const ext = EXTENSIONS[mimeType.toLowerCase()] ?? "bin";
  return `${clean || "upload"}.${ext}`;
}

/** A multipart/form-data body with one file field, built by hand (no dependencies). */
export function multipartFile(
  field: string,
  fileName: string,
  mimeType: string,
  data: Buffer,
  boundary = `----brandiz${Date.now().toString(16)}${Math.random().toString(16).slice(2)}`,
): { data: Buffer; contentType: string } {
  const head =
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="${field}"; filename="${fileNameOf(fileName, mimeType)}"\r\n` +
    `Content-Type: ${mimeType || "application/octet-stream"}\r\n\r\n`;
  return {
    data: Buffer.concat([
      Buffer.from(head, "utf8"),
      data,
      Buffer.from(`\r\n--${boundary}--\r\n`, "utf8"),
    ]),
    contentType: `multipart/form-data; boundary=${boundary}`,
  };
}

/** A file's name from a Content-Disposition header, or null. */
export function dispositionName(header: string | null): string | null {
  if (!header) return null;
  const star = /filename\*\s*=\s*(?:UTF-8'')?([^;]+)/i.exec(header);
  if (star?.[1]) {
    try {
      return decodeURIComponent(star[1].trim().replace(/^"|"$/g, ""));
    } catch {
      // fall through to the plain name
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain?.[1]?.trim() || null;
}

// ── Times ──────────────────────────────────────────────────────────────────────────────────

/** How far `timeZone`'s wall clock is ahead of UTC at `utcMs`. */
function zoneOffsetMs(utcMs: number, timeZone: string): number {
  const parts: Record<string, number> = {};
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  for (const p of format.formatToParts(new Date(utcMs))) parts[p.type] = Number(p.value);
  const wall = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    (parts.hour ?? 0) % 24,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  return wall - Math.floor(utcMs / 1000) * 1000;
}

const validZone = (timeZone: string): boolean => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone });
    return true;
  } catch {
    return false;
  }
};

/**
 * A time as an ISO string in UTC. n8n's date picker gives the wall time with no zone, which is
 * read in the workflow's time zone; a time with a zone (or a Date, or Luxon's DateTime) keeps it.
 */
export function isoTime(node: INode, value: unknown, timeZone: string, field = "Time"): string {
  const bad = () =>
    new NodeOperationError(node, `'${field}' isn't a date and time`, {
      description: "Pick a date and time, or use an ISO time such as 2026-12-01T18:00:00+05:00.",
    });
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) throw bad();
    return value.toISOString();
  }
  if (
    value &&
    typeof value === "object" &&
    typeof (value as { toISO?: unknown }).toISO === "function"
  )
    value = (value as { toISO: () => unknown }).toISO();
  if (typeof value !== "string" || !value.trim()) throw bad();
  const text = value.trim();
  const wall = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/.exec(text);
  if (wall) {
    const [y, mo, d, h, mi, s] = wall.slice(1).map((n) => Number(n ?? 0)) as number[];
    const guess = Date.UTC(y!, mo! - 1, d!, h!, mi!, s ?? 0);
    const zone = validZone(timeZone) ? timeZone : "UTC";
    const first = guess - zoneOffsetMs(guess, zone);
    const utc = guess - zoneOffsetMs(first, zone);
    return new Date(utc).toISOString();
  }
  if (!/(Z|[+-]\d{2}:?\d{2})$/i.test(text)) throw bad();
  const ms = Date.parse(text);
  if (Number.isNaN(ms)) throw bad();
  return new Date(ms).toISOString();
}

/**
 * A day as YYYY-MM-DD (§235). A date stays as it is and the date picker's wall time keeps its own
 * day; a time with a zone (or a Date, or Luxon's DateTime) is the day it falls on in the
 * workflow's time zone.
 */
export function isoDay(node: INode, value: unknown, timeZone: string, field = "Day"): string {
  const bad = () =>
    new NodeOperationError(node, `'${field}' isn't a date`, {
      description: "Pick a day, or give one such as 2026-12-12.",
    });
  const text = typeof value === "string" ? value.trim() : "";
  const own = /^(\d{4}-\d{2}-\d{2})(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?)?$/.exec(text)?.[1];
  if (own) {
    const day = new Date(`${own}T00:00:00.000Z`);
    if (Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== own) throw bad();
    return own;
  }
  let at: string;
  try {
    at = isoTime(node, value, timeZone, field);
  } catch {
    throw bad();
  }
  const zone = validZone(timeZone) ? timeZone : "UTC";
  const parts: Record<string, string> = {};
  const format = new Intl.DateTimeFormat("en-US", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  for (const p of format.formatToParts(new Date(at))) parts[p.type] = p.value;
  return `${parts.year}-${parts.month}-${parts.day}`;
}
