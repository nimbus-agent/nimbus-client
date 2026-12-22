/** The guard for `oncall.handoff`. */

import { incidentRecordIdentity } from "../incident/record-identity.js";
import { bool, nullableNum, nullableStr, num, record, str, strArr } from "../validate.js";
import { list } from "./list.js";
import type {
  HandoffCounted,
  HandoffDeployCorrelation,
  HandoffDeployment,
  HandoffDueItem,
  HandoffEvent,
  HandoffGap,
  HandoffOpenItem,
  HandoffRecordRef,
  HandoffRecords,
  HandoffShift,
  HandoffWatchItem,
  OncallHandoffResult,
} from "./types.js";
import { sourceAge } from "./validate-now.js";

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
    ...incidentRecordIdentity(method, o),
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
