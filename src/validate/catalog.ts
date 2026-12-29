import type {
  CatalogAgent,
  CatalogConnector,
  CatalogListResult,
  CatalogParam,
} from "../catalog.js";
import { arr, bool, nullableStr, record, str, strArr } from "./readers.js";

function connector(method: string, value: unknown): CatalogConnector | null {
  const row = record(method, value);
  const kind = str(method, row, "kind");
  // A future kind may have an entirely different shape. Keep the other rows usable.
  if (kind !== "builtin" && kind !== "extension" && kind !== "user-mcp") return null;
  const id = str(method, row, "id");
  const category = str(method, row, "category");
  if (kind === "builtin") {
    return {
      kind,
      id,
      category,
      displayName: str(method, row, "displayName"),
      description: str(method, row, "description"),
      signIn: str(method, row, "signIn"),
    };
  }
  if (kind === "extension") {
    return {
      kind,
      id,
      category,
      name: nullableStr(method, row, "name"),
      serviceId: nullableStr(method, row, "serviceId"),
    };
  }
  return { kind, id, category, name: str(method, row, "name") };
}

function param(method: string, value: unknown): CatalogParam {
  const row = record(method, value);
  const result: CatalogParam = {
    name: str(method, row, "name"),
    label: str(method, row, "label"),
    kind: str(method, row, "kind"),
    required: bool(method, row, "required"),
  };
  if (row["oneOf"] !== undefined) {
    const choice = record(method, row["oneOf"]);
    result.oneOf = {
      group: str(method, choice, "group"),
      arm: str(method, choice, "arm"),
      required: bool(method, choice, "required"),
      armRequired: bool(method, choice, "armRequired"),
    };
  }
  return result;
}

function agent(method: string, value: unknown): CatalogAgent {
  const row = record(method, value);
  const surfaces = record(method, row["surfaces"]);
  return {
    name: str(method, row, "name"),
    method: str(method, row, "method"),
    displayName: str(method, row, "displayName"),
    category: str(method, row, "category"),
    description: str(method, row, "description"),
    roles: strArr(method, row, "roles"),
    visible: bool(method, row, "visible"),
    surfaces: {
      external: bool(method, surfaces, "external"),
      fleet: bool(method, surfaces, "fleet"),
    },
    params: arr(method, row["params"]).map((item) => param(method, item)),
  };
}

export function validateCatalogList(method: string, value: unknown): CatalogListResult {
  const row = record(method, value);
  const visibility = record(method, row["visibility"]);
  return {
    connectors: arr(method, row["connectors"])
      .map((item) => connector(method, item))
      .filter((item) => item !== null),
    agents: arr(method, row["agents"]).map((item) => agent(method, item)),
    suggestedConnectors: strArr(method, row, "suggestedConnectors"),
    visibility: {
      basis: str(method, visibility, "basis"),
      packs: strArr(method, visibility, "packs"),
      notes: strArr(method, visibility, "notes"),
    },
  };
}
