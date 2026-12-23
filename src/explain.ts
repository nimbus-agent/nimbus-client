/**
 * `ask.explainLast`: what the newest question any app on this gateway asked was answered from. The
 * gateway keeps the last ten records in memory only, so after a restart there is none. Read-only:
 * no model is reached and nothing is written. The record holds the owner's question word for word
 * and titles of indexed items, so treat it as private; the method is refused over the LAN.
 *
 * Source: `packages/gateway/src/engine/ask-explain-types.ts` (`AskExplainRecord`) and
 * `ipc/diagnostics-rpc.ts`.
 */

import {
  arr,
  bool,
  nullableStr,
  num,
  record,
  str,
  strArr,
  strictOptNum,
  strictOptStr,
} from "./validate.js";

type Obj = Record<string, unknown>;

/** How many items of one service and type. */
export type AskExplainSourceCount = { service: string; type: string; count: number };

/** Which search found a candidate. `query`, `slug` and `term` belong to the kind that has them. */
export type AskExplainPass = {
  kind: "primary-hybrid" | "quoted" | "repo-slug" | "fallback-term" | (string & {});
  query?: string;
  slug?: string;
  term?: string;
};

/** One indexed item the search considered. Unknown keys pass through. `title` is third-party text. */
export type AskExplainCandidate = {
  sourceId: string;
  service: string;
  indexedType: string;
  title: string;
  /** Absent for a `repo-slug` candidate, as are the scores: none was computed. */
  modifiedAt?: number;
  /** Scores are comparable only within one pass. */
  score?: number;
  matchScore?: number;
  recencyComponent?: number;
  servicePriorityComponent?: number;
  scoringFormula?: "hybrid_rrf" | "fts_rank" | (string & {});
  pass: AskExplainPass;
  /** `shown`: given to the model. That it was given does not mean the model used it. */
  outcome: "shown" | "cut: probe slice" | "cut: over cap" | "cut: service fairness" | (string & {});
};

/** What the main search did, with the gateway's own notes about it. Unknown keys pass through. */
export type AskExplainRetrieval = { vectorRanked: boolean; notes: string[] };

/** What a search of the local index found and how much of it reached the prompt. */
export type AskExplainProbe = {
  searchTerms: string;
  /** Absent from an older gateway. */
  primaryRetrieval?: AskExplainRetrieval;
  fallbackTermFired?: string;
  /** With `atLeast`, `total` is a floor, not a count. */
  truncation: { shown: number; total: number; atLeast: boolean };
  pool: AskExplainCandidate[];
  discardedTail: AskExplainSourceCount[];
};

/** One tool the model called. Unknown keys pass through. */
export type AskExplainToolCall = {
  toolId: string;
  service: string;
  status: "ok" | "error" | (string & {});
  durationMs: number;
  /** The recorded parameters as JSON, already scrubbed by the gateway, or `null`. */
  paramsJson: string | null;
  /** Only for a tool that ranks internally (`searchLocalIndex`). */
  ranking?: {
    totalMatches: number;
    itemsInWindow: number;
    sourceSummary: AskExplainSourceCount[];
  };
};

/** How the question was classified. `called: false` carries `reason`; `true` carries the rest. */
export type AskExplainClassifier = {
  called: boolean;
  reason?: string;
  intent?: string;
  confidence?: number;
  entities?: Record<string, string>;
  destination?: string;
};

/**
 * The record. One type rather than a union, so a `route` this client does not know survives (with the
 * common fields; its own are dropped, since nothing can type them). Each
 * known route always has its own fields, and the guard refuses a record without them:
 * `local_context` has the {@link AskExplainProbe} fields, `agent_tools` has `toolCalls` (and
 * `localContextAlsoGiven` when a probe was built before the local model failed), `plan_dispatch`
 * has `plan`, and `failed` has `stage` and `error` (and `plan` when a plan was running).
 */
export type AskExplainRecord = {
  askedAt: number;
  durationMs: number;
  question: string;
  source: "chatops" | "local" | (string & {});
  persona: string;
  /** Absent when no model was chosen, for example over an empty index. */
  modelRoute?: { provider: string; model: string; isLocal: boolean; fallbackFrom?: string };
  classifier: AskExplainClassifier;
  /** The local model failed and the agent answered instead. */
  fallbackFromLocalRouter?: { error: string };
  /** The step budget stopped the turn, so the answer may be incomplete. */
  stepBudgetExhausted?: { cap: number; used: number };
  route:
    | "empty_index"
    | "local_context"
    | "agent_tools"
    | "plan_dispatch"
    | "failed"
    | (string & {});
  toolCalls?: AskExplainToolCall[];
  localContextAlsoGiven?: AskExplainProbe;
  plan?: string;
  stage?: "classification" | "retrieval" | "model" | "dispatch" | (string & {});
  error?: string;
} & Partial<AskExplainProbe>;

/** Result of {@link NimbusClient.askExplainLast}. `no_ask_since_start`: nothing asked since the gateway started. */
export type AskExplainLastResult =
  | { record: null; reason: "no_ask_since_start" | (string & {}) }
  | { record: AskExplainRecord };

const counts = (m: string, v: unknown): AskExplainSourceCount[] =>
  arr(m, v).map((x) => {
    const o = record(m, x);
    return {
      ...o,
      service: str(m, o, "service"),
      type: str(m, o, "type"),
      count: num(m, o, "count"),
    };
  });

