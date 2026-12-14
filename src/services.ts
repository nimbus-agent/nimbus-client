/**
 * The `services.*` namespace (Nimbus Phase 8 S1d-1): the read-time service view over the declared
 * `nimbus.toml` services, a Backstage catalog, and fetched `catalog-info.yaml` / CODEOWNERS files.
 * Read-only, from the local index; no model is reached and nothing is written.
 *
 * Source: `packages/gateway/src/ipc/services-rpc.ts` and `servicecatalog/service-view.ts`. The
 * gateway refuses the whole namespace over the LAN; it needs no declared connection kind.
 */

import { arr, bool, IpcResponseError, nullableStr, num, record, str, strArr } from "./validate.js";

/** Where a service fact came from. An unknown source is kept as its string. */
export type ServiceSource = "nimbus.toml" | "backstage" | "catalog-info" | "CODEOWNERS";

/** A value together with the source that gave it. */
export type ServiceSourced<T> = { value: T; source: ServiceSource | (string & {}) };

/**
 * Whether the service's CODEOWNERS was read: `found`, `none`, `fetch failed`, `not fetched` or
 * `unsupported provider`. Never read the last three as "unowned". An unknown value is kept.
 */
export type ServiceCodeownersState =
  | "found"
  | "none"
  | "fetch failed"
  | "not fetched"
  | "unsupported provider";

/** One service as the gateway's read-time view merges it. Unknown keys pass through. */
export type ServiceView = {
  id: string;
  declared: boolean;
  sources: (ServiceSource | (string & {}))[];
  /** Repo URNs, e.g. `github:acme/pay`. */
  repos: string[];
  owners: ServiceSourced<string>[];
  system: ServiceSourced<string> | null;
  lifecycle: ServiceSourced<string> | null;
  catalogRef: string | null;
  codeowners: ServiceCodeownersState | (string & {});
  notes: string[];
};

/** Parameters for {@link NimbusClient.servicesList}. */
export type ServicesListParams = {
  /** Only services this owner owns. A non-empty string of at most 256 characters. */
  ownedBy?: string;
  /** `true` for declared services only, `false` for catalog-only ones. */
  declared?: boolean;
  source?: ServiceSource;
  /** 1 to 1000; the gateway defaults to 200. */
  limit?: number;
};

/** Result of {@link NimbusClient.servicesList}. */
export type ServicesListResult = {
  services: ServiceView[];
  /** How many services matched before `limit` cut the list. */
  matched: number;
  /** Declared services none of whose repos has fetched files yet (all of them, not just matches). */
  notFetched: number;
};

/** Result of {@link NimbusClient.servicesShow}; `service` is `null` when no service has the id. */
export type ServicesShowResult = { service: ServiceView | null };

export function servicesListWireParams(params: ServicesListParams): Record<string, unknown> {
  return {
    ownedBy: params.ownedBy,
    declared: params.declared,
    source: params.source,
    limit: params.limit,
  };
}

function sourced(method: string, v: unknown, what: string): ServiceSourced<string> {
  const o = record(method, v);
  const value = o["value"];
  if (typeof value !== "string") {
    throw new IpcResponseError(method, `"${what}.value" must be a string`);
  }
  return { ...o, value, source: str(method, o, "source") };
}

function sourcedOrNull(method: string, o: Record<string, unknown>, key: string) {
  const v = o[key];
  return v === null ? null : sourced(method, v, key);
}

function view(method: string, v: unknown): ServiceView {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    declared: bool(method, o, "declared"),
    sources: strArr(method, o, "sources"),
    repos: strArr(method, o, "repos"),
    owners: arr(method, o["owners"]).map((x) => sourced(method, x, "owners")),
    system: sourcedOrNull(method, o, "system"),
    lifecycle: sourcedOrNull(method, o, "lifecycle"),
    catalogRef: nullableStr(method, o, "catalogRef"),
    codeowners: str(method, o, "codeowners"),
    notes: strArr(method, o, "notes"),
  };
}

export function validateServicesList(method: string, v: unknown): ServicesListResult {
  const o = record(method, v);
  return {
    ...o,
    services: arr(method, o["services"]).map((s) => view(method, s)),
    matched: num(method, o, "matched"),
    notFetched: num(method, o, "notFetched"),
  };
}

export function validateServicesShow(method: string, v: unknown): ServicesShowResult {
  const o = record(method, v);
  const s = o["service"];
  return { ...o, service: s === null ? null : view(method, s) };
}
