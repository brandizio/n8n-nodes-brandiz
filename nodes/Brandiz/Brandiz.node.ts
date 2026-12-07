import { NodeApiError, NodeConnectionTypes, NodeOperationError } from "n8n-workflow";
import type {
  IDataObject,
  IExecuteFunctions,
  INode,
  INodeExecutionData,
  INodeType,
  INodeTypeDescription,
} from "n8n-workflow";
import { properties } from "./description";
import { getChannels, OPERATIONS } from "./operations";
import { apiCodeOf, CREDENTIAL } from "./transport";

/**
 * Brandiz.io for n8n (§147.6): the business's own studio as one node, and as a tool for n8n's
 * AI Agent. Every call goes to the Brandiz.io API with the credential's API key; posts wait for
 * the owner's Approve unless the key was made with "Let it schedule and post for me".
 */
export class Brandiz implements INodeType {
  description: INodeTypeDescription = {
    displayName: "Brandiz",
    name: "brandiz",
    icon: { light: "file:brandiz.svg", dark: "file:brandiz.svg" },
    group: ["transform"],
    version: 1,
    subtitle: '={{$parameter["operation"] + ": " + $parameter["resource"]}}',
    description:
      "Have Brandiz.io's studio make on-brand posters and reels from the business's own website, and schedule them",
    defaults: { name: "Brandiz" },
    inputs: [NodeConnectionTypes.Main],
    outputs: [NodeConnectionTypes.Main],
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
          throw new NodeOperationError(
            this.getNode(),
            `'${operation}' isn't an operation for '${resource}'`,
            { description: "Pick the resource and operation again from the lists.", itemIndex: i },
          );
        for (const item of await run(this, i)) out.push({ ...item, pairedItem: { item: i } });
      } catch (error) {
        const failed = onItem(this.getNode(), error, i);
        if (this.continueOnFail()) {
          out.push({ json: failedJson(failed), pairedItem: { item: i } });
          continue;
        }
        throw failed;
      }
    }
    return [out];
  }
}

/**
 * What went wrong as n8n's own error, on the item it failed on. n8n's errors and the node's own
 * (a missing binary field, a refused answer) stay as they are; anything else is wrapped.
 */
function onItem(node: INode, error: unknown, itemIndex: number): NodeApiError | NodeOperationError {
  const failed =
    error instanceof NodeApiError || error instanceof NodeOperationError
      ? error
      : new NodeOperationError(node, error instanceof Error ? error : String(error), { itemIndex });
  failed.context.itemIndex = itemIndex;
  return failed;
}

/** The item 'Continue On Fail' gives: what happened, what to do next, Brandiz.io's code, the status. */
function failedJson(failed: NodeApiError | NodeOperationError): IDataObject {
  const json: IDataObject = { error: failed.message };
  if (failed.description) json.description = failed.description;
  const code = apiCodeOf(failed);
  if (code) json.code = code;
  if (failed instanceof NodeApiError && failed.httpCode) json.httpCode = failed.httpCode;
  return json;
}
