import type {
  BriefFor,
  CatchupBrief,
  ChangelogBrief,
  ConflictBrief,
  DecisionsBrief,
  ExcellenceBrief,
  ExpertBrief,
  GhostBrief,
  GlossaryBrief,
  HuddleBrief,
  ImpactBrief,
  JanitorBrief,
  NegotiateBrief,
  NimbusItem,
  OncallBrief,
  OwnershipBrief,
  PreflightBrief,
  PremortemBrief,
  StandupBrief,
  WhyBrief,
  WhyPeek,
} from "@nimbus-dev/sdk";

import {
  AgentBriefError,
  type AgentBriefEvent,
  type AgentParamsFor,
  AgentTimeoutError,
  type CatchupParams,
  type ChangelogParams,
  type ConflictsParams,
  DEFAULT_AGENT_TIMEOUT_MS,
  type DecisionsParams,
  type ExcellenceParams,
  type ExpertParams,
  type GhostParams,
  type GlossaryParams,
  type HuddleParams,
  type ImpactParams,
  type JanitorParams,
  type NegotiateParams,
  type OncallParams,
  type OwnershipParams,
  type PreflightParams,
  type PremortemParams,
  parseBriefError,
  parseBriefReady,
  type StandupParams,
  type SupportedAgentName,
  type WhyParams,
} from "./agents.js";
import {
  type ApprovalsGetResult,
  type ApprovalsListResult,
  validateApprovalsGet,
  validateApprovalsList,
} from "./approvals.js";
import { createAskStream } from "./ask-stream.js";
import {
  type BriefingGetResult,
  type BriefingLatestResult,
  type BriefingListParams,
  type BriefingListResult,
  type BriefingStatusResult,
  briefingListWireParams,
  validateBriefingGet,
  validateBriefingLatest,
  validateBriefingList,
  validateBriefingStatus,
} from "./briefing.js";
import {
  type ConsentHistoryPage,
  type ConsentHistoryParams,
  consentHistoryWireParams,
  validateConsentHistory,
} from "./consent-history.js";
import {
  type CostWhyParams,
  type CostWhyResult,
  costWhyWireParams,
  validateCostWhy,
} from "./cost.js";
import { type EgressAppended, GATEWAY_EVENT_METHOD, readEgressAppended } from "./egress-feed.js";
import {
  type FlagsListParams,
  type FlagsListResult,
  type FlagsShowResult,
  flagsListWireParams,
  validateFlagsList,
  validateFlagsShow,
} from "./flags.js";
import { type IacDriftLatestResult, validateIacDriftLatest } from "./iac.js";
import {
  type IncidentAdvisoryResult,
  type IncidentDebtOptions,
  type IncidentDebtParams,
  type IncidentDebtResult,
  type IncidentFindingsParams,
  type IncidentFindingsResult,
  type IncidentGetResult,
  type IncidentListParams,
  type IncidentListResult,
  type IncidentProposalsParams,
  type IncidentProposalsResult,
  type IncidentTimelineParams,
  type IncidentTimelineResult,
  incidentDebtWireParams,
  incidentFindingsWireParams,
  incidentListWireParams,
  incidentProposalsWireParams,
  incidentTimelineWireParams,
  validateIncidentAdvisory,
  validateIncidentDebt,
  validateIncidentFindings,
  validateIncidentGet,
  validateIncidentList,
  validateIncidentProposals,
  validateIncidentTimeline,
} from "./incident.js";
import { effectiveTimeoutMs, type IPCClient, isJsonRpcError } from "./ipc-transport.js";
import {
  type ItemsFetchResult,
  type ItemsResolveRefParams,
  type ItemsResolveRefResult,
  type ItemsResolveUrlResult,
  type ItemsReviewsResult,
  validateItemsFetch,
  validateItemsResolveRef,
  validateItemsResolveUrl,
  validateItemsReviews,
} from "./items.js";
import {
  type MemoryListParams,
  type MemoryListResult,
  memoryListWireParams,
  validateMemoryList,
} from "./memory.js";
import {
  type OncallHandoffParams,
  type OncallHandoffResult,
  type OncallNowParams,
  type OncallNowResult,
  oncallHandoffWireParams,
  oncallNowWireParams,
  validateOncallHandoff,
  validateOncallNow,
} from "./oncall.js";
import { type PeopleGetResult, validatePeopleGet } from "./people.js";
import { ProvingIPCClient } from "./proving-ipc-client.js";
import { type PrreviewRunParams, type PrreviewRunResult, validatePrreviewRun } from "./prreview.js";
import {
  type RegistryCallOptions,
  type RegistryInfoParams,
  type RegistryInfoResult,
  type RegistryListResult,
  type RegistrySearchParams,
  type RegistrySearchResult,
  registryInfoWireParams,
  registrySearchWireParams,
  validateRegistryInfo,
  validateRegistryList,
  validateRegistrySearch,
} from "./registry.js";
import {
  createSecurityScan,
  type SecurityScanHandle,
  type SecurityScanOptions,
  type SecurityScanParams,
} from "./security-scan.js";
import {
  type ServicesListParams,
  type ServicesListResult,
  type ServicesShowResult,
  servicesListWireParams,
  validateServicesList,
  validateServicesShow,
} from "./services.js";
import {
  readShareApprovalRequest,
  type ShareApprovalRequest,
  type ShareApprovalRespondParams,
  type ShareApprovalRespondResult,
  type ShareCallOptions,
  type ShareCreateParams,
  type ShareCreateResult,
  type ShareGetResult,
  type ShareInboxParams,
  type ShareInboxResult,
  type ShareListParams,
  type ShareListResult,
  type SharePruneResult,
  type SharePubkeyResult,
  type ShareReplayParams,
  type ShareReplayResult,
  type ShareVerifyParams,
  type ShareVerifyResult,
  shareApprovalRespondWireParams,
  shareCallOptions,
  shareCreateWireParams,
  shareSourceWireParams,
  validateShareApprovalRespond,
  validateShareCreate,
  validateShareGet,
  validateShareInbox,
  validateShareList,
  validateSharePrune,
  validateSharePubkey,
  validateShareReplay,
  validateShareVerify,
} from "./share.js";
import {
  type StandingFiresParams,
  type StandingFiresResult,
  type StandingListResult,
  type StandingShowResult,
  type StandingSuggestionsResult,
  standingFiresWireParams,
  validateStandingFires,
  validateStandingList,
  validateStandingShow,
  validateStandingSuggestions,
} from "./standing.js";
import type {
  AskStreamHandle,
  AskStreamOptions,
  HitlRequest,
  WorkflowRunStreamHandle,
  WorkflowRunStreamParams,
} from "./stream-events.js";
import {
  type TourPlanOptions,
  type TourPlanParams,
  type TourPlanResult,
  tourPlanWireParams,
  validateTourPlan,
} from "./tour.js";
import {
  type TribalListParams,
  type TribalListResult,
  tribalListWireParams,
  validateTribalList,
} from "./tribal.js";
import {
  validateAgentInvoke,
  validateAgentSession,
  validateAuditList,
  validateAuditSummary,
  validateAuditToolCalls,
  validateAuditVerify,
  validateConnectorAddMcp,
  validateConnectorAuth,
  validateConnectorHealthHistory,
  validateConnectorReindex,
  validateConnectorRemove,
  validateConnectorSetConfig,
  validateConnectorStatusResult,
  validateConnectorSyncStatusList,
  validateDeclareKind,
  validateDeployPreflight,
  validateDiagSnapshot,
  validateDiagVersion,
  validateDoraMetrics,
  validateEgressHead,
  validateEgressList,
  validateEgressProveWindow,
  validateEgressVerify,
  validateGatewayPing,
  validateGatewayStatus,
  validateIndexMetrics,
  validateOk,
  validateQueryItems,
  validateQuerySql,
  validateRankedItems,
  validateRankedSearchWithRetrieval,
  validateSessionClear,
  validateSessionList,
  validateSessionRecall,
  validateSessionSetPinned,
  validateSessionSetTitle,
  validateSessionTranscript,
  validateWhyPeek,
  validateWorkflowCancel,
  validateWorkflowList,
  validateWorkflowListRuns,
  validateWorkflowRun,
  validateWorkflowSave,
  validateWorkflowScheduleList,
} from "./validate.js";
import { createWorkflowRunStream, workflowRunWireParams } from "./workflow-stream.js";

export type NimbusClientOptions = {
  socketPath: string;
  /**
   * Per-request timeout in milliseconds passed to the transport. A call that
   * receives no response within this window rejects. `0` disables it.
   * Default: 30000.
   */
  requestTimeoutMs?: number;
  /**
   * The gateway's proof key file, which `connectorAuth` proves the gateway against before it
   * sends a secret. Default: beside the gateway's data (`getNimbusPaths().dataDir`). Pass it for
   * a gateway whose data dir this package does not derive. (A demo gateway, `NIMBUS_DEMO=1`,
   * refuses `connector.auth` outright.)
   */
  keyPath?: string;
  /**
   * The kind of client this connection is, declared to the gateway (`session.declareKind`) as the
   * first frame after connecting. The gateway records it once per connection (the first declaration
   * wins) and serves some methods only to the owner's own surfaces: `cli`, `ui` (the desktop app) and
   * `editor` (an editor extension). It is a declaration, not proof. A gateway too old to know the
   * method leaves the connection undeclared, and {@link NimbusClient.declaredKind} is `undefined`.
   * Omit it to stay undeclared.
   */
  kind?: DeclarableClientKind;
};

/** JSON-RPC "method not found": what a gateway older than a method answers it with. */
const METHOD_NOT_FOUND = -32601;

/** The kinds a client may declare with {@link NimbusClientOptions.kind}. */
export type DeclarableClientKind = "cli" | "ui" | "editor" | "mcp";

/**
 * The kind the gateway recorded for this connection, as `session.declareKind` answered it. `unknown`
 * is what the gateway keeps for a value it does not recognise.
 */
export type DeclaredClientKind = DeclarableClientKind | "unknown";

/** Parameters for {@link NimbusClient.searchRanked}. */
export type RankedSearchParams = {
  /** Free-text name/title query. Empty/omitted returns the top-ranked items. */
  name?: string;
  /** Restrict results to a single connector/service id. */
  service?: string;
  /** Restrict results to a single item type (e.g. "file", "email"). */
  itemType?: string;
  /** Max results. The Gateway clamps to 1..500; default 20. */
  limit?: number;
  /** Blend semantic (vector) ranking with keyword search. Defaults to true on the Gateway. */
  semantic?: boolean;
  /** Neighbouring chunks to include per hit. The Gateway clamps to 0..8; default 2. */
  contextChunks?: number;
  /**
   * Only items modified at or after this time (ms since epoch, a non-negative integer). With
   * `untilMs`, an inclusive window on the item's modification time. The client also drops any hit
   * outside the window, or with no `modifiedAt`, so a gateway older than the window (which ignores
   * it) never returns an item the window excludes; it can return fewer than `limit`.
   */
  sinceMs?: number;
  /** Only items modified at or before this time; must be at least `sinceMs`. See `sinceMs`. */
  untilMs?: number;
};

/** Keeps the hits inside `params`' modification-time window; all of them when it has none. */
function withinWindow<T extends { modifiedAt?: number }>(
  items: T[],
  params: RankedSearchParams,
): T[] {
  const { sinceMs, untilMs } = params;
  if (sinceMs === undefined && untilMs === undefined) return items;
  return items.filter(
    (it) =>
      it.modifiedAt !== undefined &&
      (sinceMs === undefined || it.modifiedAt >= sinceMs) &&
      (untilMs === undefined || it.modifiedAt <= untilMs),
  );
}

/**
 * The `index.searchRanked` wire params for a {@link RankedSearchParams}. Both
 * {@link NimbusClient.searchRanked} and {@link NimbusClient.searchRankedWithRetrieval}
 * send these (the latter adds `envelope`), so a field added to `RankedSearchParams`
 * reaches the Gateway from both methods, not only from the one that was edited.
 */
function rankedSearchWireParams(params: RankedSearchParams): Record<string, unknown> {
  return {
    name: params.name,
    service: params.service,
    itemType: params.itemType,
    limit: params.limit,
    semantic: params.semantic,
    contextChunks: params.contextChunks,
    sinceMs: params.sinceMs,
    untilMs: params.untilMs,
  };
}

/**
 * An indexed item as `index.queryItems` returns it: a NimbusItem plus the
 * gateway's composite index key (`service:external_id`). `NimbusItem.id` is the
 * bare external id and is not unique across services, so use `indexPrimaryKey`
 * for identity. Mirrors {@link RankedSearchItem}.
 */
export type IndexedItem = NimbusItem & { indexPrimaryKey: string };

/** Parameters for {@link NimbusClient.queryItems}. */
export type QueryItemsParams = {
  services?: string[];
  types?: string[];
  sinceMs?: number;
  untilMs?: number;
  limit?: number;
  /** The `nextCursor` of the previous page; omit for the first page. */
  cursor?: QueryItemsCursor;
};

/** A position in `index.queryItems`' order (newest modified first), as the gateway returns it. */
export type QueryItemsCursor = { modifiedAt: number; indexPrimaryKey: string };

/**
 * Result of {@link NimbusClient.queryItems}. `meta.total` is this page's length. `hasMore` and
 * `nextCursor` come from a gateway that pages (Nimbus 12.3.0 and later): pass `nextCursor` back as
 * `cursor` for the next page. From an older gateway both are absent and `cursor` is ignored, so
 * stop when `hasMore` is not `true`.
 */
export type QueryItemsResult = {
  items: IndexedItem[];
  meta: { limit: number; total: number };
  hasMore?: boolean;
  nextCursor?: QueryItemsCursor | null;
};

/**
 * A ranked index hit: a {@link NimbusItem} enriched with ranking metadata.
 * Mirrors the Gateway's `index.searchRanked` result shape.
 */
export type RankedSearchItem = NimbusItem & {
  score: number;
  indexPrimaryKey: string;
  indexedType: string;
  canonicalUrl?: string;
  duplicates?: readonly string[];
  semanticSnippet?: string;
  bm25Rank?: number | null;
  vectorRank?: number | null;
};

/**
 * Why a ranked search was NOT vector-ranked, as the Gateway reports it. Typed as the known values plus
 * `string`: a newer Gateway may add a reason, and an unrecognised one must not fail validation.
 */
export type SearchRetrievalReason =
  | "no_query"
  | "semantic_off"
  | "no_embedding_runtime"
  | "vec_unavailable"
  | "warming"
  | "timeout"
  | "unavailable"
  | (string & {});

/** What a ranked search actually did: the Gateway's `retrieval` block. */
export type SearchRetrieval = {
  /** True only when a query vector was actually used for ranking. */
  vectorRanked: boolean;
  /** Set when `vectorRanked` is false. */
  reason: SearchRetrievalReason | null;
  /** A hybrid result ranked on one dimension only, because the other half timed out. */
  partial: "local_timeout" | "remote_timeout" | (string & {}) | null;
  /**
   * Progress of the background embedding pass running NOW (items processed this pass, of those that
   * had no vector when it started) — not index coverage. Present only while a pass runs.
   */
  backfill: { done: number; total: number } | null;
};

/** Result of {@link NimbusClient.searchRankedWithRetrieval}. */
export type RankedSearchWithRetrieval = {
  items: RankedSearchItem[];
  /**
   * `null` when the Gateway predates the retrieval disclosure and answered a bare array: nothing is
   * known about how the results were ranked, which is not the same as a complete result.
   */
  retrieval: SearchRetrieval | null;
  /** The Gateway's own plain-language notes for `retrieval`; empty when there is nothing to disclose. */
  notes: string[];
};

export type SessionTranscript = {
  sessionId: string;
  turns: Array<{
    role: "user" | "assistant";
    text: string;
    timestamp: number;
    auditLogId?: number;
  }>;
  hasMore: boolean;
};

/**
 * The role tag on a `session.*` memory chunk. Distinct from
 * {@link SessionTranscript}'s `"user" | "assistant"` turns — session memory
 * also stores `"tool"` chunks. Mirrors the Gateway's `SessionMemoryRole`
 * (`memory/session-memory-store.ts`).
 */
export type SessionMemoryRole = "user" | "assistant" | "tool";

/** Parameters for {@link NimbusClient.sessionAppend}. */
export type SessionAppendParams = {
  sessionId: string;
  /** Non-empty after trimming — the Gateway rejects `""` or whitespace-only text. */
  chunkText: string;
  role: SessionMemoryRole;
};

/** Parameters for {@link NimbusClient.sessionRecall}. */
export type SessionRecallParams = {
  sessionId: string;
  query: string;
  /** The Gateway clamps to 1..32; default 8. */
  topK?: number;
};

