/** Guards for the stored records: list, get, timeline and radar findings. */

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
} from "../validate.js";
import { incidentRecordIdentity } from "./record-identity.js";
import type {
  IncidentFindingsResult,
  IncidentGetResult,
  IncidentListResult,
  IncidentRecordDetail,
  IncidentSummary,
  IncidentTimelineResult,
} from "./types.js";
import { cascadeGroup, cascadeStanding } from "./validate-cascade.js";

function summary(method: string, v: unknown): IncidentSummary {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    ...incidentRecordIdentity(method, o),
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
    groups: g === null ? null : arr(method, g).map((x) => cascadeGroup(method, x)),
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
    cascade: cascade === null ? null : cascadeStanding(method, cascade),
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
