/**
 * The `agents.*` namespace: eighteen never-HITL built-in agents, all read-only but one —
 * `premortem` writes paused watcher rows and tombstones (see {@link PremortemParams}).
 *
 * Each method returns `{ sessionId }` immediately, then the gateway emits
 * EITHER `<agent>.briefReady` OR `<agent>.briefError` for that session. Both
 * must be handled — watching only briefReady turns every agent failure into a
 * timeout that hides the gateway's actual error message.
 */
import {
  type AgentName,
  BRIEF_GUARDS,
  type BriefFor,
  type SynthesisProvenance,
} from "@nimbus-dev/sdk";

export const DEFAULT_AGENT_TIMEOUT_MS = 30_000;

export type ExpertParams = { topicOrFile: string; limit?: number };
export type ImpactParams = {
  fileOrPrUrl: string;
  depth?: number;
  service?: string;
};
export type CatchupParams = { sinceMs?: number; service?: string };
export type GhostParams = {
  file: string;
  namespace?: string;
  namespaces?: string[];
};
export type ConflictsParams = {
  file: string;
  namespace?: string;
  namespaces?: string[];
};
export type HuddleParams = {
  sinceMs?: number;
  namespace?: string;
  namespaces?: string[];
};
export type JanitorParams = {
  resourceRef: string;
  idleDays?: number;
  cleanupAction?: string;
  allowGaps?: boolean;
};
export type PreflightParams = {
  ref: string;
  namespace: string;
  changedSurface?: string[];
};
export type WhyParams = { ref: string; line?: number };

/*
 * The nine below are transcribed from the gateway's `require*Params` validators
 * (Nimbus `packages/gateway/src/ipc/agents-rpc/params-content.ts` and `params-people.ts`, at
 * origin/main 230b75f52). A bound the gateway enforces is named in the field's doc; breaking it
 * is a JSON-RPC `-32602` refusal, not a clamp.
 */

/**
 * `agents.ownership`. At most ONE of `path`, `service` and `itemUrl` (two or more is refused);
 * none at all asks for a coverage summary. `itemUrl` must be an http(s) URL without userinfo.
 */
export type OwnershipParams = { path?: string; service?: string; itemUrl?: string };

/**
 * `agents.decisions`. `sinceMs` is a look-back DURATION in ms, with no upper bound (the brief's
 * `query.sinceMs` is the resolved absolute cutoff); `minConfidence` is 0..1 and defaults to `[decisions].min_confidence`;
 * `explain` is honoured only when `true`; `limit` is a positive integer (gateway default 50).
 */
export type DecisionsParams = {
  sinceMs?: number;
  minConfidence?: number;
  service?: string;
  explain?: boolean;
  limit?: number;
};

/** `agents.glossary`. No `term` lists the glossary; `limit` is a positive integer (default 50). */
export type GlossaryParams = { term?: string; limit?: number };

/**
 * `agents.changelog` — the same surface as {@link CatchupParams}: `sinceMs` is a look-back
 * duration of at most 90 days (gateway default 7 days).
 */
export type ChangelogParams = { sinceMs?: number; service?: string };

/**
 * `agents.premortem`. **Requesting this brief WRITES on the gateway** — the one agent that does:
 * every proposed watcher becomes a paused `watcher` row plus a `premortem_watcher_proposal`
 * tombstone, with no consent prompt (the watcher is created paused, not armed). `services`
 * (at most 32 non-empty names) replaces the services the gateway would derive from the epic.
 * `repropose: true` first **deletes this epic's tombstones**, so watchers declined before are
 * proposed again; it is typed because the gateway accepts it, not because a caller should send it
 * casually.
 */
export type PremortemParams = { epicRef: string; services?: string[]; repropose?: boolean };

/**
 * `agents.oncall`. `incidentId` OR `service` (not both). `incidentId` is the incident's INDEX ITEM
 * id (e.g. `pagerduty:<external id>`), not a PagerDuty incident number; `sinceMs` is the chat look-back duration
 * (at most 90 days, default 24 hours). With neither, the gateway resolves the LOCAL OWNER —
 * `[user] mePersonId`, else `git config user.email` (it runs `git`), else the OS username — and
 * briefs the incident assigned to them; that zero-parameter shape is refused on a connection
 * declared as `mcp`, `push`, `http` or `chatops` (an `editor`, `cli` or undeclared one may use it).
 * No active incident, an unknown `incidentId` or an unresolved identity is a `-32000` refusal.
 */