/**
 * A single semantic-search hit over a session's memory chunks. Mirrors the
 * Gateway's `SessionMemoryRecallHit` (`memory/session-memory-store.ts`).
 */
export type SessionRecallHit = {
  chunkText: string;
  role: SessionMemoryRole;
  createdAt: number;
  /** Vector distance — lower is a closer match. */
  distance: number;
};

/** Result of {@link NimbusClient.sessionRecall}. */
export type SessionRecallResult = {
  chunks: SessionRecallHit[];
};

/**
 * One session's summary, as returned by {@link NimbusClient.sessionList}.
 * Mirrors the Gateway's `listSessions()` row (`memory/session-memory-store.ts`).
 */
export type SessionListEntry = {
  sessionId: string;
  lastWriteAt: number;
  chunkCount: number;
  /** The owner's title for the session, or `null` (also `null` from a gateway older than titles and pins). */
  title: string | null;
  /**
   * Whether the session is pinned. A pinned session is listed first, and is kept out of a clear with
   * no id and out of the gateway's session expiry (`[session] memory_ttl_hours`).
   */
  pinned: boolean;
  /** When the session was pinned (ms since epoch), or `null` when it is not. */
  pinnedAt: number | null;
};

/** Result of {@link NimbusClient.sessionList}. */
export type SessionListResult = {
  sessions: SessionListEntry[];
};

/**
 * Parameters for {@link NimbusClient.sessionClear}. Omit or pass an empty
 * string for `sessionId` to clear every session (the Gateway's "clear all"
 * path), matching `handleSessionClear`'s treatment of a blank id.
 */
export type SessionClearParams = {
  sessionId?: string;
};

/**
 * Result of {@link NimbusClient.sessionClear}. `cleared` is `"all"` when
 * every session was cleared, otherwise the cleared session's id.
 */
export type SessionClearResult = {
  ok: boolean;
  cleared: string;
  /**
   * On a clear with no id, how many pinned sessions were kept: a pin keeps its session out of a
   * clear-all. Absent on a clear by id, and from a gateway older than titles and pins.
   */
  keptPinned?: number;
};

/**
 * Parameters for {@link NimbusClient.sessionSetTitle}. `title` is 1 to 200 characters after
 * trimming, with no control characters; `null` clears it. The gateway refuses a session it holds no
 * messages for (`ERR_SESSION_NOT_FOUND`).
 */
export type SessionSetTitleParams = {
  sessionId: string;
  title: string | null;
};

/** Result of {@link NimbusClient.sessionSetTitle}: the session and the title as stored (trimmed). */
export type SessionSetTitleResult = {
  ok: boolean;
  sessionId: string;
  title: string | null;
};

/** Parameters for {@link NimbusClient.sessionSetPinned}. */
export type SessionSetPinnedParams = {
  sessionId: string;
  pinned: boolean;
};

/**
 * Result of {@link NimbusClient.sessionSetPinned}. Pinning an already pinned session keeps its
 * original `pinnedAt`; unpinning returns `null`.
 */
export type SessionSetPinnedResult = {
  ok: boolean;
  sessionId: string;
  pinned: boolean;
  pinnedAt: number | null;
};

/**
 * A single row of the append-only, BLAKE3-chained egress ledger.
 * Mirrors the Gateway's `EgressRow` shape (`egress/egress-verify.ts`).
 * The ledger records every gated outbound action before it dispatches.
 */
export type EgressRow = {
  id: number;
  timestamp: number;
  sourceType: string;
  sourceId: string | null;
  /** `serviceOf()` prefix of the action type — never a raw URL. */
  destination: string;
  method: string;
  /** Redacted, ≤256-byte debugging summary — NOT a security boundary. */
  payloadSummary: string;
  /** `"approved" | "not_required" | "rejected"`. */
  hitlStatus: string;
  /** `"authorized" | "blocked"`. */
  resultStatus: string;
  rowHash: string;
  prevHash: string;
};

/** Parameters for {@link NimbusClient.egressList}. */
export type EgressListParams = {
  /** Lower bound (inclusive) on row `timestamp`, epoch ms. */
  since?: number;
  /** Upper bound (inclusive) on row `timestamp`, epoch ms. */
  until?: number;
  /** Max rows. The Gateway clamps to 1..5000; default 1000. */
  limit?: number;
};

/** Result of {@link NimbusClient.egressList}. */
export type EgressListResult = {
  rows: EgressRow[];
};

/** Result of {@link NimbusClient.egressHead}: ledger head hash + row count. */
export type EgressHead = {
  head: string;
  count: number;
};

/**
 * Result of {@link NimbusClient.egressVerify}: an offline, timing-safe
 * BLAKE3-chain verification over the whole ledger.
 */
export type EgressVerifyResult = {
  ok: boolean;
  verifiedRows: number;
  /** Row id where the chain first broke, when `ok === false`. */
  brokenAt?: number;
  reason?: string;
};

/**
 * The egress-bearing source classes a gateway can observe.
 *
 * Mirrors `COVERAGE_CLASSES` in the gateway's `egress/egress-coverage.ts`. Kept
 * in the same key-sorted order, because that order is the canonical string a
 * gateway hashes into a boot marker's `source_id` — a client that reordered
 * them would be describing a different vector than the one on the wire.
 */
export const EGRESS_COVERAGE_CLASSES = [
  "http",
  "mcp",
  "model",
  "peer",
  "session",
  "sync",
  "task",
] as const;
export type EgressCoverageClass = (typeof EGRESS_COVERAGE_CLASSES)[number];

/** How completely one class was observed. Ordered weakest-first. */
export const EGRESS_GRANULARITIES = ["none", "per-run", "per-call"] as const;
export type EgressGranularity = (typeof EGRESS_GRANULARITIES)[number];

/** Per-class record of what the binaries writing into a window were built to observe. */
export type EgressCoverageVector = Readonly<Record<EgressCoverageClass, EgressGranularity>>;

/**
 * The vector that claims nothing: every class `"none"`.
 *
 * Exported because it is the correct default in three separate places — the
 * validator's fallback, the mock client's fixture-less response, and a
 * consumer's own "gateway unreachable" state — and a hand-written literal in
 * each is three chances to omit a class as the set grows.
 */
export const NO_EGRESS_COVERAGE: EgressCoverageVector = Object.freeze({
  http: "none",
  mcp: "none",
  model: "none",
  peer: "none",
  session: "none",
  sync: "none",
  task: "none",
});

/**
 * Completeness attached to a prove-window result.
 *
 * **Breaking change in 0.16.0:** the scalar `tier: "authorized-actions"` field is
 * gone, replaced by the per-class `coverage` vector plus `indeterminate`.
 *
 * One string could not describe a binary observing several classes at different
 * granularities, and it silently stopped being true as the gateway grew from one
 * non-`none` class to four (`task`, then `mcp`, `http`, `sync`). The gateway had
 * been emitting `coverage`/`indeterminate` alongside `tier` for several releases
 * — but 0.15.x *rejected* any response lacking `tier`, and that rejection is what
 * made removing it a major rather than a quiet cleanup.
 */
export type EgressCompleteness = {
  /** What the binaries writing into this window were built to observe. */
  coverage: EgressCoverageVector;
  outboundEgressEvents: number;
  /**
   * True when the count cannot be relied on: no boot marker covers the window,
   * so there is no evidence any class was being observed. Never present a bare
   * zero to a user in this state — report it as indeterminate.
   */
  indeterminate: boolean;
};

/** An optional signed receipt over a prove-window (Ed25519, share keypair). */
export type EgressReceipt = {
  sigB64: string;
  pubkeyB64: string;
  digest: string;
};

/** Parameters for {@link NimbusClient.egressProveWindow}. */
export type EgressProveWindowParams = {
  /** Lower bound (inclusive) on the window, epoch ms. */
  since?: number;
  /** Upper bound (inclusive) on the window, epoch ms. */
  until?: number;
  /** When true, attach a signed `receipt` over the window digest. */
  sign?: boolean;
};

/** Result of {@link NimbusClient.egressProveWindow}. */
export type EgressProveWindowResult = {
  rows: EgressRow[];
  completeness: EgressCompleteness;
  /** Whole-ledger verify — the window claim is only sound if this is `ok`. */
  verify: EgressVerifyResult;
  receipt?: EgressReceipt;
};

/**
 * Result of {@link NimbusClient.auditVerify}: an audit-chain hash-chain
 * verify pass. Mirrors the Gateway's `AuditVerifyResult` (`db/audit-verify.ts`).
 */
export type AuditVerifyResult = {
  ok: boolean;
  verifiedRows: number;
  lastVerifiedId: number;
  /** Row id where the chain first broke, when `ok === false`. */
  firstBreakAtId?: number;
  reason?: string;
};

/**
 * Parameters for {@link NimbusClient.auditVerify}.
 *
 * When `full` is omitted or `false`, the Gateway verifies only the rows
 * appended since the last verified watermark and, on success, ADVANCES that
 * watermark (`LocalIndex.setAuditVerifiedThroughId`) — so calling this with
 * the defaults has a side effect on the Gateway: a second incremental call
 * right after a successful one verifies zero new rows. Pass `full: true` for
 * an idempotent whole-chain verify.
 */
export type AuditVerifyParams = {
  full?: boolean;
};

/**
 * Audit-log summary counts, as returned by {@link NimbusClient.auditGetSummary}.
 * Mirrors `LocalIndex.getAuditSummary()` (`index/local-index.ts`).
 */
export type AuditSummary = {
  /** Row count by `hitl_status` (e.g. "approved" | "rejected" | "not_required"). */
  byOutcome: Record<string, number>;
  /** Row count by the action-type prefix before its first `.`. */
  byService: Record<string, number>;
  total: number;
};

/**
 * A single logged tool call, as returned by {@link NimbusClient.auditToolCalls}.
 * Mirrors the Gateway's `ToolCallLogReadEntry` (`db/tool-call-log.ts`).
 */
export type ToolCallLogEntry = {
  id: number;
  sessionId: string | null;
  toolId: string;
  service: string;
  calledAt: number;
  durationMs: number;
  resultEnvelope: string;
  status: "ok" | "error";
  /** Redacted params (or the loss-visible `{ truncated: true }` sentinel), or `null`. */
  params: unknown;
};

/** Parameters for {@link NimbusClient.auditToolCalls}. */
export type AuditToolCallsParams = {
  /** Lower bound (inclusive) on `calledAt`, epoch ms. */
  since?: number;
  /** Upper bound (inclusive) on `calledAt`, epoch ms. */
  until?: number;
  /** Max rows. The Gateway clamps to 1..1000; default 100. */
  limit?: number;
  /**
   * Restrict to one session. An empty string (`""`) is a distinct filter
   * meaning "calls with no session" (`session_id IS NULL`), not "unset".
   */
  sessionId?: string;
  toolId?: string;
  status?: "ok" | "error";
  /** Opaque pagination cursor from a previous page's `nextCursor`. */
  cursor?: { calledAt: number; id: number };
};

/** Result of {@link NimbusClient.auditToolCalls}. */
export type AuditToolCallsResult = {
  toolCalls: ToolCallLogEntry[];
  hasMore: boolean;
  nextCursor: { calledAt: number; id: number } | null;
};

/** Parameters for {@link NimbusClient.consentRespond}: the reply to a `HitlRequest`. */
export type ConsentRespondParams = {
  /** The `requestId` from the `HitlRequest` delivered via {@link NimbusClientLike.subscribeHitl}. */
  requestId: string;
  approved: boolean;
  /**
   * The text the owner typed, for a request that carries `confirmText` (a type-to-confirm
   * request). The Gateway approves only when it equals `confirmText` exactly (untrimmed,
   * case-sensitive); a missing value counts as the empty string. At most 512 characters.
   * Ignored by the Gateway on a request that has no `confirmText`.
   */
  typed?: string;
  /**
   * Where the answer came from. Omitted, the Gateway records `unknown`. Only the values in
   * {@link CONSENT_ANSWER_SOURCES} are accepted; any other value is a denial.
   */
  answerSource?: ConsentAnswerSource;
};

/** The answer sources a client may report on a consent reply (the Gateway's `REPORTED_ANSWER_SOURCES`). */
export const CONSENT_ANSWER_SOURCES = ["human", "auto", "script"] as const;

/** One of {@link CONSENT_ANSWER_SOURCES}. */
export type ConsentAnswerSource = (typeof CONSENT_ANSWER_SOURCES)[number];

/**
 * Result of {@link NimbusClient.gatewayPing}. `version`, `uptime`, and
 * `agentLimits` are always present; `drift` is present only when the caller
 * passed `includeDrift: true`. The Gateway also spreads an optional
 * embedding-status object onto the payload, so extra keys beyond this core
 * vary by build — they pass through untyped on this shape.
 */
export type GatewayPingResult = {
  version: string;
  /** Milliseconds since the Gateway process started. */
  uptime: number;
  agentLimits: {
    maxAgentDepth: number;
    maxToolCallsPerSession: number;
  };
  drift?: { lines: string[] };
} & Record<string, unknown>;

/** Result of {@link NimbusClient.diagGetVersion}. */
export type DiagVersion = {
  version: string;
  /** Build commit SHA, or `null` when unset (e.g. a dev build). */
  commit: string | null;
  /** Build id, or `null` when unset. */
  buildId: string | null;
  uptimeMs: number;
};

/** Result of {@link NimbusClient.indexMetrics}; also embedded as `index` in {@link DiagSnapshot}. */
export type IndexMetrics = {
  itemCountByService: Record<string, number>;
  totalItems: number;
  indexSizeBytes: number;
  embeddingCoveragePercent: number;
  /** Epoch ms per connector id, or `null` when the connector has never synced. */
  lastSuccessfulSyncByConnector: Record<string, number | null>;
  queryLatencyP50Ms: number;
  queryLatencyP95Ms: number;
  queryLatencyP99Ms: number;
};

/** One connector's health, as embedded in {@link DiagSnapshot.connectorHealth}. */
export type ConnectorHealthEntry = {
  connectorId: string;
  state: string;
  backoffAttempt: number;
  retryAfterMs?: number;
  backoffUntilMs?: number;
  lastError?: string;
  lastSuccessfulSyncMs?: number;
  lastSyncAttemptMs?: number;
};

/** A watcher summary, as embedded in {@link DiagSnapshot.watchers}. */
export type WatcherSummary = {
  id: string;
  name: string;
  enabled: boolean;
  lastFiredAtMs: number | null;
};

/** Sandbox capability diagnostics, as embedded in {@link DiagSnapshot.sandbox}. */
export type SandboxDiag = {
  platform_capabilities: { network: "per_host" | "all_or_nothing"; reason: string | null };
  linux_helper: { available: boolean; reason: string | null } | null;
  stale_rules_count: number;
};

/** Result of {@link NimbusClient.diagSnapshot}: the aggregated observability view. */
export type DiagSnapshot = {
  gateway: { version: string; uptimeMs: number };
  connectorHealth: ConnectorHealthEntry[];
  index: IndexMetrics;
  hitl: { pendingConsentRequests: number };
  watchers: WatcherSummary[];
  auditLogTail: unknown[];
  extensions: {
    disabled_pre_t2: number;
    signature_disabled_count: number;
    auto_update?: {
      cached_updates_count: number;
      interval_hours: number;
      air_gap_blocked: boolean;
    };
  };
  sandbox: SandboxDiag;
};

/** Where a persisted org policy came from. Mirrors the Gateway's `PolicySource`. */
export type PolicySource = "anchor" | "peer" | "none";

/** Runtime policy status, as embedded in {@link GatewayStatus.policy}. */
export type PolicyState = {
  org?: string;
  version?: number;
  signatureValid: boolean;
  lastFetchedMs?: number;
  pendingRestart: boolean;
  source: PolicySource;
};

/** A federation peer's reachability, as embedded in {@link GatewayStatus.peers}. */
export type PeerStatus = {
  peerId: string;
  reachable: boolean;
  lastSeenMs?: number;
};

/** A connector's status, as embedded in {@link GatewayStatus.connectors}. */
export type ConnectorStatus = {
  id: string;
  enabled: boolean;
  blockedByPolicy: boolean;
  health: string;
  lastSyncMs?: number;
};

/** A namespace's fan-out status, as embedded in {@link GatewayStatus.namespaces}. */
export type NamespaceStatus = {
  name: string;
  subscribers: number;
  lastPropagateMs?: number;
};

/** Audit-chain health, as embedded in {@link GatewayStatus.audit}. */
export type AuditStatus = {
  chainLength: number;
  lastHash: string;
  appendRate1h: number;
};

/** HITL queue depth, as embedded in {@link GatewayStatus.hitl}. */
export type HitlStatusCounts = {
  pendingApprovals: number;
  pendingQuorum: number;
};

/** Identity/SSO status, as embedded in {@link GatewayStatus.identity}. */
export type IdentityStatus = {
  operatorValid: boolean;
  externalId?: string;
};

