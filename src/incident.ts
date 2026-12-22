/**
 * The `incident.*` namespace (Nimbus Phase 10 incident records): the incident records the
 * gateway's engine assembled from the local index, their timelines, the radar's findings, and the
 * remediation proposals derived for a record, plus the advisory switch's state and the incident
 * debt scan. Only the seven reads an editor may call are typed; `assemble`, `investigate`,
 * `remediate`, `dryRun`, `undo`, `advisorySet` and the runbooks are owner-write or CLI-shaped and
 * are not.
 *
 * Source: `packages/gateway/src/ipc/incident-rpc.ts` (the methods), `incident/incident-store.ts`,
 * `incident/timeline.ts`, `incident/remediation.ts`, `incident/proposals.ts` and
 * `debt/debt-types.ts` (the shapes). **All seven need a declared kind:** served only to a connection opened with `kind` `cli`, `ui` or
 * `editor`; any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT` before any query, because a
 * record holds titles of items from several services. The whole namespace is refused over the
 * LAN.
 *
 * `incidentProposals` is NOT a pure read: it derives the record's remediation proposals and
 * STORES them (new rows in the gateway's proposal store). From a `cli` connection it also
 * REVIVES every denied, expired, superseded or failed proposal of that record back to `proposed`
 * with a fresh TTL, undoing the owner's earlier outcome; pass `revive: false` to opt out. From a
 * `ui` or `editor` connection it stores new proposals but revives none. It never runs a
 * proposal: only `incident.remediate`, which this client does not type, can.
 *
 * Since Nimbus#2483 it can list without writing: `store: false` returns the stored proposals (a
 * lapsed `proposed` one reading `expired`) and `derived`, the drafts storing would record, and
 * writes nothing. An `editor` connection never stores, whatever it sends. An older Gateway refuses
 * the `store` key with `-32602`, and stores (without reviving) for an editor; `-32602` also means
 * a not-found, ambiguous or malformed id, so it is no version signal.
 */

import {
  arr,
  bool,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strArr,
  strictOptStr,
} from "./validate.js";

/** The five trigger services a record can come from (the gateway's `TriggerService`). */
export type IncidentSource = "pagerduty" | "jira" | "sentry" | "montecarlo" | "bigeye";

/** Parameters for {@link NimbusClient.incidentList}. */
export type IncidentListParams = {
  /** `true` lists only open records. */
  open?: boolean;
  /** A service id. Non-empty, at most 128 characters. */
  service?: string;
  /**
   * The trigger service: `pagerduty`, `jira`, `sentry`, `montecarlo` or `bigeye`. The gateway
   * refuses any other value with `-32602`, so the type is closed and the compiler catches one.
   */
  source?: IncidentSource;
  /** 1 to 200; the gateway defaults to 50. */
  limit?: number;
  /** `true` also answers the open cascade `groups`. */
  cascade?: boolean;
};

/** A stored record's summary row. Unknown keys pass through. */
export type IncidentSummary = {
  id: string;
  triggerItemId: string;
  triggerService: string;
  service: string | null;
  title: string;
  severity: string | null;
  /** `open`, `closed` or `unknown`; an unknown value is kept as its string. */
  status: "open" | "closed" | "unknown" | (string & {});
  openedAtMs: number | null;
  version: number;
  assembledAtMs: number;
  checkedAtMs: number;
};

/** Result of {@link NimbusClient.incidentList}. */
export type IncidentListResult = {
  /** `ok`, `none` (records exist but none match) or `no_data` (nothing stored, no source connected). */
  status: "ok" | "none" | "no_data" | (string & {});
  records: IncidentSummary[];
  sources: { service: string; connected: boolean; lastSyncMs: number | null }[];
  /**
   * With `cascade: true` only: the open cascade groups, or `null` when the open records could
   * not be read. Each group is gateway-defined and is passed through as-is.
   */
  groups?: Record<string, unknown>[] | null;
};

/** One stored version of a record. */
export type IncidentVersion = { version: number; assembledAtMs: number; sha256: string };

