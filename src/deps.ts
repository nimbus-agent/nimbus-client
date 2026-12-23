/**
 * The `deps.*` namespace (Nimbus Phase 12): one package's version history per repository, from
 * merged dependency-bot pull requests and the local manifest, each version with the incidents opened
 * near it. Read-only, from the local index: no model is reached and nothing is written. Served only
 * to a connection of kind `cli`, `ui` or `editor`; any other is refused with a message starting
 * `ERR_DEPS_FORBIDDEN_CLIENT`. The namespace is refused over the LAN. Gateway 12.12.0 or later.
 *
 * Source: `packages/gateway/src/ipc/deps-rpc.ts` and `agents/_lib/deps-audit-types.ts`.
 */

import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strArr,
} from "./validate.js";

/** Parameters for {@link NimbusClient.depsAuditHistory}. */
export type DepsAuditHistoryParams = {
  /** The package name, 1 to 214 characters after trimming. */
  pkg: string;
  /** Limits the history to one service's repositories; an unknown or ambiguous one is refused (-32602). */
  service?: string;
};

/** Where a version was seen. An unknown value is kept as its string. */
export type DepsAuditSource = "merged_pr" | "local_manifest";

/** An incident of an owning service opened within 7 days after the version arrived. */
export type DepsAuditIncident = { service: string; title: string; openedAtMs: number };

/** One version in place, from one source. Unknown keys pass through. */
export type DepsAuditVersion = {
  source: DepsAuditSource | (string & {});
  version: string;
  from: string | null;
  /** The merge, or the first sync that saw it; `null` when not known. */
  arrivedAtMs: number | null;
  /** The next arrival in the same source and manifest, or the entry's removal; `null` when none. */
  departedAtMs: number | null;
  /** Local manifest only: still the declared version at the last sync of its root. */
  ongoing: boolean;
  /** Local manifest only: the root's latest sync did not write the entry (removed, or not read). */
  noLongerDeclared: boolean;
  /** Local manifest only: the last sync that wrote the entry. */
  lastSeenAtMs: number | null;
  /** How long it was in place; `null` when either end is not known. Never how long it was deployed. */
  spanMs: number | null;
  /** Text for a reader, not a path to open: a local entry reads `package.json (dependency)`. */
  manifestPath: string | null;
  /** Merged pull request only. */
  pr: { number: number; title: string; url: string | null } | null;
  incidents: DepsAuditIncident[];
  /** `false` when the incident window could not be fully checked, so an empty list proves nothing. */
  incidentsKnown: boolean;
};

/** One repository, or one local root no repository is linked to. */
export type DepsAuditRepo = {
  /** `github:owner/name`, or `null` for an unlinked local root. */
  repoUrn: string | null;
  /** The local root on the gateway's machine, when no repository is linked to it. */
  root: string | null;
  owningServices: string[];
  /** Newest arrival first; the gateway caps it, and `versionsTotal` counts them all. */
  versions: DepsAuditVersion[];
  versionsTotal: number;
};

/** A named reason the history is incomplete. */
export type DepsAuditGap = {
  /** The gateway's code, kept as its string. */
  code: string;
  reason: string;
  subject: string | null;
  count: number | null;
};

/** Result of {@link NimbusClient.depsAuditHistory}. Strings are third-party text; unknown keys pass through. */
export type DepsAuditHistoryResult = {
  kind: "deps_audit_history";
  pkg: string;
  service: string | null;
  readAtMs: number;
  /** Capped by the gateway; `reposTotal` counts them all. */
  repos: DepsAuditRepo[];
  reposTotal: number;
  /** Older merged bumps were not read. */
  mergedScanTruncated: boolean;
  /** Some local entries, or the oldest local history, were not read. */
  localTruncated: boolean;
  gaps: DepsAuditGap[];
  markdown: string;
};

export function depsAuditHistoryWireParams(p: DepsAuditHistoryParams): Record<string, unknown> {
  return { pkg: p.pkg, ...(p.service === undefined ? {} : { service: p.service }) };
}

function readPr(method: string, v: unknown): DepsAuditVersion["pr"] {
  if (v === null) return null;
  const o = record(method, v);
  return {
    ...o,
    number: num(method, o, "number"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
  };
}

function readIncident(method: string, v: unknown): DepsAuditIncident {
  const o = record(method, v);
  return {
    ...o,
    service: str(method, o, "service"),
    title: str(method, o, "title"),
    openedAtMs: num(method, o, "openedAtMs"),
  };
}

function readVersion(method: string, v: unknown): DepsAuditVersion {
  const o = record(method, v);
  return {
    ...o,
    source: str(method, o, "source"),
    version: str(method, o, "version"),
    from: nullableStr(method, o, "from"),
    arrivedAtMs: nullableNum(method, o, "arrivedAtMs"),
    departedAtMs: nullableNum(method, o, "departedAtMs"),
    ongoing: bool(method, o, "ongoing"),
    noLongerDeclared: bool(method, o, "noLongerDeclared"),
    lastSeenAtMs: nullableNum(method, o, "lastSeenAtMs"),
    spanMs: nullableNum(method, o, "spanMs"),
    manifestPath: nullableStr(method, o, "manifestPath"),
    pr: readPr(method, o["pr"]),
    incidents: arr(method, o["incidents"]).map((i) => readIncident(method, i)),
    incidentsKnown: bool(method, o, "incidentsKnown"),
  };
}

function readRepo(method: string, v: unknown): DepsAuditRepo {
  const o = record(method, v);
  return {
    ...o,
    repoUrn: nullableStr(method, o, "repoUrn"),
    root: nullableStr(method, o, "root"),
    owningServices: strArr(method, o, "owningServices"),
    versions: arr(method, o["versions"]).map((x) => readVersion(method, x)),
    versionsTotal: num(method, o, "versionsTotal"),
  };
}

function readGap(method: string, v: unknown): DepsAuditGap {
  const o = record(method, v);
  return {
    ...o,
    code: str(method, o, "code"),
    reason: str(method, o, "reason"),
    subject: nullableStr(method, o, "subject"),
    count: nullableNum(method, o, "count"),
  };
}

export function validateDepsAuditHistory(method: string, v: unknown): DepsAuditHistoryResult {
  const o = record(method, v);
  if (o["kind"] !== "deps_audit_history") {
    throw new IpcResponseError(method, `"kind" must be "deps_audit_history"`);
  }
  return {
    ...o,
    kind: "deps_audit_history",
    pkg: str(method, o, "pkg"),
    service: nullableStr(method, o, "service"),
    readAtMs: num(method, o, "readAtMs"),
    repos: arr(method, o["repos"]).map((r) => readRepo(method, r)),
    reposTotal: num(method, o, "reposTotal"),
    mergedScanTruncated: bool(method, o, "mergedScanTruncated"),
    localTruncated: bool(method, o, "localTruncated"),
    gaps: arr(method, o["gaps"]).map((g) => readGap(method, g)),
    markdown: str(method, o, "markdown"),
  };
}
