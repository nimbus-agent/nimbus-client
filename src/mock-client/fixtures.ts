/** What a test can tell {@link MockClient} to answer, one optional field per reply. */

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
import type { ApprovalsGetResult, ApprovalsListResult } from "../approvals.js";
import type { AuditSummary, AuditToolCallsResult, AuditVerifyResult } from "../audit.js";
import type {
  BriefingGetResult,
  BriefingLatestResult,
  BriefingListResult,
  BriefingStatusResult,
} from "../briefing.js";
import type { CatalogListResult } from "../catalog.js";
import type { DeclaredClientKind } from "../client-kind.js";
import type {
  ConnectorAddMcpResult,
  ConnectorAuthResult,
  ConnectorHealthHistoryEntry,
  ConnectorReindexResult,
  ConnectorRemoveResult,
  ConnectorSetConfigResult,
  ConnectorStatusResult,
  ConnectorSyncStatus,
} from "../connectors.js";
import type { ConsentHistoryPage } from "../consent-history.js";
import type { CostWhyResult } from "../cost.js";
import type { DepsAuditHistoryResult } from "../deps.js";
import type {
  DiagSnapshot,
  DiagVersion,
  GatewayPingResult,
  GatewayStatus,
  IndexMetrics,
} from "../diagnostics.js";
import type {
  EgressHead,
  EgressProveWindowResult,
  EgressRow,
  EgressVerifyResult,
} from "../egress.js";
import type { AskExplainLastResult } from "../explain.js";
import type { FlagsListResult, FlagsShowResult } from "../flags.js";
import type { IacDriftLatestResult } from "../iac.js";
import type {
  IncidentAdvisoryResult,
  IncidentDebtResult,
  IncidentFindingsResult,
  IncidentGetResult,
  IncidentListResult,
  IncidentProposalsResult,
  IncidentTimelineResult,
} from "../incident.js";
import type {
  ItemsFetchResult,
  ItemsResolveRefResult,
  ItemsResolveUrlResult,
  ItemsReviewsResult,
} from "../items.js";
import type { MemoryListResult } from "../memory.js";
import type { DeployPreflightResult, DoraMetricsResult } from "../metrics.js";
import type { MockClient } from "../mock-client.js";
import type { OncallHandoffResult, OncallNowResult } from "../oncall.js";
import type { PeopleGetResult, PersonView } from "../people.js";
import type { PrreviewRunResult } from "../prreview.js";
import type { RegistryInfoResult, RegistryListResult, RegistrySearchResult } from "../registry.js";
import type { IndexedItem, RankedSearchItem, SearchRetrieval } from "../search.js";
import type { SecurityScanOutcome } from "../security-scan.js";
import type { ServicesListResult, ServicesShowResult } from "../services.js";
import type { SessionListResult, SessionRecallResult } from "../sessions.js";
import type {
  ShareApprovalRespondResult,
  ShareCreateResult,
  ShareGetResult,
  ShareInboxResult,
  ShareListResult,
  SharePruneResult,
  SharePubkeyResult,
  ShareReplayResult,
  ShareVerifyResult,
} from "../share.js";
import type {
  StandingFiresResult,
  StandingListResult,
  StandingShowResult,
  StandingSuggestionsResult,
} from "../standing.js";
import type { TourPlanResult } from "../tour.js";
import type { TribalListResult } from "../tribal.js";
import type { WatcherHistoryResult, WatcherListResult } from "../watchers.js";
import type {
  WorkflowCancelResult,
  WorkflowListResult,
  WorkflowListRunsResult,
  WorkflowRunResult,
  WorkflowScheduleListResult,
} from "../workflows.js";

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
  /** Default: nothing asked since the gateway started. */
  askExplainLast?: AskExplainLastResult;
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
  /** Default: no watchers. */
  watcherList?: WatcherListResult;
  /** Default: no firings, whatever the id. */
  watcherHistory?: WatcherHistoryResult;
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
  /** Default: nobody matches. */
  peopleSearch?: PersonView[];
  /** Default: an empty history of the requested package. */
  depsAuditHistory?: DepsAuditHistoryResult;
  /**
   * What {@link MockClient.securityScan}'s `done` resolves. Default: zero items and zero findings
   * under `jobId: "mock-scan"`, with `cancelled` absent.
   */
  securityScanOutcome?: SecurityScanOutcome;
  /** The kind {@link MockClient.declaredKind} reports. Default: `undefined` (undeclared). */
  declaredKind?: DeclaredClientKind;
  metricsDora?: DoraMetricsResult;
  deployPreflight?: DeployPreflightResult;
  catalogList?: CatalogListResult;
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
