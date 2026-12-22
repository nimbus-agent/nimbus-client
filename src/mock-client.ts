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
  OncallBrief,
  OwnershipBrief,
  PreflightBrief,
  PremortemBrief,
  StandupBrief,
  WhyBrief,
  WhyPeek,
} from "@nimbus-dev/sdk";

import type {
  AgentBriefEvent,
  CatchupParams,
  ChangelogParams,
  ConflictsParams,
  DecisionsParams,
  ExcellenceParams,
  ExpertParams,
  GhostParams,
  GlossaryParams,
  HuddleParams,
  ImpactParams,
  JanitorParams,
  NegotiateParams,
  OncallParams,
  OwnershipParams,
  PreflightParams,
  PremortemParams,
  StandupParams,
  SupportedAgentName,
  WhyParams,
} from "./agents.js";
import type { ApprovalsGetResult, ApprovalsListResult } from "./approvals.js";
import type {
  BriefingGetResult,
  BriefingLatestResult,
  BriefingListParams,
  BriefingListResult,
  BriefingStatusResult,
} from "./briefing.js";
import type { ConsentHistoryPage, ConsentHistoryParams } from "./consent-history.js";
import type { CostWhyParams, CostWhyResult } from "./cost.js";
import type { EgressAppended } from "./egress-feed.js";
import type { FlagsListParams, FlagsListResult, FlagsShowResult } from "./flags.js";
import type { IacDriftLatestResult } from "./iac.js";
import type {
  IncidentAdvisoryResult,
  IncidentDebtOptions,
  IncidentDebtParams,
  IncidentDebtResult,
  IncidentFindingsParams,
  IncidentFindingsResult,
  IncidentGetResult,
  IncidentListParams,
  IncidentListResult,
  IncidentProposalsParams,
  IncidentProposalsResult,
  IncidentTimelineParams,
  IncidentTimelineResult,
} from "./incident.js";
import type {
  ItemsFetchResult,
  ItemsResolveRefParams,
  ItemsResolveRefResult,
  ItemsResolveUrlResult,
  ItemsReviewsResult,
} from "./items.js";
import type { MemoryListParams, MemoryListResult } from "./memory.js";
import type {
  AuditSummary,
  AuditToolCallsParams,
  AuditToolCallsResult,
  AuditVerifyParams,
  AuditVerifyResult,
  ConnectorAddMcpParams,
  ConnectorAddMcpResult,
  ConnectorAuthParams,
  ConnectorAuthResult,
  ConnectorConfigChanged,
  ConnectorHealthHistoryEntry,
  ConnectorHealthHistoryParams,
  ConnectorReindexParams,
  ConnectorReindexResult,
  ConnectorRemoveParams,
  ConnectorRemoveResult,
  ConnectorServiceParams,
  ConnectorSetConfigParams,
  ConnectorSetConfigResult,
  ConnectorSetIntervalParams,
  ConnectorStatusParams,
  ConnectorStatusResult,
  ConnectorSyncParams,
  ConnectorSyncStatus,
  ConsentRespondParams,
  DeclaredClientKind,
  DeployPreflightParams,
  DeployPreflightResult,
  DiagSnapshot,
  DiagVersion,
  DoraMetricsResult,
  EgressHead,
  EgressListParams,
  EgressListResult,
  EgressProveWindowParams,
  EgressProveWindowResult,
  EgressRow,
  EgressVerifyResult,
  GatewayPingResult,
  GatewayStatus,
  IndexedItem,
  IndexMetrics,
  MetricsDoraParams,
  NimbusClientLike,
  QueryItemsParams,
  QueryItemsResult,
  RankedSearchItem,
  RankedSearchParams,
  RankedSearchWithRetrieval,
  SearchRetrieval,
  SessionAppendParams,
  SessionClearParams,
  SessionClearResult,
  SessionListResult,
  SessionRecallParams,
  SessionRecallResult,
  SessionSetPinnedParams,
  SessionSetPinnedResult,
  SessionSetTitleParams,
  SessionSetTitleResult,
  SessionTranscript,
  WorkflowCancelParams,
  WorkflowCancelResult,
  WorkflowDeleteParams,
  WorkflowListResult,
  WorkflowListRunsParams,
  WorkflowListRunsResult,
  WorkflowRunParams,
  WorkflowRunResult,
  WorkflowSaveParams,
  WorkflowScheduleListResult,
} from "./nimbus-client.js";
import { NO_EGRESS_COVERAGE } from "./nimbus-client.js";
import type {
  OncallHandoffParams,
  OncallHandoffResult,
  OncallNowParams,
  OncallNowResult,
} from "./oncall.js";
import type { PeopleGetResult } from "./people.js";
import type { PrreviewRunParams, PrreviewRunResult } from "./prreview.js";
import type {
  RegistryCallOptions,
  RegistryInfoParams,
  RegistryInfoResult,
  RegistryListResult,
  RegistrySearchParams,
  RegistrySearchResult,
} from "./registry.js";
import type {
  SecurityScanHandle,
  SecurityScanOptions,
  SecurityScanOutcome,
  SecurityScanParams,
} from "./security-scan.js";
import type { ServicesListParams, ServicesListResult, ServicesShowResult } from "./services.js";
import type {
  ShareApprovalRequest,
  ShareApprovalRespondParams,
  ShareApprovalRespondResult,
  ShareCallOptions,
  ShareCreateParams,
  ShareCreateResult,
  ShareGetResult,
  ShareInboxParams,
  ShareInboxResult,
  ShareListParams,
  ShareListResult,
  SharePruneResult,
  SharePubkeyResult,
  ShareReplayParams,
  ShareReplayResult,
  ShareVerifyParams,
  ShareVerifyResult,
} from "./share.js";
import type {
  StandingFiresParams,
  StandingFiresResult,
  StandingListResult,
  StandingShowResult,
  StandingSuggestionsResult,
} from "./standing.js";
import type {
  AskStreamHandle,
  AskStreamOptions,
  HitlRequest,
  StreamEvent,
  WorkflowRunEvent,
  WorkflowRunStreamHandle,
  WorkflowRunStreamParams,
} from "./stream-events.js";
import type { TourPlanOptions, TourPlanParams, TourPlanResult } from "./tour.js";
import type { TribalListParams, TribalListResult } from "./tribal.js";

