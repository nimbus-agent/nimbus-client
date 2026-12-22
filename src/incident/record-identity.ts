/** What a stored incident record says about itself, wherever a reply names one. */

import { nullableNum, nullableStr, str } from "../validate.js";

/** The fields `incident.list` rows and `oncall.handoff` record references both carry. */
export function incidentRecordIdentity(method: string, o: Record<string, unknown>) {
  return {
    triggerItemId: str(method, o, "triggerItemId"),
    triggerService: str(method, o, "triggerService"),
    service: nullableStr(method, o, "service"),
    title: str(method, o, "title"),
    severity: nullableStr(method, o, "severity"),
    status: str(method, o, "status"),
    openedAtMs: nullableNum(method, o, "openedAtMs"),
  };
}