/** Checks each key that is present and leaves an absent one absent. */
function optional(
  m: string,
  o: Obj,
  keys: readonly string[],
  read: (m: string, o: Obj, key: string) => unknown,
): void {
  for (const key of keys) read(m, o, key);
}

function candidate(m: string, v: unknown): AskExplainCandidate {
  const o = record(m, v);
  const pass = record(m, o["pass"]);
  optional(m, pass, ["query", "slug", "term"], strictOptStr);
  optional(
    m,
    o,
    ["modifiedAt", "score", "matchScore", "recencyComponent", "servicePriorityComponent"],
    strictOptNum,
  );
  strictOptStr(m, o, "scoringFormula");
  return {
    ...o,
    sourceId: str(m, o, "sourceId"),
    service: str(m, o, "service"),
    indexedType: str(m, o, "indexedType"),
    title: str(m, o, "title"),
    pass: { ...pass, kind: str(m, pass, "kind") },
    outcome: str(m, o, "outcome"),
  };
}

function probe(m: string, o: Obj): AskExplainProbe {
  const t = record(m, o["truncation"]);
  const fired = strictOptStr(m, o, "fallbackTermFired");
  const out: AskExplainProbe = {
    searchTerms: str(m, o, "searchTerms"),
    truncation: {
      shown: num(m, t, "shown"),
      total: num(m, t, "total"),
      atLeast: bool(m, t, "atLeast"),
    },
    pool: arr(m, o["pool"]).map((c) => candidate(m, c)),
    discardedTail: counts(m, o["discardedTail"]),
  };
  if (fired !== undefined) out.fallbackTermFired = fired;
  if (o["primaryRetrieval"] !== undefined) {
    const r = record(m, o["primaryRetrieval"]);
    out.primaryRetrieval = {
      ...r,
      vectorRanked: bool(m, r, "vectorRanked"),
      notes: strArr(m, r, "notes"),
    };
  }
  return out;
}

function toolCall(m: string, v: unknown): AskExplainToolCall {
  const o = record(m, v);
  const base = {
    ...o,
    toolId: str(m, o, "toolId"),
    service: str(m, o, "service"),
    status: str(m, o, "status"),
    durationMs: num(m, o, "durationMs"),
    paramsJson: nullableStr(m, o, "paramsJson"),
  };
  if (o["ranking"] === undefined) return base;
  const r = record(m, o["ranking"]);
  return {
    ...base,
    ranking: {
      totalMatches: num(m, r, "totalMatches"),
      itemsInWindow: num(m, r, "itemsInWindow"),
      sourceSummary: counts(m, r["sourceSummary"]),
    },
  };
}

function classifier(m: string, v: unknown): AskExplainClassifier {
  const o = record(m, v);
  if (!bool(m, o, "called")) return { called: false, reason: str(m, o, "reason") };
  const e = record(m, o["entities"]);
  return {
    called: true,
    intent: str(m, o, "intent"),
    confidence: num(m, o, "confidence"),
    entities: Object.fromEntries(Object.keys(e).map((k) => [k, str(m, e, k)])),
    destination: str(m, o, "destination"),
  };
}

/** The fields the record's own route must have. An unknown route adds none. */
function routeFields(m: string, o: Obj, route: string): Partial<AskExplainRecord> {
  switch (route) {
    case "local_context":
      return probe(m, o);
    case "agent_tools": {
      const given = o["localContextAlsoGiven"];
      return {
        toolCalls: arr(m, o["toolCalls"]).map((t) => toolCall(m, t)),
        ...(given === undefined ? {} : { localContextAlsoGiven: probe(m, record(m, given)) }),
      };
    }
    case "plan_dispatch":
      return { plan: str(m, o, "plan") };
    case "failed":
      strictOptStr(m, o, "plan");
      return { stage: str(m, o, "stage"), error: str(m, o, "error") };
    default:
      return {};
  }
}

function modelRoute(m: string, v: unknown): NonNullable<AskExplainRecord["modelRoute"]> {
  const o = record(m, v);
  strictOptStr(m, o, "fallbackFrom");
  return {
    ...o,
    provider: str(m, o, "provider"),
    model: str(m, o, "model"),
    isLocal: bool(m, o, "isLocal"),
  };
}

export function validateAskExplainLast(method: string, v: unknown): AskExplainLastResult {
  const o = record(method, v);
  if (o["record"] === null) return { record: null, reason: str(method, o, "reason") };
  const r = record(method, o["record"]);
  const route = str(method, r, "route");
  const out: AskExplainRecord = {
    askedAt: num(method, r, "askedAt"),
    durationMs: num(method, r, "durationMs"),
    question: str(method, r, "question"),
    source: str(method, r, "source"),
    persona: str(method, r, "persona"),
    classifier: classifier(method, r["classifier"]),
    route,
    ...routeFields(method, r, route),
  };
  if (r["modelRoute"] !== undefined) out.modelRoute = modelRoute(method, r["modelRoute"]);
  if (r["fallbackFromLocalRouter"] !== undefined) {
    const f = record(method, r["fallbackFromLocalRouter"]);
    out.fallbackFromLocalRouter = { error: str(method, f, "error") };
  }
  if (r["stepBudgetExhausted"] !== undefined) {
    const s = record(method, r["stepBudgetExhausted"]);
    out.stepBudgetExhausted = { cap: num(method, s, "cap"), used: num(method, s, "used") };
  }
  if (route === "failed" && typeof r["plan"] === "string") out.plan = r["plan"];
  return { record: out };
}