/** A stored record with its rendering. Unknown keys pass through. */
export type IncidentRecordDetail = {
  summary: IncidentSummary;
  /**
   * The stored incident record (`IncidentRecordV1`) as the gateway parsed it, or `null` when the
   * stored JSON could not be parsed. Its shape is large and versioned, so it is passed through
   * untyped.
   */
  record: Record<string, unknown> | null;
  /** The record as Markdown. */
  markdown: string;
  versions: IncidentVersion[];
  /** `false` when the trigger item has since left the index. */
  triggerStillIndexed: boolean;
  /**
   * Where this record stands among the open records of its 30-minute window: `null` when it is in
   * no group, `{ status: "unavailable" }` when the cascade could not be read, else
   * `{ status: "ok", ... }`. Passed through untyped.
   */
  cascade: Record<string, unknown> | null;
};

/**
 * Result of {@link NimbusClient.incidentGet}: two arms. `{ record: null, reason }` when no record
 * is stored (`no_item`: nothing indexed has that id; `not_assembled`: the item is a trigger but
 * no record was assembled yet, with `triggerItemId`), else `{ record }`.
 */
export type IncidentGetResult =
  | { record: null; reason: "no_item" | "not_assembled" | (string & {}); triggerItemId?: string }
  | { record: IncidentRecordDetail };

/** Parameters for {@link NimbusClient.incidentTimeline}. */
export type IncidentTimelineParams = {
  /** A record id, or an item id the gateway resolves to a stored record. At most 256 characters. */
  id: string;
  /** A stored version, 1 or more; absent shows the current record. */
  version?: number;
};

/** One timeline event. An unknown `kind` or `atBasis` is kept as its string. */
export type IncidentTimelineEvent = {
  atMs: number;
  atBasis: "source" | "observed" | (string & {});
  kind: string;
  source: string;
  itemId: string | null;
  text: string;
  /** The rule that tied the event to the record, or `null`. */
  rule: string | null;
};

/** Result of {@link NimbusClient.incidentTimeline}. */
export type IncidentTimelineResult = {
  recordId: string;
  version: number;
  currentVersion: number;
  events: IncidentTimelineEvent[];
  /** What the reader must know about how complete the events are. */
  notes: string[];
};

/** Parameters for {@link NimbusClient.incidentFindings}. */
export type IncidentFindingsParams = {
  /** `true` also lists cleared findings, after the open ones. */
  all?: boolean;
  /** 1 to 500; the gateway defaults to 50. */
  limit?: number;
};

/**
 * One radar or anomaly-baseline finding, from `incident.findings`. Not the deploy preflight's
 * active-incident finding: that is {@link IncidentFinding}, in a `deploy.preflight` result.
 */
export type IncidentRadarFinding = {
  id: string;
  kind: string;
  key: string;
  service: string | null;
  /** The finding's detail object; its shape depends on `kind`. */
  detail: unknown;
  openedAtMs: number;
  lastSeenAtMs: number;
  /** `null` while the finding is open. */
  clearedAtMs: number | null;
};

/** Result of {@link NimbusClient.incidentFindings}. */
export type IncidentFindingsResult = { findings: IncidentRadarFinding[] };

/** Result of {@link NimbusClient.incidentAdvisory}. */
export type IncidentAdvisoryResult = {
  /** `true` while advisory mode is on: `incident.remediate` refuses every proposal. */
  advisory: boolean;
};

/** Parameters for {@link NimbusClient.incidentDebt}. Each is an integer; absent keeps the default. */
export type IncidentDebtParams = {
  /** Days of incident records to scan, 1 to 3650; the gateway defaults to 365. */
  since?: number;
  /** Days a file must have gone untouched, 1 to 3650; the gateway defaults to 180. */
  untouched?: number;
  /** The fewest incidents a symbol must be tied to, 1 to 50; the gateway defaults to 2. */
  minIncidents?: number;
  /** At most this many symbols, 1 to 200; the gateway defaults to 50. */
  limit?: number;
};

