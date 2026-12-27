/**
 * What the gateway did and how it is doing: audit, egress, the secret scan and diagnostics.
 */

import type {
  AuditSummary,
  AuditToolCallsParams,
  AuditToolCallsResult,
  AuditVerifyParams,
  AuditVerifyResult,
} from "../audit.js";
import {
  type ConsentHistoryPage,
  type ConsentHistoryParams,
  consentHistoryWireParams,
  validateConsentHistory,
} from "../consent-history.js";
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
import { type EgressAppended, readEgressAppended } from "../egress-feed.js";
import { type AskExplainLastResult, validateAskExplainLast } from "../explain.js";
import { GATEWAY_EVENT_METHOD } from "../gateway-event.js";
import type { NimbusClient, NimbusClientOptions } from "../nimbus-client.js";
import {
  createSecurityScan,
  type SecurityScanHandle,
  type SecurityScanOptions,
  type SecurityScanParams,
} from "../security-scan.js";
import {
  validateAuditList,
  validateAuditSummary,
  validateAuditToolCalls,
  validateAuditVerify,
  validateDiagSnapshot,
  validateDiagVersion,
  validateEgressHead,
  validateEgressList,
  validateEgressProveWindow,
  validateEgressVerify,
  validateGatewayPing,
  validateGatewayStatus,
  validateIndexMetrics,
} from "../validate.js";
import { ipcOf, pendingWaitsOf } from "./core.js";
import { OperationsClient } from "./operations.js";
import { subscribeToNotifications } from "./subscribe.js";

export class ObservabilityClient extends OperationsClient {
  async auditList(limit?: number): Promise<unknown[]> {
    const raw = await ipcOf(this).call("audit.list", { limit: limit ?? 50 });
    return validateAuditList("audit.list", raw);
  }

  /**
   * Verify the audit hash chain (read-only response, but see
   * {@link AuditVerifyParams} — the default incremental mode advances a
   * Gateway-side watermark as a side effect of calling it).
   */
  async auditVerify(params: AuditVerifyParams = {}): Promise<AuditVerifyResult> {
    const raw = await ipcOf(this).call("audit.verify", { full: params.full });
    return validateAuditVerify("audit.verify", raw);
  }

  /** Audit-log summary counts by outcome and by service (read-only). */
  async auditGetSummary(): Promise<AuditSummary> {
    return validateAuditSummary("audit.getSummary", await ipcOf(this).call("audit.getSummary"));
  }

  /** Paginated, filterable tool-call log (read-only). */
  async auditToolCalls(params: AuditToolCallsParams = {}): Promise<AuditToolCallsResult> {
    const raw = await ipcOf(this).call("audit.toolCalls", {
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
    const raw = await ipcOf(this).call("audit.consentHistory", consentHistoryWireParams(params));
    return validateConsentHistory("audit.consentHistory", raw);
  }

  /**
   * Start a secret scan of the local index (`security.scan`) and follow it to its end. Resolves a
   * {@link SecurityScanHandle} once the gateway names the job: `done` settles on the job's own
   * `security.scanDone` / `scanError` event (events for other jobs are ignored) or rejects when the
   * connection closes first, and `cancel()` asks the gateway to stop it. **Writes one audit row**
   * (`security.scan_completed`, or `security.scan_cancelled`) when the scan ends. No model is reached and nothing leaves the
   * machine. Before gateway 12.14.0 the scan runs synchronously, so the `{ jobId }` reply arrives only
   * after the whole scan: an unfiltered scan of a large index can outlast the connection's default
   * 30 s timeout, after which the caller has no `jobId` to cancel. Pass `service` and/or a larger
   * {@link SecurityScanOptions.timeoutMs} (`0` disables it; it bounds only that reply).
   */
  securityScan(
    params: SecurityScanParams = {},
    opts: SecurityScanOptions = {},
  ): Promise<SecurityScanHandle> {
    return createSecurityScan(ipcOf(this), params, opts, pendingWaitsOf(this));
  }

  /**
   * Observe the egress ledger moving (`gateway.event` of kind `egress.appended`). The event names
   * the new head, not the new rows: read them with {@link NimbusClient.egressList}. A malformed
   * event is dropped.
   */
  subscribeEgressAppended(handler: (ev: EgressAppended) => void): { dispose(): void } {
    return subscribeToNotifications(
      ipcOf(this),
      [[GATEWAY_EVENT_METHOD, readEgressAppended]],
      handler,
    );
  }

  /** Egress ledger head hash + row count (read-only). */
  async egressHead(): Promise<EgressHead> {
    return validateEgressHead("egress.head", await ipcOf(this).call("egress.head"));
  }

  /** List egress-ledger rows, optionally windowed and clamped (read-only). */
  async egressList(params: EgressListParams = {}): Promise<EgressListResult> {
    const raw = await ipcOf(this).call("egress.list", {
      since: params.since,
      until: params.until,
      limit: params.limit,
    });
    return validateEgressList("egress.list", raw);
  }

  /** Offline, timing-safe verify of the whole egress chain (read-only). */
  async egressVerify(): Promise<EgressVerifyResult> {
    return validateEgressVerify("egress.verify", await ipcOf(this).call("egress.verify"));
  }

  /**
   * Prove what left the machine in a window: the rows, the per-class coverage,
   * a whole-ledger verify, and — when `sign` is set — a signed receipt.
   */
  async egressProveWindow(params: EgressProveWindowParams = {}): Promise<EgressProveWindowResult> {
    const raw = await ipcOf(this).call("egress.proveWindow", {
      since: params.since,
      until: params.until,
      sign: params.sign,
    });
    return validateEgressProveWindow("egress.proveWindow", raw);
  }

  /**
   * Liveness + version probe. Pass `includeDrift: true` to also get local-index
   * drift hints. See {@link GatewayPingResult} for which fields are guaranteed.
   */
  async gatewayPing(params: { includeDrift?: boolean } = {}): Promise<GatewayPingResult> {
    const raw = await ipcOf(this).call("gateway.ping", { includeDrift: params.includeDrift });
    return validateGatewayPing("gateway.ping", raw);
  }

  /** Gateway build identity: version, commit, build id, and uptime. */
  async diagGetVersion(): Promise<DiagVersion> {
    return validateDiagVersion("diag.getVersion", await ipcOf(this).call("diag.getVersion"));
  }

  /** Index size, per-service item counts, embedding coverage, and query latency percentiles. */
  async indexMetrics(): Promise<IndexMetrics> {
    return validateIndexMetrics("index.metrics", await ipcOf(this).call("index.metrics"));
  }

  /**
   * What the newest question any app on this gateway asked was answered from (`ask.explainLast`):
   * the route taken, the items given to the model, the tools called, the model. Kept in the
   * gateway's memory only, so `{ record: null, reason }` after a restart. Read-only, no model is
   * reached and no declared kind is needed. The record holds the owner's question and indexed titles
   * word for word: treat it as private. Refused over the LAN.
   */
  async askExplainLast(): Promise<AskExplainLastResult> {
    return validateAskExplainLast(
      "ask.explainLast",
      await ipcOf(this).call("ask.explainLast", null),
    );
  }

  /** Aggregated observability snapshot: connector health, index metrics, HITL/watcher/sandbox state. */
  async diagSnapshot(): Promise<DiagSnapshot> {
    return validateDiagSnapshot("diag.snapshot", await ipcOf(this).call("diag.snapshot"));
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
    return validateGatewayStatus("admin.status", await ipcOf(this).call("admin.status"));
  }
}
