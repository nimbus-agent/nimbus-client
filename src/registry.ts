/**
 * The `registry.*` namespace (Nimbus extension registries): the signed indexes the gateway reads
 * extensions from. Only the three reads are typed here: `registry.list`, `registry.search` and
 * `registry.info`. `registry.add`, `refresh`, `remove`, `install` and `cloneSource` are not
 * exposed (they pin a trust root, write the database or install code behind the owner's prompt).
 *
 * `list` reads the gateway's own database and fetches nothing. **`search` and `info` make outbound
 * fetches:** they download and verify each registry's signed index (and `info` the newest
 * manifest and, unless asked not to, a liveness file) from the registries' URLs, which include
 * the built-in public registry for `info` and for `search` with `includeBuiltin`. Those fetches
 * are recorded in the egress ledger and refused while the gateway is air-gapped. They can be
 * slow, so both take a per-call `{ timeoutMs }`. They also record each fetched index's sequence
 * on the gateway. No model is reached and nothing is installed. A registry error is refused with
 * its `ERR_REGISTRY_*` text. The namespace is refused over the LAN.
 *
 * Source: `packages/gateway/src/ipc/registry-rpc.ts` (`handleList`, `handleSearch`,
 * `handleInfo`) and `extensions/registry/registry-resolve.ts` (`readIndexes`).
 */

import {
  arr,
  bool,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strictOptBool,
  strictOptStr,
} from "./validate.js";

/** Per-call options for the network-reaching registry reads. */
export type RegistryCallOptions = {
  /** Overrides the connection's request timeout for this call; `0` disables it. */
  timeoutMs?: number;
};

/** One registry the owner added. Unknown keys pass through. */
export type RegistryListEntry = {
  name: string;
  url: string;
  rootFingerprint: string;
  /** Always `null` from `list`: only a refresh or search counts a registry's extensions. */
  extensionCount: number | null;
  /** When the index was last fetched (ms since epoch); `null` when never. */
  lastFetchedAt: number | null;
  /** The index's own `generatedAt` timestamp, an ISO string. */
  generatedAt: string;
  /** Whether the index is older than 30 days. */
  stale: boolean;
};

/** Result of {@link NimbusClient.registryList}. Unknown keys pass through. */
export type RegistryListResult = { registries: RegistryListEntry[] };

/** Parameters for {@link NimbusClient.registrySearch}. */
export type RegistrySearchParams = {
  /** Case-insensitive substring of an extension's id, name or publisher id; non-empty. */
  query: string;
  /**
   * Also search what a bare install resolves, the built-in public registry included (unless the
   * gateway is air-gapped). Default `false`: only the registries the owner added.
   */
  includeBuiltin?: boolean;
};

/** A version's registry-measured quality, or `null` when unscored or malformed. */
export type RegistryQuality = { score: number; cases: number; passed: number };

/** The publisher's verified GitHub identity, when the trust layer lists the index's key for it. */
export type RegistryVerifiedPublisher = { github: string; verifiedAt: string };

/** One matching extension. Unknown keys pass through. */
export type RegistrySearchResult = {
  /** The registry the match came from. */
  registry: string;
  id: string;
  name: string;
  publisherId: string;
  latestStable: string | null;
  latestBeta: string | null;
  /** The publisher key is revoked, or the offered version is taken down. */
  blocked: boolean;
  verifiedPublisher: RegistryVerifiedPublisher | null;
  quality: RegistryQuality | null;
};

/** A registry that could not be read during a search. */
export type RegistryReadError = { registry: string; error: string };

/** Result of {@link NimbusClient.registrySearch}. Unknown keys pass through. */
export type RegistrySearchOutcome = {
  results: RegistrySearchResult[];
  /** Registries that failed to fetch or verify; the rest still answered. */
  errors: RegistryReadError[];
  /** Present only with `includeBuiltin`: the built-in registry was skipped because of the air gap. */
  builtinSkippedForAirGap?: boolean;
};