/**
 * Result of {@link NimbusClient.adminStatus}: the full observability snapshot.
 * Mirrors the Gateway's `GatewayStatus` (`status/types.ts`). Only available
 * when the Gateway was started with `statusReaders` wired — otherwise the
 * call rejects with a JSON-RPC "Method not found" error rather than
 * resolving to this shape.
 */
export type GatewayStatus = {
  policy: PolicyState;
  peers: PeerStatus[];
  connectors: ConnectorStatus[];
  namespaces: NamespaceStatus[];
  audit: AuditStatus;
  hitl: HitlStatusCounts;
  identity: IdentityStatus;
  syncFreshnessMs: number;
};

/**
 * A gap code attached to a DORA metric when it could not be fully computed
 * (missing config, low sample size, etc.) — `null` when the metric is
 * unqualified. Mirrors the Gateway's `DoraGap` (`metrics/dora.ts`).
 */
export type DoraGap =
  | null
  | "no_pagerduty_mapping"
  | "no_repos"
  | "no_deployment_data"
  | "low_sample"
  | "approximate_lead_time"
  | "mixed_source";

/**
 * A single DORA metric value. `value` is `null` when the service has no
 * data for the window (or is unconfigured) — this is a normal, expected
 * response shape, not an error. Mirrors the Gateway's `DoraMetricValue`
 * (`metrics/dora.ts`).
 */
export type DoraMetricValue = {
  value: number | null;
  unit: string;
  sample: number;
  gap: DoraGap;
};

/** Parameters for {@link NimbusClient.metricsDora}. */
export type MetricsDoraParams = {
  service: string;
  /** `\d+(d|h)` duration string, e.g. `"7d"` or `"24h"`. The Gateway default is `"30d"`. */
  since?: string;
};

/**
 * Result of {@link NimbusClient.metricsDora}. Field names mirror the wire
 * shape verbatim (snake_case) — the Gateway does not camelCase this
 * response, so a translated copy here would be the thing that drifts.
 * Mirrors the Gateway's `DoraMetricsResult` (`metrics/dora.ts`).
 *
 * An unconfigured service still resolves successfully: every metric comes
 * back with `value: null` and a `gap` code (`"no_repos"` for the frequency
 * metric, matching whatever placeholder the Gateway's
 * `unconfiguredEnvelope()` uses) rather than the call rejecting.
 */
export type DoraMetricsResult = {
  service: string;
  since_ms: number;
  computed_at: string;
  metrics: {
    deployment_frequency: DoraMetricValue;
    lead_time_for_changes: DoraMetricValue;
    change_failure_rate: DoraMetricValue;
    mttr: DoraMetricValue;
  };
};

/**
 * A gap code attached to a `deploy.preflight` check when it could not be
 * fully evaluated — `null` when unqualified. Mirrors the Gateway's
 * `PreflightGap` (`packages/gateway/src/preflight/preflight.ts`, gateway 12.7.4):
 *
 * - `unknown_service` — the service id is configured nowhere, so no check could run
 *   (distinct from `no_repos`: the service exists and has no repos bound). Declared by
 *   the gateway but not emitted over IPC at 12.7.4: there an unknown service is refused
 *   with a `-32602` JSON-RPC error before any result exists.
 * - `ci_not_evaluable` — a CI provider bound to the service cannot be judged by this
 *   check (Jenkins, CircleCI, Bitbucket). Disclosure only; the verdict is unchanged.
 *
 * A code this client does not know is kept as its string, never a reason to reject the
 * whole result: a newer gateway's gap still reaches the caller.
 */
export type PreflightGap =
  | null
  | "unknown_service"
  | "no_pagerduty_mapping"
  | "no_repos"
  | "unknown_mergeable_state"
  | "pagerduty_urgency_without_priority"
  | "ci_not_evaluable"
  | (string & {});

/**
 * An active-incident finding in a `deploy.preflight` result. Not the radar's finding: that is
 * {@link IncidentRadarFinding}, from `incident.findings`.
 */
export type IncidentFinding = {
  id: string;
  title: string;
  /** A state this client does not know is kept as its string. */
  status: "triggered" | "acknowledged" | (string & {});
  severity: string;
  opened_at_ms: number;
  pagerduty_service_id: string;
  url: string | null;
};

/** A failing-CI-run finding in a `deploy.preflight` result. */
export type CiFinding = {
  id: string;
  title: string;
  /** A conclusion this client does not know is kept as its string. */
  conclusion: "failure" | "cancelled" | "timed_out" | (string & {});
  modified_at_ms: number;
  branch: string;
  head_sha: string | null;
  url: string | null;
};

/** A merge-conflict finding in a `deploy.preflight` result. */
export type PrFinding = {
  id: string;
  title: string;
  number: number;
  mergeable_state: string;
  modified_at_ms: number;
  url: string | null;
};

/** One `deploy.preflight` check: a count, its findings, and a gap code. Mirrors `PreflightCheck<F>`. */
export type PreflightCheck<F> = {
  count: number;
  findings: readonly F[];
  gap: PreflightGap;
};

/** Parameters for {@link NimbusClient.deployPreflight}. */
export type DeployPreflightParams = {
  service: string;
  targetRef: string;
  /** The Gateway clamps to 1..50; default 10. */
  maxFindings?: number;
};

/** A deploy-risk level. `unknown`: no factor could be evaluated. Mirrors `RiskResultLevel`. */
export type DeployRiskLevel = "low" | "elevated" | "high" | "unknown" | (string & {});

/** Which deploy-risk factor a {@link DeployRiskFactor} reports. Mirrors `RiskFactorId`. */
export type DeployRiskFactorId =
  | "system_state"
  | "change_velocity"
  | "oncall_coverage"
  | "time_of_week"
  | (string & {});

/** The owner's `[preflight.risk] fail_at`. Mirrors `RiskFailAt`. */
export type DeployRiskFailAt = "elevated" | "high" | (string & {});

/**
 * One factor of the deploy-risk block, with its evidence. Mirrors the Gateway's `RiskFactor`
 * (`packages/gateway/src/preflight/deploy-risk.ts`, gateway 12.7.4).
 */
export type DeployRiskFactor = {
  id: DeployRiskFactorId;
  level: DeployRiskLevel;
  evidence: string;
  /** False when the index could not answer; `level` is then `unknown` and never counts. */
  known: boolean;
};

/**
 * The advisory deploy-risk block of a `deploy.preflight` result. Mirrors the Gateway's
 * `DeployRisk` (`packages/gateway/src/preflight/deploy-risk.ts`, gateway 12.7.4):
 * deterministic, computed from the local index only, no model and no network.
 */
export type DeployRisk = {
  /** The maximum over the KNOWN factors; `unknown` when none is known. */
  level: DeployRiskLevel;
  why: string;
  factors: DeployRiskFactor[];
  /** Always `true` from the gateway: the block is a warning to read, not a decision. */
  advisory: boolean;
  /** `[preflight.risk] fail_at`, or `null` when the risk can never change the verdict. */
  fail_at: DeployRiskFailAt | null;
  /** True only when `fail_at` was reached AND the checks alone had said `ok` (verdict is then `warn`). */
  verdict_escalated: boolean;
};

/**
 * Result of {@link NimbusClient.deployPreflight}. Field names mirror the
 * wire shape verbatim (snake_case), same rationale as {@link DoraMetricsResult}.
 * Mirrors the Gateway's `DeployPreflightResult` (`packages/gateway/src/preflight/preflight.ts`).
 *
 * A check that could not run resolves with `count: 0` and a gap code rather than
 * the call rejecting. (A service id configured nowhere is refused by the gateway
 * with `-32602` before any result exists; see {@link NimbusClient.deployPreflight}.)
 *
 * Keys this client does not document are passed through untouched, at every level.
 */
export type DeployPreflightResult = {
  service: string;
  target_ref: string;
  computed_at: string;
  verdict: "ok" | "warn";
  checks: {
    active_p1_incidents: PreflightCheck<IncidentFinding>;
    failing_ci_runs: PreflightCheck<CiFinding>;
    merge_conflicts: PreflightCheck<PrFinding>;
  };
  /**
   * The advisory deploy-risk block (gateway Phase 17). Absent from a gateway that predates it,
   * or when the gateway computed none. It changes `verdict` only via `verdict_escalated`.
   */
  risk?: DeployRisk;
};

/**
 * A connector's sync status. Mirrors the Gateway's `SyncStatus` (`sync/types.ts`).
 */
export type ConnectorSyncStatus = {
  serviceId: string;
  status: "ok" | "syncing" | "paused" | "backoff" | "error";
  lastSyncAt: number | null;
  nextSyncAt: number | null;
  intervalMs: number;
  itemCount: number;
  lastError: string | null;
  consecutiveFailures: number;
  healthState?: string;
  healthRetryAfterMs?: number | null;
  depth: "metadata_only" | "summary" | "full";
  enabled: boolean;
};

/**
 * One recent sync attempt's telemetry, embedded in {@link ConnectorStatusResult}
 * when `includeStats` is requested. Mirrors the Gateway's `SyncTelemetryRow`
 * (`sync/scheduler-store.ts`).
 */
export type ConnectorSyncTelemetry = {
  startedAt: number;
  durationMs: number;
  itemsUpserted: number;
  itemsDeleted: number;
  bytesTransferred: number | null;
  hadMore: boolean;
  errorMsg: string | null;
};

/** Parameters for {@link NimbusClient.connectorStatus}. */
export type ConnectorStatusParams = {
  serviceId: string;
  /** Include the last 15 sync-telemetry rows on the result. */
  includeStats?: boolean;
};

/** Result of {@link NimbusClient.connectorStatus}. `telemetry` is present only when `includeStats: true` was passed. */
export type ConnectorStatusResult = ConnectorSyncStatus & { telemetry?: ConnectorSyncTelemetry[] };

/**
 * One connector-health state transition, as returned by
 * {@link NimbusClient.connectorHealthHistory}. Mirrors the Gateway's health
 * history row (`connectors/health.ts`).
 */
export type ConnectorHealthHistoryEntry = {
  id: number;
  connectorId: string;
  fromState: string | null;
  toState: string;
  reason: string | null;
  occurredAtMs: number;
};

/**
 * Parameters for {@link NimbusClient.connectorHealthHistory}. `service` is
 * REQUIRED (the Gateway rejects a missing/invalid one) and must be a
 * built-in connector id — not a user MCP id.
 */
export type ConnectorHealthHistoryParams = {
  service: string;
  /** The Gateway clamps to 1..500; default 100. */
  limit?: number;
};

/**
 * Parameters shared by {@link NimbusClient.connectorPause},
 * {@link NimbusClient.connectorResume}. `serviceId` must already be a
 * registered connector (the Gateway rejects an unknown one).
 */
export type ConnectorServiceParams = { serviceId: string };

/** Parameters for {@link NimbusClient.connectorSetInterval}. */
export type ConnectorSetIntervalParams = { serviceId: string; intervalMs: number };

/**
 * Parameters for {@link NimbusClient.connectorSetConfig}. Every field besides
 * `serviceId` is optional — only the fields you pass are changed.
 */
export type ConnectorSetConfigParams = {
  serviceId: string;
  /** The Gateway enforces a minimum (`MIN_SYNC_INTERVAL_MS`, 60s). */
  intervalMs?: number;
  depth?: "metadata_only" | "summary" | "full";
  enabled?: boolean;
};

/**
 * Result of {@link NimbusClient.connectorSetConfig}. A field reads `null`
 * when it was not part of the request — not "the value was cleared".
 */
export type ConnectorSetConfigResult = {
  service: string;
  intervalMs: number | null;
  depth: string | null;
  enabled: boolean | null;
};

/** Parameters for {@link NimbusClient.connectorSync}. */
export type ConnectorSyncParams = {
  serviceId: string;
  /** Clear the sync cursor first, forcing a full re-sync rather than incremental. */
  full?: boolean;
};

/**
 * Parameters for {@link NimbusClient.connectorAuth}. Field names beyond
 * `serviceId` vary per provider: PAT-based connectors take
 * `personalAccessToken`/`token` (aliases differ by provider), OAuth (PKCE)
 * connectors take optional `scopes`/`port`, and several connectors have
 * bespoke fields (`awsAccessKeyId`, `azureTenantId`, `gcpCredentialsJsonPath`,
 * `atlassianEmail`/`apiBaseUrl` for jira/confluence, etc). See the Gateway's
 * `ipc/connector-rpc-handlers/auth.ts` for the per-provider field list —
 * there is no single shared shape to type here.
 */
export type ConnectorAuthParams = { serviceId: string } & Record<string, unknown>;

/** Result of {@link NimbusClient.connectorAuth}: identical across every provider. */
export type ConnectorAuthResult = { ok: true; serviceId: string; scopesGranted: string[] };

/** Parameters for {@link NimbusClient.connectorAddMcp}. */
export type ConnectorAddMcpParams = {
  /** Must match `mcp_<lowercase_letters_numbers_underscores>` (1-62 chars after the prefix). */
  serviceId: string;
  /** The full shell command line; the Gateway parses it into `command` + `args`. */
  commandLine: string;
};

/**
 * The denied/timed-out/consent-disconnected shape a HITL-gated `connector.*`
 * call RESOLVES with (never thrown). See {@link ConnectorAddMcpResult}.
 */
export type GatedRejection = { status: "rejected"; reason: string };

/**
 * Result of {@link NimbusClient.connectorAddMcp}. `connector.addMcp` is
 * **HITL-gated (I2)**: the call blocks until the owner answers the
 * `agent.hitlBatch` consent request the Gateway raises for it (see
 * {@link NimbusClientLike.subscribeHitl} / {@link NimbusClient.consentRespond}).
 * The RESOLVED shape differs by outcome — an approval resolves
 * `{ ok: true, serviceId }`; a denial (or a consent-channel disconnect)
 * resolves — does NOT reject — {@link GatedRejection}. Narrow on
 * `"status" in result` before reading either branch.
 */
export type ConnectorAddMcpResult = { ok: true; serviceId: string } | GatedRejection;

/**
 * Payload of the `connector.configChanged` notification, delivered via
 * {@link NimbusClientLike.subscribeConnectorConfigChanged}.
 *
 * The Gateway emits one after every connector config mutation — `setConfig`,
 * `pause`, `resume`, `setInterval` — carrying the FULL post-mutation snapshot, so
 * a client can reconcile its row without re-reading `connectorListStatus`.
 *
 * `depth` is the Gateway's `ReindexDepth` (`"metadata_only" | "summary" | "full"`),
 * typed loosely here: a new depth is a Gateway-side addition, and narrowing it
 * would turn that into a breaking change for this package.
 */
export type ConnectorConfigChanged = {
  readonly service: string;
  readonly intervalMs: number;
  readonly depth: string;
  readonly enabled: boolean;
};

/** Parameters for {@link NimbusClient.connectorRemove}. */
export type ConnectorRemoveParams = { serviceId: string };

/**
 * Result of {@link NimbusClient.connectorRemove}. `connector.remove` is
 * **HITL-gated (I2)** — shares the blocking + dual-shape contract documented
 * on {@link ConnectorAddMcpResult}.
 */
export type ConnectorRemoveResult =
  | { ok: true; itemsDeleted: number; vaultKeysRemoved: string[] }
  | GatedRejection;

/** Parameters for {@link NimbusClient.connectorReindex}. */
export type ConnectorReindexParams = {
  service: string;
  /**
   * Default `"metadata_only"`. Only `"full"` is HITL-gated (I2) — and,
   * unlike {@link NimbusClient.connectorAddMcp}/{@link NimbusClient.connectorRemove},
   * a denial here REJECTS the promise (JSON-RPC error) rather than resolving
   * to a {@link GatedRejection} shape.
   */
  depth?: "metadata_only" | "summary" | "full";
};

/** Result of {@link NimbusClient.connectorReindex}. Mirrors the Gateway's `ReindexResult` (`connectors/reindex.ts`). */
export type ConnectorReindexResult = {
  itemsAffected: number;
  depth: "metadata_only" | "summary" | "full";
  /**
   * The gateway's `ReindexResult` declares three variants
   * (`connectors/reindex.ts:14`). `"same"` is currently unreachable —
   * `reindexConnector()` only ever constructs `"shallow"` or `"deepen"` — but the
   * declared type is the contract, so accepting it keeps this from throwing on a
   * legitimate response if that branch is ever activated.
   */
  mode: "shallow" | "deepen" | "same";
};

/**
 * A saved workflow, as returned by {@link NimbusClient.workflowList}. Mirrors
 * the Gateway's raw `workflow` row verbatim (snake_case `steps_json` /
 * `created_at` / `updated_at` — the Gateway does not camelCase this response).
 */
