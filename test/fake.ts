import { NodeOperationError } from "n8n-workflow";
import type {
  IBinaryData,
  IExecuteFunctions,
  IHttpRequestOptions,
  ILoadOptionsFunctions,
  INode,
  INodeExecutionData,
} from "n8n-workflow";

/**
 * A stand-in for the `this` n8n gives a node: its parameters, input items and binary files, and
 * request helpers that record every call and answer like n8n's own (`returnFullResponse`).
 */

export type Call = {
  /** The credential the call was signed with, or null for a plain request. */
  credential: string | null;
  method: string;
  url: string;
  path: string;
  options: IHttpRequestOptions;
};

export type Reply = { status?: number; body?: unknown; headers?: Record<string, string> };
export type Route = (call: Call) => Reply | undefined;

export type FakeFile = { data: Buffer; mimeType: string; fileName?: string };

export type FakeOptions = {
  /** The parameters, one set for every item or one set per item. */
  params: Record<string, unknown> | Record<string, unknown>[];
  /** How many input items (defaults to the number of parameter sets). */
  items?: number;
  /** Answers by `METHOD /path` (path after the host), or a function; unmatched calls get 200 {}. */
  routes?: Record<string, Reply | Reply[] | ((call: Call) => Reply)> | Route;
  /** Binary files on the input items, by field name (one set for every item). */
  binary?: Record<string, FakeFile>;
  credentials?: Record<string, unknown>;
  continueOnFail?: boolean;
  timezone?: string;
  /** Throw this from the request helper (a network failure). */
  networkError?: Error;
};

export const SECRET_KEY = "bzapi_ThisIsTheTestKeyNeverToBeSeen0123456789abcde";

/** The node in the workflow, as n8n hands it to its errors. */
export const NODE: INode = {
  id: "node-1",
  name: "Brandiz",
  type: "n8n-nodes-brandiz.brandiz",
  typeVersion: 1,
  position: [0, 0],
  parameters: {},
};

export function fakeContext(o: FakeOptions) {
  const calls: Call[] = [];
  const sets = Array.isArray(o.params) ? o.params : [o.params];
  const count = o.items ?? sets.length;
  const credentials = {
    apiKey: SECRET_KEY,
    baseUrl: "https://www.brandiz.io",
    ...o.credentials,
  };
  const queues = new Map<string, Reply[]>();

  const answer = (call: Call): Reply => {
    if (typeof o.routes === "function") return o.routes(call) ?? {};
    const key = `${call.method} ${call.path}`;
    const r = o.routes?.[key];
    if (Array.isArray(r)) {
      if (!queues.has(key)) queues.set(key, [...r]);
      return queues.get(key)!.shift() ?? {};
    }
    if (typeof r === "function") return r(call);
    return r ?? {};
  };

  const request = async (credential: string | null, options: IHttpRequestOptions) => {
    if (o.networkError) throw o.networkError;
    const url = new URL(options.url);
    const call: Call = {
      credential,
      method: options.method ?? "GET",
      url: options.url,
      path: url.pathname,
      options,
    };
    calls.push(call);
    const reply = answer(call);
    const status = reply.status ?? 200;
    let body = reply.body ?? {};
    // n8n hands back the bytes for `encoding: arraybuffer`, else parsed JSON.
    if (options.encoding === "arraybuffer" && !Buffer.isBuffer(body))
      body = Buffer.from(typeof body === "string" ? body : JSON.stringify(body));
    if (!options.ignoreHttpStatusErrors && (status < 200 || status >= 300))
      throw new Error(`Request failed with status code ${status}`);
    return options.returnFullResponse
      ? { body, headers: reply.headers ?? {}, statusCode: status, statusMessage: "" }
      : body;
  };

  const node = NODE;

  const binaryOf = (property: string): FakeFile => {
    const file = o.binary?.[property];
    // As n8n's own helper refuses it.
    if (!file)
      throw new NodeOperationError(
        node,
        `This operation expects the node's input data to contain a binary file '${property}', but none was found [item 0]`,
      );
    return file;
  };

  const helpers = {
    async httpRequestWithAuthentication(
      this: unknown,
      credentialsType: string,
      options: IHttpRequestOptions,
    ) {
      return request(credentialsType, options);
    },
    async httpRequest(options: IHttpRequestOptions) {
      return request(null, options);
    },
    assertBinaryData(_itemIndex: number, property: string): IBinaryData {
      const file = binaryOf(property);
      return {
        data: "filesystem-v2",
        mimeType: file.mimeType,
        ...(file.fileName ? { fileName: file.fileName } : {}),
      };
    },
    async getBinaryDataBuffer(_itemIndex: number, property: string): Promise<Buffer> {
      return binaryOf(property).data;
    },
    async prepareBinaryData(data: Buffer, fileName?: string, mimeType?: string) {
      return {
        data: data.toString("base64"),
        mimeType: mimeType ?? "application/octet-stream",
        ...(fileName ? { fileName } : {}),
        fileSize: `${data.length} B`,
      };
    },
  };

  const ctx = {
    getInputData: (): INodeExecutionData[] => Array.from({ length: count }, () => ({ json: {} })),
    getNodeParameter(name: string, itemIndex: number, fallback?: unknown) {
      const set = sets[Math.min(itemIndex, sets.length - 1)] ?? {};
      if (name in set) return set[name];
      if (fallback !== undefined) return fallback;
      throw new Error(`Could not get parameter "${name}"`);
    },
    async getCredentials<T extends object>(type: string): Promise<T> {
      if (type !== "brandizApi") throw new Error(`No credentials of type ${type}`);
      return credentials as T;
    },
    getNode: () => node,
    getTimezone: () => o.timezone ?? "UTC",
    continueOnFail: () => o.continueOnFail ?? false,
    helpers,
  };

  const loadOptions = {
    getCredentials: ctx.getCredentials,
    getNode: ctx.getNode,
    helpers: {
      httpRequest: helpers.httpRequest,
      httpRequestWithAuthentication: helpers.httpRequestWithAuthentication,
    },
  };

  // Only the part of n8n's `this` the node uses.
  return {
    ctx: ctx as unknown as IExecuteFunctions,
    loadOptions: loadOptions as unknown as ILoadOptionsFunctions,
    calls,
  };
}

/** The JSON body a call sent. */
export const bodyOf = (call: Call | undefined): unknown => call?.options.body;