export type MockClientFixtures = {
  items?: IndexedItem[];
  rankedItems?: RankedSearchItem[];
  /** The `retrieval` block `searchRankedWithRetrieval` reports. Default: a complete vector-ranked search. */
  rankedRetrieval?: SearchRetrieval | null;
  /** The notes `searchRankedWithRetrieval` reports. Default: none. */
  rankedNotes?: string[];
  streamTokens?: string[];
  reply?: string;
  sqlRows?: Record<string, unknown>[];
  auditVerify?: AuditVerifyResult;
  auditSummary?: AuditSummary;
  auditToolCalls?: AuditToolCallsResult;
  egressHead?: EgressHead;
  egressRows?: EgressRow[];
  egressVerify?: EgressVerifyResult;
  egressProveWindow?: EgressProveWindowResult;
  gatewayPing?: GatewayPingResult;
  diagVersion?: DiagVersion;
  indexMetrics?: IndexMetrics;
  diagSnapshot?: DiagSnapshot;
  adminStatus?: GatewayStatus;
  sessionRecall?: SessionRecallResult;
  sessionList?: SessionListResult;
  /** Default: an empty last page. */
  consentHistory?: ConsentHistoryPage;
  /** Default: `{ found: false, reason: "not_indexed", service: null, fetchable: false }`. */
  itemsResolveUrl?: ItemsResolveUrlResult;
  /** Default: `{ found: false }`. */
  itemsResolveRef?: ItemsResolveRefResult;
  /** Default: `{ status: "unsupported_url" }`. */
  itemsFetch?: ItemsFetchResult;
  /** Default: `{ found: false }`. */
  itemsReviews?: ItemsReviewsResult;
  /** Default: no services. */
  servicesList?: ServicesListResult;
  /** Default: `{ service: null }`. */
  servicesShow?: ServicesShowResult;
  /** Default: no flags, an all-zero report and `staleAfterDays: 90`. */
  flagsList?: FlagsListResult;
  /** Default: `{ flag: null }`. */
  flagsShow?: FlagsShowResult;
  /** Default: an empty brief for the given URL (no history, no reviews, no size) and empty Markdown. */
  prreviewRun?: PrreviewRunResult;
  /** Default: `{ findings: [] }` (no check has run). */
  iacDriftLatest?: IacDriftLatestResult;
  /** Default: `no_data` with no records and no sources. */
  incidentList?: IncidentListResult;
  /** Default: `{ record: null, reason: "no_item" }`. */
  incidentGet?: IncidentGetResult;
  /** Default: record `mock`, version 1, no events or notes. */
  incidentTimeline?: IncidentTimelineResult;
  /** Default: no findings. */
  incidentFindings?: IncidentFindingsResult;
  /** Default: record `mock`, version 1, advisory off, nothing proposed. */
  incidentProposals?: IncidentProposalsResult;
  /** Default: advisory off. */
  incidentAdvisory?: IncidentAdvisoryResult;
  /** Default: `no_incidents` over the gateway's default window, nothing found. */
  incidentDebt?: IncidentDebtResult;
  /** Default: `no_data` with no shifts. */
  oncallNow?: OncallNowResult;
  /** Default: an `ok` handoff over a 12-hour window with every section empty, no `records`. */
  oncallHandoff?: OncallHandoffResult;
  /** Default: no proposals. */
  approvalsList?: ApprovalsListResult;
  /** Default: an expired action proposal carrying the requested id, no input lines. */
  approvalsGet?: ApprovalsGetResult;
  /** Default: no rules. */
  standingList?: StandingListResult;
  /** Default: a live rule carrying the requested id, with an empty scope and no window. */
  standingShow?: StandingShowResult;
  /** Default: no fires. */
  standingFires?: StandingFiresResult;
  /** Default: no suggestions. */
  standingSuggestions?: StandingSuggestionsResult;
  /** Default: episodic memory off, nothing retained. */
  memoryList?: MemoryListResult;
  /** Default: no clusters. */
  tribalList?: TribalListResult;
  /** Default: the empty arm, both windows on 1970-01-01. */
  costWhy?: CostWhyResult;
  /** Default: rejected (nothing created). */
  shareCreate?: ShareCreateResult;
  /** Default: no shares. */
  shareList?: ShareListResult;
  /** Default: an empty inbox. */
  shareInbox?: ShareInboxResult;
  /** Default: no share has the hash. */
  shareGet?: ShareGetResult;
  /** Default: an empty key. */
  sharePubkey?: SharePubkeyResult;
  /** Default: not a share file. */
  shareVerify?: ShareVerifyResult;
  /** Default: a verified share with no steps. */
  shareReplay?: ShareReplayResult;
  /** Default: nothing removed. */
  sharePrune?: SharePruneResult;
  /** Default: matched. */
  shareApprovalRespond?: ShareApprovalRespondResult;
  /** Default: no registries. */
  registryList?: RegistryListResult;
  /** Default: no results and no errors. */
  registrySearch?: RegistrySearchResult;
  /** Default: with `reportOnly`, the requested id with no report URL; otherwise a bare entry for that id with no versions. */
  registryInfo?: RegistryInfoResult;
  /** Default: an empty plan. */
  tourPlan?: TourPlanResult;
  /** Default: `{ run: null }`. */
  briefingLatest?: BriefingLatestResult;
  /** Default: no runs. */
  briefingList?: BriefingListResult;
  /** Default: an empty manual `ok` run carrying the requested id. */
  briefingGet?: BriefingGetResult;
  /** Default: briefing disabled, nothing scheduled, no runs or sources. */
  briefingStatus?: BriefingStatusResult;
  /** Default: `null` (no such person). */
  peopleGet?: PeopleGetResult;
  /**
   * What {@link MockClient.securityScan}'s `done` resolves. Default: zero items and zero findings
   * under `jobId: "mock-scan"`, with `cancelled` absent.
   */
  securityScanOutcome?: SecurityScanOutcome;
  /** The kind {@link MockClient.declaredKind} reports. Default: `undefined` (undeclared). */
  declaredKind?: DeclaredClientKind;
  metricsDora?: DoraMetricsResult;
  deployPreflight?: DeployPreflightResult;
  connectorSyncStatuses?: ConnectorSyncStatus[];
  connectorStatus?: ConnectorStatusResult;
  connectorHealthHistory?: ConnectorHealthHistoryEntry[];
  connectorSetConfig?: ConnectorSetConfigResult;
  connectorAuth?: ConnectorAuthResult;
  connectorAddMcp?: ConnectorAddMcpResult;
  connectorRemove?: ConnectorRemoveResult;
  connectorReindex?: ConnectorReindexResult;
  workflowList?: WorkflowListResult;
  /** Default: no schedules. */
  workflowScheduleList?: WorkflowScheduleListResult;
  workflowListRuns?: WorkflowListRunsResult;
  workflowRun?: WorkflowRunResult;
  /** Chunks replayed by {@link MockClient.workflowRunStream} before its `done` event. */
  workflowRunChunks?: string[];
  /** Answer for {@link MockClient.workflowCancel} and a stream handle's `cancel()`. */
  workflowCancel?: WorkflowCancelResult;
  agentBriefs?: Partial<{
    expert: ExpertBrief;
    impact: ImpactBrief;
    catchup: CatchupBrief;
    ghost: GhostBrief;
    conflicts: ConflictBrief;
    huddle: HuddleBrief;
    janitor: JanitorBrief;
    preflight: PreflightBrief;
    why: WhyBrief;
    ownership: OwnershipBrief;
    decisions: DecisionsBrief;
    glossary: GlossaryBrief;
    changelog: ChangelogBrief;
    premortem: PremortemBrief;
    oncall: OncallBrief;
    standup: StandupBrief;
    negotiate: NegotiateBrief;
    excellence: ExcellenceBrief;
  }>;
  whyPeek?: WhyPeek;
};

