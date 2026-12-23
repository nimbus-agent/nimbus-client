/**
 * A typed view of the parts of a stored incident record that link to other records. The record is
 * stored and versioned, so `incidentGet` passes it through untyped rather than refuse an old one;
 * {@link readIncidentRecord} reads what matches and leaves out what does not.
 *
 * Source: `packages/gateway/src/incident/incident-record-types.ts` (`IncidentRecordV1`).
 */

import {
  arr,
  isRecord,
  nullableBool,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strictOptNum,
} from "../validate/readers.js";

type Obj = Record<string, unknown>;

/** Why a lane did not run (`unbound`: no known service; `no_open_time`), or `null` when it ran. */
export type IncidentLaneSkipped = "unbound" | "no_open_time" | (string & {}) | null;

/** The item the incident was assembled from. Titles and urls in every lane are third-party text. */
export type IncidentTriggerLane = {
  itemId: string;
  service: string;
  type: string;
  title: string;
  url: string | null;
};

/** The last deployment before the incident opened. Timing, never a cause. */
export type IncidentDeploymentView = {
  id: string;
  title: string;
  url: string | null;
  provider: string;
  environment: string;
  sha: string;
  ref: string;
  startedAtMs: number;
  finishedAtMs: number | null;
  conclusion: string;
  minutesBeforeOpen: number;
};

export type IncidentPullRequestView = {
  id: string;
  title: string;
  url: string | null;
  service: string;
  mergedAtMs: number | null;
};

export type IncidentCiView = {
  id: string;
  title: string;
  url: string | null;
  service: string;
  conclusion: string | null;
  atMs: number;
};

export type IncidentChangeLane = {
  skipped: IncidentLaneSkipped;
  deployment: IncidentDeploymentView | null;
  /** Whether the graph also links the deployment to the incident; `null` when not checked. */
  graphCorrelated: boolean | null;
  pr: IncidentPullRequestView | null;
  ci: IncidentCiView | null;
};

export type IncidentChatMessageView = {
  id: string;
  service: string;
  title: string;
  url: string | null;
  atMs: number;
};

/** `total` counts every match; `messages` may hold fewer. */
export type IncidentChatLane = {
  skipped: IncidentLaneSkipped;
  total: number;
  messages: IncidentChatMessageView[];
};

export type IncidentPriorView = {
  id: string;
  service: string;
  type: string;
  title: string;
  url: string | null;
  openedAtMs: number | null;
  status: "open" | "closed" | "unknown" | (string & {});
  closedAtMs: number | null;
  /** How many remediation proposals Nimbus ran for it. Absent from a record of engine version 1. */
  actions?: number;
};

/** Earlier incidents of the same service. `total` counts them all. */
export type IncidentPriorLane = {
  skipped: IncidentLaneSkipped;
  total: number;
  incidents: IncidentPriorView[];
};

/** Another record that opened within 30 minutes. It has no title or url. */
export type IncidentConcurrentView = {
  recordId: string;
  triggerItemId: string;
  source: string;
  severity: string | null;
  service: string | null;
  openedAtMs: number;
};

export type IncidentConcurrentLane = {
  skipped: IncidentLaneSkipped;
  total: number;
  records: IncidentConcurrentView[];
};

/** The lanes that could be read. An absent one was missing or did not match its type. */
export type IncidentRecordLanes = {
  trigger?: IncidentTriggerLane;
  change?: IncidentChangeLane;
  chat?: IncidentChatLane;
  prior?: IncidentPriorLane;
  concurrent?: IncidentConcurrentLane;
};

const M = "incident.get";
const SCHEMA = 1;

/** The four fields every linked item shares, over the rest of the wire object. */
const linked = (o: Obj) => ({
  ...o,
  id: str(M, o, "id"),
  service: str(M, o, "service"),
  title: str(M, o, "title"),
  url: nullableStr(M, o, "url"),
});

const orNull = <T>(v: unknown, read: (o: Obj) => T): T | null =>
  v === null ? null : read(record(M, v));