export type WorkflowRow = {
  id: string;
  name: string;
  description: string | null;
  steps_json: string;
  created_at: number;
  updated_at: number;
  /**
   * The cron expression when the workflow runs on a schedule, else `null`. Absent from a gateway
   * whose schema predates schedules.
   */
  schedule?: string | null;
  /** The schedule's IANA zone, or `null`; absent alongside `schedule`. */
  schedule_tz?: string | null;
};

/** Result of {@link NimbusClient.workflowList}. */
export type WorkflowListResult = { workflows: WorkflowRow[] };

/**
 * One scheduled workflow, from {@link NimbusClient.workflowScheduleList}. Mirrors the Gateway's
 * `ScheduleListEntry` (`automation/workflow-schedule-view.ts`). Times are epoch milliseconds.
 */
export type WorkflowScheduleEntry = {
  name: string;
  /** The cron expression, as saved. */
  schedule: string;
  /** The IANA zone the expression is read in. */
  timezone: string;
  nextFireAt: number | null;
  lastFireAt: number | null;
  /** The newest run's status (skipped runs left out), or `null` before the first run. */
  lastRunStatus: string | null;
  /** A run stopped waiting for the owner's approval: `nimbus workflow resume <id>` continues it. */
  blockedRunId: string | null;
  /** That run's waiting step, by label (or `step-N`). */
  blockedStepLabel: string | null;
};

/** Result of {@link NimbusClient.workflowScheduleList}. Unknown keys pass through. */
export type WorkflowScheduleListResult = { schedules: WorkflowScheduleEntry[] };

/** Parameters for {@link NimbusClient.workflowSave}. Upserts by `name`. */
export type WorkflowSaveParams = {
  name: string;
  description?: string | null;
  /** Serialized step DAG. The Gateway does not parse it at save time. */
  stepsJson: string;
};

/** Parameters for {@link NimbusClient.workflowDelete}. */
export type WorkflowDeleteParams = { name: string };

/**
 * One historical workflow run, as returned by {@link NimbusClient.workflowListRuns}.
 * Mirrors the Gateway's `WorkflowRunHistoryRow` (`automation/workflow-run-history.ts`).
 */
export type WorkflowRunHistoryRow = {
  id: string;
  startedAt: number;
  finishedAt: number | null;
  durationMs: number | null;
  status: string;
  errorMsg: string | null;
  dryRun: boolean;
  paramsOverrideJson: string | null;
  triggeredBy: string;
};

/** Parameters for {@link NimbusClient.workflowListRuns}. */
export type WorkflowListRunsParams = {
  workflowName: string;
  /** The Gateway clamps to 1..500. */
  limit: number;
};

/** Result of {@link NimbusClient.workflowListRuns}. */
export type WorkflowListRunsResult = { runs: WorkflowRunHistoryRow[] };

/** One step's outcome within a {@link WorkflowRunResult}. */
export type WorkflowStepResult = {
  label?: string;
  status: string;
  output?: string;
  error?: string;
};

/**
 * Result of {@link NimbusClient.workflowRun}. Mirrors the resolved value of
 * the Gateway's `WorkflowRunHandler` (`ipc/workflow-invoke.ts`).
 */
export type WorkflowRunResult = {
  runId: string;
  /**
   * The run's terminal status — one of `"preview"` (dry run), `"done"`,
   * `"error"` or `"cancelled"`. Typed as a plain `string` because the Gateway
   * does not constrain it to a union; treat an unrecognised value as unknown
   * rather than assuming one of the four.
   *
   * This is the ONLY way to tell a cancelled run from a short run that ran to
   * completion — an IPC caller cannot read the Gateway's `workflow_run` table.
   *
   * OPTIONAL because Gateways predating `workflow.cancel` never send it.
   * `undefined` therefore means "this Gateway does not report a terminal
   * status", NOT "the run had none".
   */
  status?: string;
  dryRun: boolean;
  stepResults: WorkflowStepResult[];
};

/** Parameters for {@link NimbusClient.workflowCancel}. */
export type WorkflowCancelParams = {
  /**
   * The id passed as {@link WorkflowRunParams.streamId}, or a
   * {@link WorkflowRunStreamHandle}'s `streamId`.
   */
  streamId: string;
};

/** Result of {@link NimbusClient.workflowCancel}. */
export type WorkflowCancelResult = {
  /**
   * `false` means no live run *of this connection's client* held that id — an
   * unknown id, a run that already finished, or another client's run. It does
   * NOT distinguish those cases.
   */
  cancelled: boolean;
};

/**
 * Parameters for {@link NimbusClient.workflowRun}. An ORDINARY promise call —
 * NOT a stream: `workflow.run` awaits the whole run server-side and resolves
 * with the final result (unlike `askStream`, which returns a `streamId`
 * immediately and streams tokens as notifications). Passing `stream: true`
 * additionally makes the Gateway emit `agent.chunk` notifications
 * (`{ text: string }` — the same plumbing `agent.invoke`'s `stream` option
 * uses) while the run executes, but this method ignores them and still resolves
 * once with the final result. To consume them use
 * {@link NimbusClientLike.workflowRunStream}, which sets the flag itself.
 */
export type WorkflowRunParams = {
  name: string;
  triggeredBy?: string;
  dryRun?: boolean;
  stream?: boolean;
  sessionId?: string;
  agent?: string;
  /** Per-step param overrides, keyed by step label. */
  paramsOverride?: Record<string, Record<string, unknown>>;
  /**
   * Correlation id, chosen by YOU rather than the Gateway — `workflow.run`
   * resolves only when the run finishes, so a server-minted id could never
   * arrive in time to be useful. Supplying one makes every `agent.chunk` for
   * this run carry it, and makes the run cancellable via
   * {@link NimbusClient.workflowCancel}.
   *
   * Scoped to this connection's client: two clients may use the same id
   * without colliding, and one client can never cancel another's run. Reusing
   * an id that is still live for YOUR client is rejected `-32602`, so mint a
   * fresh one per run (a UUID — not a constant).
   *
   * Ignored by Gateways that predate the feature, which simply keep sending
   * untagged chunks.
   */
  streamId?: string;
};

/**
 * The public surface shared by {@link NimbusClient} and
 * {@link MockClient}. A consumer can type against this so the real client and
 * the in-memory stub stay interchangeable (and in sync at compile time).
 */
export interface NimbusClientLike {
  /**
   * `timeoutMs` overrides the connection's `requestTimeoutMs` for this call only (`0`
   * disables it) — for a model reply that may run past the connection's default.
   */
  agentInvoke(
    input: string,
    options?: { stream?: boolean; sessionId?: string; agent?: string; timeoutMs?: number },
  ): Promise<{ reply?: string } & Record<string, unknown>>;
  askStream(input: string, opts?: AskStreamOptions): AskStreamHandle;
  subscribeHitl(handler: (req: HitlRequest) => void): { dispose(): void };
  subscribeConnectorConfigChanged(handler: (ev: ConnectorConfigChanged) => void): {
    dispose(): void;
  };
  subscribeAgentBrief<A extends SupportedAgentName>(
    agent: A,
    handler: (ev: AgentBriefEvent<A>) => void,
  ): { dispose(): void };
  getSessionTranscript(params: { sessionId: string; limit?: number }): Promise<SessionTranscript>;
  cancelStream(streamId: string): Promise<{ ok: boolean }>;
  sessionAppend(params: SessionAppendParams): Promise<{ ok: boolean }>;
  sessionRecall(params: SessionRecallParams): Promise<SessionRecallResult>;
  sessionList(): Promise<SessionListResult>;
  sessionClear(params?: SessionClearParams): Promise<SessionClearResult>;
  sessionSetTitle(params: SessionSetTitleParams): Promise<SessionSetTitleResult>;
  sessionSetPinned(params: SessionSetPinnedParams): Promise<SessionSetPinnedResult>;
  /** The kind the gateway recorded for this connection, or `undefined` when none was declared. */
  readonly declaredKind: DeclaredClientKind | undefined;
  metricsDora(params: MetricsDoraParams): Promise<DoraMetricsResult>;
  deployPreflight(params: DeployPreflightParams): Promise<DeployPreflightResult>;
  queryItems(params: QueryItemsParams): Promise<QueryItemsResult>;
  searchRanked(params?: RankedSearchParams): Promise<RankedSearchItem[]>;
  searchRankedWithRetrieval(params?: RankedSearchParams): Promise<RankedSearchWithRetrieval>;
  querySql(sql: string): Promise<{ rows: Record<string, unknown>[] }>;
  auditList(limit?: number): Promise<unknown[]>;
  auditVerify(params?: AuditVerifyParams): Promise<AuditVerifyResult>;
  auditGetSummary(): Promise<AuditSummary>;
  auditToolCalls(params?: AuditToolCallsParams): Promise<AuditToolCallsResult>;
  auditConsentHistory(params?: ConsentHistoryParams): Promise<ConsentHistoryPage>;
  itemsResolveUrl(url: string): Promise<ItemsResolveUrlResult>;
  itemsResolveRef(params: ItemsResolveRefParams): Promise<ItemsResolveRefResult>;
  itemsFetch(url: string): Promise<ItemsFetchResult>;
  itemsReviews(id: string): Promise<ItemsReviewsResult>;
  servicesList(params?: ServicesListParams): Promise<ServicesListResult>;
  servicesShow(id: string): Promise<ServicesShowResult>;
  flagsList(params?: FlagsListParams): Promise<FlagsListResult>;
  flagsShow(key: string): Promise<FlagsShowResult>;
  prreviewRun(params: PrreviewRunParams): Promise<PrreviewRunResult>;
  iacDriftLatest(): Promise<IacDriftLatestResult>;
  incidentList(params?: IncidentListParams): Promise<IncidentListResult>;
  incidentGet(id: string): Promise<IncidentGetResult>;
  incidentTimeline(params: IncidentTimelineParams): Promise<IncidentTimelineResult>;
  incidentFindings(params?: IncidentFindingsParams): Promise<IncidentFindingsResult>;
  incidentAdvisory(): Promise<IncidentAdvisoryResult>;
  incidentDebt(
    params?: IncidentDebtParams,
    opts?: IncidentDebtOptions,
  ): Promise<IncidentDebtResult>;
  incidentProposals(params: IncidentProposalsParams): Promise<IncidentProposalsResult>;
  oncallNow(params?: OncallNowParams): Promise<OncallNowResult>;
  oncallHandoff(params?: OncallHandoffParams): Promise<OncallHandoffResult>;
  tourPlan(params?: TourPlanParams, opts?: TourPlanOptions): Promise<TourPlanResult>;
  briefingLatest(): Promise<BriefingLatestResult>;
  briefingList(params?: BriefingListParams): Promise<BriefingListResult>;
  briefingGet(id: string): Promise<BriefingGetResult>;
  briefingStatus(): Promise<BriefingStatusResult>;
  peopleGet(id: string): Promise<PeopleGetResult>;
  approvalsList(): Promise<ApprovalsListResult>;
  approvalsGet(id: string): Promise<ApprovalsGetResult>;
  standingList(): Promise<StandingListResult>;
  standingShow(id: string): Promise<StandingShowResult>;
  standingFires(params?: StandingFiresParams): Promise<StandingFiresResult>;
  standingSuggestions(): Promise<StandingSuggestionsResult>;
  memoryList(params?: MemoryListParams): Promise<MemoryListResult>;
  tribalList(params?: TribalListParams): Promise<TribalListResult>;
  costWhy(params: CostWhyParams): Promise<CostWhyResult>;
  shareCreate(params: ShareCreateParams, opts?: ShareCallOptions): Promise<ShareCreateResult>;
  shareList(params?: ShareListParams): Promise<ShareListResult>;
  shareInbox(params?: ShareInboxParams): Promise<ShareInboxResult>;
  shareGet(contentHash: string): Promise<ShareGetResult>;
  sharePubkey(): Promise<SharePubkeyResult>;
  shareVerify(params: ShareVerifyParams, opts?: ShareCallOptions): Promise<ShareVerifyResult>;
  shareReplay(params: ShareReplayParams, opts?: ShareCallOptions): Promise<ShareReplayResult>;
  sharePrune(): Promise<SharePruneResult>;
  shareApprovalRespond(params: ShareApprovalRespondParams): Promise<ShareApprovalRespondResult>;
  subscribeShareApprovalRequest(handler: (req: ShareApprovalRequest) => void): {
    dispose(): void;
  };
  registryList(): Promise<RegistryListResult>;
  registrySearch(
    params: RegistrySearchParams,
    opts?: RegistryCallOptions,
  ): Promise<RegistrySearchResult>;
  registryInfo(params: RegistryInfoParams, opts?: RegistryCallOptions): Promise<RegistryInfoResult>;
  securityScan(
    params?: SecurityScanParams,
    opts?: SecurityScanOptions,
  ): Promise<SecurityScanHandle>;
  subscribeEgressAppended(handler: (ev: EgressAppended) => void): { dispose(): void };
  egressHead(): Promise<EgressHead>;
  egressList(params?: EgressListParams): Promise<EgressListResult>;
  egressVerify(): Promise<EgressVerifyResult>;
  egressProveWindow(params?: EgressProveWindowParams): Promise<EgressProveWindowResult>;
  consentRespond(params: ConsentRespondParams): Promise<{ ok: boolean }>;
  gatewayPing(params?: { includeDrift?: boolean }): Promise<GatewayPingResult>;
  diagGetVersion(): Promise<DiagVersion>;
  indexMetrics(): Promise<IndexMetrics>;
  diagSnapshot(): Promise<DiagSnapshot>;
  adminStatus(): Promise<GatewayStatus>;
  /*
   * The `agentsX` brief methods: `timeoutMs` (default `DEFAULT_AGENT_TIMEOUT_MS`) is ONE budget
   * for the `agents.<name>` acknowledgement and the brief notification together — a slow ack
   * leaves less for the brief — and running out of it, at either stage, rejects with
   * `AgentTimeoutError`. `0` disables both, as does any value that is not a finite number
   * greater than `0` (`NaN`, `Infinity`); none of them means an immediate timeout. A value above
   * 2147483647 is capped there. When `timeoutMs` is NOT passed, the ack is bounded by the
   * connection's `requestTimeoutMs` (its expiry is then the transport's timeout error) and the
   * brief wait by what remains of the default budget.
   */
  agentsExpert(p: ExpertParams, o?: { timeoutMs?: number }): Promise<ExpertBrief>;
  agentsImpact(p: ImpactParams, o?: { timeoutMs?: number }): Promise<ImpactBrief>;
  agentsCatchup(p?: CatchupParams, o?: { timeoutMs?: number }): Promise<CatchupBrief>;
  agentsGhost(p: GhostParams, o?: { timeoutMs?: number }): Promise<GhostBrief>;
  agentsConflicts(p: ConflictsParams, o?: { timeoutMs?: number }): Promise<ConflictBrief>;
  agentsHuddle(p?: HuddleParams, o?: { timeoutMs?: number }): Promise<HuddleBrief>;
  agentsJanitor(p: JanitorParams, o?: { timeoutMs?: number }): Promise<JanitorBrief>;
  agentsPreflight(p: PreflightParams, o?: { timeoutMs?: number }): Promise<PreflightBrief>;
  agentsWhy(p: WhyParams, o?: { timeoutMs?: number }): Promise<WhyBrief>;
  agentsWhyPeek(p: WhyParams): Promise<WhyPeek>;
  /** `agents.ownership`: owners of a path, a service or an item; with no scope, a coverage summary. */
  agentsOwnership(p?: OwnershipParams, o?: { timeoutMs?: number }): Promise<OwnershipBrief>;
  /** `agents.decisions`: decisions extracted from indexed discussion in a window. */
  agentsDecisions(p?: DecisionsParams, o?: { timeoutMs?: number }): Promise<DecisionsBrief>;
  /** `agents.glossary`: one term's definition, or the glossary when no `term` is given. */
  agentsGlossary(p?: GlossaryParams, o?: { timeoutMs?: number }): Promise<GlossaryBrief>;
  /** `agents.changelog`: merged PRs, deployments and incidents in a window. */
  agentsChangelog(p?: ChangelogParams, o?: { timeoutMs?: number }): Promise<ChangelogBrief>;
  /**
   * `agents.premortem`: comparable past epics, risks, themes and proposed watchers for an epic.
   * **WRITES on the gateway**: each proposed watcher is stored as a paused `watcher` row plus a
   * tombstone, with no consent prompt; `repropose: true` first DELETES this epic's tombstones.
   */
  agentsPremortem(p: PremortemParams, o?: { timeoutMs?: number }): Promise<PremortemBrief>;
  /**
   * `agents.oncall`: an incident and what surrounds it. With no `incidentId` or `service` the
   * gateway resolves the local owner (it may run `git config user.email`), and refuses that shape
   * on an `mcp`, `push`, `http` or `chatops` connection; no active incident is a refusal.
   */
  agentsOncall(p?: OncallParams, o?: { timeoutMs?: number }): Promise<OncallBrief>;
  /**
   * `agents.standup`: the local owner's day. The gateway resolves the owner from `[user]
   * mePersonId`, `git config user.email` (it runs `git`) or the OS username, and refuses when none
   * matches an indexed person.
   */
  agentsStandup(p?: StandupParams, o?: { timeoutMs?: number }): Promise<StandupBrief>;
  /**
   * `agents.negotiate`: a person's contribution record over a window (up to 365 days). Without
   * `personId` the subject is the local owner. Every call, with `personId` or not, resolves the
   * local owner as `agentsStandup` does (it may run `git config user.email`, unless `[user]
   * mePersonId` is set); an owner it cannot resolve is a gap in the brief, not a refusal.
   */
  agentsNegotiate(p?: NegotiateParams, o?: { timeoutMs?: number }): Promise<NegotiateBrief>;
  /** `agents.excellence`: change, DORA, flag and incident health of a declared service or team. */
  agentsExcellence(p?: ExcellenceParams, o?: { timeoutMs?: number }): Promise<ExcellenceBrief>;
  connectorListStatus(params?: { serviceId?: string }): Promise<ConnectorSyncStatus[]>;
  connectorStatus(params: ConnectorStatusParams): Promise<ConnectorStatusResult>;
  connectorHealthHistory(
    params: ConnectorHealthHistoryParams,
  ): Promise<ConnectorHealthHistoryEntry[]>;
  connectorPause(params: ConnectorServiceParams): Promise<{ ok: boolean }>;
  connectorResume(params: ConnectorServiceParams): Promise<{ ok: boolean }>;
  connectorSetInterval(params: ConnectorSetIntervalParams): Promise<{ ok: boolean }>;
  connectorSetConfig(params: ConnectorSetConfigParams): Promise<ConnectorSetConfigResult>;
  connectorSync(params: ConnectorSyncParams): Promise<{ ok: boolean }>;
  connectorAuth(params: ConnectorAuthParams): Promise<ConnectorAuthResult>;
  connectorAddMcp(params: ConnectorAddMcpParams): Promise<ConnectorAddMcpResult>;
  connectorRemove(params: ConnectorRemoveParams): Promise<ConnectorRemoveResult>;
  connectorReindex(params: ConnectorReindexParams): Promise<ConnectorReindexResult>;
  workflowList(): Promise<WorkflowListResult>;
  workflowScheduleList(): Promise<WorkflowScheduleListResult>;
  workflowSave(params: WorkflowSaveParams): Promise<{ id: string }>;
  workflowDelete(params: WorkflowDeleteParams): Promise<{ ok: boolean }>;
  workflowListRuns(params: WorkflowListRunsParams): Promise<WorkflowListRunsResult>;
  workflowRun(params: WorkflowRunParams): Promise<WorkflowRunResult>;
  workflowRunStream(params: WorkflowRunStreamParams): WorkflowRunStreamHandle;
  workflowCancel(params: WorkflowCancelParams): Promise<WorkflowCancelResult>;
  close(): Promise<void>;
}