/**
 * In-memory stub for scripts/tests without a running Gateway.
 * Implements {@link NimbusClientLike}, so it stays in sync with the real client.
 */
export class MockClient implements NimbusClientLike {
  private readonly fixtures: MockClientFixtures;
  private readonly shareApprovalHandlers = new Set<(req: ShareApprovalRequest) => void>();

  constructor(fixtures: MockClientFixtures = {}) {
    this.fixtures = fixtures;
  }

  agentInvoke(
    _input: string,
    _options?: { stream?: boolean; sessionId?: string; agent?: string; timeoutMs?: number },
  ): Promise<{ reply?: string } & Record<string, unknown>> {
    return Promise.resolve({ reply: this.fixtures.reply ?? "[MockClient] agent.invoke" });
  }

  askStream(_input: string, _opts?: AskStreamOptions): AskStreamHandle {
    const tokens = this.fixtures.streamTokens ?? ["mock", " token"];
    const reply = this.fixtures.reply ?? tokens.join("");
    let i = 0;
    let cancelled = false;
    const nextResult = (): IteratorResult<StreamEvent> => {
      if (cancelled) return { value: undefined, done: true };
      if (i < tokens.length) {
        const text = tokens[i] as string;
        i += 1;
        return { value: { type: "token", text }, done: false };
      }
      if (i === tokens.length) {
        i += 1;
        return {
          value: { type: "done", reply, sessionId: "mock-session" },
          done: false,
        };
      }
      return { value: undefined, done: true };
    };
    const handle: AskStreamHandle = {
      streamId: "mock-stream",
      cancel(): Promise<void> {
        cancelled = true;
        return Promise.resolve();
      },
      [Symbol.asyncIterator](): AsyncIterator<StreamEvent> {
        return {
          next(): Promise<IteratorResult<StreamEvent>> {
            return Promise.resolve(nextResult());
          },
        };
      },
    };
    return handle;
  }