export type OncallParams = { incidentId?: string; service?: string; sinceMs?: number };

/**
 * `agents.standup` — the LOCAL OWNER's day; there is deliberately no person parameter. The
 * gateway resolves who that is from `[user] mePersonId`, else `git config user.email` (it runs
 * `git`), else the OS username, and refuses with `-32000` when none matches an indexed person.
 * `sinceMs` is a look-back duration of at most 90 days (default 24 hours).
 */
export type StandupParams = { sinceMs?: number };

/**
 * `agents.negotiate` — a contribution record for a review conversation. `sinceMs` is a look-back
 * duration of at most **365 days** (default 90 days). Without `personId` the subject is the local
 * owner. On EVERY call, `personId` or not, the gateway resolves the local owner as `standup` does
 * (`[user] mePersonId`, else `git config user.email` — it runs `git` — else the OS username), to
 * tell whether the subject is someone else; set `[user] mePersonId` to avoid the subprocess. An
 * owner it cannot resolve is a gap in the brief, not a refusal.
 */
export type NegotiateParams = { sinceMs?: number; personId?: string };

/**
 * `agents.excellence`. `service` OR `team` (not both); neither reads every declared service.
 * `service` must be a DECLARED service (`[ci.service.<id>]` / `[metrics.dora.<id>]`), else
 * `-32602`. `windowDays` is an integer 1..90 (default 30).
 */
export type ExcellenceParams = { service?: string; team?: string; windowDays?: number };

type AgentParamsMap = {
  expert: ExpertParams;
  impact: ImpactParams;
  catchup: CatchupParams;
  ghost: GhostParams;
  conflicts: ConflictsParams;
  huddle: HuddleParams;
  janitor: JanitorParams;
  preflight: PreflightParams;
  why: WhyParams;
  ownership: OwnershipParams;
  decisions: DecisionsParams;
  glossary: GlossaryParams;
  changelog: ChangelogParams;
  premortem: PremortemParams;
  oncall: OncallParams;
  standup: StandupParams;
  negotiate: NegotiateParams;
  excellence: ExcellenceParams;
};

/**
 * Resolves to `Name` unchanged; the `extends AgentName` constraint is its whole purpose. Wrapping a
 * union in it is a compile-time subset check: a member the SDK's `AgentName` does not contain fails
 * to compile at the wrapping site, and nothing is emitted at runtime.
 */
type KnownToTheSdk<Name extends AgentName> = Name;

/**
 * The agents THIS CLIENT implements a method for — all eighteen the SDK models, as of SDK 4.0.0.
 *
 * Deliberately not `AgentName`, which is the gateway's full roster and grows without this package:
 * SDK 2.0.0 added `decisions`, `glossary` and `ownership` before this client had methods for them,
 * and typing the dispatch over the whole union made every lookup an error. Adding an agent is a
 * feature — methods, param and brief types, mock fixtures, a README row — not something a
 * dependency bump should perform silently.
 *
 * The narrowing tolerates ADDITIONS and still refuses REMOVALS: the {@link KnownToTheSdk} wrapper
 * stops compiling if any of them ceases to be an `AgentName`, which is the direction that would
 * leave this client calling a gateway method that no longer exists.
 */
export type SupportedAgentName = KnownToTheSdk<keyof AgentParamsMap>;

/**
 * The same names at RUNTIME, for callers that need to enumerate them (the conformance gate does).
 *
 * Built from an object checked with `satisfies Record<SupportedAgentName, true>` rather than written
 * as a bare array: a name added to {@link AgentParamsMap} and forgotten here fails to compile, where
 * a hand-kept array would simply be one short and every loop over it would silently skip the new
 * agent.
 */
const SUPPORTED_AGENTS = {
  expert: true,
  impact: true,
  catchup: true,
  ghost: true,
  conflicts: true,
  huddle: true,
  janitor: true,
  preflight: true,
  why: true,
  ownership: true,
  decisions: true,
  glossary: true,
  changelog: true,
  premortem: true,
  oncall: true,
  standup: true,
  negotiate: true,
  excellence: true,
} as const satisfies Record<SupportedAgentName, true>;

export const SUPPORTED_AGENT_NAMES = Object.keys(SUPPORTED_AGENTS) as readonly SupportedAgentName[];

export type AgentParamsFor<A extends SupportedAgentName> = AgentParamsMap[A];