/**
 * The transport's own timeout (`IPCClient.call`'s message prefix), not a gateway's JSON-RPC
 * error that merely says it timed out. The same test `ProvingIPCClient` makes.
 */
function isTransportTimeout(e: unknown): boolean {
  return !isJsonRpcError(e) && e instanceof Error && e.message.startsWith("IPC request timed out");
}

/**
 * Typed convenience wrapper over the Gateway JSON-RPC IPC surface.
 */
export class NimbusClient implements NimbusClientLike {
  private readonly ipc: IPCClient;
  /** Rejecters of the agent brief waits in flight, failed by {@link close}. */
  private readonly pendingBriefWaits = new Set<(err: Error) => void>();
  /**
   * The kind the gateway recorded for this connection when {@link NimbusClientOptions.kind} was
   * passed to {@link NimbusClient.open}; `undefined` when no kind was declared or the gateway is too
   * old to know `session.declareKind`.
   */
  readonly declaredKind: DeclaredClientKind | undefined;

  private constructor(ipc: IPCClient, declaredKind?: DeclaredClientKind) {
    this.ipc = ipc;
    this.declaredKind = declaredKind;
  }

  static async open(opts: NimbusClientOptions): Promise<NimbusClient> {
    // Proves the gateway before any secret-carrying method (connectorAuth) leaves this process.
    const ipc = new ProvingIPCClient(opts.socketPath, {
      ...(opts.requestTimeoutMs === undefined ? {} : { requestTimeoutMs: opts.requestTimeoutMs }),
      ...(opts.keyPath === undefined ? {} : { keyPath: opts.keyPath }),
    });
    await ipc.connect();
    if (opts.kind === undefined) return new NimbusClient(ipc);
    // The first frame on the connection: the gateway records the first declaration and ignores the rest.
    let declared: DeclaredClientKind | undefined;
    try {
      declared = validateDeclareKind(
        "session.declareKind",
        await ipc.call("session.declareKind", { kind: opts.kind }),
      );
    } catch (e) {
      // A gateway too old to know the method leaves the connection undeclared, as it always was.
      if (isJsonRpcError(e) && e.code === METHOD_NOT_FOUND) return new NimbusClient(ipc);
      await ipc.disconnect();
      throw e;
    }
    return new NimbusClient(ipc, declared);
  }

  async agentInvoke(
    input: string,
    options?: { stream?: boolean; sessionId?: string; agent?: string; timeoutMs?: number },
  ): Promise<{ reply?: string } & Record<string, unknown>> {
    const raw = await this.ipc.call(
      "agent.invoke",
      {
        input,
        stream: options?.stream ?? false,
        ...(options?.sessionId === undefined ? {} : { sessionId: options.sessionId }),
        ...(options?.agent === undefined ? {} : { agent: options.agent }),
      },
      options?.timeoutMs === undefined ? undefined : { timeoutMs: options.timeoutMs },
    );
    return validateAgentInvoke("agent.invoke", raw);
  }

  askStream(input: string, opts?: AskStreamOptions): AskStreamHandle {
    return createAskStream(this.ipc, input, opts);
  }

  subscribeHitl(handler: (req: HitlRequest) => void): { dispose(): void } {
    const onRequest = (params: unknown): void => {
      if (typeof params !== "object" || params === null) return;
      const p = params as Record<string, unknown>;
      if (typeof p["requestId"] !== "string" || typeof p["prompt"] !== "string") return;
      const req: HitlRequest = {
        requestId: p["requestId"],
        prompt: p["prompt"],
        details: p["details"],
        ...(typeof p["streamId"] === "string" ? { streamId: p["streamId"] } : {}),
        ...(typeof p["actionType"] === "string" ? { actionType: p["actionType"] } : {}),
        ...(typeof p["confirmText"] === "string" ? { confirmText: p["confirmText"] } : {}),
      };
      handler(req);
    };
    // `agent.hitlBatch` is what this client has always listened to; the Gateway's own consent
    // prompt is `consent.request`, which also carries `actionType` and `confirmText`.
    this.ipc.onNotification("agent.hitlBatch", onRequest);
    this.ipc.onNotification("consent.request", onRequest);
    return {
      dispose: () => {
        this.ipc.offNotification("agent.hitlBatch", onRequest);
        this.ipc.offNotification("consent.request", onRequest);
      },
    };
  }

  /**
   * React to connector config mutations instead of polling `connectorListStatus`.
   *
   * The Gateway already emits `connector.configChanged` after every `setConfig` /
   * `pause` / `resume` / `setInterval`, carrying the full post-mutation snapshot.
   * A malformed payload is DROPPED rather than surfaced — same posture as
   * {@link NimbusClient.subscribeHitl}: a notification has no caller to reject to,
   * so the alternative is throwing inside the transport's dispatch loop.
   */
  subscribeConnectorConfigChanged(handler: (ev: ConnectorConfigChanged) => void): {
    dispose(): void;
  } {
    const onChanged = (params: unknown): void => {
      if (typeof params !== "object" || params === null) return;
      const p = params as Record<string, unknown>;
      if (
        typeof p["service"] !== "string" ||
        typeof p["intervalMs"] !== "number" ||
        typeof p["depth"] !== "string" ||
        typeof p["enabled"] !== "boolean"
      ) {
        return;
      }
      handler({
        service: p["service"],
        intervalMs: p["intervalMs"],
        depth: p["depth"],
        enabled: p["enabled"],
      });
    };
    this.ipc.onNotification("connector.configChanged", onChanged);
    return {
      dispose: () => {
        this.ipc.offNotification("connector.configChanged", onChanged);
      },
    };
  }

  /**
   * Observe both completion notifications for one agent.
   *
   * Registers on `<agent>.briefReady` AND `<agent>.briefError`; `dispose()`
   * removes both. Generic over the agent NAME so a ninth agent costs one
   * `AGENT_NAMES` entry rather than a new method.
   */
  subscribeAgentBrief<A extends SupportedAgentName>(
    agent: A,
    handler: (ev: AgentBriefEvent<A>) => void,
  ): { dispose(): void } {
    const readyMethod = `${agent}.briefReady`;
    const errorMethod = `${agent}.briefError`;
    const onReady = (params: unknown): void => {
      const ev = parseBriefReady(agent, params);
      if (ev !== null) handler(ev);
    };
    const onError = (params: unknown): void => {
      const ev = parseBriefError<A>(params);
      if (ev !== null) handler(ev);
    };
    this.ipc.onNotification(readyMethod, onReady);
    this.ipc.onNotification(errorMethod, onError);
    return {
      dispose: () => {
        this.ipc.offNotification(readyMethod, onReady);
        this.ipc.offNotification(errorMethod, onError);
      },
    };
  }

  /**
   * Fire an agent and await its brief.
   *
   * Ordering matters: the gateway starts the work before the RPC response is
   * parsed (`emit-brief.ts` fires its async IIFE immediately), so we subscribe
   * FIRST and buffer anything that arrives before `sessionId` is known, then
   * drain the buffer. Without the buffer a fast agent's notification is
   * dropped; without the sessionId filter two concurrent runs swap results.
   */
  private async runAgent<A extends SupportedAgentName>(
    agent: A,
    params: AgentParamsFor<A>,
    opts?: { timeoutMs?: number },
  ): Promise<BriefFor<A>> {
    // One budget for the ack and the brief together: the ack gets all of it, the brief wait
    // gets what the ack left. `0` or a non-finite value disables both — never an immediate
    // AgentTimeoutError — and a value past the timer ceiling is capped, as the transport does.
    const requestedMs = opts?.timeoutMs ?? DEFAULT_AGENT_TIMEOUT_MS;
    const budgetMs = effectiveTimeoutMs(requestedMs);
    const startedAt = performance.now();
    const buffered: AgentBriefEvent<A>[] = [];
    let sessionId: string | null = null;
    let deliver: ((ev: AgentBriefEvent<A>) => void) | null = null;

    const sub = this.subscribeAgentBrief(agent, (ev) => {
      if (sessionId === null) {
        buffered.push(ev);
        return;
      }
      if (ev.sessionId === sessionId) deliver?.(ev);
    });

    let timer: ReturnType<typeof setTimeout> | undefined;
    // The brief wait ends on its notification, its budget, or the connection going away: an
    // unexpected close (the transport's `onClose`) or this client's own `close()`, which runs
    // no close handler. Without these a `timeoutMs: 0` wait would outlive the connection.
    let failWait: ((err: Error) => void) | undefined;
    try {
      const method = `agents.${agent}`;
      // Only a caller's explicit budget bounds the ack; absent, the connection's timeout does,
      // as it always has. Inside an explicit budget, the ack running out is the budget running
      // out: one budget, one error (`AgentTimeoutError`, with no session id yet).
      let raw: unknown;
      try {
        raw = await this.ipc.call<unknown>(
          method,
          params,
          opts?.timeoutMs === undefined ? undefined : { timeoutMs: requestedMs },
        );
      } catch (e) {
        if (opts?.timeoutMs !== undefined && isTransportTimeout(e)) {
          throw new AgentTimeoutError(agent, "", budgetMs ?? requestedMs);
        }
        throw e;
      }
      const sid = validateAgentSession(method, raw).sessionId;
      sessionId = sid;

      const ev = await new Promise<AgentBriefEvent<A>>((resolve, reject) => {
        deliver = resolve;
        const early = buffered.find((b) => b.sessionId === sid);
        if (early !== undefined) {
          resolve(early);
          return;
        }
        failWait = reject;
        this.ipc.onClose(reject);
        this.pendingBriefWaits.add(reject);
        if (budgetMs === undefined) return;
        const remaining = budgetMs - (performance.now() - startedAt);
        if (remaining <= 0) {
          reject(new AgentTimeoutError(agent, sid, budgetMs));
          return;
        }
        timer = setTimeout(() => {
          reject(new AgentTimeoutError(agent, sid, budgetMs));
        }, remaining);
      });

      if (!ev.ok) throw new AgentBriefError(agent, ev.sessionId, ev.error);
      return ev.findings;
    } finally {
      if (timer !== undefined) clearTimeout(timer);
      if (failWait !== undefined) {
        this.ipc.offClose(failWait);
        this.pendingBriefWaits.delete(failWait);
      }
      sub.dispose();
    }
  }

  agentsExpert(p: ExpertParams, o?: { timeoutMs?: number }): Promise<ExpertBrief> {
    return this.runAgent("expert", p, o);
  }
  agentsImpact(p: ImpactParams, o?: { timeoutMs?: number }): Promise<ImpactBrief> {
    return this.runAgent("impact", p, o);
  }
  agentsCatchup(p?: CatchupParams, o?: { timeoutMs?: number }): Promise<CatchupBrief> {
    return this.runAgent("catchup", p ?? {}, o);
  }
  agentsGhost(p: GhostParams, o?: { timeoutMs?: number }): Promise<GhostBrief> {
    return this.runAgent("ghost", p, o);
  }
  agentsConflicts(p: ConflictsParams, o?: { timeoutMs?: number }): Promise<ConflictBrief> {
    return this.runAgent("conflicts", p, o);
  }
  agentsHuddle(p?: HuddleParams, o?: { timeoutMs?: number }): Promise<HuddleBrief> {
    return this.runAgent("huddle", p ?? {}, o);
  }
  agentsJanitor(p: JanitorParams, o?: { timeoutMs?: number }): Promise<JanitorBrief> {
    return this.runAgent("janitor", p, o);
  }
  agentsPreflight(p: PreflightParams, o?: { timeoutMs?: number }): Promise<PreflightBrief> {
    return this.runAgent("preflight", p, o);
  }
  agentsWhy(p: WhyParams, o?: { timeoutMs?: number }): Promise<WhyBrief> {
    return this.runAgent("why", p, o);
  }
  agentsOwnership(p?: OwnershipParams, o?: { timeoutMs?: number }): Promise<OwnershipBrief> {
    return this.runAgent("ownership", p ?? {}, o);
  }
  agentsDecisions(p?: DecisionsParams, o?: { timeoutMs?: number }): Promise<DecisionsBrief> {
    return this.runAgent("decisions", p ?? {}, o);
  }
  agentsGlossary(p?: GlossaryParams, o?: { timeoutMs?: number }): Promise<GlossaryBrief> {
    return this.runAgent("glossary", p ?? {}, o);
  }
  agentsChangelog(p?: ChangelogParams, o?: { timeoutMs?: number }): Promise<ChangelogBrief> {
    return this.runAgent("changelog", p ?? {}, o);
  }
  agentsPremortem(p: PremortemParams, o?: { timeoutMs?: number }): Promise<PremortemBrief> {
    return this.runAgent("premortem", p, o);
  }
  agentsOncall(p?: OncallParams, o?: { timeoutMs?: number }): Promise<OncallBrief> {
    return this.runAgent("oncall", p ?? {}, o);
  }
  agentsStandup(p?: StandupParams, o?: { timeoutMs?: number }): Promise<StandupBrief> {
    return this.runAgent("standup", p ?? {}, o);
  }
  agentsNegotiate(p?: NegotiateParams, o?: { timeoutMs?: number }): Promise<NegotiateBrief> {
    return this.runAgent("negotiate", p ?? {}, o);
  }
  agentsExcellence(p?: ExcellenceParams, o?: { timeoutMs?: number }): Promise<ExcellenceBrief> {
    return this.runAgent("excellence", p ?? {}, o);
  }
  async agentsWhyPeek(p: WhyParams): Promise<WhyPeek> {
    const raw = await this.ipc.call("agents.whyPeek", {
      ref: p.ref,
      ...(p.line === undefined ? {} : { line: p.line }),
    });
    return validateWhyPeek("agents.whyPeek", raw);
  }