/** Parameters for {@link NimbusClient.registryInfo}. */
export type RegistryInfoParams = {
  /** The extension id; non-empty. */
  id: string;
  /** Read only this registry; by default the bare-install resolution order. */
  registry?: string;
  /**
   * Return only the report destination, from the signed index alone, with no manifest fetch.
   * The reply is then a {@link RegistryInfoReportOnly}.
   */
  reportOnly?: boolean;
  /** `false` skips the signed liveness read (no extra request; the Checked line reads unavailable). */
  liveness?: boolean;
};

/** The `reportOnly` reply. Unknown keys pass through. */
export type RegistryInfoReportOnly = {
  registry: string;
  id: string;
  /** An `https:` URL, or `null` when the extension's registry names none. */
  reportUrl: string | null;
};

/** One listed version of an extension. Unknown keys pass through. */
export type RegistryInfoVersion = {
  version: string;
  channel: "stable" | "beta" | (string & {});
  publishedAt: string;
  packageSizeBytes: number;
  blocked: boolean;
  quality: RegistryQuality | null;
  /** Why `quality` is `null` when the signed value was malformed. */
  qualityInvalid?: string;
  /** Present on the newest version only: what the manifest asks for. Opaque; keys pass through. */
  permissions?: Record<string, unknown>;
  /** Present on the newest version only: what that access means here. Opaque. */
  access?: Record<string, unknown>;
};

/**
 * The full `registry.info` reply. Unknown keys pass through, including the manifest's `funding`,
 * `license`, `fundingInvalid` and `licenseInvalid`.
 */
export type RegistryInfoFull = {
  registry: string;
  id: string;
  publisherId: string;
  publisherFingerprint: string;
  reportUrl: string | null;
  /** The build provenance the registry verified; opaque. `null` when none matches the manifest. */
  provenance: Record<string, unknown> | null;
  /** Baseline, tested, history and checked evidence for the newest version; opaque. */
  evidence: Record<string, unknown>;
  evidenceFor: { version: string; channel: "stable" | "beta" | (string & {}) };
  verifiedPublisher: RegistryVerifiedPublisher | null;
  /** Newest first, across channels. */
  versions: RegistryInfoVersion[];
};

/** Result of {@link NimbusClient.registryInfo}: the `reportOnly` arm or the full arm (tell them apart with `"versions" in r`). */
export type RegistryInfoResult = RegistryInfoReportOnly | RegistryInfoFull;

/** The wire object for `registry.search`: an absent `includeBuiltin` is omitted. */
export function registrySearchWireParams(params: RegistrySearchParams): Record<string, unknown> {
  return {
    query: params.query,
    ...(params.includeBuiltin === undefined ? {} : { includeBuiltin: params.includeBuiltin }),
  };
}

/** The wire object for `registry.info`: absent optionals are omitted. */
export function registryInfoWireParams(params: RegistryInfoParams): Record<string, unknown> {
  return {
    id: params.id,
    ...(params.registry === undefined ? {} : { registry: params.registry }),
    ...(params.reportOnly === undefined ? {} : { reportOnly: params.reportOnly }),
    ...(params.liveness === undefined ? {} : { liveness: params.liveness }),
  };
}

export function validateRegistryList(method: string, v: unknown): RegistryListResult {
  const o = record(method, v);
  return {
    ...o,
    registries: arr(method, o["registries"]).map((r) => {
      const e = record(method, r);
      return {
        ...e,
        name: str(method, e, "name"),
        url: str(method, e, "url"),
        rootFingerprint: str(method, e, "rootFingerprint"),
        extensionCount: nullableNum(method, e, "extensionCount"),
        lastFetchedAt: nullableNum(method, e, "lastFetchedAt"),
        generatedAt: str(method, e, "generatedAt"),
        stale: bool(method, e, "stale"),
      };
    }),
  };
}

