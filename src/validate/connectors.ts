/** Guards for connector replies. */

import type {
  ConnectorAddMcpResult,
  ConnectorAuthResult,
  ConnectorHealthHistoryEntry,
  ConnectorReindexResult,
  ConnectorRemoveResult,
  ConnectorSetConfigResult,
  ConnectorStatusResult,
  ConnectorSyncStatus,
  ConnectorSyncTelemetry,
} from "../connectors.js";
import {
  arr,
  bool,
  IpcResponseError,
  nullableBool,
  nullableNum,
  nullableStr,
  num,
  optStr,
  record,
  requireOk,
  str,
  strArr,
} from "./readers.js";

const CONNECTOR_STATUS_VALUES = new Set<string>(["ok", "syncing", "paused", "backoff", "error"]);

const CONNECTOR_DEPTH_VALUES = new Set<string>(["metadata_only", "summary", "full"]);

/** A single `connector.listStatus` / `connector.status` row. Mirrors the Gateway's `SyncStatus`. */
export function validateConnectorSyncStatus(method: string, v: unknown): ConnectorSyncStatus {
  const o = record(method, v);
  const status = o["status"];
  if (typeof status !== "string" || !CONNECTOR_STATUS_VALUES.has(status)) {
    throw new IpcResponseError(method, `"status" must be a recognised connector status`);
  }
  const depth = o["depth"];
  if (typeof depth !== "string" || !CONNECTOR_DEPTH_VALUES.has(depth)) {
    throw new IpcResponseError(method, `"depth" must be "metadata_only", "summary", or "full"`);
  }
  const result: ConnectorSyncStatus = {
    serviceId: str(method, o, "serviceId"),
    status: status as ConnectorSyncStatus["status"],
    lastSyncAt: nullableNum(method, o, "lastSyncAt"),
    nextSyncAt: nullableNum(method, o, "nextSyncAt"),
    intervalMs: num(method, o, "intervalMs"),
    itemCount: num(method, o, "itemCount"),
    lastError: nullableStr(method, o, "lastError"),
    consecutiveFailures: num(method, o, "consecutiveFailures"),
    depth: depth as ConnectorSyncStatus["depth"],
    enabled: bool(method, o, "enabled"),
  };
  const healthState = optStr(o, "healthState");
  if (healthState !== undefined) result.healthState = healthState;
  if (o["healthRetryAfterMs"] !== undefined) {
    result.healthRetryAfterMs = nullableNum(method, o, "healthRetryAfterMs");
  }
  return result;
}

/** Result of `connector.listStatus`. */
export function validateConnectorSyncStatusList(method: string, v: unknown): ConnectorSyncStatus[] {
  return arr(method, v).map((r) => validateConnectorSyncStatus(method, r));
}

function validateConnectorSyncTelemetry(method: string, v: unknown): ConnectorSyncTelemetry {
  const o = record(method, v);
  return {
    startedAt: num(method, o, "startedAt"),
    durationMs: num(method, o, "durationMs"),
    itemsUpserted: num(method, o, "itemsUpserted"),
    itemsDeleted: num(method, o, "itemsDeleted"),
    bytesTransferred: nullableNum(method, o, "bytesTransferred"),
    hadMore: bool(method, o, "hadMore"),
    errorMsg: nullableStr(method, o, "errorMsg"),
  };
}

/** Result of `connector.status`. `telemetry` is present only when `includeStats: true` was passed. */
export function validateConnectorStatusResult(method: string, v: unknown): ConnectorStatusResult {
  const base = validateConnectorSyncStatus(method, v);
  const o = record(method, v);
  if (o["telemetry"] === undefined) return base;
  return {
    ...base,
    telemetry: arr(method, o["telemetry"]).map((t) => validateConnectorSyncTelemetry(method, t)),
  };
}

function validateConnectorHealthHistoryEntry(
  method: string,
  v: unknown,
): ConnectorHealthHistoryEntry {
  const o = record(method, v);
  return {
    id: num(method, o, "id"),
    connectorId: str(method, o, "connectorId"),
    fromState: nullableStr(method, o, "fromState"),
    toState: str(method, o, "toState"),
    reason: nullableStr(method, o, "reason"),
    occurredAtMs: num(method, o, "occurredAtMs"),
  };
}

/** Result of `connector.healthHistory`. */
export function validateConnectorHealthHistory(
  method: string,
  v: unknown,
): ConnectorHealthHistoryEntry[] {
  return arr(method, v).map((r) => validateConnectorHealthHistoryEntry(method, r));
}

/** Result of `connector.setConfig`. */
export function validateConnectorSetConfig(method: string, v: unknown): ConnectorSetConfigResult {
  const o = record(method, v);
  return {
    service: str(method, o, "service"),
    intervalMs: nullableNum(method, o, "intervalMs"),
    depth: nullableStr(method, o, "depth"),
    enabled: nullableBool(method, o, "enabled"),
  };
}

/** Result of `connector.reindex`. */
export function validateConnectorReindex(method: string, v: unknown): ConnectorReindexResult {
  const o = record(method, v);
  const depth = o["depth"];
  if (typeof depth !== "string" || !CONNECTOR_DEPTH_VALUES.has(depth)) {
    throw new IpcResponseError(method, `"depth" must be "metadata_only", "summary", or "full"`);
  }
  const mode = o["mode"];
  if (mode !== "shallow" && mode !== "deepen" && mode !== "same") {
    throw new IpcResponseError(method, `"mode" must be "shallow", "deepen", or "same"`);
  }
  return {
    itemsAffected: num(method, o, "itemsAffected"),
    depth: depth as ConnectorReindexResult["depth"],
    mode,
  };
}

/** Result of `connector.auth`: identical across every provider. */
export function validateConnectorAuth(method: string, v: unknown): ConnectorAuthResult {
  const o = record(method, v);
  requireOk(method, o);
  const scopesGranted = strArr(method, o, "scopesGranted");
  return { ok: true, serviceId: str(method, o, "serviceId"), scopesGranted };
}

/**
 * A HITL-gated `connector.*` result: either the denied/disconnected shape
 * (`{ status: "rejected", reason }`) or the caller-supplied success shape.
 */
function validateGatedOrElse<T>(
  method: string,
  v: unknown,
  validateSuccess: (method: string, o: Record<string, unknown>) => T,
): T | { status: "rejected"; reason: string } {
  const o = record(method, v);
  if (o["status"] === "rejected") {
    return { status: "rejected", reason: str(method, o, "reason") };
  }
  return validateSuccess(method, o);
}

/** Result of `connector.addMcp`. See {@link ConnectorAddMcpResult} for the dual-shape contract. */
export function validateConnectorAddMcp(method: string, v: unknown): ConnectorAddMcpResult {
  return validateGatedOrElse(method, v, (m, o) => {
    requireOk(m, o);
    return { ok: true as const, serviceId: str(m, o, "serviceId") };
  });
}

/** Result of `connector.remove`. See {@link ConnectorRemoveResult} for the dual-shape contract. */
export function validateConnectorRemove(method: string, v: unknown): ConnectorRemoveResult {
  return validateGatedOrElse(method, v, (m, o) => {
    requireOk(m, o);
    const vaultKeysRemoved = strArr(m, o, "vaultKeysRemoved");
    return { ok: true as const, itemsDeleted: num(m, o, "itemsDeleted"), vaultKeysRemoved };
  });
}
