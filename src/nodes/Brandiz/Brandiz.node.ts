import type {
  IDataObject,
  IExecuteFunctions,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from "../../n8n-types";
import { properties } from "./description";
import { getChannels, OPERATIONS } from "./operations";
import { BrandizError, CREDENTIAL } from "./transport";

/**
 * Brandiz.io for n8n (§147.6): the business's own studio as one node, and as a tool for n8n's
 * AI Agent. Every call goes to the Brandiz.io API with the credential's API key; posts wait for
 * the owner's Approve unless the key was made with "Let it schedule and post for me".
 */
export class Brandiz implements INodeType {
  description: INodeTypeDescription = {
    displayName: "Brandiz",
    name: "brandiz",
    icon: "file:brandiz.svg",
    group: ["transform"],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description:
      "Have Brandiz.io's studio make on-brand posters and reels from the business's own website, and schedule them",
    defaults: { name: "Brandiz" },
    inputs: ["main"],
    outputs: ["main"],
    usableAsTool: true,
    credentials: [{ name: CREDENTIAL, required: true }],
    properties,
  };

  methods = { loadOptions: { getChannels } };

  async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
    const items = this.getInputData();
    const out: INodeExecutionData[] = [];
    for (let i = 0; i < items.length; i++) {
      try {
        const resource = String(this.getNodeParameter("resource", i));
        const operation = String(this.getNodeParameter("operation", i));
        const run = OPERATIONS[`${resource}:${operation}`];
        if (!run)
          throw new BrandizError(`'${operation}' isn't an operation for '${resource}'`, {
            description: "Pick the resource and operation again from the lists.",
          });
        for (const item of await run(this, i)) out.push({ ...item, pairedItem: { item: i } });
      } catch (error) {
        if (this.continueOnFail()) {
          const failed = asBrandizError(error);
          const json: IDataObject = { error: failed.message };
          if (failed.description) json.description = failed.description;
          if (failed.code) json.code = failed.code;
          if (failed.httpCode) json.httpCode = failed.httpCode;
          out.push({ json, pairedItem: { item: i } });
          continue;
        }
        // n8n's own errors (a missing binary field, say) go on as they are, with the item.
        const context = (error as { context?: unknown } | null)?.context;
        if (!(error instanceof BrandizError) && context && typeof context === "object") {
          (context as { itemIndex?: number }).itemIndex = i;
          throw error;
        }
        const failed = asBrandizError(error);
        failed.context.itemIndex = i;
        throw failed;
      }
    }
    return [out];
  }
}

/** Any thrown value as a BrandizError, keeping what n8n showed for its own errors. */
function asBrandizError(error: unknown): BrandizError {
  if (error instanceof BrandizError) return error;
  const message = error instanceof Error ? error.message : String(error);
  const description =
    error &&
    typeof error === "object" &&
    typeof (error as { description?: unknown }).description === "string"
      ? (error as { description: string }).description
      : undefined;
  return new BrandizError(message, description ? { description } : {});
}