/** Options for {@link NimbusClient.incidentDebt}. */
export type IncidentDebtOptions = {
  /** Overrides the connection's request timeout for this call (`0` disables it). */
  timeoutMs?: number;
};

/** One incident a debt symbol is tied to. */
export type IncidentDebtIncident = { id: string; title: string; openedAtMs: number };

/** A code symbol tied to several incidents and untouched for a long time. */
export type IncidentDebtSymbol = {
  name: string;
  /** The file, relative to `root`. */
  file: string;
  /** A `[[filesystem.roots]]` path on the gateway's machine. */
  root: string;
  incidentCount: number;
  /** `null` when the file was last touched before the oldest commit the capped history read reached. */
  lastTouchMs: number | null;
  incidents: IncidentDebtIncident[];
};

/** A named reason the scan is incomplete or empty. */
export type IncidentDebtGap = { category: string; detail: string; remediation?: string };

/**
 * `ok`, `none` (nothing qualified), `no_incidents` (no record in the window) or `no_roots` (no
 * git-aware root configured). An unknown member is kept as a string.
 */
export type IncidentDebtStatus = "ok" | "none" | "no_incidents" | "no_roots" | (string & {});

/** Result of {@link NimbusClient.incidentDebt}. Unknown keys pass through. */
export type IncidentDebtResult = {
  status: IncidentDebtStatus;
  windowDays: number;
  untouchedDays: number;
  minIncidents: number;
  symbols: IncidentDebtSymbol[];
  /** Symbols that qualified but were cut by `limit`. */
  omitted: number;
  gaps: IncidentDebtGap[];
  counts: { incidentsScanned: number; rootsScanned: number; filesJudged: number };
};

/** Parameters for {@link NimbusClient.incidentProposals}. */
export type IncidentProposalsParams = {
  /** A record id, or an item id the gateway resolves to a stored record. At most 256 characters. */
  id: string;
  /**
   * Only `false` is accepted (anything else is refused). From a `cli` connection the call
   * revives denied, expired, superseded and failed proposals unless this is `false`; from `ui` or
   * `editor` it never revives. Absent keeps the connection kind's behaviour.
   */
  revive?: false;
  /**
   * `false` lists without writing (Nimbus#2483). From an `editor` connection nothing is stored
   * whatever this says, so an editor need not send it. An older Gateway refuses the key
   * (`-32602`).
   */
  store?: boolean;
};

/**
 * A proposal derived but not stored (`derived`, Nimbus#2483): what storing it would record, under
 * the id storing would use. It carries no status, expiry or reversibility. Unknown keys pass
 * through.
 */
export type IncidentDerivedProposal = {
  id: string;
  kind: string;
  toolId: string;
  /** The proposed tool input; its shape depends on `toolId`. */
  input: unknown;
  confidence: number | null;
  evidence: IncidentProposalEvidence | null;
};

/** One term of a proposal's confidence. */
export type IncidentConfidenceTerm = { name: string; weight: number; met: boolean };

/** What a proposal rests on. Unknown keys pass through. */
export type IncidentProposalEvidence = {
  rule: string;
  /** Indexed item ids (and a prior proposal id) the proposal rests on. */
  items: string[];
  blast: {
    service: string | null;
    environment: string | null;
    dependents: string[];
    dependentsTruncated: boolean;
  };
  confidence: { terms: IncidentConfidenceTerm[]; total: number } | null;
  dryRun: string;
  /** The target the action names, for display. */
  target: string;
};

/** One stored remediation proposal. Unknown keys pass through. */
export type IncidentProposal = {
  id: string;
  kind: string;
  toolId: string;
  /** The proposed tool input; its shape depends on `toolId`. */
  input: unknown;
  evidence: IncidentProposalEvidence | null;
  confidence: number | null;
  reversibility: string;
  /** The condition a conditionally reversible row's undo rests on. */
  reversibleIf?: string;
  /** The declared reason when irreversible. */
  irreversibleReason: string | null;
  /** `proposed`, `denied`, `expired`, ... an unknown status is kept as its string. */
  status: string;
  createdAtMs: number;
  expiresAtMs: number;
  actionId: string | null;
  undoStatus: string | null;
  undoable: boolean;
  /** What a dry run can do for this proposal's tool: `predicted`, `current_state` or `none`. */
  dryRun: "predicted" | "current_state" | "none" | (string & {});
};

