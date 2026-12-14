/**
 * The `oncall.*` namespace (Nimbus Phase 10 on-call): who is on call now, and the shift handoff
 * brief. Both are read-only, from the local index: no model, no connector call, no write.
 *
 * Source: `packages/gateway/src/ipc/oncall-now-rpc.ts` and `oncall-handoff-rpc.ts`, with the
 * result shapes in `index/oncall-now-query.ts`, `index/oncall-handoff-query.ts` and
 * `incident/handoff-records.ts`. Neither method needs a declared kind. The whole namespace is
 * refused over the LAN. {@link OncallHandoffResult.records} is attached only for a connection
 * that declared `cli`, `ui` or `editor` (an owner read: a record holds titles of items from
 * several services), so it is optional and absent otherwise, and also when the window answered
 * `no_match`.
 */

import { arr, bool, nullableNum, nullableStr, num, record, str, strArr } from "./validate.js";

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

/** The wire object for `oncall.now`: absent params are omitted, never sent as `undefined`. */
export function oncallNowWireParams(params: OncallNowParams): Record<string, unknown> {
  return params.service === undefined ? {} : { service: params.service };
}

/** The wire object for `oncall.handoff`: absent params are omitted, never sent as `undefined`. */
export function oncallHandoffWireParams(params: OncallHandoffParams): Record<string, unknown> {
  return {
    ...(params.since === undefined ? {} : { since: params.since }),
    ...(params.until === undefined ? {} : { until: params.until }),
    ...(params.service === undefined ? {} : { service: params.service }),
  };
}

function list<T>(method: string, v: unknown, each: (item: unknown) => T): T[] {
  return arr(method, v).map(each);
}

function sourceAge(method: string, v: unknown): OncallSourceAge {
  const o = record(method, v);
  return {
    ...o,
    source: str(method, o, "source"),
    oldestFetchedMs: nullableNum(method, o, "oldestFetchedMs"),
    stale: bool(method, o, "stale"),
  };
}

function shiftView(method: string, v: unknown): OncallShiftView {
  const o = record(method, v);
  return {
    ...o,
    source: str(method, o, "source"),
    userName: str(method, o, "userName"),
    userEmail: nullableStr(method, o, "userEmail"),
    policyName: nullableStr(method, o, "policyName"),
    scheduleName: nullableStr(method, o, "scheduleName"),
    level: nullableNum(method, o, "level"),
    startMs: nullableNum(method, o, "startMs"),
    endMs: nullableNum(method, o, "endMs"),
    isMe: bool(method, o, "isMe"),
    serviceNames: strArr(method, o, "serviceNames"),
    serviceIds: strArr(method, o, "serviceIds"),
  };
}

export function validateOncallNow(method: string, v: unknown): OncallNowResult {
  const o = record(method, v);
  return {
    ...o,
    status: str(method, o, "status"),
    asOfMs: num(method, o, "asOfMs"),
    query: nullableStr(method, o, "query"),
    resolvedVia: nullableStr(method, o, "resolvedVia"),
    youAreOnCall: bool(method, o, "youAreOnCall"),
    sources: list(method, o["sources"], (s) => sourceAge(method, s)),
    shifts: list(method, o["shifts"], (s) => shiftView(method, s)),
    next: list(method, o["next"], (s) => shiftView(method, s)),
    known: strArr(method, o, "known"),
    gaps: strArr(method, o, "gaps"),
  };
}

function handoffShift(method: string, v: unknown): HandoffShift {
  const o = record(method, v);
  return {
    ...o,
    source: str(method, o, "source"),
    userName: str(method, o, "userName"),
    scheduleName: nullableStr(method, o, "scheduleName"),
    policyName: nullableStr(method, o, "policyName"),
    level: nullableNum(method, o, "level"),
    startMs: nullableNum(method, o, "startMs"),
    endMs: nullableNum(method, o, "endMs"),
    isMe: bool(method, o, "isMe"),
  };
}

function counted<T>(method: string, v: unknown, each: (item: unknown) => T): HandoffCounted<T> {
  const o = record(method, v);
  return { ...o, items: list(method, o["items"], each), total: num(method, o, "total") };
}

function event(method: string, v: unknown): HandoffEvent {
  const o = record(method, v);
  return {
    ...o,
    kind: str(method, o, "kind"),
    source: str(method, o, "source"),
    itemId: str(method, o, "itemId"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    atMs: num(method, o, "atMs"),
    atBasis: str(method, o, "atBasis"),
    key: nullableStr(method, o, "key"),
    from: nullableStr(method, o, "from"),
    to: nullableStr(method, o, "to"),
  };
}

function deployment(method: string, v: unknown): HandoffDeployment {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    serviceId: str(method, o, "serviceId"),
    environment: str(method, o, "environment"),
    provider: str(method, o, "provider"),
    conclusion: str(method, o, "conclusion"),
    startedAtMs: num(method, o, "startedAtMs"),
    sha: str(method, o, "sha"),
  };
}

function nullableBoolean(method: string, o: Record<string, unknown>, key: string): boolean | null {
  return o[key] === null ? null : bool(method, o, key);
}

