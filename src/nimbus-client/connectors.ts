/**
 * Connectors and the extension registries.
 */

import type { CatalogListResult } from "../catalog.js";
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
import type { NimbusClient } from "../nimbus-client.js";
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
} from "../registry.js";
import {
  validateCatalogList,
  validateConnectorAddMcp,
  validateConnectorAuth,
  validateConnectorHealthHistory,
  validateConnectorReindex,
  validateConnectorRemove,
  validateConnectorSetConfig,
  validateConnectorStatusResult,
  validateConnectorSyncStatusList,
  validateOk,
} from "../validate.js";
import { AutomationClient } from "./automation.js";
import { ipcOf } from "./core.js";
import { subscribeToNotifications } from "./subscribe.js";

/** The post-change snapshot a notification carries, or `null` when a field is missing. */
function readConnectorConfigChanged(params: unknown): ConnectorConfigChanged | null {
  if (typeof params !== "object" || params === null) return null;
  const p = params as Record<string, unknown>;
  if (
    typeof p["service"] !== "string" ||
    typeof p["intervalMs"] !== "number" ||
    typeof p["depth"] !== "string" ||
    typeof p["enabled"] !== "boolean"
  ) {
    return null;
  }
  return {
    service: p["service"],
    intervalMs: p["intervalMs"],
    depth: p["depth"],
    enabled: p["enabled"],
  };
}

export class ConnectorClient extends AutomationClient {
  /**
   * Read agents and connectors, including how each built-in connector signs in.
   * Unknown connector kinds are skipped. Clean extension and user MCP names before
   * printing them to a terminal. Older gateways reject the call with "method not found".
   */
  async catalogList(): Promise<CatalogListResult> {
    return validateCatalogList("catalog.list", await ipcOf(this).call("catalog.list"));
  }

  /** List every registered connector's sync status, or one when `serviceId` is passed (read-only). */
  async connectorListStatus(params: { serviceId?: string } = {}): Promise<ConnectorSyncStatus[]> {
    const raw = await ipcOf(this).call("connector.listStatus", { serviceId: params.serviceId });
    return validateConnectorSyncStatusList("connector.listStatus", raw);
  }

  /** One connector's sync status, optionally with its last 15 sync-telemetry rows (read-only). */
  async connectorStatus(params: ConnectorStatusParams): Promise<ConnectorStatusResult> {
    const raw = await ipcOf(this).call("connector.status", {
      serviceId: params.serviceId,
      includeStats: params.includeStats,
    });
    return validateConnectorStatusResult("connector.status", raw);
  }

  /** A connector's health-state transition history (read-only). */
  async connectorHealthHistory(
    params: ConnectorHealthHistoryParams,
  ): Promise<ConnectorHealthHistoryEntry[]> {
    const raw = await ipcOf(this).call("connector.healthHistory", {
      service: params.service,
      limit: params.limit,
    });
    return validateConnectorHealthHistory("connector.healthHistory", raw);
  }

  /** Pause a registered connector's scheduled sync (mutates state; not HITL-gated). */
  async connectorPause(params: ConnectorServiceParams): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("connector.pause", { serviceId: params.serviceId });
    return validateOk("connector.pause", raw);
  }

  /** Resume a paused connector's scheduled sync (mutates state; not HITL-gated). */
  async connectorResume(params: ConnectorServiceParams): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("connector.resume", { serviceId: params.serviceId });
    return validateOk("connector.resume", raw);
  }

  /** Change a connector's sync interval (mutates state; not HITL-gated). */
  async connectorSetInterval(params: ConnectorSetIntervalParams): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("connector.setInterval", {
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
    const raw = await ipcOf(this).call("connector.setConfig", {
      serviceId: params.serviceId,
      intervalMs: params.intervalMs,
      depth: params.depth,
      enabled: params.enabled,
    });
    return validateConnectorSetConfig("connector.setConfig", raw);
  }

  /** Force an immediate sync, optionally clearing the cursor for a full re-sync (mutates state; not HITL-gated). */
  async connectorSync(params: ConnectorSyncParams): Promise<{ ok: boolean }> {
    const raw = await ipcOf(this).call("connector.sync", {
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
    const raw = await ipcOf(this).call("connector.auth", params);
    return validateConnectorAuth("connector.auth", raw);
  }

  /**
   * Register a user-defined MCP connector. **HITL-gated (I2)**: this call
   * blocks until the owner answers the `consent.request` prompt the
   * Gateway raises for it — see {@link NimbusClient.subscribeHitl} and
   * {@link NimbusClient.consentRespond}. The resolved shape differs by
   * outcome; see {@link ConnectorAddMcpResult}.
   */
  async connectorAddMcp(params: ConnectorAddMcpParams): Promise<ConnectorAddMcpResult> {
    const raw = await ipcOf(this).call("connector.addMcp", {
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
    const raw = await ipcOf(this).call("connector.remove", {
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
    const raw = await ipcOf(this).call("connector.reindex", {
      service: params.service,
      depth: params.depth,
    });
    return validateConnectorReindex("connector.reindex", raw);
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
    return subscribeToNotifications(
      ipcOf(this),
      [["connector.configChanged", readConnectorConfigChanged]],
      handler,
    );
  }

  /**
   * The registries the owner added (`registry.list`), from the gateway's own database. Fetches
   * nothing, reaches no model and writes nothing. `extensionCount` is always `null` here. The
   * built-in public registry is not listed. The namespace is refused over the LAN.
   */
  async registryList(): Promise<RegistryListResult> {
    const raw = await ipcOf(this).call("registry.list", {});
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
    const raw = await ipcOf(this).call(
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
    const raw = await ipcOf(this).call(
      "registry.info",
      registryInfoWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateRegistryInfo("registry.info", raw, params.reportOnly === true);
  }
}
