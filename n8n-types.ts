/**
 * The few n8n shapes this package uses, named as `n8n-workflow` names them. Types only: the
 * node and its credentials import them with `import type`, so the built JavaScript never
 * requires `n8n-workflow` (n8n supplies its own at run time; this package has no dependencies).
 */

export type GenericValue = string | number | boolean | object | null | undefined;

export interface IDataObject {
  [key: string]: GenericValue | IDataObject | GenericValue[] | IDataObject[];
}

export type IHttpRequestMethods = "DELETE" | "GET" | "HEAD" | "PATCH" | "POST" | "PUT";

export interface IHttpRequestOptions {
  url: string;
  baseURL?: string;
  method?: IHttpRequestMethods;
  headers?: Record<string, string>;
  body?: IDataObject | Buffer | string;
  qs?: IDataObject;
  json?: boolean;
  encoding?: "arraybuffer" | "blob" | "document" | "json" | "text" | "stream";
  returnFullResponse?: boolean;
  ignoreHttpStatusErrors?: boolean;
  timeout?: number;
}

/** What `httpRequest` answers with `returnFullResponse: true`. */
export interface IN8nHttpFullResponse {
  body: unknown;
  headers: Record<string, unknown>;
  statusCode: number;
  statusMessage?: string;
}

export interface IBinaryData {
  data: string;
  mimeType: string;
  fileName?: string;
  fileExtension?: string;
  fileSize?: string;
  id?: string;
}

export interface IPairedItemData {
  item: number;
  input?: number;
}

export interface INodeExecutionData {
  json: IDataObject;
  binary?: Record<string, IBinaryData>;
  pairedItem?: IPairedItemData | number;
  error?: Error;
}

export interface INode {
  name: string;
  type: string;
  typeVersion: number;
}

export interface ICredentialDataDecryptedObject {
  [key: string]: GenericValue | IDataObject;
}

export interface RequestHelpers {
  httpRequest(options: IHttpRequestOptions): Promise<unknown>;
  httpRequestWithAuthentication(
    this: unknown,
    credentialsType: string,
    options: IHttpRequestOptions,
  ): Promise<unknown>;
}

export interface BinaryHelpers {
  assertBinaryData(itemIndex: number, propertyName: string): IBinaryData;
  getBinaryDataBuffer(itemIndex: number, propertyName: string): Promise<Buffer>;
  prepareBinaryData(binaryData: Buffer, filePath?: string, mimeType?: string): Promise<IBinaryData>;
}

export interface IExecuteFunctions {
  getInputData(): INodeExecutionData[];
  getNodeParameter(parameterName: string, itemIndex: number, fallbackValue?: unknown): unknown;
  getCredentials<T extends object = ICredentialDataDecryptedObject>(
    type: string,
    itemIndex?: number,
  ): Promise<T>;
  getNode(): INode;
  getTimezone(): string;
  continueOnFail(): boolean;
  helpers: RequestHelpers & BinaryHelpers;
}

export interface ILoadOptionsFunctions {
  getCredentials<T extends object = ICredentialDataDecryptedObject>(type: string): Promise<T>;
  getNode(): INode;
  helpers: RequestHelpers;
}

export type NodeParameterValue = string | number | boolean | undefined | null;

export interface IDisplayOptions {
  show?: Record<string, NodeParameterValue[]>;
  hide?: Record<string, NodeParameterValue[]>;
}

export interface INodePropertyOptions {
  name: string;
  value: string | number | boolean;
  action?: string;
  description?: string;
}

export interface INodePropertyCollection {
  displayName: string;
  name: string;
  values: INodeProperties[];
}

export interface INodePropertyTypeOptions {
  password?: boolean;
  rows?: number;
  minValue?: number;
  maxValue?: number;
  multipleValues?: boolean;
  loadOptionsMethod?: string;
}

export type NodePropertyTypes =
  | "boolean"
  | "collection"
  | "dateTime"
  | "fixedCollection"
  | "json"
  | "multiOptions"
  | "notice"
  | "number"
  | "options"
  | "string";

export interface INodeProperties {
  displayName: string;
  name: string;
  type: NodePropertyTypes;
  default: NodeParameterValue | IDataObject | NodeParameterValue[];
  description?: string;
  hint?: string;
  placeholder?: string;
  required?: boolean;
  noDataExpression?: boolean;
  displayOptions?: IDisplayOptions;
  options?: Array<INodePropertyOptions | INodeProperties | INodePropertyCollection>;
  typeOptions?: INodePropertyTypeOptions;
}

export type Icon = `file:${string}` | { light: `file:${string}`; dark: `file:${string}` };

export interface INodeCredentialDescription {
  name: string;
  required?: boolean;
}

export interface INodeTypeDescription {
  displayName: string;
  name: string;
  icon: Icon;
  group: string[];
  version: number;
  subtitle?: string;
  description: string;
  defaults: { name: string };
  inputs: string[];
  outputs: string[];
  credentials?: INodeCredentialDescription[];
  properties: INodeProperties[];
  usableAsTool?: boolean;
}

export interface INodeType {
  description: INodeTypeDescription;
  methods?: {
    loadOptions?: Record<string, (this: ILoadOptionsFunctions) => Promise<INodePropertyOptions[]>>;
  };
  execute?(this: IExecuteFunctions): Promise<INodeExecutionData[][]>;
}

export interface IAuthenticateGeneric {
  type: "generic";
  properties: {
    headers?: Record<string, string>;
    qs?: Record<string, string>;
    body?: Record<string, string>;
  };
}

export interface ICredentialTestRequest {
  request: {
    baseURL?: string;
    url: string;
    method?: IHttpRequestMethods;
  };
}

export interface ICredentialType {
  name: string;
  displayName: string;
  documentationUrl?: string;
  icon?: Icon;
  properties: INodeProperties[];
  authenticate?: IAuthenticateGeneric;
  test?: ICredentialTestRequest;
}