const list = <T>(v: unknown, read: (o: Obj) => T): T[] => arr(M, v).map((x) => read(record(M, x)));

const lane = (o: Obj) => ({
  ...o,
  skipped: nullableStr(M, o, "skipped"),
  total: num(M, o, "total"),
});

function trigger(o: Obj): IncidentTriggerLane {
  return {
    ...o,
    itemId: str(M, o, "itemId"),
    service: str(M, o, "service"),
    type: str(M, o, "type"),
    title: str(M, o, "title"),
    url: nullableStr(M, o, "url"),
  };
}

function deployment(o: Obj): IncidentDeploymentView {
  return {
    ...o,
    id: str(M, o, "id"),
    title: str(M, o, "title"),
    url: nullableStr(M, o, "url"),
    provider: str(M, o, "provider"),
    environment: str(M, o, "environment"),
    sha: str(M, o, "sha"),
    ref: str(M, o, "ref"),
    startedAtMs: num(M, o, "startedAtMs"),
    finishedAtMs: nullableNum(M, o, "finishedAtMs"),
    conclusion: str(M, o, "conclusion"),
    minutesBeforeOpen: num(M, o, "minutesBeforeOpen"),
  };
}

function change(o: Obj): IncidentChangeLane {
  return {
    ...o,
    skipped: nullableStr(M, o, "skipped"),
    deployment: orNull(o["deployment"], deployment),
    graphCorrelated: nullableBool(M, o, "graphCorrelated"),
    pr: orNull(o["pr"], (p) => ({ ...linked(p), mergedAtMs: nullableNum(M, p, "mergedAtMs") })),
    ci: orNull(o["ci"], (c) => ({
      ...linked(c),
      conclusion: nullableStr(M, c, "conclusion"),
      atMs: num(M, c, "atMs"),
    })),
  };
}

function chat(o: Obj): IncidentChatLane {
  const messages = list(o["messages"], (m) => ({ ...linked(m), atMs: num(M, m, "atMs") }));
  return { ...lane(o), messages };
}

function prior(o: Obj): IncidentPriorLane {
  const incidents = list(o["incidents"], (p) => {
    strictOptNum(M, p, "actions");
    return {
      ...linked(p),
      type: str(M, p, "type"),
      openedAtMs: nullableNum(M, p, "openedAtMs"),
      status: str(M, p, "status"),
      closedAtMs: nullableNum(M, p, "closedAtMs"),
    };
  });
  return { ...lane(o), incidents };
}

function concurrent(o: Obj): IncidentConcurrentLane {
  const records = list(o["records"], (r) => ({
    ...r,
    recordId: str(M, r, "recordId"),
    triggerItemId: str(M, r, "triggerItemId"),
    source: str(M, r, "source"),
    severity: nullableStr(M, r, "severity"),
    service: nullableStr(M, r, "service"),
    openedAtMs: num(M, r, "openedAtMs"),
  }));
  return { ...lane(o), records };
}

/** The lane as `{ key: value }`, or `{}` when it does not match. */
function attempt<K extends string, T>(o: Obj, key: K, read: (o: Obj) => T): { [P in K]?: T } {
  try {
    return { [key]: read(record(M, o[key])) } as { [P in K]?: T };
  } catch {
    return {};
  }
}

/**
 * Reads the lanes of `IncidentRecordDetail.record`. Never throws: a lane that is missing or does
 * not match is left out, whole (a list with one bad row is not shortened, since a shorter list
 * would read as a complete one). A record of another schema version, or `null`, gives `{}`.
 */
export function readIncidentRecord(value: unknown): IncidentRecordLanes {
  if (!isRecord(value) || value["schema"] !== SCHEMA) return {};
  return {
    ...attempt(value, "trigger", trigger),
    ...attempt(value, "change", change),
    ...attempt(value, "chat", chat),
    ...attempt(value, "prior", prior),
    ...attempt(value, "concurrent", concurrent),
  };
}
