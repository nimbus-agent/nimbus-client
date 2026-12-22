/** The guard for `oncall.now`. */

import { bool, nullableNum, nullableStr, num, record, str, strArr } from "../validate.js";
import { list } from "./list.js";
import type { OncallNowResult, OncallShiftView, OncallSourceAge } from "./types.js";

export function sourceAge(method: string, v: unknown): OncallSourceAge {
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
