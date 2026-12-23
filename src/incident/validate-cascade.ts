/** Guards for the open cascade: a list's groups, and where one record stands among them. */

import {
  arr,
  bool,
  nullableStr,
  record,
  str,
  strArr,
  strictOptBool,
  strictOptNum,
  strictOptStr,
} from "../validate.js";
import type {
  IncidentCascade,
  IncidentCascadeGroup,
  IncidentCascadeMember,
  IncidentCascadeReason,
} from "./types.js";

function reason(method: string, v: unknown): IncidentCascadeReason {
  const o = record(method, v);
  strictOptNum(method, o, "dependents");
  strictOptStr(method, o, "deploymentId");
  strictOptNum(method, o, "minutesAfterRoot");
  if (o["path"] !== undefined) strArr(method, o, "path");
  return { ...o, kind: str(method, o, "kind") };
}

function member(method: string, v: unknown): IncidentCascadeMember {
  const o = record(method, v);
  strictOptStr(method, o, "title");
  strictOptStr(method, o, "source");
  strictOptNum(method, o, "openedAtMs");
  if (o["service"] !== undefined) nullableStr(method, o, "service");
  return {
    ...o,
    recordId: str(method, o, "recordId"),
    role: str(method, o, "role"),
    reason: reason(method, o["reason"]),
  };
}

export function cascadeGroup(method: string, v: unknown): IncidentCascadeGroup {
  const o = record(method, v);
  return {
    ...o,
    root: str(method, o, "root"),
    members: arr(method, o["members"]).map((m) => member(method, m)),
    reachCapped: bool(method, o, "reachCapped"),
    relation: str(method, o, "relation"),
    relationLabel: str(method, o, "relationLabel"),
  };
}

export function cascadeStanding(method: string, v: unknown): IncidentCascade {
  const o = record(method, v);
  const status = str(method, o, "status");
  if (status === "ok") {
    return {
      ...o,
      status,
      role: str(method, o, "role"),
      rootRecordId: str(method, o, "rootRecordId"),
      group: cascadeGroup(method, o["group"]),
      truncated: bool(method, o, "truncated"),
      markdown: str(method, o, "markdown"),
    };
  }
  strictOptStr(method, o, "role");
  strictOptStr(method, o, "rootRecordId");
  strictOptBool(method, o, "truncated");
  strictOptStr(method, o, "markdown");
  const g = o["group"];
  return { ...o, status, ...(g === undefined ? {} : { group: cascadeGroup(method, g) }) };
}
