/**
 * The `standing.*` namespace (Nimbus Phase 10 standing approvals): the owner's rules that let a
 * saved workflow's write step run without a prompt, inside a scope the owner approved. Only the
 * four reads are typed here: `standing.list`, `standing.show`, `standing.fires` and
 * `standing.suggestions`. Creating, resuming, pausing and revoking a rule and dismissing a
 * suggestion are not exposed: the first two widen what runs unprompted and need a `cli` connection
 * plus a human consent answer, and the gateway has no connection-kind gate on the other three
 * writes (`standing.pause`, `standing.revoke`, `standing.dismissSuggestion`), so any connection
 * could make them.
 *
 * All four read the local database: no model is reached, no connector is called and nothing is
 * written. No declared kind is needed. The namespace is refused over the LAN.
 *
 * Source: `packages/gateway/src/ipc/standing-rpc.ts` (`viewOf`, `firesOf`, `suggestionView`),
 * `standing/standing-rule-types.ts`, `standing/standing-rule-store.ts` (`ruleState`) and
 * `standing/standing-suggestion-store.ts`.
 */

import { arr, IpcResponseError, nullableNum, nullableStr, num, record, str } from "./validate.js";

/** What a rule is right now. Revoked wins over paused, paused over expired, expired over exhausted. */
export type StandingRuleState = "live" | "paused" | "revoked" | "expired" | "exhausted";

/** One input field of the rule's write step. Unknown keys pass through. */
export type StandingScopeEntry =
  | { const: unknown }
  | { query: number; column: string }
  | { report: number; part: "body" | "subject" | (string & {}) };

/** The rule's scope: per input field of the write step, what the owner approved. */
export type StandingScope = Record<string, StandingScopeEntry>;

/** An optional weekday and time-of-day window; `label` is the gateway's own rendering of it. */
export type StandingWindow = {
  /** ISO weekdays, 1 = Monday to 7 = Sunday. */
  days: number[];
  /** `HH:MM`, 24-hour, inclusive. */
  from: string;
  /** `HH:MM`, 24-hour, exclusive. */
  to: string;
  /** An IANA zone id. */
  tz: string;
  label: string;
};

/** One standing rule. Unknown keys pass through. */
export type StandingRuleView = {
  /** `sr_` plus 16 hex digits. */
  id: string;
  state: StandingRuleState | (string & {});
  workflowId: string;
  /** `null` when the workflow has since been deleted. */
  workflowName: string | null;
  workflowSha256: string;
  /** Zero-based index of the write step in the workflow. */
  stepIndex: number;
  actionType: string;
  toolId: string;
  scope: StandingScope;
  window: StandingWindow | null;
  createdAt: number;
  expiresAt: number;
  maxActions: number;
  actionsUsed: number;
  lastFiredAt: number | null;
  pausedAt: number | null;
  revokedAt: number | null;
  approvalAuditId: number;
};

/** Result of {@link NimbusClient.standingList}. Unknown keys pass through. */
export type StandingListResult = { rules: StandingRuleView[] };

/** Result of {@link NimbusClient.standingShow}. Unknown keys pass through. */
export type StandingShowResult = { rule: StandingRuleView };

/** Parameters for {@link NimbusClient.standingFires}. */
export type StandingFiresParams = {
  /** Only this rule's fires; otherwise every rule's. The gateway refuses a malformed or unknown id. */
  id?: string;
};

/** The audit row behind a fire. */
export type StandingFireAudit = { id: number; timestamp: number; rowHash: string };

/** One time a rule let an action run. Unknown keys pass through. */
export type StandingFire = {
  /** `sf_` plus 16 hex digits. */
  fireId: string;
  ruleId: string;
  firedAt: number;
  actionType: string;
  matchedScopeSha256: string;
  /** `null` when no standing-approved audit row names this fire. */
  audit: StandingFireAudit | null;
};

/** Result of {@link NimbusClient.standingFires}, oldest first. Unknown keys pass through. */
export type StandingFiresResult = { fires: StandingFire[] };

/** A learned suggestion to create a rule for a workflow step the owner keeps approving. */
export type StandingSuggestion = {
  id: string;
  workflowId: string;
  workflowName: string;
  workflowSha256: string;
  stepIndex: number;
  stepLabel: string;
  /** The step's tool when it is a write step; `null` otherwise. */
  toolId: string | null;
  /** How many consecutive approvals earned the suggestion. */
  streak: number;
  createdAt: number;
  /** `open` today: only open suggestions are listed. */
  status: "open" | "accepted" | "dismissed" | "stale" | (string & {});
};

