/**
 * Runtime validation for Gateway JSON-RPC results.
 *
 * `IPCClient.call<T>()` asserts the wire payload is `T` without checking it. The
 * public {@link NimbusClient} methods run the raw `unknown` through these guards
 * so a malformed or version-skewed Gateway response fails loudly at the call
 * site (with an {@link IpcResponseError}) instead of silently corrupting typed
 * data downstream. Guards check the required shape and are lenient about extra
 * or optional fields.
 */

export { validateAgentInvoke, validateAgentSession, validateWhyPeek } from "./validate/agents.js";
export {
  validateAuditList,
  validateAuditSummary,
  validateAuditToolCalls,
  validateAuditVerify,
} from "./validate/audit.js";
export { validateCatalogList } from "./validate/catalog.js";
export {
  validateConnectorAddMcp,
  validateConnectorAuth,
  validateConnectorHealthHistory,
  validateConnectorReindex,
  validateConnectorRemove,
  validateConnectorSetConfig,
  validateConnectorStatusResult,
  validateConnectorSyncStatus,
  validateConnectorSyncStatusList,
} from "./validate/connectors.js";
export {
  validateDiagSnapshot,
  validateDiagVersion,
  validateGatewayPing,
  validateGatewayStatus,
  validateIndexMetrics,
} from "./validate/diagnostics.js";
export {
  validateEgressHead,
  validateEgressList,
  validateEgressProveWindow,
  validateEgressVerify,
} from "./validate/egress.js";
export {
  PREFLIGHT_GAP_VALUES,
  validateDeployPreflight,
  validateDoraMetrics,
} from "./validate/metrics.js";
export {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  optNum,
  optStr,
  record,
  str,
  strArr,
  strictOptBool,
  strictOptNum,
  strictOptStr,
  validateOk,
} from "./validate/readers.js";
export {
  validateQueryItems,
  validateQuerySql,
  validateRankedItems,
  validateRankedSearchWithRetrieval,
} from "./validate/search.js";
export {
  validateDeclareKind,
  validateSessionClear,
  validateSessionList,
  validateSessionRecall,
  validateSessionSetPinned,
  validateSessionSetTitle,
  validateSessionTranscript,
} from "./validate/sessions.js";
export {
  validateWorkflowCancel,
  validateWorkflowList,
  validateWorkflowListRuns,
  validateWorkflowRun,
  validateWorkflowSave,
  validateWorkflowScheduleList,
} from "./validate/workflows.js";
