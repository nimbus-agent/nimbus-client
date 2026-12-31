/** The other gateway namespaces. */
export type {
  ApprovalLabelSource,
  ApprovalProposal,
  ApprovalState,
  ApprovalsChanged,
  ApprovalsGetResult,
  ApprovalsListResult,
} from "../approvals.js";
export { APPROVALS_CHANGED_METHOD, readApprovalsChanged } from "../approvals.js";
export type {
  BriefingCounts,
  BriefingDeadlines,
  BriefingFiredBy,
  BriefingGetResult,
  BriefingLatestResult,
  BriefingListParams,
  BriefingListResult,
  BriefingRun,
  BriefingRunStatus,
  BriefingRunSummary,
  BriefingSourceService,
  BriefingSourceStatus,
  BriefingStatusResult,
  BriefingToastOutcome,
} from "../briefing.js";
export type {
  CatalogAgent,
  CatalogConnector,
  CatalogListResult,
  CatalogParam,
  CatalogSignIn,
} from "../catalog.js";
export type {
  ConsentDecision,
  ConsentDecisionStatus,
  ConsentHistoryPage,
  ConsentHistoryParams,
  RecordedAnswerSource,
} from "../consent-history.js";
export type {
  CostChangeContext,
  CostChangeDeploy,
  CostChangeFlag,
  CostChangeOwner,
  CostChangePr,
  CostExcludedSource,
  CostFlagService,
  CostFreshness,
  CostMover,
  CostTarget,
  CostUnpriced,
  CostWhyCurrency,
  CostWhyEmpty,
  CostWhyParams,
  CostWhyReport,
  CostWhyResult,
  CostWindow,
} from "../cost.js";
export type {
  DepsAuditGap,
  DepsAuditHistoryParams,
  DepsAuditHistoryResult,
  DepsAuditIncident,
  DepsAuditRepo,
  DepsAuditSource,
  DepsAuditVersion,
} from "../deps.js";
export type { EgressAppended } from "../egress-feed.js";
export type {
  FlagDetail,
  FlagStaleRule,
  FlagsListParams,
  FlagsListResult,
  FlagsReport,
  FlagsShowResult,
  FlagVerdictKind,
  FlagView,
} from "../flags.js";
export type { BriefingReady, IncidentAssembled } from "../gateway-event.js";
export type {
  IacDriftFinding,
  IacDriftLatestResult,
  IacDriftStarter,
  IacDriftStatus,
} from "../iac.js";
export type {
  FetchMissReason,
  ItemsFetchResult,
  ItemsResolveRefParams,
  ItemsResolveRefResult,
  ItemsResolveUrlResult,
  ItemsReviewsResult,
  RefCandidate,
  ResolveCandidate,
  ResolveMatchKind,
  ReviewEntry,
} from "../items.js";
export type {
  MemoryListParams,
  MemoryListResult,
  StoredMemory,
} from "../memory.js";
export type { PeopleGetResult, PeopleSearchParams, PersonView } from "../people.js";
export type {
  RegistryCallOptions,
  RegistryInfoFull,
  RegistryInfoParams,
  RegistryInfoReportOnly,
  RegistryInfoResult,
  RegistryInfoVersion,
  RegistryListEntry,
  RegistryListResult,
  RegistryQuality,
  RegistryReadError,
  RegistrySearchHit,
  RegistrySearchParams,
  RegistrySearchResult,
  RegistryVerifiedPublisher,
} from "../registry.js";
export {
  SECURITY_SCAN_RUNNING,
  type SecurityFinding,
  type SecurityFindingBlame,
  SecurityScanError,
  type SecurityScanHandle,
  type SecurityScanOptions,
  type SecurityScanOutcome,
  type SecurityScanParams,
  type SecurityScanProgress,
  type SecuritySkippedConnector,
} from "../security-scan.js";
export type {
  ServiceCodeownersState,
  ServiceSource,
  ServiceSourced,
  ServicesListParams,
  ServicesListResult,
  ServicesShowResult,
  ServiceView,
} from "../services.js";
export type {
  StandingFire,
  StandingFireAudit,
  StandingFiresParams,
  StandingFiresResult,
  StandingListResult,
  StandingRuleState,
  StandingRuleView,
  StandingScope,
  StandingScopeEntry,
  StandingShowResult,
  StandingSuggestion,
  StandingSuggestionsResult,
  StandingWindow,
} from "../standing.js";
export type {
  TourPlanOptions,
  TourPlanParams,
  TourPlanResult,
  TourSkip,
  TourStep,
  TourStepKind,
} from "../tour.js";
export { TOUR_ROOT_NOT_CONFIGURED } from "../tour.js";
export type {
  TribalCluster,
  TribalClusterStatus,
  TribalListParams,
  TribalListResult,
} from "../tribal.js";
export type {
  Watcher,
  WatcherHistoryEvent,
  WatcherHistoryParams,
  WatcherHistoryResult,
  WatcherListResult,
} from "../watchers.js";
