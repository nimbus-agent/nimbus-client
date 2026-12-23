/**
 * The mock's side of `../nimbus-client/observability.ts`.
 */

import type {
  AuditSummary,
  AuditToolCallsParams,
  AuditToolCallsResult,
  AuditVerifyParams,
  AuditVerifyResult,
} from "../audit.js";
import type { ConsentHistoryPage, ConsentHistoryParams } from "../consent-history.js";
import type {
  DiagSnapshot,
  DiagVersion,
  GatewayPingResult,
  GatewayStatus,
  IndexMetrics,
} from "../diagnostics.js";
import {
  type EgressHead,
  type EgressListParams,
  type EgressListResult,
  type EgressProveWindowParams,
  type EgressProveWindowResult,
  type EgressVerifyResult,
  NO_EGRESS_COVERAGE,
} from "../egress.js";
import type { EgressAppended } from "../egress-feed.js";
import type { AskExplainLastResult } from "../explain.js";
import type {
  SecurityScanHandle,
  SecurityScanOptions,
  SecurityScanOutcome,
  SecurityScanParams,
} from "../security-scan.js";
import { fixturesOf } from "./core.js";
import { MockOperations } from "./operations.js";

export class MockObservability extends MockOperations {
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

  auditList(_limit?: number): Promise<unknown[]> {
    return Promise.resolve([]);
  }

  auditVerify(_params?: AuditVerifyParams): Promise<AuditVerifyResult> {
    return Promise.resolve(
      fixturesOf(this).auditVerify ?? { ok: true, verifiedRows: 0, lastVerifiedId: 0 },
    );
  }

  auditGetSummary(): Promise<AuditSummary> {
    return Promise.resolve(
      fixturesOf(this).auditSummary ?? { byOutcome: {}, byService: {}, total: 0 },
    );
  }

  auditToolCalls(_params?: AuditToolCallsParams): Promise<AuditToolCallsResult> {
    return Promise.resolve(
      fixturesOf(this).auditToolCalls ?? { toolCalls: [], hasMore: false, nextCursor: null },
    );
  }

  auditConsentHistory(_params?: ConsentHistoryParams): Promise<ConsentHistoryPage> {
    return Promise.resolve(
      fixturesOf(this).consentHistory ?? { decisions: [], hasMore: false, nextCursor: null },
    );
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
    const outcome: SecurityScanOutcome = fixturesOf(this).securityScanOutcome ?? {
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

  subscribeEgressAppended(_handler: (ev: EgressAppended) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  egressHead(): Promise<EgressHead> {
    return Promise.resolve(fixturesOf(this).egressHead ?? { head: "", count: 0 });
  }

  egressList(_params?: EgressListParams): Promise<EgressListResult> {
    return Promise.resolve({ rows: fixturesOf(this).egressRows ?? [] });
  }

  egressVerify(): Promise<EgressVerifyResult> {
    return Promise.resolve(fixturesOf(this).egressVerify ?? { ok: true, verifiedRows: 0 });
  }

  egressProveWindow(_params?: EgressProveWindowParams): Promise<EgressProveWindowResult> {
    return Promise.resolve(
      fixturesOf(this).egressProveWindow ?? {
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

  gatewayPing(_params?: { includeDrift?: boolean }): Promise<GatewayPingResult> {
    return Promise.resolve(
      fixturesOf(this).gatewayPing ?? {
        version: "mock",
        uptime: 0,
        agentLimits: { maxAgentDepth: 5, maxToolCallsPerSession: 50 },
      },
    );
  }

  diagGetVersion(): Promise<DiagVersion> {
    return Promise.resolve(
      fixturesOf(this).diagVersion ?? { version: "mock", commit: null, buildId: null, uptimeMs: 0 },
    );
  }

  indexMetrics(): Promise<IndexMetrics> {
    return Promise.resolve(fixturesOf(this).indexMetrics ?? this.defaultIndexMetrics());
  }

  askExplainLast(): Promise<AskExplainLastResult> {
    return Promise.resolve(
      fixturesOf(this).askExplainLast ?? { record: null, reason: "no_ask_since_start" },
    );
  }

  diagSnapshot(): Promise<DiagSnapshot> {
    return Promise.resolve(
      fixturesOf(this).diagSnapshot ?? {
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
      fixturesOf(this).adminStatus ?? {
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
}
