import type {
  IAuthenticateGeneric,
  Icon,
  ICredentialTestRequest,
  ICredentialType,
  INodeProperties,
} from "n8n-workflow";

/**
 * A Brandiz.io API key (§147). n8n adds it as the Bearer on every request; the node's own code
 * never reads it. The test asks `/api/v1/me`, which answers only for a live key.
 */
export class BrandizApi implements ICredentialType {
  name = "brandizApi";

  displayName = "Brandiz API";

  documentationUrl = "https://www.brandiz.io/agents/n8n";

  icon: Icon = {
    light: "file:../nodes/Brandiz/brandiz.svg",
    dark: "file:../nodes/Brandiz/brandiz.svg",
  };

  properties: INodeProperties[] = [
    {
      displayName: "API Key",
      name: "apiKey",
      type: "string",
      typeOptions: { password: true },
      required: true,
      default: "",
      description:
        "Make one in Brandiz.io under Connect AI → Make an API key. It starts with bzapi_.",
    },
    {
      displayName: "Base URL",
      name: "baseUrl",
      type: "string",
      default: "https://www.brandiz.io",
      placeholder: "e.g. https://www.brandiz.io",
      description: "Where Brandiz.io runs. Leave it as it is unless Brandiz.io gives you another.",
    },
  ];

  authenticate: IAuthenticateGeneric = {
    type: "generic",
    properties: {
      headers: {
        Authorization: "=Bearer {{$credentials.apiKey}}",
      },
    },
  };

  test: ICredentialTestRequest = {
    request: {
      baseURL: "={{$credentials.baseUrl}}",
      url: "/api/v1/me",
      method: "GET",
    },
  };
}