export type AgentBriefEvent<A extends SupportedAgentName> =
  | {
      ok: true;
      sessionId: string;
      brief: string;
      findings: BriefFor<A>;
      /**
       * The gateway's `BriefReadyPayload.synthesis`: whether `brief`'s markdown is a model
       * rewrite or the deterministic render, and why a rewrite was not used. Absent when the
       * gateway sent none (an older gateway) or sent one this client cannot read — each arm is
       * checked for the fields it promises (`attempted`, `used`, `reason`, `model`, `remote`, and
       * `violations`, `detail` and `persona` when present); unknown keys and an unknown `reason`
       * string pass through.
       */
      synthesis?: SynthesisProvenance;
    }
  | { ok: false; sessionId: string; error: string };

/** Thrown when the gateway emits `<agent>.briefError` for our session. */
export class AgentBriefError extends Error {
  readonly agent: AgentName;
  readonly sessionId: string;
  constructor(agent: AgentName, sessionId: string, detail: string) {
    super(`agents.${agent} failed (${sessionId}): ${detail}`);
    this.name = "AgentBriefError";
    this.agent = agent;
    this.sessionId = sessionId;
  }
}

/**
 * Thrown when an agent run's budget runs out: neither notification arrived within what the
 * acknowledgement left, or — inside an explicit `timeoutMs` — the acknowledgement itself timed
 * out, in which case `sessionId` is `""` (the gateway never named one).
 */
export class AgentTimeoutError extends Error {
  readonly agent: AgentName;
  readonly sessionId: string;
  constructor(agent: AgentName, sessionId: string, timeoutMs: number) {
    // `""`: the acknowledgement itself ran out of the budget, so there is no session to name.
    const sessionSuffix = sessionId === "" ? "" : ` (${sessionId})`;
    super(`agents.${agent} did not report within ${timeoutMs}ms${sessionSuffix}`);
    this.name = "AgentTimeoutError";
    this.agent = agent;
    this.sessionId = sessionId;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/** Narrow a `<agent>.briefReady` payload, or null if it is malformed. */
export function parseBriefReady<A extends SupportedAgentName>(
  agent: A,
  params: unknown,
): AgentBriefEvent<A> | null {
  if (!isRecord(params)) return null;
  const { sessionId, brief, findings } = params;
  if (typeof sessionId !== "string" || typeof brief !== "string") return null;
  if (!BRIEF_GUARDS[agent](findings)) return null;
  const synthesis = parseSynthesis(params["synthesis"]);
  return {
    ok: true,
    sessionId,
    brief,
    findings: findings as BriefFor<A>,
    ...(synthesis === undefined ? {} : { synthesis }),
  };
}

/**
 * A `synthesis` block, checked arm by arm against the fields `SynthesisProvenance` promises
 * (`attempted`, then `used`; `reason`, `model`, `remote`, and the optional `violations`,
 * `detail` and `persona` when present). Unknown keys and an unknown `reason` string pass
 * through. A block that fails any check is dropped, never a reason to drop the brief: the brief
 * is the answer, the provenance only describes how its markdown was made.
 */
function isOptionalStringArray(v: unknown): boolean {
  return v === undefined || (Array.isArray(v) && v.every((x) => typeof x === "string"));
}

function isValidDiscardedSynthesis(v: Record<string, unknown>): boolean {
  if (v["used"] !== false || typeof v["reason"] !== "string") return false;
  if (!isOptionalStringArray(v["violations"])) return false;
  return v["detail"] === undefined || typeof v["detail"] === "string";
}

function parseSynthesis(v: unknown): SynthesisProvenance | undefined {
  if (!isRecord(v)) return undefined;
  const { attempted, used } = v;
  if (attempted === false) {
    return typeof v["reason"] === "string" ? (v as SynthesisProvenance) : undefined;
  }
  if (attempted !== true) return undefined;
  if ("persona" in v && v["persona"] !== undefined && !isRecord(v["persona"])) return undefined;
  if (used === true) {
    return typeof v["model"] === "string" && typeof v["remote"] === "boolean"
      ? (v as SynthesisProvenance)
      : undefined;
  }
  return isValidDiscardedSynthesis(v) ? (v as SynthesisProvenance) : undefined;
}

/** Narrow a `<agent>.briefError` payload, or null if it is malformed. */
export function parseBriefError<A extends SupportedAgentName>(
  params: unknown,
): AgentBriefEvent<A> | null {
  if (!isRecord(params)) return null;
  const { sessionId, error } = params;
  if (typeof sessionId !== "string" || typeof error !== "string") return null;
  return { ok: false, sessionId, error };
}
