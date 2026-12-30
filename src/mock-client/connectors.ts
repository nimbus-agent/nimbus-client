/**
 * The mock's side of `../nimbus-client/connectors.ts`.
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
import type {
  RegistryCallOptions,
  RegistryInfoParams,
  RegistryInfoResult,
  RegistryListResult,
  RegistrySearchParams,
  RegistrySearchResult,
} from "../registry.js";
import { MockAutomation } from "./automation.js";
import { fixturesOf } from "./core.js";

export class MockConnector extends MockAutomation {
  async catalogList(): Promise<CatalogListResult> {
    return (
      fixturesOf(this).catalogList ?? {
        agents: [],
        connectors: [],
        suggestedConnectors: [],
        visibility: { basis: "all", packs: [], notes: [] },
      }
    );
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

  connectorListStatus(_params?: { serviceId?: string }): Promise<ConnectorSyncStatus[]> {
    return Promise.resolve(fixturesOf(this).connectorSyncStatuses ?? []);
  }

  connectorStatus(params: ConnectorStatusParams): Promise<ConnectorStatusResult> {
    return Promise.resolve(
      fixturesOf(this).connectorStatus ?? this.defaultConnectorStatus(params.serviceId),
    );
  }

  connectorHealthHistory(
    _params: ConnectorHealthHistoryParams,
  ): Promise<ConnectorHealthHistoryEntry[]> {
    return Promise.resolve(fixturesOf(this).connectorHealthHistory ?? []);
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
      fixturesOf(this).connectorSetConfig ?? {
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
      fixturesOf(this).connectorAuth ?? {
        ok: true,
        serviceId: params.serviceId,
        scopesGranted: [],
      },
    );
  }

  connectorAddMcp(params: ConnectorAddMcpParams): Promise<ConnectorAddMcpResult> {
    return Promise.resolve(
      fixturesOf(this).connectorAddMcp ?? { ok: true, serviceId: params.serviceId },
    );
  }

  connectorRemove(_params: ConnectorRemoveParams): Promise<ConnectorRemoveResult> {
    return Promise.resolve(
      fixturesOf(this).connectorRemove ?? { ok: true, itemsDeleted: 0, vaultKeysRemoved: [] },
    );
  }

  connectorReindex(params: ConnectorReindexParams): Promise<ConnectorReindexResult> {
    return Promise.resolve(
      fixturesOf(this).connectorReindex ?? {
        itemsAffected: 0,
        depth: params.depth ?? "metadata_only",
        mode: "shallow",
      },
    );
  }

  subscribeConnectorConfigChanged(_handler: (ev: ConnectorConfigChanged) => void): {
    dispose(): void;
  } {
    return { dispose: () => undefined };
  }

  registryList(): Promise<RegistryListResult> {
    return Promise.resolve(fixturesOf(this).registryList ?? { registries: [] });
  }

  registrySearch(
    _params: RegistrySearchParams,
    _opts?: RegistryCallOptions,
  ): Promise<RegistrySearchResult> {
    return Promise.resolve(fixturesOf(this).registrySearch ?? { results: [], errors: [] });
  }

  registryInfo(
    params: RegistryInfoParams,
    _opts?: RegistryCallOptions,
  ): Promise<RegistryInfoResult> {
    const { registryInfo } = fixturesOf(this);
    if (registryInfo !== undefined) return Promise.resolve(registryInfo);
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
}