/** Result of {@link NimbusClient.standingSuggestions}. Unknown keys pass through. */
export type StandingSuggestionsResult = { suggestions: StandingSuggestion[] };

/** The wire object for `standing.fires`: an absent `id` is omitted. */
export function standingFiresWireParams(params: StandingFiresParams): Record<string, unknown> {
  return params.id === undefined ? {} : { id: params.id };
}

function scopeEntry(method: string, v: unknown): StandingScopeEntry {
  const e = record(method, v);
  if ("const" in e) return { ...e, const: e["const"] };
  if ("query" in e)
    return { ...e, query: num(method, e, "query"), column: str(method, e, "column") };
  if ("report" in e)
    return { ...e, report: num(method, e, "report"), part: str(method, e, "part") };
  throw new IpcResponseError(method, "a scope entry must carry const, query or report");
}

function window(method: string, o: Record<string, unknown>): StandingWindow | null {
  const w = o["window"];
  if (w === null) return null;
  const r = record(method, w);
  return {
    ...r,
    days: arr(method, r["days"]).map((d) => {
      if (typeof d !== "number" || !Number.isFinite(d)) {
        throw new IpcResponseError(method, '"days" must contain only numbers');
      }
      return d;
    }),
    from: str(method, r, "from"),
    to: str(method, r, "to"),
    tz: str(method, r, "tz"),
    label: str(method, r, "label"),
  };
}

function rule(method: string, v: unknown): StandingRuleView {
  const o = record(method, v);
  const scopeRaw = record(method, o["scope"]);
  const scope: StandingScope = {};
  for (const [k, e] of Object.entries(scopeRaw)) scope[k] = scopeEntry(method, e);
  return {
    ...o,
    id: str(method, o, "id"),
    state: str(method, o, "state"),
    workflowId: str(method, o, "workflowId"),
    workflowName: nullableStr(method, o, "workflowName"),
    workflowSha256: str(method, o, "workflowSha256"),
    stepIndex: num(method, o, "stepIndex"),
    actionType: str(method, o, "actionType"),
    toolId: str(method, o, "toolId"),
    scope,
    window: window(method, o),
    createdAt: num(method, o, "createdAt"),
    expiresAt: num(method, o, "expiresAt"),
    maxActions: num(method, o, "maxActions"),
    actionsUsed: num(method, o, "actionsUsed"),
    lastFiredAt: nullableNum(method, o, "lastFiredAt"),
    pausedAt: nullableNum(method, o, "pausedAt"),
    revokedAt: nullableNum(method, o, "revokedAt"),
    approvalAuditId: num(method, o, "approvalAuditId"),
  };
}

export function validateStandingList(method: string, v: unknown): StandingListResult {
  const o = record(method, v);
  return { ...o, rules: arr(method, o["rules"]).map((r) => rule(method, r)) };
}

export function validateStandingShow(method: string, v: unknown): StandingShowResult {
  const o = record(method, v);
  return { ...o, rule: rule(method, o["rule"]) };
}

export function validateStandingFires(method: string, v: unknown): StandingFiresResult {
  const o = record(method, v);
  return {
    ...o,
    fires: arr(method, o["fires"]).map((f) => {
      const r = record(method, f);
      const a = r["audit"];
      let audit: StandingFireAudit | null = null;
      if (a !== null) {
        const ar = record(method, a);
        audit = {
          ...ar,
          id: num(method, ar, "id"),
          timestamp: num(method, ar, "timestamp"),
          rowHash: str(method, ar, "rowHash"),
        };
      }
      return {
        ...r,
        fireId: str(method, r, "fireId"),
        ruleId: str(method, r, "ruleId"),
        firedAt: num(method, r, "firedAt"),
        actionType: str(method, r, "actionType"),
        matchedScopeSha256: str(method, r, "matchedScopeSha256"),
        audit,
      };
    }),
  };
}

export function validateStandingSuggestions(method: string, v: unknown): StandingSuggestionsResult {
  const o = record(method, v);
  return {
    ...o,
    suggestions: arr(method, o["suggestions"]).map((s) => {
      const r = record(method, s);
      return {
        ...r,
        id: str(method, r, "id"),
        workflowId: str(method, r, "workflowId"),
        workflowName: str(method, r, "workflowName"),
        workflowSha256: str(method, r, "workflowSha256"),
        stepIndex: num(method, r, "stepIndex"),
        stepLabel: str(method, r, "stepLabel"),
        toolId: nullableStr(method, r, "toolId"),
        streak: num(method, r, "streak"),
        createdAt: num(method, r, "createdAt"),
        status: str(method, r, "status"),
      };
    }),
  };
}
