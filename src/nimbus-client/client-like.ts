/** The public surface the real client and {@link MockClient} share. */

import type {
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
import type { AgentChoice } from "../agent-choice.js";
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
} from "../agents.js";
import type { ApprovalsChanged, ApprovalsGetResult, ApprovalsListResult } from "../approvals.js";
import type {
  AuditSummary,
  AuditToolCallsParams,
  AuditToolCallsResult,
  AuditVerifyParams,
  AuditVerifyResult,
} from "../audit.js";
import type {
  BriefingGetResult,
  BriefingLatestResult,
  BriefingListParams,
  BriefingListResult,
  BriefingStatusResult,
} from "../briefing.js";
import type { CatalogListResult } from "../catalog.js";
import type { DeclaredClientKind } from "../client-kind.js";
import type {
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
} from "../connectors.js";
import type { ConsentRespondParams } from "../consent.js";
import type { ConsentHistoryPage, ConsentHistoryParams } from "../consent-history.js";
import type { CostWhyParams, CostWhyResult } from "../cost.js";
import type { DepsAuditHistoryParams, DepsAuditHistoryResult } from "../deps.js";
import type {
  DiagSnapshot,
  DiagVersion,
  GatewayPingResult,
  GatewayStatus,
  IndexMetrics,
} from "../diagnostics.js";
import type {
  EgressHead,
  EgressListParams,
  EgressListResult,
  EgressProveWindowParams,
  EgressProveWindowResult,
  EgressVerifyResult,
} from "../egress.js";
import type { EgressAppended } from "../egress-feed.js";
import type { AskExplainLastResult } from "../explain.js";
import type { FlagsListParams, FlagsListResult, FlagsShowResult } from "../flags.js";
import type { BriefingReady, IncidentAssembled } from "../gateway-event.js";
import type { IacDriftLatestResult } from "../iac.js";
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
} from "../incident.js";
import type {
  ItemsFetchResult,
  ItemsResolveRefParams,
  ItemsResolveRefResult,
  ItemsResolveUrlResult,
  ItemsReviewsResult,
} from "../items.js";
import type { MemoryListParams, MemoryListResult } from "../memory.js";
import type {
  DeployPreflightParams,
  DeployPreflightResult,
  DoraMetricsResult,
  MetricsDoraParams,
} from "../metrics.js";
import type { MockClient } from "../mock-client.js";
import type { NimbusClient } from "../nimbus-client.js";
import type {
  OncallHandoffParams,
  OncallHandoffResult,
  OncallNowParams,
  OncallNowResult,
} from "../oncall.js";
import type { PeopleGetResult, PeopleSearchParams, PersonView } from "../people.js";
import type { PrreviewRunParams, PrreviewRunResult } from "../prreview.js";
import type {
  RegistryCallOptions,
  RegistryInfoParams,
  RegistryInfoResult,
  RegistryListResult,
  RegistrySearchParams,
  RegistrySearchResult,
} from "../registry.js";
import type {
  QueryItemsParams,
  QueryItemsResult,
  RankedSearchItem,
  RankedSearchParams,
  RankedSearchWithRetrieval,
} from "../search.js";
import type {
  SecurityScanHandle,
  SecurityScanOptions,
  SecurityScanParams,
} from "../security-scan.js";
import type { ServicesListParams, ServicesListResult, ServicesShowResult } from "../services.js";
import type {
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
} from "../sessions.js";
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
} from "../share.js";
import type {
  StandingFiresParams,
  StandingFiresResult,
  StandingListResult,
  StandingShowResult,
  StandingSuggestionsResult,
} from "../standing.js";
import type {
  AskStreamHandle,
  AskStreamOptions,
  HitlRequest,
  WorkflowRunStreamHandle,
  WorkflowRunStreamParams,
} from "../stream-events.js";
import type { TourPlanOptions, TourPlanParams, TourPlanResult } from "../tour.js";
import type { TribalListParams, TribalListResult } from "../tribal.js";
import type { WatcherHistoryParams, WatcherHistoryResult, WatcherListResult } from "../watchers.js";
import type {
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
} from "../workflows.js";

/**
 * The public surface shared by {@link NimbusClient} and
 * {@link MockClient}. A consumer can type against this so the real client and
 * the in-memory stub stay interchangeable (and in sync at compile time).
 */
export interface NimbusClientLike {
  /**
   * `timeoutMs` overrides the connection's `requestTimeoutMs` for this call only (`0`
   * disables it) — for a model reply that may run past the connection's default.
   *
   * `agentChoice` says which agent answered, when `agent` named one (Gateway 12.12.0 or later).
   * Absent, the gateway did not say: do not read it as the agent asked for.
   */
  agentInvoke(
    input: string,
    options?: { stream?: boolean; sessionId?: string; agent?: string; timeoutMs?: number },
  ): Promise<{ reply?: string; agentChoice?: AgentChoice } & Record<string, unknown>>;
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
  subscribeBriefingReady(handler: (ev: BriefingReady) => void): { dispose(): void };
  subscribeIncidentAssembled(handler: (ev: IncidentAssembled) => void): { dispose(): void };
  peopleGet(id: string): Promise<PeopleGetResult>;
  peopleSearch(params: PeopleSearchParams): Promise<PersonView[]>;
  depsAuditHistory(params: DepsAuditHistoryParams): Promise<DepsAuditHistoryResult>;
  subscribeApprovalsChanged(handler: (ev: ApprovalsChanged) => void): { dispose(): void };
  approvalsList(): Promise<ApprovalsListResult>;
  approvalsGet(id: string): Promise<ApprovalsGetResult>;
  watcherList(): Promise<WatcherListResult>;
  watcherHistory(params: WatcherHistoryParams): Promise<WatcherHistoryResult>;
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
  askExplainLast(): Promise<AskExplainLastResult>;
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
  /** Clean extension and user MCP names before printing them to a terminal. */
  catalogList(): Promise<CatalogListResult>;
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
