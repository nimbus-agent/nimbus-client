/** The params and replies of the `incident.*` methods. */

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

/**
 * Why a member has its place in a cascade: evidence, never a cause. One open type, not a union, so
 * a `kind` this client does not know survives. `declared_dependency` carries `path` (a downstream
 * member's service to the root's) or `dependents` (the root: how many members depend on it);
 * `shared_deployment` carries `deploymentId`; `time_only` carries `minutesAfterRoot`, negative for
 * a member that opened before the root.
 */
export type IncidentCascadeReason = {
  kind: "declared_dependency" | "shared_deployment" | "time_only" | (string & {});
  path?: string[];
  dependents?: number;
  deploymentId?: string;
  minutesAfterRoot?: number;
};

/** A record's place in its cascade group. */
export type IncidentCascadeRole = "root" | "downstream" | (string & {});

/**
 * One open record of a cascade group. `title`, `source`, `service` and `openedAtMs` are absent
 * together when the gateway has nothing to say of the record. `title` is third-party text.
 */
export type IncidentCascadeMember = {
  recordId: string;
  role: IncidentCascadeRole;
  reason: IncidentCascadeReason;
  title?: string;
  source?: string;
  service?: string | null;
  openedAtMs?: number;
};

/** Open records that opened within 30 minutes of one another, ranked. Unknown keys pass through. */
export type IncidentCascadeGroup = {
  /** The root candidate's record id. */
  root: string;
  /** The root first, then the downstream records by open time. */
  members: IncidentCascadeMember[];
  /** `true` when the dependency search stopped early, so a relation may be missing. */
  reachCapped: boolean;
  /** Whether any `depends_on` is declared among the group's services. */
  relation: "declared" | "none" | (string & {});
  /** How the group was ranked, in words. */
  relationLabel: string;
};

/**
 * Where one record stands in the live cascade. `role`, `rootRecordId`, `group`, `truncated` and
 * `markdown` are always present when `status` is `ok`, and absent when it is `unavailable` (the
 * open records could not be read). An unknown status is kept as its string.
 */
export type IncidentCascade = {
  status: "ok" | "unavailable" | (string & {});
  role?: IncidentCascadeRole;
  rootRecordId?: string;
  group?: IncidentCascadeGroup;
  /** `true` when too many records are open to rank them all, so the group may be incomplete. */
  truncated?: boolean;
  /** The group as `nimbus incident show` prints it. */
  markdown?: string;
};

/** Result of {@link NimbusClient.incidentList}. */
export type IncidentListResult = {
  /** `ok`, `none` (records exist but none match) or `no_data` (nothing stored, no source connected). */
  status: "ok" | "none" | "no_data" | (string & {});
  records: IncidentSummary[];
  sources: { service: string; connected: boolean; lastSyncMs: number | null }[];
  /**
   * With `cascade: true` only: the open cascade groups, or `null` when the open records could
   * not be read. Untyped before 0.32.0; a malformed group now throws.
   */
  groups?: IncidentCascadeGroup[] | null;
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
   * `{ status: "ok", ... }`. Untyped before 0.32.0; a malformed one now throws.
   */
  cascade: IncidentCascade | null;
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