  subscribeHitl(_handler: (req: HitlRequest) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  subscribeConnectorConfigChanged(_handler: (ev: ConnectorConfigChanged) => void): {
    dispose(): void;
  } {
    return { dispose: () => undefined };
  }

  subscribeAgentBrief<A extends SupportedAgentName>(
    _agent: A,
    _handler: (ev: AgentBriefEvent<A>) => void,
  ): { dispose(): void } {
    return { dispose: () => {} };
  }

  private brief<A extends SupportedAgentName>(agent: A): Promise<BriefFor<A>> {
    const fixture = this.fixtures.agentBriefs?.[agent];
    if (fixture === undefined) {
      return Promise.reject(new Error(`MockClient: no agentBriefs.${agent} fixture configured`));
    }
    return Promise.resolve(fixture as BriefFor<A>);
  }

  async agentsExpert(_p: ExpertParams, _o?: { timeoutMs?: number }): Promise<ExpertBrief> {
    return this.brief("expert");
  }
  async agentsImpact(_p: ImpactParams, _o?: { timeoutMs?: number }): Promise<ImpactBrief> {
    return this.brief("impact");
  }
  async agentsCatchup(_p?: CatchupParams, _o?: { timeoutMs?: number }): Promise<CatchupBrief> {
    return this.brief("catchup");
  }
  async agentsGhost(_p: GhostParams, _o?: { timeoutMs?: number }): Promise<GhostBrief> {
    return this.brief("ghost");
  }
  async agentsConflicts(_p: ConflictsParams, _o?: { timeoutMs?: number }): Promise<ConflictBrief> {
    return this.brief("conflicts");
  }
  async agentsHuddle(_p?: HuddleParams, _o?: { timeoutMs?: number }): Promise<HuddleBrief> {
    return this.brief("huddle");
  }
  async agentsJanitor(_p: JanitorParams, _o?: { timeoutMs?: number }): Promise<JanitorBrief> {
    return this.brief("janitor");
  }
  async agentsPreflight(_p: PreflightParams, _o?: { timeoutMs?: number }): Promise<PreflightBrief> {
    return this.brief("preflight");
  }
  async agentsWhy(_p: WhyParams, _o?: { timeoutMs?: number }): Promise<WhyBrief> {
    return this.brief("why");
  }
  async agentsOwnership(
    _p?: OwnershipParams,
    _o?: { timeoutMs?: number },
  ): Promise<OwnershipBrief> {
    return this.brief("ownership");
  }
  async agentsDecisions(
    _p?: DecisionsParams,
    _o?: { timeoutMs?: number },
  ): Promise<DecisionsBrief> {
    return this.brief("decisions");
  }
  async agentsGlossary(_p?: GlossaryParams, _o?: { timeoutMs?: number }): Promise<GlossaryBrief> {
    return this.brief("glossary");
  }
  async agentsChangelog(
    _p?: ChangelogParams,
    _o?: { timeoutMs?: number },
  ): Promise<ChangelogBrief> {
    return this.brief("changelog");
  }
  async agentsPremortem(_p: PremortemParams, _o?: { timeoutMs?: number }): Promise<PremortemBrief> {
    return this.brief("premortem");
  }
  async agentsOncall(_p?: OncallParams, _o?: { timeoutMs?: number }): Promise<OncallBrief> {
    return this.brief("oncall");
  }
  async agentsStandup(_p?: StandupParams, _o?: { timeoutMs?: number }): Promise<StandupBrief> {
    return this.brief("standup");
  }
  async agentsNegotiate(
    _p?: NegotiateParams,
    _o?: { timeoutMs?: number },
  ): Promise<NegotiateBrief> {
    return this.brief("negotiate");
  }
  async agentsExcellence(
    _p?: ExcellenceParams,
    _o?: { timeoutMs?: number },
  ): Promise<ExcellenceBrief> {
    return this.brief("excellence");
  }
  agentsWhyPeek(_p: WhyParams): Promise<WhyPeek> {
    if (this.fixtures.whyPeek === undefined) {
      return Promise.reject(new Error("MockClient: no whyPeek fixture configured"));
    }
    return Promise.resolve(this.fixtures.whyPeek);
  }

  getSessionTranscript(_params: { sessionId: string; limit?: number }): Promise<SessionTranscript> {
    return Promise.resolve({ sessionId: "mock-session", turns: [], hasMore: false });
  }

  cancelStream(): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  sessionAppend(_params: SessionAppendParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  sessionRecall(_params: SessionRecallParams): Promise<SessionRecallResult> {
    return Promise.resolve(this.fixtures.sessionRecall ?? { chunks: [] });
  }

  sessionList(): Promise<SessionListResult> {
    return Promise.resolve(this.fixtures.sessionList ?? { sessions: [] });
  }

  sessionClear(_params?: SessionClearParams): Promise<SessionClearResult> {
    return Promise.resolve({ ok: true, cleared: "all" });
  }

  /** Echoes the title back, as the gateway does for a session it holds. */
  sessionSetTitle(params: SessionSetTitleParams): Promise<SessionSetTitleResult> {
    return Promise.resolve({ ok: true, sessionId: params.sessionId, title: params.title });
  }

  /** Echoes the pin back, stamped now when pinned and `null` when not. */
  sessionSetPinned(params: SessionSetPinnedParams): Promise<SessionSetPinnedResult> {
    return Promise.resolve({
      ok: true,
      sessionId: params.sessionId,
      pinned: params.pinned,
      pinnedAt: params.pinned ? Date.now() : null,
    });
  }

  get declaredKind(): DeclaredClientKind | undefined {
    return this.fixtures.declaredKind;
  }

  queryItems(_params: QueryItemsParams): Promise<QueryItemsResult> {
    const items = this.fixtures.items ?? [];
    return Promise.resolve({ items, meta: { limit: items.length, total: items.length } });
  }

  searchRanked(_params?: RankedSearchParams): Promise<RankedSearchItem[]> {
    return Promise.resolve(this.fixtures.rankedItems ?? []);
  }

  searchRankedWithRetrieval(_params?: RankedSearchParams): Promise<RankedSearchWithRetrieval> {
    const retrieval =
      this.fixtures.rankedRetrieval === undefined
        ? { vectorRanked: true, reason: null, partial: null, backfill: null }
        : this.fixtures.rankedRetrieval;
    return Promise.resolve({
      items: this.fixtures.rankedItems ?? [],
      retrieval,
      notes: this.fixtures.rankedNotes ?? [],
    });
  }

  querySql(_sql: string): Promise<{ rows: Record<string, unknown>[] }> {
    return Promise.resolve({ rows: this.fixtures.sqlRows ?? [] });
  }

  auditList(_limit?: number): Promise<unknown[]> {
    return Promise.resolve([]);
  }

  auditVerify(_params?: AuditVerifyParams): Promise<AuditVerifyResult> {
    return Promise.resolve(
      this.fixtures.auditVerify ?? { ok: true, verifiedRows: 0, lastVerifiedId: 0 },
    );
  }

  auditGetSummary(): Promise<AuditSummary> {
    return Promise.resolve(
      this.fixtures.auditSummary ?? { byOutcome: {}, byService: {}, total: 0 },
    );
  }

  auditToolCalls(_params?: AuditToolCallsParams): Promise<AuditToolCallsResult> {
    return Promise.resolve(
      this.fixtures.auditToolCalls ?? { toolCalls: [], hasMore: false, nextCursor: null },
    );
  }

  auditConsentHistory(_params?: ConsentHistoryParams): Promise<ConsentHistoryPage> {
    return Promise.resolve(
      this.fixtures.consentHistory ?? { decisions: [], hasMore: false, nextCursor: null },
    );
  }

  itemsResolveUrl(_url: string): Promise<ItemsResolveUrlResult> {
    return Promise.resolve(
      this.fixtures.itemsResolveUrl ?? {
        found: false,
        reason: "not_indexed",
        service: null,
        fetchable: false,
      },
    );
  }

  itemsResolveRef(_params: ItemsResolveRefParams): Promise<ItemsResolveRefResult> {
    return Promise.resolve(this.fixtures.itemsResolveRef ?? { found: false });
  }

  itemsFetch(_url: string): Promise<ItemsFetchResult> {
    return Promise.resolve(this.fixtures.itemsFetch ?? { status: "unsupported_url" });
  }

  itemsReviews(_id: string): Promise<ItemsReviewsResult> {
    return Promise.resolve(this.fixtures.itemsReviews ?? { found: false });
  }

  servicesList(_params?: ServicesListParams): Promise<ServicesListResult> {
    return Promise.resolve(
      this.fixtures.servicesList ?? { services: [], matched: 0, notFetched: 0 },
    );
  }

  servicesShow(_id: string): Promise<ServicesShowResult> {
    return Promise.resolve(this.fixtures.servicesShow ?? { service: null });
  }

  flagsList(_params?: FlagsListParams): Promise<FlagsListResult> {
    return Promise.resolve(
      this.fixtures.flagsList ?? {
        flags: [],
        matched: 0,
        report: {
          stale: 0,
          fresh: 0,
          unverifiable: 0,
          cannotJudge: {},
          archived: 0,
          notApplicable: 0,
        },
        staleAfterDays: 90,
      },
    );
  }

  flagsShow(_key: string): Promise<FlagsShowResult> {
    return Promise.resolve(this.fixtures.flagsShow ?? { flag: null });
  }

  /**
   * A handle carrying the `securityScanOutcome` fixture's `jobId` (`"mock-scan"` by default) whose
   * `done` resolves that fixture and whose `cancel()` resolves `false` (the scan had already
   * finished). `onProgress` is never called.
   */
  securityScan(
    _params?: SecurityScanParams,
    _opts?: SecurityScanOptions,
  ): Promise<SecurityScanHandle> {
    const outcome: SecurityScanOutcome = this.fixtures.securityScanOutcome ?? {
      jobId: "mock-scan",
      durationMs: 0,
      scanned_at_ms: 0,
      items_scanned: 0,
      items_skipped_depth: 0,
      findings_count: 0,
      muted_count: 0,
      findings: [],
      skipped_connectors: [],
    };
    return Promise.resolve({
      jobId: outcome.jobId,
      done: Promise.resolve(outcome),
      cancel: () => Promise.resolve(false),
    });
  }

  iacDriftLatest(): Promise<IacDriftLatestResult> {
    return Promise.resolve(this.fixtures.iacDriftLatest ?? { findings: [] });
  }

  incidentList(_params?: IncidentListParams): Promise<IncidentListResult> {
    return Promise.resolve(
      this.fixtures.incidentList ?? { status: "no_data", records: [], sources: [] },
    );
  }

  incidentGet(_id: string): Promise<IncidentGetResult> {
    return Promise.resolve(this.fixtures.incidentGet ?? { record: null, reason: "no_item" });
  }

  incidentTimeline(_params: IncidentTimelineParams): Promise<IncidentTimelineResult> {
    return Promise.resolve(
      this.fixtures.incidentTimeline ?? {
        recordId: "mock",
        version: 1,
        currentVersion: 1,
        events: [],
        notes: [],
      },
    );
  }

  incidentFindings(_params?: IncidentFindingsParams): Promise<IncidentFindingsResult> {
    return Promise.resolve(this.fixtures.incidentFindings ?? { findings: [] });
  }

  incidentAdvisory(): Promise<IncidentAdvisoryResult> {
    return Promise.resolve(this.fixtures.incidentAdvisory ?? { advisory: false });
  }

  incidentDebt(
    _params?: IncidentDebtParams,
    _opts?: IncidentDebtOptions,
  ): Promise<IncidentDebtResult> {
    return Promise.resolve(
      this.fixtures.incidentDebt ?? {
        status: "no_incidents",
        windowDays: 365,
        untouchedDays: 180,
        minIncidents: 2,
        symbols: [],
        omitted: 0,
        gaps: [],
        counts: { incidentsScanned: 0, rootsScanned: 0, filesJudged: 0 },
      },
    );
  }

  incidentProposals(_params: IncidentProposalsParams): Promise<IncidentProposalsResult> {
    return Promise.resolve(
      this.fixtures.incidentProposals ?? {
        recordId: "mock",
        version: 1,
        advisory: false,
        proposals: [],
        unavailable: [],
      },
    );
  }

  oncallNow(_params?: OncallNowParams): Promise<OncallNowResult> {
    return Promise.resolve(
      this.fixtures.oncallNow ?? {
        status: "no_data",
        asOfMs: 0,
        query: null,
        resolvedVia: null,
        youAreOnCall: false,
        sources: [],
        shifts: [],
        next: [],
        known: [],
        gaps: [],
      },
    );
  }

  oncallHandoff(_params?: OncallHandoffParams): Promise<OncallHandoffResult> {
    const empty = { items: [], total: 0 };
    return Promise.resolve(
      this.fixtures.oncallHandoff ?? {
        status: "ok",
        asOfMs: 0,
        window: { fromMs: 0, toMs: 0, basis: "default", reason: "" },
        service: null,
        known: [],
        shift: { status: "no_data", mine: [], onCallNow: [], next: [], sources: [] },
        events: empty,
        deployments: empty,
        stillOpen: empty,
        watch: { flagged: empty, deploysWithIncidents: empty, due: empty },
        freshness: [],
        historyStartsMs: null,
        gaps: [],
      },
    );
  }

  approvalsList(): Promise<ApprovalsListResult> {
    return Promise.resolve(this.fixtures.approvalsList ?? { proposals: [] });
  }

  approvalsGet(id: string): Promise<ApprovalsGetResult> {
    return Promise.resolve(
      this.fixtures.approvalsGet ?? {
        id,
        state: "expired",
        actionType: "",
        wave: null,
        typedConfirm: false,
        label: null,
        labelSource: "declared",
        summary: "",
        createdAt: 0,
        expiresAt: null,
        inputLines: [],
        note: "",
      },
    );
  }

  standingList(): Promise<StandingListResult> {
    return Promise.resolve(this.fixtures.standingList ?? { rules: [] });
  }

  standingShow(id: string): Promise<StandingShowResult> {
    return Promise.resolve(
      this.fixtures.standingShow ?? {
        rule: {
          id,
          state: "live",
          workflowId: "",
          workflowName: null,
          workflowSha256: "",
          stepIndex: 0,
          actionType: "",
          toolId: "",
          scope: {},
          window: null,
          createdAt: 0,
          expiresAt: 0,
          maxActions: 0,
          actionsUsed: 0,
          lastFiredAt: null,
          pausedAt: null,
          revokedAt: null,
          approvalAuditId: 0,
        },
      },
    );
  }

  standingFires(_params?: StandingFiresParams): Promise<StandingFiresResult> {
    return Promise.resolve(this.fixtures.standingFires ?? { fires: [] });
  }

  standingSuggestions(): Promise<StandingSuggestionsResult> {
    return Promise.resolve(this.fixtures.standingSuggestions ?? { suggestions: [] });
  }

  memoryList(_params?: MemoryListParams): Promise<MemoryListResult> {
    return Promise.resolve(
      this.fixtures.memoryList ?? {
        enabled: false,
        retentionDays: 0,
        pendingTurns: 0,
        total: 0,
        memories: [],
      },
    );
  }

  tribalList(_params?: TribalListParams): Promise<TribalListResult> {
    return Promise.resolve(this.fixtures.tribalList ?? []);
  }

  costWhy(_params: CostWhyParams): Promise<CostWhyResult> {
    const day = { fromDay: "1970-01-01", toDay: "1970-01-01", label: "" };
    return Promise.resolve(
      this.fixtures.costWhy ?? { empty: true, range: day, previous: day, context: [] },
    );
  }

  shareCreate(_params: ShareCreateParams, _opts?: ShareCallOptions): Promise<ShareCreateResult> {
    return Promise.resolve(this.fixtures.shareCreate ?? { status: "rejected" });
  }

  shareList(_params?: ShareListParams): Promise<ShareListResult> {
    return Promise.resolve(this.fixtures.shareList ?? { shares: [] });
  }

  shareInbox(_params?: ShareInboxParams): Promise<ShareInboxResult> {
    return Promise.resolve(this.fixtures.shareInbox ?? { inbox: [], invalid: [] });
  }

  shareGet(_contentHash: string): Promise<ShareGetResult> {
    return Promise.resolve(this.fixtures.shareGet ?? { share: null });
  }

  sharePubkey(): Promise<SharePubkeyResult> {
    return Promise.resolve(this.fixtures.sharePubkey ?? { pubkey: "" });
  }

  shareVerify(_params: ShareVerifyParams, _opts?: ShareCallOptions): Promise<ShareVerifyResult> {
    return Promise.resolve(
      this.fixtures.shareVerify ?? {
        ok: false,
        signatureValid: false,
        contentHashValid: false,
        expired: false,
        errors: ["not a share file"],
      },
    );
  }

  shareReplay(_params: ShareReplayParams, _opts?: ShareCallOptions): Promise<ShareReplayResult> {
    return Promise.resolve(
      this.fixtures.shareReplay ?? {
        verify: {
          ok: true,
          signatureValid: true,
          contentHashValid: true,
          expired: false,
          errors: [],
        },
        report: {
          sourceSessionId: "",
          steps: [],
          summary: {
            total: 0,
            match: 0,
            diverged: 0,
            missingConnector: 0,
            skippedNonRead: 0,
            skippedInvalidParams: 0,
            error: 0,
            capped: 0,
          },
        },
      },
    );
  }

  sharePrune(): Promise<SharePruneResult> {
    return Promise.resolve(this.fixtures.sharePrune ?? { removed: 0 });
  }

  shareApprovalRespond(_params: ShareApprovalRespondParams): Promise<ShareApprovalRespondResult> {
    return Promise.resolve(this.fixtures.shareApprovalRespond ?? { matched: true });
  }

  subscribeShareApprovalRequest(handler: (req: ShareApprovalRequest) => void): {
    dispose(): void;
  } {
    // A fresh closure per subscription, so the same handler subscribed twice is two subscriptions.
    const h = (req: ShareApprovalRequest): void => {
      handler(req);
    };
    this.shareApprovalHandlers.add(h);
    return {
      dispose: () => {
        this.shareApprovalHandlers.delete(h);
      },
    };
  }

  /**
   * Test helper, not part of {@link NimbusClientLike}: deliver `req` to every current
   * {@link subscribeShareApprovalRequest} subscriber, as the gateway's notification would.
   */
  emitShareApprovalRequest(req: ShareApprovalRequest): void {
    for (const h of [...this.shareApprovalHandlers]) h(req);
  }

  registryList(): Promise<RegistryListResult> {
    return Promise.resolve(this.fixtures.registryList ?? { registries: [] });
  }

  registrySearch(
    _params: RegistrySearchParams,
    _opts?: RegistryCallOptions,
  ): Promise<RegistrySearchResult> {
    return Promise.resolve(this.fixtures.registrySearch ?? { results: [], errors: [] });
  }

  registryInfo(
    params: RegistryInfoParams,
    _opts?: RegistryCallOptions,
  ): Promise<RegistryInfoResult> {
    if (this.fixtures.registryInfo !== undefined)
      return Promise.resolve(this.fixtures.registryInfo);
    if (params.reportOnly === true) {
      return Promise.resolve({ registry: "mock", id: params.id, reportUrl: null });
    }
    return Promise.resolve({
      registry: "mock",
      id: params.id,
      publisherId: "",
      publisherFingerprint: "",
      reportUrl: null,
      provenance: null,
      evidence: {},
      evidenceFor: { version: "", channel: "stable" },
      verifiedPublisher: null,
      versions: [],
    });
  }

  tourPlan(_params?: TourPlanParams, _opts?: TourPlanOptions): Promise<TourPlanResult> {
    return Promise.resolve(this.fixtures.tourPlan ?? { steps: [], more: [], skipped: [], t0: 0 });
  }

  briefingLatest(): Promise<BriefingLatestResult> {
    return Promise.resolve(this.fixtures.briefingLatest ?? { run: null });
  }

  briefingList(_params?: BriefingListParams): Promise<BriefingListResult> {
    return Promise.resolve(this.fixtures.briefingList ?? { runs: [] });
  }

  briefingGet(id: string): Promise<BriefingGetResult> {
    return Promise.resolve(
      this.fixtures.briefingGet ?? {
        run: {
          id,
          firedAt: 0,
          firedBy: "manual",
          status: "ok",
          headline: "",
          counts: null,
          toastOutcome: null,
          slotAt: null,
          errorMsg: null,
          markdown: null,
        },
      },
    );
  }

  briefingStatus(): Promise<BriefingStatusResult> {
    return Promise.resolve(
      this.fixtures.briefingStatus ?? {
        enabled: false,
        schedule: "",
        tz: "UTC",
        sections: [],
        retentionDays: 0,
        nextFireMs: null,
        lastRun: null,
        deadlines: {
          enabled: false,
          leadHours: 0,
          quietHours: 0,
          lastScanMs: null,
          lastCandidateCount: null,
          lastNoticeCount: null,
        },
        sources: [],
        toastDelivers: false,
        demo: false,
      },
    );
  }

  peopleGet(_id: string): Promise<PeopleGetResult> {
    return Promise.resolve(this.fixtures.peopleGet ?? null);
  }

  prreviewRun(params: PrreviewRunParams): Promise<PrreviewRunResult> {
    return Promise.resolve(
      this.fixtures.prreviewRun ?? {
        markdown: "",
        brief: {
          kind: "pr_prereview",
          agentVersion: 1,
          generatedAt: 0,
          latencyMs: 0,
          gaps: [],
          target: {
            itemId: "",
            service: "",
            repo: "",
            number: null,
            title: "",
            url: params.url,
            state: null,
            files: [],
            filesCovered: false,
            filesTruncated: false,
            apiFileCount: null,
          },
          coChanges: [],
          reviewNotes: null,
          reviewTerms: [],
          size: null,
          counts: {
            historyUsed: 0,
            historyNoCoverage: 0,
            historyTruncated: 0,
            areasTotal: 0,
            areasCut: 0,
            areasThinHistory: 0,
            findingsCut: 0,
            reviewsMatched: 0,
          },
        },
      },
    );
  }

  subscribeEgressAppended(_handler: (ev: EgressAppended) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  egressHead(): Promise<EgressHead> {
    return Promise.resolve(this.fixtures.egressHead ?? { head: "", count: 0 });
  }

  egressList(_params?: EgressListParams): Promise<EgressListResult> {
    return Promise.resolve({ rows: this.fixtures.egressRows ?? [] });
  }

  egressVerify(): Promise<EgressVerifyResult> {
    return Promise.resolve(this.fixtures.egressVerify ?? { ok: true, verifiedRows: 0 });
  }

  egressProveWindow(_params?: EgressProveWindowParams): Promise<EgressProveWindowResult> {
    return Promise.resolve(
      this.fixtures.egressProveWindow ?? {
        rows: [],
        // All-`"none"` + `indeterminate: true` is the honest default for a
        // fixture-less mock: it has observed nothing, so it claims nothing.
        // Defaulting to "fully covered, zero events" would let a consumer's
        // test pass against a claim no real gateway ever made.
        completeness: {
          coverage: NO_EGRESS_COVERAGE,
          outboundEgressEvents: 0,
          indeterminate: true,
        },
        verify: { ok: true, verifiedRows: 0 },
      },
    );
  }

  consentRespond(_params: ConsentRespondParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  gatewayPing(_params?: { includeDrift?: boolean }): Promise<GatewayPingResult> {
    return Promise.resolve(
      this.fixtures.gatewayPing ?? {
        version: "mock",
        uptime: 0,
        agentLimits: { maxAgentDepth: 5, maxToolCallsPerSession: 50 },
      },
    );
  }

  diagGetVersion(): Promise<DiagVersion> {
    return Promise.resolve(
      this.fixtures.diagVersion ?? { version: "mock", commit: null, buildId: null, uptimeMs: 0 },
    );
  }

  private defaultIndexMetrics(): IndexMetrics {
    return {
      itemCountByService: {},
      totalItems: 0,
      indexSizeBytes: 0,
      embeddingCoveragePercent: 0,
      lastSuccessfulSyncByConnector: {},
      queryLatencyP50Ms: 0,
      queryLatencyP95Ms: 0,
      queryLatencyP99Ms: 0,
    };
  }

  indexMetrics(): Promise<IndexMetrics> {
    return Promise.resolve(this.fixtures.indexMetrics ?? this.defaultIndexMetrics());
  }

  diagSnapshot(): Promise<DiagSnapshot> {
    return Promise.resolve(
      this.fixtures.diagSnapshot ?? {
        gateway: { version: "mock", uptimeMs: 0 },
        connectorHealth: [],
        index: this.defaultIndexMetrics(),
        hitl: { pendingConsentRequests: 0 },
        watchers: [],
        auditLogTail: [],
        extensions: { disabled_pre_t2: 0, signature_disabled_count: 0 },
        sandbox: {
          platform_capabilities: { network: "all_or_nothing", reason: null },
          linux_helper: null,
          stale_rules_count: 0,
        },
      },
    );
  }

  adminStatus(): Promise<GatewayStatus> {
    return Promise.resolve(
      this.fixtures.adminStatus ?? {
        policy: { signatureValid: true, pendingRestart: false, source: "none" },
        peers: [],
        connectors: [],
        namespaces: [],
        audit: { chainLength: 0, lastHash: "", appendRate1h: 0 },
        hitl: { pendingApprovals: 0, pendingQuorum: 0 },
        identity: { operatorValid: true },
        syncFreshnessMs: 0,
      },
    );
  }

  metricsDora(_params: MetricsDoraParams): Promise<DoraMetricsResult> {
    return Promise.resolve(
      this.fixtures.metricsDora ?? {
        service: "mock",
        since_ms: 0,
        computed_at: new Date(0).toISOString(),
        metrics: {
          deployment_frequency: {
            value: null,
            unit: "deploys_per_day",
            sample: 0,
            gap: "no_repos",
          },
          lead_time_for_changes: {
            value: null,
            unit: "seconds_median",
            sample: 0,
            gap: "no_repos",
          },
          change_failure_rate: { value: null, unit: "ratio", sample: 0, gap: "no_repos" },
          mttr: { value: null, unit: "seconds_median", sample: 0, gap: "no_repos" },
        },
      },
    );
  }

  deployPreflight(_params: DeployPreflightParams): Promise<DeployPreflightResult> {
    return Promise.resolve(
      this.fixtures.deployPreflight ?? {
        service: "mock",
        target_ref: "main",
        computed_at: new Date(0).toISOString(),
        verdict: "ok",
        checks: {
          active_p1_incidents: { count: 0, findings: [], gap: "no_pagerduty_mapping" },
          failing_ci_runs: { count: 0, findings: [], gap: "no_repos" },
          merge_conflicts: { count: 0, findings: [], gap: "no_repos" },
        },
      },
    );
  }

  connectorListStatus(_params?: { serviceId?: string }): Promise<ConnectorSyncStatus[]> {
    return Promise.resolve(this.fixtures.connectorSyncStatuses ?? []);
  }

  private defaultConnectorStatus(serviceId: string): ConnectorStatusResult {
    return {
      serviceId,
      status: "ok",
      lastSyncAt: null,
      nextSyncAt: null,
      intervalMs: 0,
      itemCount: 0,
      lastError: null,
      consecutiveFailures: 0,
      depth: "metadata_only",
      enabled: true,
    };
  }

  connectorStatus(params: ConnectorStatusParams): Promise<ConnectorStatusResult> {
    return Promise.resolve(
      this.fixtures.connectorStatus ?? this.defaultConnectorStatus(params.serviceId),
    );
  }

  connectorHealthHistory(
    _params: ConnectorHealthHistoryParams,
  ): Promise<ConnectorHealthHistoryEntry[]> {
    return Promise.resolve(this.fixtures.connectorHealthHistory ?? []);
  }

  connectorPause(_params: ConnectorServiceParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  connectorResume(_params: ConnectorServiceParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  connectorSetInterval(_params: ConnectorSetIntervalParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  connectorSetConfig(params: ConnectorSetConfigParams): Promise<ConnectorSetConfigResult> {
    return Promise.resolve(
      this.fixtures.connectorSetConfig ?? {
        service: params.serviceId,
        intervalMs: params.intervalMs ?? null,
        depth: params.depth ?? null,
        enabled: params.enabled ?? null,
      },
    );
  }

  connectorSync(_params: ConnectorSyncParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  connectorAuth(params: ConnectorAuthParams): Promise<ConnectorAuthResult> {
    return Promise.resolve(
      this.fixtures.connectorAuth ?? { ok: true, serviceId: params.serviceId, scopesGranted: [] },
    );
  }

  connectorAddMcp(params: ConnectorAddMcpParams): Promise<ConnectorAddMcpResult> {
    return Promise.resolve(
      this.fixtures.connectorAddMcp ?? { ok: true, serviceId: params.serviceId },
    );
  }

  connectorRemove(_params: ConnectorRemoveParams): Promise<ConnectorRemoveResult> {
    return Promise.resolve(
      this.fixtures.connectorRemove ?? { ok: true, itemsDeleted: 0, vaultKeysRemoved: [] },
    );
  }

  connectorReindex(params: ConnectorReindexParams): Promise<ConnectorReindexResult> {
    return Promise.resolve(
      this.fixtures.connectorReindex ?? {
        itemsAffected: 0,
        depth: params.depth ?? "metadata_only",
        mode: "shallow",
      },
    );
  }

  workflowList(): Promise<WorkflowListResult> {
    return Promise.resolve(this.fixtures.workflowList ?? { workflows: [] });
  }

  workflowScheduleList(): Promise<WorkflowScheduleListResult> {
    return Promise.resolve(this.fixtures.workflowScheduleList ?? { schedules: [] });
  }

  workflowSave(_params: WorkflowSaveParams): Promise<{ id: string }> {
    return Promise.resolve({ id: "mock-workflow" });
  }

  workflowDelete(_params: WorkflowDeleteParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  workflowListRuns(_params: WorkflowListRunsParams): Promise<WorkflowListRunsResult> {
    return Promise.resolve(this.fixtures.workflowListRuns ?? { runs: [] });
  }

  /**
   * The run {@link workflowRun} reports with no fixture, and the same run
   * {@link workflowRunStream} resolves `result` to: the real client answers both
   * from one `workflow.run` RPC, so the double gives both one default. It echoes
   * `dryRun`, and a dry run reports `"preview"` as the Gateway does.
   */
  private defaultWorkflowRun(params: Pick<WorkflowRunParams, "dryRun">): WorkflowRunResult {
    return {
      runId: "mock-run",
      status: params.dryRun === true ? "preview" : "done",
      dryRun: params.dryRun ?? false,
      stepResults: [],
    };
  }

  workflowRun(params: WorkflowRunParams): Promise<WorkflowRunResult> {
    return Promise.resolve(this.fixtures.workflowRun ?? this.defaultWorkflowRun(params));
  }

  workflowCancel(_params: WorkflowCancelParams): Promise<WorkflowCancelResult> {
    return Promise.resolve(this.fixtures.workflowCancel ?? { cancelled: true });
  }

  workflowRunStream(params: WorkflowRunStreamParams): WorkflowRunStreamHandle {
    const chunks = this.fixtures.workflowRunChunks ?? ["mock ", "workflow"];
    const value = this.fixtures.workflowRun ?? this.defaultWorkflowRun(params);
    const cancelResult = this.fixtures.workflowCancel ?? { cancelled: true };
    let i = 0;
    const nextResult = (): IteratorResult<WorkflowRunEvent> => {
      if (i < chunks.length) {
        const text = chunks[i] as string;
        i += 1;
        return { value: { type: "chunk", text }, done: false };
      }
      if (i === chunks.length) {
        i += 1;
        return { value: { type: "done", result: value }, done: false };
      }
      return { value: undefined as unknown as WorkflowRunEvent, done: true };
    };
    return {
      result: Promise.resolve(value),
      streamId: params.streamId ?? "mock-stream",
      cancel(): Promise<WorkflowCancelResult> {
        return Promise.resolve(cancelResult);
      },
      [Symbol.asyncIterator](): AsyncIterator<WorkflowRunEvent> {
        return {
          next(): Promise<IteratorResult<WorkflowRunEvent>> {
            return Promise.resolve(nextResult());
          },
        };
      },
    };
  }

  async close(): Promise<void> {
    /* noop */
  }
}

/**
 * High-fidelity `WhyBrief` sample: one finding per `WhyLane`, for consumers
 * that want a realistic fixture instead of constructing their own. Null/empty
 * variants stay the consumer's own test to build (YAGNI) — this is the one
 * rich fixture the client ships.
 */
export const WHY_BRIEF_FIXTURE: WhyBrief = {
  agentVersion: 1,
  generatedAt: 1,
  latencyMs: 5,
  gaps: [],
  kind: "why",
  query: { ref: "src/retry.ts", line: 42 },
  subject: { repoRoot: "/repo", filePath: "src/retry.ts", lineNo: 42, symbol: "retryBackoff" },
  findings: (
    ["authorship", "pull_request", "ticket", "discussion", "driver", "downstream"] as const
  ).map((lane, i) => ({
    lane,
    title: `${lane} finding`,
    detail: `${lane} detail`,
    url: `https://x/${lane}`,
    occurredAt: 1_700_000_000_000 + i,
    entityId: `e${i}`,
  })),
};