function quality(method: string, o: Record<string, unknown>): RegistryQuality | null {
  const q = o["quality"];
  if (q === null) return null;
  const r = record(method, q);
  return {
    ...r,
    score: num(method, r, "score"),
    cases: num(method, r, "cases"),
    passed: num(method, r, "passed"),
  };
}

function verifiedPublisher(
  method: string,
  o: Record<string, unknown>,
): RegistryVerifiedPublisher | null {
  const p = o["verifiedPublisher"];
  if (p === null) return null;
  const r = record(method, p);
  return { ...r, github: str(method, r, "github"), verifiedAt: str(method, r, "verifiedAt") };
}

export function validateRegistrySearch(method: string, v: unknown): RegistrySearchOutcome {
  const o = record(method, v);
  const builtinSkipped = strictOptBool(method, o, "builtinSkippedForAirGap");
  return {
    ...o,
    results: arr(method, o["results"]).map((r) => {
      const e = record(method, r);
      return {
        ...e,
        registry: str(method, e, "registry"),
        id: str(method, e, "id"),
        name: str(method, e, "name"),
        publisherId: str(method, e, "publisherId"),
        latestStable: nullableStr(method, e, "latestStable"),
        latestBeta: nullableStr(method, e, "latestBeta"),
        blocked: bool(method, e, "blocked"),
        verifiedPublisher: verifiedPublisher(method, e),
        quality: quality(method, e),
      };
    }),
    errors: arr(method, o["errors"]).map((r) => {
      const e = record(method, r);
      return { ...e, registry: str(method, e, "registry"), error: str(method, e, "error") };
    }),
    ...(builtinSkipped === undefined ? {} : { builtinSkippedForAirGap: builtinSkipped }),
  };
}

function optRecord(
  method: string,
  o: Record<string, unknown>,
  key: string,
): Record<string, unknown> | undefined {
  const v = o[key];
  if (v === undefined) return undefined;
  return record(method, v);
}

function version(method: string, v: unknown): RegistryInfoVersion {
  const e = record(method, v);
  const qualityInvalid = strictOptStr(method, e, "qualityInvalid");
  const permissions = optRecord(method, e, "permissions");
  const access = optRecord(method, e, "access");
  return {
    ...e,
    version: str(method, e, "version"),
    channel: str(method, e, "channel"),
    publishedAt: str(method, e, "publishedAt"),
    packageSizeBytes: num(method, e, "packageSizeBytes"),
    blocked: bool(method, e, "blocked"),
    quality: quality(method, e),
    ...(qualityInvalid === undefined ? {} : { qualityInvalid }),
    ...(permissions === undefined ? {} : { permissions }),
    ...(access === undefined ? {} : { access }),
  };
}

/**
 * `reportOnly` says which arm the request asked for: the gateway's two replies share three keys,
 * so the arm is taken from the request, never guessed from the reply.
 */
export function validateRegistryInfo(
  method: string,
  v: unknown,
  reportOnly: boolean,
): RegistryInfoResult {
  const o = record(method, v);
  if (reportOnly) {
    return {
      ...o,
      registry: str(method, o, "registry"),
      id: str(method, o, "id"),
      reportUrl: nullableStr(method, o, "reportUrl"),
    };
  }
  const prov = o["provenance"];
  const evidenceFor = record(method, o["evidenceFor"]);
  return {
    ...o,
    registry: str(method, o, "registry"),
    id: str(method, o, "id"),
    publisherId: str(method, o, "publisherId"),
    publisherFingerprint: str(method, o, "publisherFingerprint"),
    reportUrl: nullableStr(method, o, "reportUrl"),
    provenance: prov === null ? null : record(method, prov),
    evidence: record(method, o["evidence"]),
    evidenceFor: {
      ...evidenceFor,
      version: str(method, evidenceFor, "version"),
      channel: str(method, evidenceFor, "channel"),
    },
    verifiedPublisher: verifiedPublisher(method, o),
    versions: arr(method, o["versions"]).map((x) => version(method, x)),
  };
}
