/** The params and replies of `oncall.now` and `oncall.handoff`. */

/** Parameters for {@link NimbusClient.oncallNow}. */
export type OncallNowParams = {
  /**
   * A service id or name, a PagerDuty service id, or a schedule or policy name. Non-empty, at
   * most 128 characters. Absent: everything.
   */
  service?: string;
};

/** Parameters for {@link NimbusClient.oncallHandoff}. */
export type OncallHandoffParams = {
  /** A time string the gateway parses (at most 64 characters); must be earlier than `until`. */
  since?: string;
  /** A time string the gateway parses (at most 64 characters). Defaults to now. */
  until?: string;
  /** A configured service id (or PagerDuty service id). Non-empty, at most 128 characters. */
  service?: string;
};

/** The answer's status. An unknown status is kept as its string. */
export type OncallNowStatus = "ok" | "none_on_call" | "no_match" | "no_data";

/** How the query matched. An unknown value is kept as its string. */
export type OncallResolvedVia = "binding" | "service_id" | "service_name" | "schedule_or_policy";

/** One on-call shift. Unknown keys pass through. */
export type OncallShiftView = {
  /** `pagerduty` or `jsm`; an unknown source is kept as its string. */
  source: "pagerduty" | "jsm" | (string & {});
  userName: string;
  userEmail: string | null;
  policyName: string | null;
  scheduleName: string | null;
  level: number | null;
  startMs: number | null;
  endMs: number | null;
  isMe: boolean;
  serviceNames: string[];
  serviceIds: string[];
};

/** How old one source's rows are. */
export type OncallSourceAge = {
  source: "pagerduty" | "jsm" | (string & {});
  /** The oldest `fetched_at_ms` among the rows this source contributed. */
  oldestFetchedMs: number | null;
  stale: boolean;
};

/**
 * Result of {@link NimbusClient.oncallNow}. Never read an empty `shifts` as "nobody is on call":
 * `status` says so (`none_on_call`) and `no_data` / `no_match` are explicit refusals.
 */
export type OncallNowResult = {
  status: OncallNowStatus | (string & {});
  asOfMs: number;
  query: string | null;
  resolvedVia: OncallResolvedVia | (string & {}) | null;
  youAreOnCall: boolean;
  sources: OncallSourceAge[];
  shifts: OncallShiftView[];
  next: OncallShiftView[];
  /** `no_match` only: up to 20 schedule, policy and service names to retry with. */
  known: string[];
  gaps: string[];
};

/** The window the handoff covers, and why. */
export type HandoffWindow = {
  fromMs: number;
  toMs: number;
  /** `explicit`, `own_shift` or `default`; an unknown basis is kept. */
  basis: "explicit" | "own_shift" | "default" | (string & {});
  /** One sentence saying which window was used and why. */
  reason: string;
};

/** One shift in the handoff. */
export type HandoffShift = {
  source: "pagerduty" | "jsm" | (string & {});
  userName: string;
  scheduleName: string | null;
  policyName: string | null;
  level: number | null;
  startMs: number | null;
  endMs: number | null;
  isMe: boolean;
};

/** Who is on call, in the handoff. */
export type HandoffShiftSection = {
  status: OncallNowStatus | (string & {});
  mine: HandoffShift[];
  onCallNow: HandoffShift[];
  next: HandoffShift[];
  sources: OncallSourceAge[];
};

/** A page of items with the count before the cap. */
export type HandoffCounted<T> = { items: T[]; total: number };

/** One incident or alert event in the window. */
export type HandoffEvent = {
  kind: "opened" | "state_changed" | "resolved" | "removed" | (string & {});
  source: "pagerduty" | "jsm" | (string & {});
  itemId: string;
  title: string;
  url: string | null;
  atMs: number;
  /** `provider` (the provider's own time) or `observed` (when the sync saw it, which can be later). */
  atBasis: "provider" | "observed" | (string & {});
  key: string | null;
  from: string | null;
  to: string | null;
};

/** A deployment in the window. */
export type HandoffDeployment = {
  id: string;
  title: string;
  url: string | null;
  serviceId: string;
  environment: string;
  provider: string;
  conclusion: string;
  startedAtMs: number;
  sha: string;
};

/** An incident or alert that is still open. */
export type HandoffOpenItem = {
  source: "pagerduty" | "jsm" | (string & {});
  itemId: string;
  title: string;
  url: string | null;
  status: string | null;
  severity: string | null;
  openedAtMs: number | null;
  acknowledged: boolean | null;
};

/** An item worth watching. */
export type HandoffWatchItem = {
  reason: "reopened" | "changed_state_repeatedly" | (string & {});
  source: "pagerduty" | "jsm" | (string & {});
  itemId: string;
  title: string;
  url: string | null;
  detail: string;
};

/** A deployment and the items opened after it. */
export type HandoffDeployCorrelation = {
  deployment: HandoffDeployment;
  items: {
    source: "pagerduty" | "jsm" | (string & {});
    itemId: string;
    title: string;
    openedAtMs: number;
    stillOpen: boolean;
  }[];
};

/** A work item due soon, from the owner's assigned work. */
export type HandoffDueItem = {
  service: string;
  itemId: string;
  title: string;
  url: string | null;
  dueMs: number;
  overdue: boolean;
};

/** A section the gateway could not answer. */
export type HandoffGap = { code: string; detail: string };

/** When a source last synced. */
export type HandoffFreshness = { source: string; lastSyncMs: number | null };

/** The handoff's body (`status` `ok`; `no_match` carries `known` and mostly empty sections). */
export type OncallHandoffBase = {
  status: "ok" | "no_match" | (string & {});
  asOfMs: number;
  window: HandoffWindow;
  service: string | null;
  /** `no_match` only: configured service ids to retry with. */
  known: string[];
  shift: HandoffShiftSection;
  events: HandoffCounted<HandoffEvent>;
  deployments: HandoffCounted<HandoffDeployment>;
  stillOpen: HandoffCounted<HandoffOpenItem>;
  watch: {
    flagged: HandoffCounted<HandoffWatchItem>;
    deploysWithIncidents: HandoffCounted<HandoffDeployCorrelation>;
    due: HandoffCounted<HandoffDueItem>;
  };
  freshness: HandoffFreshness[];
  historyStartsMs: number | null;
  gaps: HandoffGap[];
};

/** An incident record named in the handoff. */
export type HandoffRecordRef = {
  recordId: string;
  triggerItemId: string;
  triggerService: string;
  service: string | null;
  title: string;
  severity: string | null;
  status: string;
  openedAtMs: number | null;
  closedAtMs: number | null;
};

/** A record that is still open and worth a look. */
export type HandoffSmoulderingRef = HandoffRecordRef & {
  reason: "open_over_4h" | "retriggered" | (string & {});
};

/** The incident-record sections of the handoff. */
export type HandoffRecords = {
  status: "ok" | "no_records" | (string & {});
  opened: HandoffCounted<HandoffRecordRef>;
  resolved: HandoffCounted<HandoffRecordRef>;
  stillOpen: HandoffCounted<HandoffRecordRef>;
  smouldering: HandoffCounted<HandoffSmoulderingRef>;
  freshness: { service: string; connected: boolean; lastSyncMs: number | null }[];
  gaps: HandoffGap[];
};

/**
 * Result of {@link NimbusClient.oncallHandoff}. `records` is present only for a connection that
 * declared `cli`, `ui` or `editor`, and only when the answer is `ok` and the service filter
 * matched; otherwise the key is absent.
 */
export type OncallHandoffResult = OncallHandoffBase & { records?: HandoffRecords };
