/**
 * The `iac.*` namespace (Nimbus Phase 10 IaC drift D2, owner ruling OR-DRIFT-1): the stored latest
 * Terraform drift finding per approved workdir. Read-only: it reads the stored findings and runs no
 * check, reaches no model and writes nothing. (`iac.driftCheck` and `iac.acceptDrift` are CLI-only
 * on the gateway and are not typed here.)
 *
 * Source: `packages/gateway/src/ipc/iac-drift-rpc.ts` (the method) and
 * `packages/gateway/src/iac-drift/drift-findings.ts` (the finding). **Needs a declared kind:** served
 * only to a connection opened with `kind` `cli`, `ui` or `editor`; any other is refused with
 * `ERR_IAC_DRIFT_OWNER_ONLY`. A gateway with no drift runner bound (a demo gateway) refuses with
 * `ERR_IAC_DRIFT_UNAVAILABLE`.
 */

import {
  arr,
  nullableNum,
  num,
  record,
  str,
  strArr,
  strictOptNum,
  strictOptStr,
} from "./validate.js";

/** Who started the check. An unknown starter is kept as its string. */
export type IacDriftStarter = "owner_cli" | "schedule";

/** What the check found. An unknown status is kept as its string. */
export type IacDriftStatus = "drift" | "clean" | "failed" | "busy";

/** The latest drift finding for one approved Terraform workdir. Unknown keys pass through. */
export type IacDriftFinding = {
  /** The workdir, in its exact stored spelling. */
  workdir: string;
  /** ms since epoch. */
  checkedAt: number;
  startedBy: IacDriftStarter | (string & {});
  status: IacDriftStatus | (string & {});
  /** Objects changed outside Terraform; `null` when the check did not read a drift report. */
  driftCount: number | null;
  /** Changes an apply would make now (counted, never shown or applied); `null` when unknown. */
  plannedChanges: number | null;
  /** The renderer's escaped drift lines (object addresses and attribute names, never a value). */
  lines: string[];
  /** The fixed reason of a failed or busy check. */
  reason?: string;
  /**
   * The drift count of the last check of this workdir that observed (`drift` or `clean`), carried
   * across `busy` and `failed` checks. Absent when no check has observed yet.
   */
  observedDriftCount?: number;
};

/** Result of {@link NimbusClient.iacDriftLatest}. Empty when no check has run. */
export type IacDriftLatestResult = { findings: IacDriftFinding[] };

function finding(method: string, v: unknown): IacDriftFinding {
  const o = record(method, v);
  const reason = strictOptStr(method, o, "reason");
  const observedDriftCount = strictOptNum(method, o, "observedDriftCount");
  return {
    ...o,
    workdir: str(method, o, "workdir"),
    checkedAt: num(method, o, "checkedAt"),
    startedBy: str(method, o, "startedBy"),
    status: str(method, o, "status"),
    driftCount: nullableNum(method, o, "driftCount"),
    plannedChanges: nullableNum(method, o, "plannedChanges"),
    lines: strArr(method, o, "lines"),
    ...(reason === undefined ? {} : { reason }),
    ...(observedDriftCount === undefined ? {} : { observedDriftCount }),
  };
}

export function validateIacDriftLatest(method: string, v: unknown): IacDriftLatestResult {
  const o = record(method, v);
  return { ...o, findings: arr(method, o["findings"]).map((f) => finding(method, f)) };
}