/** Result of {@link NimbusClient.incidentProposals}. */
export type IncidentProposalsResult = {
  recordId: string;
  version: number;
  /** `true` while the advisory switch is on: remediation is refused. */
  advisory: boolean;
  proposals: IncidentProposal[];
  /** What could not be proposed: a closed `code` and a `reason` each, and the `app` when one is named. */
  unavailable: { kind: string; code: string; reason: string; app?: string }[];
  /**
   * Present exactly when nothing was stored (`store: false`, or an `editor` connection, on a
   * Gateway with Nimbus#2483): the derived proposals not yet stored, in derivation order.
   */
  derived?: IncidentDerivedProposal[];
};

/** The wire object for `incident.list`: absent params are omitted, never sent as `undefined`. */
export function incidentListWireParams(params: IncidentListParams): Record<string, unknown> {
  return {
    ...(params.open === undefined ? {} : { open: params.open }),
    ...(params.service === undefined ? {} : { service: params.service }),
    ...(params.source === undefined ? {} : { source: params.source }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
    ...(params.cascade === undefined ? {} : { cascade: params.cascade }),
  };
}

/** The wire object for `incident.timeline`. */
export function incidentTimelineWireParams(
  params: IncidentTimelineParams,
): Record<string, unknown> {
  return {
    id: params.id,
    ...(params.version === undefined ? {} : { version: params.version }),
  };
}

/** The wire object for `incident.findings`. */
export function incidentFindingsWireParams(
  params: IncidentFindingsParams,
): Record<string, unknown> {
  return {
    ...(params.all === undefined ? {} : { all: params.all }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
  };
}

/** The wire object for `incident.debt`: only the keys given. */
export function incidentDebtWireParams(params: IncidentDebtParams): Record<string, unknown> {
  return {
    ...(params.since === undefined ? {} : { since: params.since }),
    ...(params.untouched === undefined ? {} : { untouched: params.untouched }),
    ...(params.minIncidents === undefined ? {} : { minIncidents: params.minIncidents }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
  };
}

/** The wire object for `incident.proposals`. */
export function incidentProposalsWireParams(
  params: IncidentProposalsParams,
): Record<string, unknown> {
  return {
    id: params.id,
    ...(params.revive === undefined ? {} : { revive: params.revive }),
    ...(params.store === undefined ? {} : { store: params.store }),
  };
}

function summary(method: string, v: unknown): IncidentSummary {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    triggerItemId: str(method, o, "triggerItemId"),
    triggerService: str(method, o, "triggerService"),
    service: nullableStr(method, o, "service"),
    title: str(method, o, "title"),
    severity: nullableStr(method, o, "severity"),
    status: str(method, o, "status"),
    openedAtMs: nullableNum(method, o, "openedAtMs"),
    version: num(method, o, "version"),
    assembledAtMs: num(method, o, "assembledAtMs"),
    checkedAtMs: num(method, o, "checkedAtMs"),
  };
}

export function validateIncidentList(method: string, v: unknown): IncidentListResult {
  const o = record(method, v);
  const base = {
    ...o,
    status: str(method, o, "status"),
    records: arr(method, o["records"]).map((r) => summary(method, r)),
    sources: arr(method, o["sources"]).map((s) => {
      const r = record(method, s);
      return {
        ...r,
        service: str(method, r, "service"),
        connected: bool(method, r, "connected"),
        lastSyncMs: nullableNum(method, r, "lastSyncMs"),
      };
    }),
  };
  const g = o["groups"];
  if (g === undefined) return base;
  return {
    ...base,
    groups: g === null ? null : arr(method, g).map((x) => ({ ...record(method, x) })),
  };
}

function recordDetail(method: string, v: unknown): IncidentRecordDetail {
  const o = record(method, v);
  const inner = o["record"];
  const cascade = o["cascade"];
  return {
    ...o,
    summary: summary(method, o["summary"]),
    record: inner === null ? null : { ...record(method, inner) },
    markdown: str(method, o, "markdown"),
    versions: arr(method, o["versions"]).map((x) => {
      const r = record(method, x);
      return {
        ...r,
        version: num(method, r, "version"),
        assembledAtMs: num(method, r, "assembledAtMs"),
        sha256: str(method, r, "sha256"),
      };
    }),
    triggerStillIndexed: bool(method, o, "triggerStillIndexed"),
    cascade: cascade === null ? null : { ...record(method, cascade) },
  };
}

export function validateIncidentGet(method: string, v: unknown): IncidentGetResult {
  const o = record(method, v);
  if (o["record"] === null) {
    const triggerItemId = strictOptStr(method, o, "triggerItemId");
    return {
      ...o,
      record: null,
      reason: str(method, o, "reason"),
      ...(triggerItemId === undefined ? {} : { triggerItemId }),
    };
  }
  return { ...o, record: recordDetail(method, o["record"]) };
}

export function validateIncidentTimeline(method: string, v: unknown): IncidentTimelineResult {
  const o = record(method, v);
  return {
    ...o,
    recordId: str(method, o, "recordId"),
    version: num(method, o, "version"),
    currentVersion: num(method, o, "currentVersion"),
    events: arr(method, o["events"]).map((e) => {
      const r = record(method, e);
      return {
        ...r,
        atMs: num(method, r, "atMs"),
        atBasis: str(method, r, "atBasis"),
        kind: str(method, r, "kind"),
        source: str(method, r, "source"),
        itemId: nullableStr(method, r, "itemId"),
        text: str(method, r, "text"),
        rule: nullableStr(method, r, "rule"),
      };
    }),
    notes: strArr(method, o, "notes"),
  };
}

export function validateIncidentFindings(method: string, v: unknown): IncidentFindingsResult {
  const o = record(method, v);
  return {
    ...o,
    findings: arr(method, o["findings"]).map((f) => {
      const r = record(method, f);
      return {
        ...r,
        id: str(method, r, "id"),
        kind: str(method, r, "kind"),
        key: str(method, r, "key"),
        service: nullableStr(method, r, "service"),
        detail: r["detail"],
        openedAtMs: num(method, r, "openedAtMs"),
        lastSeenAtMs: num(method, r, "lastSeenAtMs"),
        clearedAtMs: nullableNum(method, r, "clearedAtMs"),
      };
    }),
  };
}

function evidence(method: string, v: unknown): IncidentProposalEvidence {
  const o = record(method, v);
  const b = record(method, o["blast"]);
  const c = o["confidence"];
  let confidence: IncidentProposalEvidence["confidence"] = null;
  if (c !== null) {
    const r = record(method, c);
    confidence = {
      ...r,
      terms: arr(method, r["terms"]).map((t) => {
        const x = record(method, t);
        return {
          ...x,
          name: str(method, x, "name"),
          weight: num(method, x, "weight"),
          met: bool(method, x, "met"),
        };
      }),
      total: num(method, r, "total"),
    };
  }
  return {
    ...o,
    rule: str(method, o, "rule"),
    items: strArr(method, o, "items"),
    blast: {
      ...b,
      service: nullableStr(method, b, "service"),
      environment: nullableStr(method, b, "environment"),
      dependents: strArr(method, b, "dependents"),
      dependentsTruncated: bool(method, b, "dependentsTruncated"),
    },
    confidence,
    dryRun: str(method, o, "dryRun"),
    target: str(method, o, "target"),
  };
}

function proposal(method: string, v: unknown): IncidentProposal {
  const o = record(method, v);
  const reversibleIf = strictOptStr(method, o, "reversibleIf");
  return {
    ...o,
    id: str(method, o, "id"),
    kind: str(method, o, "kind"),
    toolId: str(method, o, "toolId"),
    input: o["input"],
    evidence: o["evidence"] === null ? null : evidence(method, o["evidence"]),
    confidence: nullableNum(method, o, "confidence"),
    reversibility: str(method, o, "reversibility"),
    ...(reversibleIf === undefined ? {} : { reversibleIf }),
    irreversibleReason: nullableStr(method, o, "irreversibleReason"),
    status: str(method, o, "status"),
    createdAtMs: num(method, o, "createdAtMs"),
    expiresAtMs: num(method, o, "expiresAtMs"),
    actionId: nullableStr(method, o, "actionId"),
    undoStatus: nullableStr(method, o, "undoStatus"),
    undoable: bool(method, o, "undoable"),
    dryRun: str(method, o, "dryRun"),
  };
}

function derivedProposal(method: string, v: unknown): IncidentDerivedProposal {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    kind: str(method, o, "kind"),
    toolId: str(method, o, "toolId"),
    input: o["input"],
    confidence: nullableNum(method, o, "confidence"),
    evidence: o["evidence"] === null ? null : evidence(method, o["evidence"]),
  };
}

export function validateIncidentProposals(method: string, v: unknown): IncidentProposalsResult {
  const o = record(method, v);
  return {
    ...o,
    ...(o["derived"] === undefined
      ? {}
      : { derived: arr(method, o["derived"]).map((d) => derivedProposal(method, d)) }),
    recordId: str(method, o, "recordId"),
    version: num(method, o, "version"),
    advisory: bool(method, o, "advisory"),
    proposals: arr(method, o["proposals"]).map((p) => proposal(method, p)),
    unavailable: arr(method, o["unavailable"]).map((u) => {
      const r = record(method, u);
      const app = strictOptStr(method, r, "app");
      return {
        ...r,
        kind: str(method, r, "kind"),
        code: str(method, r, "code"),
        reason: str(method, r, "reason"),
        ...(app === undefined ? {} : { app }),
      };
    }),
  };
}

export function validateIncidentAdvisory(method: string, v: unknown): IncidentAdvisoryResult {
  const o = record(method, v);
  return { ...o, advisory: bool(method, o, "advisory") };
}

function debtSymbol(method: string, v: unknown): IncidentDebtSymbol {
  const o = record(method, v);
  return {
    ...o,
    name: str(method, o, "name"),
    file: str(method, o, "file"),
    root: str(method, o, "root"),
    incidentCount: num(method, o, "incidentCount"),
    lastTouchMs: nullableNum(method, o, "lastTouchMs"),
    incidents: arr(method, o["incidents"]).map((i) => {
      const r = record(method, i);
      return {
        ...r,
        id: str(method, r, "id"),
        title: str(method, r, "title"),
        openedAtMs: num(method, r, "openedAtMs"),
      };
    }),
  };
}

export function validateIncidentDebt(method: string, v: unknown): IncidentDebtResult {
  const o = record(method, v);
  const c = record(method, o["counts"]);
  return {
    ...o,
    status: str(method, o, "status"),
    windowDays: num(method, o, "windowDays"),
    untouchedDays: num(method, o, "untouchedDays"),
    minIncidents: num(method, o, "minIncidents"),
    symbols: arr(method, o["symbols"]).map((x) => debtSymbol(method, x)),
    omitted: num(method, o, "omitted"),
    gaps: arr(method, o["gaps"]).map((g) => {
      const r = record(method, g);
      const remediation = strictOptStr(method, r, "remediation");
      return {
        ...r,
        category: str(method, r, "category"),
        detail: str(method, r, "detail"),
        ...(remediation === undefined ? {} : { remediation }),
      };
    }),
    counts: {
      ...c,
      incidentsScanned: num(method, c, "incidentsScanned"),
      rootsScanned: num(method, c, "rootsScanned"),
      filesJudged: num(method, c, "filesJudged"),
    },
  };
}
