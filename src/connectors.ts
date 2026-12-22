/** Types for connector management (`connector.*`). */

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