function openItem(method: string, v: unknown): HandoffOpenItem {
  const o = record(method, v);
  return {
    ...o,
    source: str(method, o, "source"),
    itemId: str(method, o, "itemId"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    status: nullableStr(method, o, "status"),
    severity: nullableStr(method, o, "severity"),
    openedAtMs: nullableNum(method, o, "openedAtMs"),
    acknowledged: nullableBoolean(method, o, "acknowledged"),
  };
}

function watchItem(method: string, v: unknown): HandoffWatchItem {
  const o = record(method, v);
  return {
    ...o,
    reason: str(method, o, "reason"),
    source: str(method, o, "source"),
    itemId: str(method, o, "itemId"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    detail: str(method, o, "detail"),
  };
}

function correlation(method: string, v: unknown): HandoffDeployCorrelation {
  const o = record(method, v);
  return {
    ...o,
    deployment: deployment(method, o["deployment"]),
    items: list(method, o["items"], (i) => {
      const r = record(method, i);
      return {
        ...r,
        source: str(method, r, "source"),
        itemId: str(method, r, "itemId"),
        title: str(method, r, "title"),
        openedAtMs: num(method, r, "openedAtMs"),
        stillOpen: bool(method, r, "stillOpen"),
      };
    }),
  };
}

function dueItem(method: string, v: unknown): HandoffDueItem {
  const o = record(method, v);
  return {
    ...o,
    service: str(method, o, "service"),
    itemId: str(method, o, "itemId"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    dueMs: num(method, o, "dueMs"),
    overdue: bool(method, o, "overdue"),
  };
}

function gap(method: string, v: unknown): HandoffGap {
  const o = record(method, v);
  return { ...o, code: str(method, o, "code"), detail: str(method, o, "detail") };
}

function recordRef(method: string, v: unknown): HandoffRecordRef {
  const o = record(method, v);
  return {
    ...o,
    recordId: str(method, o, "recordId"),
    triggerItemId: str(method, o, "triggerItemId"),
    triggerService: str(method, o, "triggerService"),
    service: nullableStr(method, o, "service"),
    title: str(method, o, "title"),
    severity: nullableStr(method, o, "severity"),
    status: str(method, o, "status"),
    openedAtMs: nullableNum(method, o, "openedAtMs"),
    closedAtMs: nullableNum(method, o, "closedAtMs"),
  };
}

function handoffRecords(method: string, v: unknown): HandoffRecords {
  const o = record(method, v);
  const ref = (x: unknown) => recordRef(method, x);
  return {
    ...o,
    status: str(method, o, "status"),
    opened: counted(method, o["opened"], ref),
    resolved: counted(method, o["resolved"], ref),
    stillOpen: counted(method, o["stillOpen"], ref),
    smouldering: counted(method, o["smouldering"], (x) => {
      const r = recordRef(method, x);
      return { ...r, reason: str(method, record(method, x), "reason") };
    }),
    freshness: list(method, o["freshness"], (f) => {
      const r = record(method, f);
      return {
        ...r,
        service: str(method, r, "service"),
        connected: bool(method, r, "connected"),
        lastSyncMs: nullableNum(method, r, "lastSyncMs"),
      };
    }),
    gaps: list(method, o["gaps"], (g) => gap(method, g)),
  };
}

export function validateOncallHandoff(method: string, v: unknown): OncallHandoffResult {
  const o = record(method, v);
  const w = record(method, o["window"]);
  const sh = record(method, o["shift"]);
  const watch = record(method, o["watch"]);
  const hasRecords = o["records"] !== undefined;
  return {
    ...o,
    status: str(method, o, "status"),
    asOfMs: num(method, o, "asOfMs"),
    window: {
      ...w,
      fromMs: num(method, w, "fromMs"),
      toMs: num(method, w, "toMs"),
      basis: str(method, w, "basis"),
      reason: str(method, w, "reason"),
    },
    service: nullableStr(method, o, "service"),
    known: strArr(method, o, "known"),
    shift: {
      ...sh,
      status: str(method, sh, "status"),
      mine: list(method, sh["mine"], (s) => handoffShift(method, s)),
      onCallNow: list(method, sh["onCallNow"], (s) => handoffShift(method, s)),
      next: list(method, sh["next"], (s) => handoffShift(method, s)),
      sources: list(method, sh["sources"], (s) => sourceAge(method, s)),
    },
    events: counted(method, o["events"], (e) => event(method, e)),
    deployments: counted(method, o["deployments"], (d) => deployment(method, d)),
    stillOpen: counted(method, o["stillOpen"], (i) => openItem(method, i)),
    watch: {
      ...watch,
      flagged: counted(method, watch["flagged"], (i) => watchItem(method, i)),
      deploysWithIncidents: counted(method, watch["deploysWithIncidents"], (i) =>
        correlation(method, i),
      ),
      due: counted(method, watch["due"], (i) => dueItem(method, i)),
    },
    freshness: list(method, o["freshness"], (f) => {
      const r = record(method, f);
      return {
        ...r,
        source: str(method, r, "source"),
        lastSyncMs: nullableNum(method, r, "lastSyncMs"),
      };
    }),
    historyStartsMs: nullableNum(method, o, "historyStartsMs"),
    gaps: list(method, o["gaps"], (g) => gap(method, g)),
    ...(hasRecords ? { records: handoffRecords(method, o["records"]) } : {}),
  };
}
