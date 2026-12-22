/** Guards for the egress ledger. */

import {
  EGRESS_COVERAGE_CLASSES,
  EGRESS_GRANULARITIES,
  type EgressCompleteness,
  type EgressCoverageClass,
  type EgressCoverageVector,
  type EgressGranularity,
  type EgressHead,
  type EgressListResult,
  type EgressProveWindowResult,
  type EgressReceipt,
  type EgressRow,
  type EgressVerifyResult,
} from "../egress.js";
import { arr, bool, IpcResponseError, num, record, str } from "./readers.js";

export function validateEgressHead(method: string, v: unknown): EgressHead {
  const o = record(method, v);
  return { head: str(method, o, "head"), count: num(method, o, "count") };
}

function validateEgressRow(method: string, v: unknown): EgressRow {
  const o = record(method, v);
  const sourceId = o["sourceId"];
  if (sourceId !== null && typeof sourceId !== "string") {
    throw new IpcResponseError(method, `row "sourceId" must be a string or null`);
  }
  return {
    id: num(method, o, "id"),
    timestamp: num(method, o, "timestamp"),
    sourceType: str(method, o, "sourceType"),
    sourceId,
    destination: str(method, o, "destination"),
    method: str(method, o, "method"),
    payloadSummary: str(method, o, "payloadSummary"),
    hitlStatus: str(method, o, "hitlStatus"),
    resultStatus: str(method, o, "resultStatus"),
    rowHash: str(method, o, "rowHash"),
    prevHash: str(method, o, "prevHash"),
  };
}

export function validateEgressList(method: string, v: unknown): EgressListResult {
  const o = record(method, v);
  return { rows: arr(method, o["rows"]).map((r) => validateEgressRow(method, r)) };
}

export function validateEgressVerify(method: string, v: unknown): EgressVerifyResult {
  const o = record(method, v);
  const result: EgressVerifyResult = {
    ok: bool(method, o, "ok"),
    verifiedRows: num(method, o, "verifiedRows"),
  };
  if (o["brokenAt"] !== undefined) result.brokenAt = num(method, o, "brokenAt");
  if (o["reason"] !== undefined) result.reason = str(method, o, "reason");
  return result;
}

/**
 * Read the per-class coverage vector, defaulting DOWN rather than throwing.
 *
 * The rules here are deliberately asymmetric, and the asymmetry is the point:
 *
 * - An **absent or malformed** `coverage` yields all-`"none"` — "claim nothing".
 *   Throwing instead is what 0.15.x did with `tier`, and it is precisely how a
 *   strict client turns a gateway's additive change into a hard failure for
 *   every consumer. A client that cannot understand the claim must report no
 *   claim, not refuse to answer.
 * - A **known class with an unrecognised granularity** also reads as `"none"`.
 *   A newer gateway might report a granularity this client predates; treating
 *   it as the weakest value understates coverage, which is the safe direction.
 * - An **unknown class** is ignored. A future gateway may observe classes this
 *   client has never heard of; that must not break the ones it does know.
 *
 * Every rule fails toward under-claiming. Over-claiming coverage that was not
 * actually observed is the one outcome this type exists to prevent.
 */
function readCoverageVector(v: unknown): EgressCoverageVector {
  const src = v !== null && typeof v === "object" ? (v as Record<string, unknown>) : {};
  const out = {} as Record<EgressCoverageClass, EgressGranularity>;
  for (const cls of EGRESS_COVERAGE_CLASSES) {
    const raw = src[cls];
    out[cls] = EGRESS_GRANULARITIES.includes(raw as EgressGranularity)
      ? (raw as EgressGranularity)
      : "none";
  }
  return out;
}

function validateEgressCompleteness(method: string, v: unknown): EgressCompleteness {
  const o = record(method, v);
  const coverage = readCoverageVector(o["coverage"]);
  // `indeterminate` defaults to TRUE when absent or non-boolean — the fail-closed
  // reading. A gateway too old to send it is exactly a gateway whose coverage this
  // client cannot vouch for, and "we do not know" must never degrade into "nothing
  // left the machine".
  const indeterminate = typeof o["indeterminate"] === "boolean" ? o["indeterminate"] : true;
  return {
    coverage,
    outboundEgressEvents: num(method, o, "outboundEgressEvents"),
    indeterminate,
  };
}

function validateEgressReceipt(method: string, v: unknown): EgressReceipt {
  const o = record(method, v);
  return {
    sigB64: str(method, o, "sigB64"),
    pubkeyB64: str(method, o, "pubkeyB64"),
    digest: str(method, o, "digest"),
  };
}

export function validateEgressProveWindow(method: string, v: unknown): EgressProveWindowResult {
  const o = record(method, v);
  const result: EgressProveWindowResult = {
    rows: arr(method, o["rows"]).map((r) => validateEgressRow(method, r)),
    completeness: validateEgressCompleteness(method, o["completeness"]),
    verify: validateEgressVerify(method, o["verify"]),
  };
  if (o["receipt"] !== undefined) result.receipt = validateEgressReceipt(method, o["receipt"]);
  return result;
}
