/** Guards for workflow replies. */

import type {
  WorkflowListResult,
  WorkflowListRunsResult,
  WorkflowRow,
  WorkflowRunHistoryRow,
  WorkflowRunResult,
  WorkflowScheduleListResult,
  WorkflowStepResult,
} from "../workflows.js";
import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  optStr,
  record,
  str,
} from "./readers.js";

function validateWorkflowRow(method: string, v: unknown): WorkflowRow {
  const o = record(method, v);
  return {
    id: str(method, o, "id"),
    name: str(method, o, "name"),
    description: nullableStr(method, o, "description"),
    steps_json: str(method, o, "steps_json"),
    created_at: num(method, o, "created_at"),
    updated_at: num(method, o, "updated_at"),
    ...optNullableStr(method, o, "schedule"),
    ...optNullableStr(method, o, "schedule_tz"),
  };
}

/** `{ [key]: string | null }` when the key is present, `{}` when absent; any other value throws. */
function optNullableStr(
  method: string,
  o: Record<string, unknown>,
  key: string,
): Record<string, string | null> {
  if (!(key in o) || o[key] === undefined) return {};
  return { [key]: nullableStr(method, o, key) };
}

/** Result of `workflow.list`. */
export function validateWorkflowList(method: string, v: unknown): WorkflowListResult {
  const o = record(method, v);
  return { workflows: arr(method, o["workflows"]).map((w) => validateWorkflowRow(method, w)) };
}

/** Result of `workflow.scheduleList`. */
export function validateWorkflowScheduleList(
  method: string,
  v: unknown,
): WorkflowScheduleListResult {
  const o = record(method, v);
  return {
    ...o,
    schedules: arr(method, o["schedules"]).map((s) => {
      const r = record(method, s);
      return {
        ...r,
        name: str(method, r, "name"),
        schedule: str(method, r, "schedule"),
        timezone: str(method, r, "timezone"),
        nextFireAt: nullableNum(method, r, "nextFireAt"),
        lastFireAt: nullableNum(method, r, "lastFireAt"),
        lastRunStatus: nullableStr(method, r, "lastRunStatus"),
        blockedRunId: nullableStr(method, r, "blockedRunId"),
        blockedStepLabel: nullableStr(method, r, "blockedStepLabel"),
      };
    }),
  };
}

/** Result of `workflow.save`. */
export function validateWorkflowSave(method: string, v: unknown): { id: string } {
  const o = record(method, v);
  return { id: str(method, o, "id") };
}

function validateWorkflowRunHistoryRow(method: string, v: unknown): WorkflowRunHistoryRow {
  const o = record(method, v);
  return {
    id: str(method, o, "id"),
    startedAt: num(method, o, "startedAt"),
    finishedAt: nullableNum(method, o, "finishedAt"),
    durationMs: nullableNum(method, o, "durationMs"),
    status: str(method, o, "status"),
    errorMsg: nullableStr(method, o, "errorMsg"),
    dryRun: bool(method, o, "dryRun"),
    paramsOverrideJson: nullableStr(method, o, "paramsOverrideJson"),
    triggeredBy: str(method, o, "triggeredBy"),
  };
}

/** Result of `workflow.listRuns`. */
export function validateWorkflowListRuns(method: string, v: unknown): WorkflowListRunsResult {
  const o = record(method, v);
  return { runs: arr(method, o["runs"]).map((r) => validateWorkflowRunHistoryRow(method, r)) };
}

function validateWorkflowStepResult(method: string, v: unknown): WorkflowStepResult {
  const o = record(method, v);
  const result: WorkflowStepResult = { status: str(method, o, "status") };
  const label = optStr(o, "label");
  if (label !== undefined) result.label = label;
  const output = optStr(o, "output");
  if (output !== undefined) result.output = output;
  const error = optStr(o, "error");
  if (error !== undefined) result.error = error;
  return result;
}

/** Result of `workflow.run`. */
export function validateWorkflowRun(method: string, v: unknown): WorkflowRunResult {
  const o = record(method, v);
  const result: WorkflowRunResult = {
    runId: str(method, o, "runId"),
    dryRun: bool(method, o, "dryRun"),
    stepResults: arr(method, o["stepResults"]).map((s) => validateWorkflowStepResult(method, s)),
  };
  // Optional on the wire — not because it is unimportant (it is the only way to
  // tell a cancelled run from a short completed one) but because Gateways
  // predating `workflow.cancel` omit it. Requiring it would fail every run
  // against a Gateway the caller has not upgraded yet. A present-but-wrongly-
  // typed value is still an error.
  const status = o["status"];
  if (status !== undefined) {
    if (typeof status !== "string") {
      throw new IpcResponseError(method, `"status" must be a string when present`);
    }
    result.status = status;
  }
  return result;
}

/** `{ cancelled: boolean }` — result of `workflow.cancel`. */
export function validateWorkflowCancel(method: string, v: unknown): { cancelled: boolean } {
  const o = record(method, v);
  return { cancelled: bool(method, o, "cancelled") };
}
