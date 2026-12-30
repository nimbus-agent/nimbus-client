/** A new sign-in flow must not be mistaken for a request to collect a token. */
export type CatalogSignIn = "browser" | "atlassian" | "token" | "terminal" | (string & {});

/** Clean extension and user MCP names before printing them to a terminal. */
export type CatalogConnector =
  | {
      kind: "builtin";
      id: string;
      category: string;
      displayName: string;
      description: string;
      signIn: CatalogSignIn;
    }
  | {
      kind: "extension";
      id: string;
      category: string;
      name: string | null;
      serviceId: string | null;
    }
  | { kind: "user-mcp"; id: string; category: string; name: string };

export type CatalogParam = {
  name: string;
  label: string;
  kind: string;
  required: boolean;
  oneOf?: { group: string; arm: string; required: boolean; armRequired: boolean };
};

export type CatalogAgent = {
  name: string;
  method: string;
  displayName: string;
  category: string;
  description: string;
  roles: string[];
  visible: boolean;
  surfaces: { external: boolean; fleet: boolean };
  params: CatalogParam[];
};

export type CatalogListResult = {
  agents: CatalogAgent[];
  connectors: CatalogConnector[];
  suggestedConnectors: string[];
  visibility: { basis: "all" | "packs" | (string & {}); packs: string[]; notes: string[] };
};
