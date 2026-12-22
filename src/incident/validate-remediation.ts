/** Guards for what follows from a record: proposals, advisory mode and incident debt. */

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
import type {
  IncidentAdvisoryResult,
  IncidentDebtResult,
  IncidentDebtSymbol,
  IncidentDerivedProposal,
  IncidentProposal,
  IncidentProposalEvidence,
  IncidentProposalsResult,
} from "./types.js";

function evidence(method: string, v: unknown): IncidentProposalEvidence {
  const o = record(method, v);
  const b = record(method, o["blast"]);
  const c = o["confidence"];
  let confidence: IncidentProposalEvidence["confidence"] = null;
  if (c !== null) {
    const r = record(method, c);
    confidence = {
      ...r,
      terms: arr(method, r["terms"]).map((t) => {
        const x = record(method, t);
        return {
          ...x,
          name: str(method, x, "name"),
          weight: num(method, x, "weight"),
          met: bool(method, x, "met"),
        };
      }),
      total: num(method, r, "total"),
    };
  }
  return {
    ...o,
    rule: str(method, o, "rule"),
    items: strArr(method, o, "items"),
    blast: {
      ...b,
      service: nullableStr(method, b, "service"),
      environment: nullableStr(method, b, "environment"),
      dependents: strArr(method, b, "dependents"),
      dependentsTruncated: bool(method, b, "dependentsTruncated"),
    },
    confidence,
    dryRun: str(method, o, "dryRun"),
    target: str(method, o, "target"),
  };
}

function proposal(method: string, v: unknown): IncidentProposal {
  const o = record(method, v);
  const reversibleIf = strictOptStr(method, o, "reversibleIf");
  return {
    ...o,
    id: str(method, o, "id"),
    kind: str(method, o, "kind"),
    toolId: str(method, o, "toolId"),
    input: o["input"],
    evidence: o["evidence"] === null ? null : evidence(method, o["evidence"]),
    confidence: nullableNum(method, o, "confidence"),
    reversibility: str(method, o, "reversibility"),
    ...(reversibleIf === undefined ? {} : { reversibleIf }),
    irreversibleReason: nullableStr(method, o, "irreversibleReason"),
    status: str(method, o, "status"),
    createdAtMs: num(method, o, "createdAtMs"),
    expiresAtMs: num(method, o, "expiresAtMs"),
    actionId: nullableStr(method, o, "actionId"),
    undoStatus: nullableStr(method, o, "undoStatus"),
    undoable: bool(method, o, "undoable"),
    dryRun: str(method, o, "dryRun"),
  };
}

function derivedProposal(method: string, v: unknown): IncidentDerivedProposal {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    kind: str(method, o, "kind"),
    toolId: str(method, o, "toolId"),
    input: o["input"],
    confidence: nullableNum(method, o, "confidence"),
    evidence: o["evidence"] === null ? null : evidence(method, o["evidence"]),
  };
}

export function validateIncidentProposals(method: string, v: unknown): IncidentProposalsResult {
  const o = record(method, v);
  return {
    ...o,
    ...(o["derived"] === undefined
      ? {}
      : { derived: arr(method, o["derived"]).map((d) => derivedProposal(method, d)) }),
    recordId: str(method, o, "recordId"),
    version: num(method, o, "version"),
    advisory: bool(method, o, "advisory"),
    proposals: arr(method, o["proposals"]).map((p) => proposal(method, p)),
    unavailable: arr(method, o["unavailable"]).map((u) => {
      const r = record(method, u);
      const app = strictOptStr(method, r, "app");
      return {
        ...r,
        kind: str(method, r, "kind"),
        code: str(method, r, "code"),
        reason: str(method, r, "reason"),
        ...(app === undefined ? {} : { app }),
      };
    }),
  };
}

export function validateIncidentAdvisory(method: string, v: unknown): IncidentAdvisoryResult {
  const o = record(method, v);
  return { ...o, advisory: bool(method, o, "advisory") };
}

function debtSymbol(method: string, v: unknown): IncidentDebtSymbol {
  const o = record(method, v);
  return {
    ...o,
    name: str(method, o, "name"),
    file: str(method, o, "file"),
    root: str(method, o, "root"),
    incidentCount: num(method, o, "incidentCount"),
    lastTouchMs: nullableNum(method, o, "lastTouchMs"),
    incidents: arr(method, o["incidents"]).map((i) => {
      const r = record(method, i);
      return {
        ...r,
        id: str(method, r, "id"),
        title: str(method, r, "title"),
        openedAtMs: num(method, r, "openedAtMs"),
      };
    }),
  };
}

export function validateIncidentDebt(method: string, v: unknown): IncidentDebtResult {
  const o = record(method, v);
  const c = record(method, o["counts"]);
  return {
    ...o,
    status: str(method, o, "status"),
    windowDays: num(method, o, "windowDays"),
    untouchedDays: num(method, o, "untouchedDays"),
    minIncidents: num(method, o, "minIncidents"),
    symbols: arr(method, o["symbols"]).map((x) => debtSymbol(method, x)),
    omitted: num(method, o, "omitted"),
    gaps: arr(method, o["gaps"]).map((g) => {
      const r = record(method, g);
      const remediation = strictOptStr(method, r, "remediation");
      return {
        ...r,
        category: str(method, r, "category"),
        detail: str(method, r, "detail"),
        ...(remediation === undefined ? {} : { remediation }),
      };
    }),
    counts: {
      ...c,
      incidentsScanned: num(method, c, "incidentsScanned"),
      rootsScanned: num(method, c, "rootsScanned"),
      filesJudged: num(method, c, "filesJudged"),
    },
  };
}