  async getSessionTranscript(params: {
    sessionId: string;
    limit?: number;
  }): Promise<SessionTranscript> {
    const raw = await this.ipc.call("engine.getSessionTranscript", params);
    return validateSessionTranscript("engine.getSessionTranscript", raw);
  }

  async cancelStream(streamId: string): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("engine.cancelStream", { streamId });
    return validateOk("engine.cancelStream", raw);
  }

  /** Append a chunk to a session's memory (read-write). */
  async sessionAppend(params: SessionAppendParams): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("session.append", {
      sessionId: params.sessionId,
      chunkText: params.chunkText,
      role: params.role,
    });
    return validateOk("session.append", raw);
  }

  /** Semantic search over a session's memory chunks (read-only). */
  async sessionRecall(params: SessionRecallParams): Promise<SessionRecallResult> {
    const raw = await this.ipc.call("session.recall", {
      sessionId: params.sessionId,
      query: params.query,
      topK: params.topK,
    });
    return validateSessionRecall("session.recall", raw);
  }

  /** List known sessions with their last-write time and chunk count (read-only). */
  async sessionList(): Promise<SessionListResult> {
    return validateSessionList("session.list", await this.ipc.call("session.list"));
  }

  /**
   * Clear one session's memory, or every session when `sessionId` is
   * omitted or `""`.
   */
  async sessionClear(params: SessionClearParams = {}): Promise<SessionClearResult> {
    const raw = await this.ipc.call("session.clear", { sessionId: params.sessionId });
    return validateSessionClear("session.clear", raw);
  }

  /**
   * Name a session, or clear its title with `null`. Served only to a connection that declared
   * `cli`, `ui` or `editor` ({@link NimbusClientOptions.kind}); any other is refused with
   * `ERR_SESSION_FORBIDDEN_CLIENT`. A gateway older than titles and pins answers "method not found".
   */
  async sessionSetTitle(params: SessionSetTitleParams): Promise<SessionSetTitleResult> {
    const raw = await this.ipc.call("session.setTitle", {
      sessionId: params.sessionId,
      title: params.title,
    });
    return validateSessionSetTitle("session.setTitle", raw);
  }

  /**
   * Pin or unpin a session. A pin keeps the session out of a clear with no id and out of the
   * gateway's session expiry, so its messages are kept until it is unpinned or cleared by id. Served
   * to the same kinds as {@link NimbusClient.sessionSetTitle}.
   */
  async sessionSetPinned(params: SessionSetPinnedParams): Promise<SessionSetPinnedResult> {
    const raw = await this.ipc.call("session.setPinned", {
      sessionId: params.sessionId,
      pinned: params.pinned,
    });
    return validateSessionSetPinned("session.setPinned", raw);
  }

  /**
   * DORA metrics for a configured service over a lookback window. An
   * unconfigured `service` still resolves — every metric comes back with
   * `value: null` and a `gap` code rather than the call rejecting.
   */
  async metricsDora(params: MetricsDoraParams): Promise<DoraMetricsResult> {
    const raw = await this.ipc.call("metrics.dora", {
      service: params.service,
      since: params.since,
    });
    return validateDoraMetrics("metrics.dora", raw);
  }

  /**
   * Pre-deploy readiness checks (active P1 incidents, failing CI runs, merge
   * conflicts) for a configured service. A check the gateway cannot run for a
   * configured service resolves with `count: 0` and a gap code. A `service` id
   * configured nowhere (no `[metrics.dora.<id>]` or `[ci.service.<id>]`) is
   * refused: gateway 12.7.4 rejects with a `JsonRpcError` `-32602` naming the
   * configured ids (`ipc/preflight-rpc.ts`), not a result.
   */
  async deployPreflight(params: DeployPreflightParams): Promise<DeployPreflightResult> {
    const raw = await this.ipc.call("deploy.preflight", {
      service: params.service,
      target_ref: params.targetRef,
      max_findings: params.maxFindings,
    });
    return validateDeployPreflight("deploy.preflight", raw);
  }

  async queryItems(params: QueryItemsParams): Promise<QueryItemsResult> {
    const raw = await this.ipc.call("index.queryItems", {
      services: params.services,
      types: params.types,
      sinceMs: params.sinceMs,
      untilMs: params.untilMs,
      limit: params.limit,
      cursor:
        params.cursor === undefined
          ? undefined
          : {
              modifiedAt: params.cursor.modifiedAt,
              indexPrimaryKey: params.cursor.indexPrimaryKey,
            },
    });
    return validateQueryItems("index.queryItems", raw);
  }

  async searchRanked(params: RankedSearchParams = {}): Promise<RankedSearchItem[]> {
    const raw = await this.ipc.call("index.searchRanked", rankedSearchWireParams(params));
    return withinWindow(validateRankedItems("index.searchRanked", raw), params);
  }

  /**
   * {@link searchRanked} plus the Gateway's disclosure of what the search actually did: whether it was
   * vector-ranked, why not (the model still loading, a timed-out query embedding, embeddings off, …),
   * and whether a background embedding pass may make the results incomplete. Use it wherever a result
   * reaches a person, so a keyword-only or mid-backfill answer is not presented as complete.
   *
   * A Gateway that predates the disclosure ignores the `envelope` flag and answers a bare array. That
   * is accepted and reported as `retrieval: null`, not rejected.
   */
  async searchRankedWithRetrieval(
    params: RankedSearchParams = {},
  ): Promise<RankedSearchWithRetrieval> {
    const raw = await this.ipc.call("index.searchRanked", {
      ...rankedSearchWireParams(params),
      envelope: true,
    });
    const out = validateRankedSearchWithRetrieval("index.searchRanked", raw);
    return { ...out, items: withinWindow(out.items, params) };
  }

  async querySql(sql: string): Promise<{ rows: Record<string, unknown>[] }> {
    const raw = await this.ipc.call("index.querySql", { sql });
    return validateQuerySql("index.querySql", raw);
  }

  async auditList(limit?: number): Promise<unknown[]> {
    const raw = await this.ipc.call("audit.list", { limit: limit ?? 50 });
    return validateAuditList("audit.list", raw);
  }

  /**
   * Verify the audit hash chain (read-only response, but see
   * {@link AuditVerifyParams} — the default incremental mode advances a
   * Gateway-side watermark as a side effect of calling it).
   */
  async auditVerify(params: AuditVerifyParams = {}): Promise<AuditVerifyResult> {
    const raw = await this.ipc.call("audit.verify", { full: params.full });
    return validateAuditVerify("audit.verify", raw);
  }

  /** Audit-log summary counts by outcome and by service (read-only). */
  async auditGetSummary(): Promise<AuditSummary> {
    return validateAuditSummary("audit.getSummary", await this.ipc.call("audit.getSummary"));
  }

  /** Paginated, filterable tool-call log (read-only). */
  async auditToolCalls(params: AuditToolCallsParams = {}): Promise<AuditToolCallsResult> {
    const raw = await this.ipc.call("audit.toolCalls", {
      since: params.since,
      until: params.until,
      limit: params.limit,
      sessionId: params.sessionId,
      toolId: params.toolId,
      status: params.status,
      cursor: params.cursor,
    });
    return validateAuditToolCalls("audit.toolCalls", raw);
  }

  /**
   * The owner's consent decisions, newest first, one page at a time: pass `nextCursor` back as
   * `cursor`. Served only to a connection that declared `cli`, `ui` or `editor`
   * ({@link NimbusClientOptions.kind}); an undeclared one gets `ERR_AUDIT_FORBIDDEN_CLIENT`.
   */
  async auditConsentHistory(params: ConsentHistoryParams = {}): Promise<ConsentHistoryPage> {
    const raw = await this.ipc.call("audit.consentHistory", consentHistoryWireParams(params));
    return validateConsentHistory("audit.consentHistory", raw);
  }

  /** Find the indexed item a url names (`items.resolve` with `url`). Served to every connection. */
  async itemsResolveUrl(url: string): Promise<ItemsResolveUrlResult> {
    const raw = await this.ipc.call("items.resolve", { url });
    return validateItemsResolveUrl("items.resolve", raw);
  }

  /**
   * Find a pull request or CI run by branch, or a pull request by number (`items.resolve`).
   * Served to every connection.
   */
  async itemsResolveRef(params: ItemsResolveRefParams): Promise<ItemsResolveRefResult> {
    const raw = await this.ipc.call("items.resolve", { ...params });
    return validateItemsResolveRef("items.resolve", raw);
  }

  /**
   * Fetch one item by url from its service now and index it (`items.fetch`). An outbound request,
   * recorded in the egress ledger. Served only to `cli`, `ui` and `editor` connections.
   */
  async itemsFetch(url: string): Promise<ItemsFetchResult> {
    const raw = await this.ipc.call("items.fetch", { url });
    return validateItemsFetch("items.fetch", raw);
  }

  /**
   * A pull request's reviews and review comments from the index, by the PR's item id
   * (`items.reviews`). Served only to `cli`, `ui` and `editor` connections.
   */
  async itemsReviews(id: string): Promise<ItemsReviewsResult> {
    const raw = await this.ipc.call("items.reviews", { id });
    return validateItemsReviews("items.reviews", raw);
  }

  /**
   * The services the gateway knows, merged from `nimbus.toml`, a Backstage catalog and fetched
   * repo files (`services.list`). Read-only, from the local index.
   */
  async servicesList(params: ServicesListParams = {}): Promise<ServicesListResult> {
    const raw = await this.ipc.call("services.list", servicesListWireParams(params));
    return validateServicesList("services.list", raw);
  }

  /** One service by id (`services.show`); `{ service: null }` when none has it. Read-only. */
  async servicesShow(id: string): Promise<ServicesShowResult> {
    const raw = await this.ipc.call("services.show", { id });
    return validateServicesShow("services.show", raw);
  }

  /**
   * The indexed feature flags with their stale verdicts (`flags.list`). Read-only. An unknown
   * `service` is refused with `ERR_FLAGS_UNKNOWN_SERVICE`.
   */
  async flagsList(params: FlagsListParams = {}): Promise<FlagsListResult> {
    const raw = await this.ipc.call("flags.list", flagsListWireParams(params));
    return validateFlagsList("flags.list", raw);
  }

  /**
   * One flag by key (`flags.show`); `{ flag: null }` when nothing matches. A key several flags
   * share is refused with `ERR_FLAGS_AMBIGUOUS`: pass `<service>:<key>`. Read-only.
   */
  async flagsShow(key: string): Promise<FlagsShowResult> {
    const raw = await this.ipc.call("flags.show", { key });
    return validateFlagsShow("flags.show", raw);
  }

  /**
   * A read-only pre-review of one indexed pull request (`prreview.run`): co-change history, the
   * owner's own past reviews that bear on it, and its size against comparable PRs, plus the
   * gateway's Markdown render. No model is reached and nothing is written. **Needs a declared
   * kind:** served only to a connection that declared `cli`, `ui` or `editor`
   * ({@link NimbusClientOptions.kind}); any other is refused with `ERR_PREREVIEW_FORBIDDEN_CLIENT`.
   * A URL that is not an indexed PR is refused with `-32602`.
   */
  async prreviewRun(params: PrreviewRunParams): Promise<PrreviewRunResult> {
    const raw = await this.ipc.call("prreview.run", { url: params.url });
    return validatePrreviewRun("prreview.run", raw);
  }

  /**
   * The stored latest Terraform drift finding per approved workdir (`iac.driftLatest`). Read-only:
   * it runs no check. **Needs a declared kind:** served only to a connection that declared `cli`,
   * `ui` or `editor` ({@link NimbusClientOptions.kind}); any other is refused with
   * `ERR_IAC_DRIFT_OWNER_ONLY`. A gateway with no drift runner (a demo gateway) refuses with
   * `ERR_IAC_DRIFT_UNAVAILABLE`.
   */
  async iacDriftLatest(): Promise<IacDriftLatestResult> {
    return validateIacDriftLatest("iac.driftLatest", await this.ipc.call("iac.driftLatest"));
  }

  /**
   * The stored incident records, newest first (`incident.list`). Read-only, from the local
   * index. **Needs a declared kind:** served only to a connection that declared `cli`, `ui` or
   * `editor` ({@link NimbusClientOptions.kind}); any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`. An empty `records` is read through `status`
   * (`none` / `no_data`).
   */
  async incidentList(params: IncidentListParams = {}): Promise<IncidentListResult> {
    const raw = await this.ipc.call("incident.list", incidentListWireParams(params));
    return validateIncidentList("incident.list", raw);
  }

  /**
   * One stored incident record by record id or trigger item id (`incident.get`). Resolves
   * `{ record: null, reason }` when none is stored (`no_item`, or `not_assembled` with the
   * `triggerItemId`). An ambiguous id is refused with `ERR_INCIDENT_AMBIGUOUS` and an item that
   * is not a trigger with `ERR_INCIDENT_NOT_A_TRIGGER`. Read-only. **Needs a declared kind**
   * (`cli`, `ui` or `editor`): any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentGet(id: string): Promise<IncidentGetResult> {
    return validateIncidentGet("incident.get", await this.ipc.call("incident.get", { id }));
  }

  /**
   * The timeline of a stored record (`incident.timeline`), for its current version or a stored
   * one. A record that is not stored is refused with `ERR_INCIDENT_NOT_FOUND`. Read-only.
   * **Needs a declared kind** (`cli`, `ui` or `editor`): any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentTimeline(params: IncidentTimelineParams): Promise<IncidentTimelineResult> {
    const raw = await this.ipc.call("incident.timeline", incidentTimelineWireParams(params));
    return validateIncidentTimeline("incident.timeline", raw);
  }

  /**
   * The radar's and the anomaly baseline's findings (`incident.findings`): open ones first,
   * newest first, then cleared ones with `all`. Read-only. **Needs a declared kind** (`cli`,
   * `ui` or `editor`): any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentFindings(params: IncidentFindingsParams = {}): Promise<IncidentFindingsResult> {
    const raw = await this.ipc.call("incident.findings", incidentFindingsWireParams(params));
    return validateIncidentFindings("incident.findings", raw);
  }

  /**
   * Whether advisory mode is on (`incident.advisory`): while it is, `incident.remediate` refuses
   * every proposal. Read-only; switching it (`incident.advisorySet`) is the owner's, at the CLI or
   * the desktop, and is not typed here. **Needs a declared kind** (`cli`, `ui` or `editor`): any
   * other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`. A gateway with no remediation service
   * refuses with `-32000` `ERR_REMEDIATION_UNAVAILABLE`.
   */
  async incidentAdvisory(): Promise<IncidentAdvisoryResult> {
    const raw = await this.ipc.call("incident.advisory", {});
    return validateIncidentAdvisory("incident.advisory", raw);
  }

  /**
   * Incident debt (`incident.debt`): code symbols tied to at least `minIncidents` incident records
   * in the last `since` days whose files have gone `untouched` days without a commit. Writes
   * nothing and reaches no model, but it **runs `git log` on the gateway's machine** over the
   * owner's own git-aware `[[filesystem.roots]]` (never a path from the caller; the params only
   * filter). Each param is an integer and the gateway refuses one out of range with `-32602`.
   * **Needs a declared kind** (`cli`, `ui` or `editor`): any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`. A gateway without the scan refuses with `-32000`
   * `ERR_DEBT_UNAVAILABLE`. Each root costs up to three `git` calls of 30 s each, so a scan over
   * several roots can outlast the connection's default timeout: pass `opts.timeoutMs`.
   */
  async incidentDebt(
    params: IncidentDebtParams = {},
    opts: IncidentDebtOptions = {},
  ): Promise<IncidentDebtResult> {
    const raw = await this.ipc.call(
      "incident.debt",
      incidentDebtWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateIncidentDebt("incident.debt", raw);
  }

  /**
   * The remediation proposals for a stored record (`incident.proposals`). **It may WRITE:** from
   * a `cli` or `ui` connection it derives the proposals and stores them in the gateway, and from a
   * `cli` connection it also revives every denied, expired, superseded or failed proposal of the
   * record back to `proposed` with a fresh TTL, undoing the owner's earlier outcome; pass
   * `revive: false` to opt out. Pass `store: false` to list without writing: the stored proposals
   * (a lapsed `proposed` one reading `expired`) plus `derived`, the drafts storing would record.
   * Since Nimbus#2483 an `editor` connection never stores, whatever it sends; an older Gateway
   * stores (but never revives) for an editor, and refuses the `store` key with `-32602`. `derived`
   * present means nothing was stored. It never runs a proposal. **Needs a declared kind** (`cli`, `ui` or `editor`): any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentProposals(params: IncidentProposalsParams): Promise<IncidentProposalsResult> {
    const raw = await this.ipc.call("incident.proposals", incidentProposalsWireParams(params));
    return validateIncidentProposals("incident.proposals", raw);
  }

  /**
   * Who is on call right now, from the local index (`oncall.now`). Read-only: no model, no
   * connector call. Needs no declared kind. An empty `shifts` is never "nobody is on call": read
   * `status` (`none_on_call`, `no_match` with `known` names to retry, `no_data`).
   */
  async oncallNow(params: OncallNowParams = {}): Promise<OncallNowResult> {
    const raw = await this.ipc.call("oncall.now", oncallNowWireParams(params));
    return validateOncallNow("oncall.now", raw);
  }

  /**
   * The on-call handoff brief (`oncall.handoff`): what happened in a shift window and what the
   * next person inherits, from the local index. Read-only: no model, no connector call. The
   * window may be at most 31 days and `since` must be earlier than `until`. `records` (the
   * incident-record sections) is present only for a connection that declared `cli`, `ui` or
   * `editor` ({@link NimbusClientOptions.kind}), and only when `status` is `ok`; otherwise it is
   * absent.
   */
  async oncallHandoff(params: OncallHandoffParams = {}): Promise<OncallHandoffResult> {
    const raw = await this.ipc.call("oncall.handoff", oncallHandoffWireParams(params));
    return validateOncallHandoff("oncall.handoff", raw);
  }

  /**
   * The `nimbus wow` guided tour plan over the local index (`tour.plan`). Writes nothing and
   * reaches no model, but **may run `git config`** (a local subprocess) to resolve who "me" is for
   * the `standup` step. `steps` is an integer 1 to 6 (default 3); a value outside is refused, not
   * clamped. `opts.timeoutMs` overrides the connection's request timeout for this call (`0`
   * disables it).
   */
  async tourPlan(params: TourPlanParams = {}, opts: TourPlanOptions = {}): Promise<TourPlanResult> {
    const raw = await this.ipc.call(
      "tour.plan",
      tourPlanWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateTourPlan("tour.plan", raw);
  }

  /**
   * The newest successful briefing run with its Markdown (`briefing.latest`); `run` is `null`
   * when none has succeeded. Read-only, from the briefing store: no model, no connector call, and
   * it composes nothing (`briefing.runNow` is CLI-only and is not exposed).
   */
  async briefingLatest(): Promise<BriefingLatestResult> {
    const raw = await this.ipc.call("briefing.latest", {});
    return validateBriefingLatest("briefing.latest", raw);
  }

  /**
   * Stored briefing runs, newest first and without their Markdown (`briefing.list`). `limit` is an
   * integer 1 to 100 (default 20); anything else is refused. Read-only.
   */
  async briefingList(params: BriefingListParams = {}): Promise<BriefingListResult> {
    const raw = await this.ipc.call("briefing.list", briefingListWireParams(params));
    return validateBriefingList("briefing.list", raw);
  }

  /**
   * One stored briefing run with its Markdown (`briefing.get`). Read-only. An unknown id is
   * refused with `ERR_BRIEFING_NOT_FOUND` (-32602), not answered `null`.
   */
  async briefingGet(id: string): Promise<BriefingGetResult> {
    const raw = await this.ipc.call("briefing.get", { id });
    return validateBriefingGet("briefing.get", raw);
  }

  /**
   * The briefing's configuration echo, next fire time, last run, deadline-scan state and the
   * services behind each section (`briefing.status`). Read-only.
   */
  async briefingStatus(): Promise<BriefingStatusResult> {
    const raw = await this.ipc.call("briefing.status", {});
    return validateBriefingStatus("briefing.status", raw);
  }

  /**
   * The owner's queue of agent-proposed actions (`approvals.list`), oldest first, at most 200.
   * Needs a connection opened with `kind` `cli`, `ui` or `editor`: any other is refused with
   * `ERR_CAPTURE_FORBIDDEN_CLIENT`. **It writes:** before reading, the gateway expires every
   * proposal whose time has run out and writes an audit row for each. It reaches no model and runs
   * no proposal; approving or declining is not exposed here.
   */
  async approvalsList(): Promise<ApprovalsListResult> {
    const raw = await this.ipc.call("approvals.list", {});
    return validateApprovalsList("approvals.list", raw);
  }

  /**
   * One proposed action by id (`approvals.get`). Same declared-kind requirement and same expiry
   * sweep and audit write as {@link approvalsList}. An unknown id, or a capture that is not an
   * action, is refused (`ERR_CAPTURE_NOT_FOUND` / `ERR_CAPTURE_STATE`). The typed preview and the
   * target's current state are shown only when the owner approves, so they are not in the reply.
   */
  async approvalsGet(id: string): Promise<ApprovalsGetResult> {
    const raw = await this.ipc.call("approvals.get", { id });
    return validateApprovalsGet("approvals.get", raw);
  }

  /**
   * The registries the owner added (`registry.list`), from the gateway's own database. Fetches
   * nothing, reaches no model and writes nothing. `extensionCount` is always `null` here. The
   * built-in public registry is not listed. The namespace is refused over the LAN.
   */
  async registryList(): Promise<RegistryListResult> {
    const raw = await this.ipc.call("registry.list", {});
    return validateRegistryList("registry.list", raw);
  }

  /**
   * Search the registries' extensions by a substring of id, name or publisher (`registry.search`).
   * **It makes outbound fetches:** each registry's signed index is downloaded and verified (the
   * built-in public registry too, with `includeBuiltin`), recorded in the egress ledger and
   * refused under the air gap, and the fetched index's sequence is recorded on the gateway. A
   * registry that fails is reported in `errors` while the others still answer. No model is reached
   * and nothing is installed. `opts.timeoutMs` overrides the connection's request timeout for this
   * call (`0` disables it).
   */
  async registrySearch(
    params: RegistrySearchParams,
    opts: RegistryCallOptions = {},
  ): Promise<RegistrySearchResult> {
    const raw = await this.ipc.call(
      "registry.search",
      registrySearchWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateRegistrySearch("registry.search", raw);
  }

  /**
   * One extension's registry entry (`registry.info`): publisher, evidence, provenance and every
   * listed version. **It makes outbound fetches:** the signed index, the newest manifest and (unless
   * `liveness: false`) a liveness file, recorded in the egress ledger and refused under the air
   * gap. With `reportOnly: true` only the index is read and the reply is a
   * {@link RegistryInfoReportOnly}; otherwise a {@link RegistryInfoFull}. An unknown id or a
   * failing registry is refused with its `ERR_REGISTRY_*` text. `opts.timeoutMs` overrides the
   * connection's request timeout for this call (`0` disables it).
   */
  async registryInfo(
    params: RegistryInfoParams,
    opts: RegistryCallOptions = {},
  ): Promise<RegistryInfoResult> {
    const raw = await this.ipc.call(
      "registry.info",
      registryInfoWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateRegistryInfo("registry.info", raw, params.reportOnly === true);
  }

  /**
   * The owner's standing approval rules (`standing.list`), each with its current state. Read-only,
   * from the local database: no model, no connector call, nothing written, and no declared kind is
   * needed. Creating, resuming, pausing and revoking a rule are not exposed. The namespace is
   * refused over the LAN.
   */
  async standingList(): Promise<StandingListResult> {
    const raw = await this.ipc.call("standing.list", {});
    return validateStandingList("standing.list", raw);
  }

  /**
   * One standing rule by id (`standing.show`). Read-only. An id that is not `sr_` plus 16 hex
   * digits is refused with `ERR_STANDING_BAD_ID`, and an unknown one with `ERR_STANDING_NOT_FOUND`.
   */
  async standingShow(id: string): Promise<StandingShowResult> {
    const raw = await this.ipc.call("standing.show", { id });
    return validateStandingShow("standing.show", raw);
  }

  /**
   * The times standing rules let an action run (`standing.fires`), oldest first: every rule's, or
   * one rule's with `id`. Each fire carries its audit row, or `null` when none names it. Read-only.
   * A malformed or unknown `id` is refused as in {@link standingShow}.
   */
  async standingFires(params: StandingFiresParams = {}): Promise<StandingFiresResult> {
    const raw = await this.ipc.call("standing.fires", standingFiresWireParams(params));
    return validateStandingFires("standing.fires", raw);
  }

  /**
   * The open suggestions to create a rule (`standing.suggestions`), learned from approvals the
   * owner keeps giving; one whose workflow changed since is left out. Read-only. A suggestion
   * never creates or widens a rule.
   */
  async standingSuggestions(): Promise<StandingSuggestionsResult> {
    const raw = await this.ipc.call("standing.suggestions", {});
    return validateStandingSuggestions("standing.suggestions", raw);
  }

  /**
   * The owner's long-term episodic memories (`memory.list`), with the store's status, one page at a
   * time: `total` counts every retained memory, so page with `offset` until you have them all.
   * Needs a connection opened with `kind` `cli`, `ui` or `editor`: any other is refused with
   * `ERR_MEMORY_FORBIDDEN_CLIENT`. Read-only, from the local database: no model, nothing written;
   * `memory.forget` is not exposed. Refused with `ERR_MEMORY_UNAVAILABLE` on a demo gateway or one
   * without episodic memory. `limit` outside 1 to 500 or a negative `offset` is refused, not clamped.
   * The namespace is refused over the LAN.
   */
  async memoryList(params: MemoryListParams = {}): Promise<MemoryListResult> {
    const raw = await this.ipc.call("memory.list", memoryListWireParams(params));
    return validateMemoryList("memory.list", raw);
  }

  /**
   * The tribal-knowledge question clusters (`tribal.list`), newest `lastSeen` first: every
   * cluster, or those in one `status`. Read-only, from the local database: no model, no connector,
   * nothing written, no declared kind needed. Each row is a copy without the gateway's
   * `representativeVec` (the raw embedding). The namespace is refused over the LAN, and exists only
   * while `[tribal].enabled`: a gateway with it off answers `Method not found`.
   */
  async tribalList(params: TribalListParams = {}): Promise<TribalListResult> {
    const raw = await this.ipc.call("tribal.list", tribalListWireParams(params));
    return validateTribalList("tribal.list", raw);
  }

  /**
   * Why a product's or service's cost moved (`cost.why`): the period (default `14d`) against the
   * same number of days before it, per currency, with the deploys, flag changes and owners of up to
   * three of its services. A union on `empty`: with no cost line in either period it resolves only
   * the two windows (`empty: true`). Needs a connection opened with `kind` `cli`, `ui` or
   * `editor`: any other is refused with `ERR_COST_FORBIDDEN_CLIENT`. Reads the local index only: no
   * network, no model, nothing written. An unknown target is refused (`-32602`), naming the known
   * products and services. The namespace is refused over the LAN.
   */
  async costWhy(params: CostWhyParams): Promise<CostWhyResult> {
    const raw = await this.ipc.call("cost.why", costWhyWireParams(params));
    return validateCostWhy("cost.why", raw);
  }

  /**
   * Create a signed share of a session (`share.create`): its transcript (default) or its tool-call
   * recipe, redacted (plus any `redact` literals), then put to the owner for consent. **It writes
   * and delivers:** once approved the gateway signs and persists the share and hands it to the sink
   * — a `file` sink writes it to the given path on the gateway's machine (YAML for a recipe or a
   * `.yaml` path), an `http` sink POSTs it to the config-pinned `[share.http_sink]` URL, a `peer`
   * sink sends it to a federation peer. A denied or unanswered consent **resolves**
   * `{ status: "rejected" }` (nothing signed or persisted) rather than throwing. `delivered` is
   * present only for a `peer` sink. The sink runs after consent, signing and persisting, so an
   * unconfigured `http` sink (`ERR_SHARE_HTTP_SINK_UNCONFIGURED`), a failed POST or a failed file
   * write throws with the share already stored. Any error here — including an `IpcResponseError`
   * for a `status` other than `ok`/`rejected`, deliberately not kept as a string — does NOT mean
   * nothing was created: check {@link shareList} before retrying. Since Nimbus#2483 it needs a
   * declared kind (`cli`, `ui` or `editor`; otherwise `ERR_SHARE_FORBIDDEN_CLIENT`), a `file`
   * sink's path must be absolute on the gateway's machine, and the consent request
   * (`share.approvalRequest`) comes to this connection: answer it through
   * {@link subscribeShareApprovalRequest} and {@link shareApprovalRespond}, matching it to this
   * call as `src/share.ts` describes. Refused over the LAN. The call waits on the consent, up to
   * 120 s: pass `{ timeoutMs }` above 120,000, or `0` to disable the timeout, since the default
   * 30 s gives up while the prompt is still open and an approval after that still signs, persists
   * and delivers. `expiresMs` of `0` or less means no expiry.
   */
  async shareCreate(
    params: ShareCreateParams,
    opts: ShareCallOptions = {},
  ): Promise<ShareCreateResult> {
    const raw = await this.ipc.call(
      "share.create",
      shareCreateWireParams(params),
      shareCallOptions(opts),
    );
    return validateShareCreate("share.create", raw);
  }

  /**
   * The shares this gateway created (`share.list`), newest first, at most 100; expired ones only
   * with `includeExpired`. Read-only, from the local database.
   */
  async shareList(params: ShareListParams = {}): Promise<ShareListResult> {
    const raw = await this.ipc.call(
      "share.list",
      params.includeExpired === undefined ? {} : { includeExpired: params.includeExpired },
    );
    return validateShareList("share.list", raw);
  }

  /**
   * Shares received from federation peers (`share.inbox`), newest first: the newest 200, or every
   * one with `all`. Inert artifacts; read-only, from the local database. These rows are peer data
   * and no RPC deletes one, so a row that fails validation does not fail the call: it is reported in
   * `invalid` (`{ id, error, raw }`, always present), never dropped.
   */
  async shareInbox(params: ShareInboxParams = {}): Promise<ShareInboxResult> {
    const raw = await this.ipc.call(
      "share.inbox",
      params.all === undefined ? {} : { all: params.all },
    );
    return validateShareInbox("share.inbox", raw);
  }

  /**
   * One created share by content hash (`share.get`); `{ share: null }` when none has it.
   * Read-only.
   */
  async shareGet(contentHash: string): Promise<ShareGetResult> {
    const raw = await this.ipc.call("share.get", { contentHash });
    return validateShareGet("share.get", raw);
  }

  /**
   * The share signing public key (`share.pubkey`), base64. **It writes on its first call:** the
   * gateway creates the Ed25519 keypair and stores it in the Vault. The private key never leaves it.
   */
  async sharePubkey(): Promise<SharePubkeyResult> {
    const raw = await this.ipc.call("share.pubkey", {});
    return validateSharePubkey("share.pubkey", raw);
  }

  /**
   * Verify a share file (`share.verify`): its signature, content hash and expiry, with its declared
   * origin and an advisory forwarding check. **It reaches outward:** `input` is a URL the gateway
   * fetches (SSRF-safe) or a path on the gateway's machine it reads; `bytesB64` sends the bytes
   * instead. Bytes that are not a share resolve a not-ok report rather than throwing. Pass
   * `{ timeoutMs }` to bound a slow fetch (`0` disables the timeout).
   */
  async shareVerify(
    params: ShareVerifyParams,
    opts: ShareCallOptions = {},
  ): Promise<ShareVerifyResult> {
    const raw = await this.ipc.call(
      "share.verify",
      shareSourceWireParams(params),
      shareCallOptions(opts),
    );
    return validateShareVerify("share.verify", raw);
  }

  /**
   * Replay a share (`share.replay`): verify it, then re-run its read-only tool calls locally and
   * compare each step with the original. **It reaches outward:** the steps run against the owner's
   * credentialed connectors (at most 256; tools outside the read-only allowlist are skipped), and
   * `input` is fetched or read as in {@link shareVerify}. A share that fails verification is refused
   * (`ERR_UNVERIFIED_SHARE`) unless `allowUnsigned`. Pass `{ timeoutMs }` to bound it (`0`
   * disables the timeout).
   */
  async shareReplay(
    params: ShareReplayParams,
    opts: ShareCallOptions = {},
  ): Promise<ShareReplayResult> {
    const raw = await this.ipc.call(
      "share.replay",
      shareSourceWireParams(params),
      shareCallOptions(opts),
    );
    return validateShareReplay("share.replay", raw);
  }

  /**
   * Delete the expired share records (`share.prune`). **It writes.** Resolves how many were
   * removed. Refused over the LAN, and since Nimbus#2483 to any connection kind but `cli` and `ui`
   * (`ERR_SHARE_FORBIDDEN_CLIENT`).
   */
  async sharePrune(): Promise<SharePruneResult> {
    const raw = await this.ipc.call("share.prune", {});
    return validateSharePrune("share.prune", raw);
  }

  /**
   * Answer a share consent request (`share.approvalRespond`). **Approving lets the gateway sign,
   * persist and deliver the share.** Only `approved: true` approves. Since Nimbus#2483 a `cli` or
   * `ui` connection may answer any request and an `editor` only one its own connection raised;
   * `{ matched: false }` means no such pending request or one this connection may not answer. Any
   * other kind is refused with `ERR_SHARE_FORBIDDEN_CLIENT`. An older Gateway lets any connection
   * answer any request: answer only a request tied to a `shareCreate` this connection started.
   */
  async shareApprovalRespond(
    params: ShareApprovalRespondParams,
  ): Promise<ShareApprovalRespondResult> {
    const raw = await this.ipc.call(
      "share.approvalRespond",
      shareApprovalRespondWireParams(params),
    );
    return validateShareApprovalRespond("share.approvalRespond", raw);
  }

  /**
   * Observe the share consent requests the gateway sends this connection
   * (`share.approvalRequest`): one per {@link shareCreate} this connection started, and on a `cli`
   * connection also federation forwards and desktop creates. A malformed request is dropped, and
   * so is one with no `destination` (a pre-#2483 Gateway, which broadcast every request to every
   * connection). Match a request to the create it belongs to before answering: see `src/share.ts`.
   * `preview` is the redacted body, third-party text.
   */
  subscribeShareApprovalRequest(handler: (req: ShareApprovalRequest) => void): {
    dispose(): void;
  } {
    const onRequest = (params: unknown): void => {
      const req = readShareApprovalRequest(params);
      if (req !== null) handler(req);
    };
    this.ipc.onNotification("share.approvalRequest", onRequest);
    return {
      dispose: () => {
        this.ipc.offNotification("share.approvalRequest", onRequest);
      },
    };
  }

  /**
   * One person record by id (`people.get`), from the local index. Read-only: no model, no
   * connector call. Resolves `null` (the gateway's bare `null`, not a wrapper object) when no
   * person has the id.
   */
  async peopleGet(id: string): Promise<PeopleGetResult> {
    const raw = await this.ipc.call("people.get", { id });
    return validatePeopleGet("people.get", raw);
  }

  /**
   * Start a secret scan of the local index (`security.scan`) and follow it to its end. Resolves a
   * {@link SecurityScanHandle} once the gateway names the job: `done` settles on the job's own
   * `security.scanDone` / `scanError` event (events for other jobs are ignored) or rejects when the
   * connection closes first, and `cancel()` asks the gateway to stop it. **Writes one audit row**
   * (`security.scan_completed`) when the scan finishes. No model is reached and nothing leaves the
   * machine. At gateway 12.7.4 the scan runs synchronously, so the `{ jobId }` reply arrives only
   * after the whole scan: an unfiltered scan of a large index can outlast the connection's default
   * 30 s timeout, after which the caller has no `jobId` to cancel. Pass `service` and/or a larger
   * {@link SecurityScanOptions.timeoutMs} (`0` disables it; it bounds only that reply).
   */
  securityScan(
    params: SecurityScanParams = {},
    opts: SecurityScanOptions = {},
  ): Promise<SecurityScanHandle> {
    return createSecurityScan(this.ipc, params, opts);
  }

  /**
   * Observe the egress ledger moving (`gateway.event` of kind `egress.appended`). The event names
   * the new head, not the new rows: read them with {@link NimbusClient.egressList}. A malformed
   * event is dropped.
   */
  subscribeEgressAppended(handler: (ev: EgressAppended) => void): { dispose(): void } {
    const onEvent = (params: unknown): void => {
      const ev = readEgressAppended(params);
      if (ev !== null) handler(ev);
    };
    this.ipc.onNotification(GATEWAY_EVENT_METHOD, onEvent);
    return {
      dispose: () => {
        this.ipc.offNotification(GATEWAY_EVENT_METHOD, onEvent);
      },
    };
  }

  /** Egress ledger head hash + row count (read-only). */
  async egressHead(): Promise<EgressHead> {
    return validateEgressHead("egress.head", await this.ipc.call("egress.head"));
  }

  /** List egress-ledger rows, optionally windowed and clamped (read-only). */
  async egressList(params: EgressListParams = {}): Promise<EgressListResult> {
    const raw = await this.ipc.call("egress.list", {
      since: params.since,
      until: params.until,
      limit: params.limit,
    });
    return validateEgressList("egress.list", raw);
  }

  /** Offline, timing-safe verify of the whole egress chain (read-only). */
  async egressVerify(): Promise<EgressVerifyResult> {
    return validateEgressVerify("egress.verify", await this.ipc.call("egress.verify"));
  }

  /**
   * Prove what left the machine in a window: the rows, the per-class coverage,
   * a whole-ledger verify, and — when `sign` is set — a signed receipt.
   */
  async egressProveWindow(params: EgressProveWindowParams = {}): Promise<EgressProveWindowResult> {
    const raw = await this.ipc.call("egress.proveWindow", {
      since: params.since,
      until: params.until,
      sign: params.sign,
    });
    return validateEgressProveWindow("egress.proveWindow", raw);
  }

  /**
   * Reply to a pending HITL request delivered via {@link NimbusClient.subscribeHitl}.
   * `requestId` must match the one on the `HitlRequest`; the Gateway rejects
   * unknown, foreign (another client's), or already-answered request ids.
   */
  async consentRespond(params: ConsentRespondParams): Promise<{ ok: boolean }> {
    const { typed, answerSource } = params;
    if (
      answerSource !== undefined &&
      !(CONSENT_ANSWER_SOURCES as readonly unknown[]).includes(answerSource)
    ) {
      // A JS caller can bypass the type; the Gateway would treat this as a denial, so fail loudly.
      throw new TypeError(
        `consentRespond: answerSource must be one of ${CONSENT_ANSWER_SOURCES.join(", ")}`,
      );
    }
    const raw = await this.ipc.call("consent.respond", {
      requestId: params.requestId,
      approved: params.approved,
      ...(typed === undefined ? {} : { typed }),
      ...(answerSource === undefined ? {} : { answerSource }),
    });
    return validateOk("consent.respond", raw);
  }

  /**
   * Liveness + version probe. Pass `includeDrift: true` to also get local-index
   * drift hints. See {@link GatewayPingResult} for which fields are guaranteed.
   */
  async gatewayPing(params: { includeDrift?: boolean } = {}): Promise<GatewayPingResult> {
    const raw = await this.ipc.call("gateway.ping", { includeDrift: params.includeDrift });
    return validateGatewayPing("gateway.ping", raw);
  }

  /** Gateway build identity: version, commit, build id, and uptime. */
  async diagGetVersion(): Promise<DiagVersion> {
    return validateDiagVersion("diag.getVersion", await this.ipc.call("diag.getVersion"));
  }

  /** Index size, per-service item counts, embedding coverage, and query latency percentiles. */
  async indexMetrics(): Promise<IndexMetrics> {
    return validateIndexMetrics("index.metrics", await this.ipc.call("index.metrics"));
  }

  /** Aggregated observability snapshot: connector health, index metrics, HITL/watcher/sandbox state. */
  async diagSnapshot(): Promise<DiagSnapshot> {
    return validateDiagSnapshot("diag.snapshot", await this.ipc.call("diag.snapshot"));
  }

  /**
   * Full policy/peers/connectors/namespaces/audit/hitl/identity snapshot.
   *
   * `admin.status` is only registered when the Gateway was started with
   * `statusReaders` wired (Phase 6 Team builds and later). On a Gateway
   * without it, the call rejects with a plain JSON-RPC "Method not found"
   * error rather than resolving — there is no separate "unsupported" return
   * value, so callers that want to treat this as optional should catch and
   * inspect the rejection.
   */
  async adminStatus(): Promise<GatewayStatus> {
    return validateGatewayStatus("admin.status", await this.ipc.call("admin.status"));
  }

  /** List every registered connector's sync status, or one when `serviceId` is passed (read-only). */
  async connectorListStatus(params: { serviceId?: string } = {}): Promise<ConnectorSyncStatus[]> {
    const raw = await this.ipc.call("connector.listStatus", { serviceId: params.serviceId });
    return validateConnectorSyncStatusList("connector.listStatus", raw);
  }

  /** One connector's sync status, optionally with its last 15 sync-telemetry rows (read-only). */
  async connectorStatus(params: ConnectorStatusParams): Promise<ConnectorStatusResult> {
    const raw = await this.ipc.call("connector.status", {
      serviceId: params.serviceId,
      includeStats: params.includeStats,
    });
    return validateConnectorStatusResult("connector.status", raw);
  }

  /** A connector's health-state transition history (read-only). */
  async connectorHealthHistory(
    params: ConnectorHealthHistoryParams,
  ): Promise<ConnectorHealthHistoryEntry[]> {
    const raw = await this.ipc.call("connector.healthHistory", {
      service: params.service,
      limit: params.limit,
    });
    return validateConnectorHealthHistory("connector.healthHistory", raw);
  }

  /** Pause a registered connector's scheduled sync (mutates state; not HITL-gated). */
  async connectorPause(params: ConnectorServiceParams): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("connector.pause", { serviceId: params.serviceId });
    return validateOk("connector.pause", raw);
  }

  /** Resume a paused connector's scheduled sync (mutates state; not HITL-gated). */
  async connectorResume(params: ConnectorServiceParams): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("connector.resume", { serviceId: params.serviceId });
    return validateOk("connector.resume", raw);
  }

  /** Change a connector's sync interval (mutates state; not HITL-gated). */
  async connectorSetInterval(params: ConnectorSetIntervalParams): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("connector.setInterval", {
      serviceId: params.serviceId,
      intervalMs: params.intervalMs,
    });
    return validateOk("connector.setInterval", raw);
  }

  /**
   * Update a connector's interval / depth / enabled state in one call
   * (mutates state; not HITL-gated). Only the fields you pass are changed.
   */
  async connectorSetConfig(params: ConnectorSetConfigParams): Promise<ConnectorSetConfigResult> {
    const raw = await this.ipc.call("connector.setConfig", {
      serviceId: params.serviceId,
      intervalMs: params.intervalMs,
      depth: params.depth,
      enabled: params.enabled,
    });
    return validateConnectorSetConfig("connector.setConfig", raw);
  }

  /** Force an immediate sync, optionally clearing the cursor for a full re-sync (mutates state; not HITL-gated). */
  async connectorSync(params: ConnectorSyncParams): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("connector.sync", {
      serviceId: params.serviceId,
      full: params.full,
    });
    return validateOk("connector.sync", raw);
  }

  /**
   * Authenticate a connector (PAT, OAuth PKCE, or bespoke credentials
   * depending on `serviceId` — see {@link ConnectorAuthParams}). Mutates
   * state (writes Vault secrets); not HITL-gated.
   */
  async connectorAuth(params: ConnectorAuthParams): Promise<ConnectorAuthResult> {
    const raw = await this.ipc.call("connector.auth", params);
    return validateConnectorAuth("connector.auth", raw);
  }

  /**
   * Register a user-defined MCP connector. **HITL-gated (I2)**: this call
   * blocks until the owner answers the `agent.hitlBatch` consent request the
   * Gateway raises for it — see {@link NimbusClient.subscribeHitl} and
   * {@link NimbusClient.consentRespond}. The resolved shape differs by
   * outcome; see {@link ConnectorAddMcpResult}.
   */
  async connectorAddMcp(params: ConnectorAddMcpParams): Promise<ConnectorAddMcpResult> {
    const raw = await this.ipc.call("connector.addMcp", {
      serviceId: params.serviceId,
      commandLine: params.commandLine,
    });
    return validateConnectorAddMcp("connector.addMcp", raw);
  }

  /**
   * Remove a connector: unregisters it from the scheduler, deletes its
   * indexed items, and clears its Vault secrets. **HITL-gated (I2)** — shares
   * the blocking + dual-shape contract documented on {@link connectorAddMcp};
   * see {@link ConnectorRemoveResult}.
   */
  async connectorRemove(params: ConnectorRemoveParams): Promise<ConnectorRemoveResult> {
    const raw = await this.ipc.call("connector.remove", {
      serviceId: params.serviceId,
      // The Gateway's consent-prompt payload for this action reads `service`
      // (not `serviceId`) for display — send both so the HITL prompt names
      // the right connector.
      service: params.serviceId,
    });
    return validateConnectorRemove("connector.remove", raw);
  }

  /**
   * Re-index a connector at a given depth. Only `depth: "full"` is HITL-gated
   * (I2); unlike {@link connectorAddMcp}/{@link connectorRemove}, a denial
   * here REJECTS the promise rather than resolving to a {@link GatedRejection}.
   */
  // Mutates state: re-reads and rewrites the local index for the service.
  async connectorReindex(params: ConnectorReindexParams): Promise<ConnectorReindexResult> {
    const raw = await this.ipc.call("connector.reindex", {
      service: params.service,
      depth: params.depth,
    });
    return validateConnectorReindex("connector.reindex", raw);
  }

  /** List every saved workflow (read-only). */
  async workflowList(): Promise<WorkflowListResult> {
    return validateWorkflowList("workflow.list", await this.ipc.call("workflow.list"));
  }

  /**
   * Every scheduled workflow (`workflow.scheduleList`, read-only): its expression and zone, next
   * and last fire, the newest run's status and, for a run stopped waiting for the owner, its id
   * and step (`nimbus workflow resume <id>` continues it). Setting or clearing a schedule is not
   * typed here.
   */
  async workflowScheduleList(): Promise<WorkflowScheduleListResult> {
    const raw = await this.ipc.call("workflow.scheduleList", {});
    return validateWorkflowScheduleList("workflow.scheduleList", raw);
  }

  /** Create or update (upsert by `name`) a saved workflow. */
  async workflowSave(params: WorkflowSaveParams): Promise<{ id: string }> {
    const raw = await this.ipc.call("workflow.save", {
      name: params.name,
      description: params.description,
      stepsJson: params.stepsJson,
    });
    return validateWorkflowSave("workflow.save", raw);
  }

  /** Delete a saved workflow by name. */
  async workflowDelete(params: WorkflowDeleteParams): Promise<{ ok: boolean }> {
    const raw = await this.ipc.call("workflow.delete", { name: params.name });
    return validateOk("workflow.delete", raw);
  }

  /** A workflow's historical run log, most recent first (read-only). */
  async workflowListRuns(params: WorkflowListRunsParams): Promise<WorkflowListRunsResult> {
    const raw = await this.ipc.call("workflow.listRuns", {
      workflowName: params.workflowName,
      limit: params.limit,
    });
    return validateWorkflowListRuns("workflow.listRuns", raw);
  }

  /**
   * Run a saved workflow to completion. An ORDINARY promise call — NOT a
   * stream; see {@link WorkflowRunParams} for the `stream` caveat.
   */
  async workflowRun(params: WorkflowRunParams): Promise<WorkflowRunResult> {
    const raw = await this.ipc.call("workflow.run", workflowRunWireParams(params));
    return validateWorkflowRun("workflow.run", raw);
  }

  /**
   * Run a saved workflow and observe its per-step output as it happens.
   *
   * `stream: true` is set for you. Iterate for `chunk` events and a terminal
   * `done`/`error`, or just `await handle.result` for the same value
   * {@link NimbusClient.workflowRun} resolves.
   *
   * The handle mints its own `streamId` and filters `agent.chunk` by it, so
   * several runs — and a concurrent streaming `ask` — can share one connection.
   * Against a Gateway that predates chunk tagging the chunks arrive untagged
   * and the handle accepts them all, which restores the old one-at-a-time
   * caveat for that Gateway only. See {@link WorkflowRunStreamHandle}.
   */
  workflowRunStream(params: WorkflowRunStreamParams): WorkflowRunStreamHandle {
    return createWorkflowRunStream(this.ipc, params, validateWorkflowRun);
  }

  /**
   * Cancel a running workflow by the `streamId` it was started with.
   *
   * CANCELLATION TAKES EFFECT AT THE NEXT STEP BOUNDARY. The step already in
   * flight runs to completion, so a workflow whose current step is a long model
   * call will NOT stop early. The run then finalises with
   * {@link WorkflowRunResult.status} `"cancelled"`.
   *
   * Ids are scoped to this connection's client: one client can never cancel
   * another's run, and {@link NimbusClient.cancelStream} cannot reach a
   * workflow at all. `{ cancelled: false }` means no live run of yours held
   * that id.
   */
  async workflowCancel(params: WorkflowCancelParams): Promise<WorkflowCancelResult> {
    const raw = await this.ipc.call("workflow.cancel", { streamId: params.streamId });
    return validateWorkflowCancel("workflow.cancel", raw);
  }

  async close(): Promise<void> {
    // `disconnect()` fails pending calls but runs no close handler, so the agent brief waits —
    // which are not calls — are failed here, with the transport's own message.
    const waits = [...this.pendingBriefWaits];
    this.pendingBriefWaits.clear();
    await this.ipc.disconnect();
    for (const fail of waits) fail(new Error("IPC disconnected"));
  }
}
