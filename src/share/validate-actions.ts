/** Guards for acting on a share: verify, replay, prune and approval. */

import { arr, bool, num, record, str, strArr, strictOptStr } from "../validate.js";
import type {
  ShareApprovalRespondResult,
  SharePruneResult,
  ShareReplayResult,
  ShareReplayStep,
  ShareVerifyResult,
} from "./types.js";
import { origin } from "./validate-records.js";

export function validateShareVerify(method: string, v: unknown): ShareVerifyResult {
  const o = record(method, v);
  const out: ShareVerifyResult = {
    ...o,
    ok: bool(method, o, "ok"),
    signatureValid: bool(method, o, "signatureValid"),
    contentHashValid: bool(method, o, "contentHashValid"),
    expired: bool(method, o, "expired"),
    errors: strArr(method, o, "errors"),
  };
  if (o["origin"] !== undefined) out.origin = origin(method, o["origin"]);
  if (o["forwarding"] !== undefined) {
    const f = record(method, o["forwarding"]);
    out.forwarding = {
      ...f,
      hops: num(method, f, "hops"),
      chainValid: bool(method, f, "chainValid"),
      hopsValid: num(method, f, "hopsValid"),
    };
  }
  return out;
}

export function validateShareReplay(method: string, v: unknown): ShareReplayResult {
  const o = record(method, v);
  const rep = record(method, o["report"]);
  const s = record(method, rep["summary"]);
  return {
    ...o,
    verify: validateShareVerify(method, o["verify"]),
    report: {
      ...rep,
      sourceSessionId: typeof rep["sourceSessionId"] === "string" ? rep["sourceSessionId"] : null,
      steps: arr(method, rep["steps"]).map((x) => {
        const r = record(method, x);
        const detail = strictOptStr(method, r, "detail");
        const step: ShareReplayStep = {
          ...r,
          stepId: str(method, r, "stepId"),
          tool: str(method, r, "tool"),
          service: str(method, r, "service"),
          status: str(method, r, "status"),
          originalStatus: str(method, r, "originalStatus"),
        };
        return detail === undefined ? step : { ...step, detail };
      }),
      summary: {
        ...s,
        total: num(method, s, "total"),
        match: num(method, s, "match"),
        diverged: num(method, s, "diverged"),
        missingConnector: num(method, s, "missingConnector"),
        skippedNonRead: num(method, s, "skippedNonRead"),
        skippedInvalidParams: num(method, s, "skippedInvalidParams"),
        error: num(method, s, "error"),
        capped: num(method, s, "capped"),
      },
    },
  };
}

export function validateSharePrune(method: string, v: unknown): SharePruneResult {
  const o = record(method, v);
  return { ...o, removed: num(method, o, "removed") };
}

export function validateShareApprovalRespond(
  method: string,
  v: unknown,
): ShareApprovalRespondResult {
  const o = record(method, v);
  return { ...o, matched: bool(method, o, "matched") };
}
