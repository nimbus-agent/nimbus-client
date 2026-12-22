// Guards for connector replies.

import { describe, expect, test } from "bun:test";
import {
  IpcResponseError,
  validateConnectorAddMcp,
  validateConnectorAuth,
  validateConnectorHealthHistory,
  validateConnectorReindex,
  validateConnectorRemove,
  validateConnectorSetConfig,
  validateConnectorStatusResult,
  validateConnectorSyncStatusList,
} from "../src/validate.ts";

const SYNC_STATUS_WIRE = {
  serviceId: "github",
  status: "ok",
  lastSyncAt: 1,
  nextSyncAt: 2,
  intervalMs: 300_000,
  itemCount: 5,
  lastError: null,
  consecutiveFailures: 0,
  depth: "metadata_only",
  enabled: true,
};

describe("validateConnectorSyncStatusList / validateConnectorStatusResult", () => {
  test("accepts a well-formed list and optional health fields", () => {
    const out = validateConnectorSyncStatusList("m", [
      { ...SYNC_STATUS_WIRE, healthState: "healthy", healthRetryAfterMs: null },
    ]);
    expect(out[0]?.healthState).toBe("healthy");
    expect(out[0]?.healthRetryAfterMs).toBeNull();
  });

  test("rejects an unrecognised status value", () => {
    expect(() =>
      validateConnectorSyncStatusList("m", [{ ...SYNC_STATUS_WIRE, status: "bogus" }]),
    ).toThrow(/"status" must be a recognised connector status/);
  });

  test("rejects an unrecognised depth value", () => {
    expect(() =>
      validateConnectorSyncStatusList("m", [{ ...SYNC_STATUS_WIRE, depth: "bogus" }]),
    ).toThrow(/"depth" must be/);
  });

  test("rejects a non-number/non-null lastSyncAt", () => {
    expect(() =>
      validateConnectorSyncStatusList("m", [{ ...SYNC_STATUS_WIRE, lastSyncAt: "soon" }]),
    ).toThrow(/"lastSyncAt" must be a number or null/);
  });

  test("connectorStatus result omits telemetry when absent and includes it when present", () => {
    const withoutTelemetry = validateConnectorStatusResult("m", SYNC_STATUS_WIRE);
    expect(withoutTelemetry.telemetry).toBeUndefined();

    const withTelemetry = validateConnectorStatusResult("m", {
      ...SYNC_STATUS_WIRE,
      telemetry: [
        {
          startedAt: 1,
          durationMs: 2,
          itemsUpserted: 3,
          itemsDeleted: 0,
          bytesTransferred: null,
          hadMore: false,
          errorMsg: null,
        },
      ],
    });
    expect(withTelemetry.telemetry).toHaveLength(1);
  });
});

describe("validateConnectorHealthHistory", () => {
  test("accepts a well-formed row with a null fromState/reason", () => {
    const out = validateConnectorHealthHistory("m", [
      {
        id: 1,
        connectorId: "github",
        fromState: null,
        toState: "healthy",
        reason: null,
        occurredAtMs: 5,
      },
    ]);
    expect(out[0]?.fromState).toBeNull();
  });

  test("rejects a row missing toState", () => {
    expect(() =>
      validateConnectorHealthHistory("m", [{ id: 1, connectorId: "github", occurredAtMs: 5 }]),
    ).toThrow(IpcResponseError);
  });
});

describe("validateConnectorSetConfig", () => {
  test("accepts every field null (nothing was requested)", () => {
    expect(
      validateConnectorSetConfig("m", {
        service: "github",
        intervalMs: null,
        depth: null,
        enabled: null,
      }),
    ).toEqual({ service: "github", intervalMs: null, depth: null, enabled: null });
  });

  test("carries the values the gateway actually applied", () => {
    // Every existing case here sends nulls or a bad type, so the arm that returns
    // a real value was never taken: a `nullableBool` that answered null whatever
    // it was given would have passed the whole suite, and every consumer reading
    // `enabled` off a successful setConfig would see null.
    expect(
      validateConnectorSetConfig("m", {
        service: "github",
        intervalMs: 900_000,
        depth: "full",
        enabled: true,
      }),
    ).toEqual({ service: "github", intervalMs: 900_000, depth: "full", enabled: true });
  });

  test("rejects a non-boolean, non-null enabled", () => {
    expect(() =>
      validateConnectorSetConfig("m", {
        service: "github",
        intervalMs: null,
        depth: null,
        enabled: "yes",
      }),
    ).toThrow(/"enabled" must be a boolean or null/);
  });
});

describe("validateConnectorReindex", () => {
  test("accepts a shallow and a deepen result", () => {
    expect(
      validateConnectorReindex("m", { itemsAffected: 2, depth: "metadata_only", mode: "shallow" }),
    ).toEqual({ itemsAffected: 2, depth: "metadata_only", mode: "shallow" });
    expect(
      validateConnectorReindex("m", { itemsAffected: 0, depth: "full", mode: "deepen" }),
    ).toEqual({ itemsAffected: 0, depth: "full", mode: "deepen" });
  });

  test("accepts the gateway's third mode variant", () => {
    // `connectors/reindex.ts:14` declares "deepen" | "shallow" | "same". "same" is
    // currently unreachable in reindexConnector(), but the declared type is the
    // contract — rejecting it would throw on a legitimate response if that branch
    // is ever activated.
    expect(
      validateConnectorReindex("m", { itemsAffected: 0, depth: "summary", mode: "same" }),
    ).toEqual({ itemsAffected: 0, depth: "summary", mode: "same" });
  });

  test("rejects an unrecognised mode", () => {
    expect(() =>
      validateConnectorReindex("m", { itemsAffected: 0, depth: "full", mode: "bogus" }),
    ).toThrow(/"mode" must be "shallow", "deepen", or "same"/);
  });

  test("rejects an unrecognised depth", () => {
    expect(() =>
      validateConnectorReindex("m", { itemsAffected: 0, depth: "bogus", mode: "shallow" }),
    ).toThrow(/"depth" must be/);
  });
});

describe("validateConnectorAuth", () => {
  test("accepts the uniform success shape", () => {
    expect(
      validateConnectorAuth("m", { ok: true, serviceId: "github", scopesGranted: ["repo"] }),
    ).toEqual({ ok: true, serviceId: "github", scopesGranted: ["repo"] });
  });

  test("rejects ok: false — connector.auth never returns a resolved failure shape", () => {
    expect(() =>
      validateConnectorAuth("m", { ok: false, serviceId: "github", scopesGranted: [] }),
    ).toThrow(/"ok" must be true/);
  });

  test("rejects a non-string entry in scopesGranted", () => {
    expect(() =>
      validateConnectorAuth("m", { ok: true, serviceId: "github", scopesGranted: [1] }),
    ).toThrow(/"scopesGranted" must contain only strings/);
  });

  test("rejects a missing ok as not a boolean", () => {
    expect(() => validateConnectorAuth("m", { serviceId: "github", scopesGranted: [] })).toThrow(
      /"ok" must be a boolean/,
    );
  });

  test("rejects a scopesGranted that is not an array", () => {
    expect(() =>
      validateConnectorAuth("m", { ok: true, serviceId: "github", scopesGranted: "repo" }),
    ).toThrow(/expected an array/);
  });

  // Which error a payload wrong in two places reports is part of the contract: ok is
  // checked first, then scopesGranted, then serviceId.
  test("checks ok before scopesGranted", () => {
    expect(() =>
      validateConnectorAuth("m", { ok: false, serviceId: "github", scopesGranted: [1] }),
    ).toThrow(/"ok" must be true/);
  });

  test("checks scopesGranted before serviceId", () => {
    expect(() => validateConnectorAuth("m", { ok: true, scopesGranted: [1] })).toThrow(
      /"scopesGranted" must contain only strings/,
    );
  });
});

describe("validateConnectorAddMcp / validateConnectorRemove — HITL dual-shape", () => {
  test("addMcp accepts the approved shape", () => {
    expect(validateConnectorAddMcp("m", { ok: true, serviceId: "mcp_x" })).toEqual({
      ok: true,
      serviceId: "mcp_x",
    });
  });

  test("addMcp accepts the denied shape without requiring ok/serviceId", () => {
    expect(validateConnectorAddMcp("m", { status: "rejected", reason: "no" })).toEqual({
      status: "rejected",
      reason: "no",
    });
  });

  test("addMcp rejects ok: false (not a recognised denial, not a valid success)", () => {
    expect(() => validateConnectorAddMcp("m", { ok: false, serviceId: "mcp_x" })).toThrow(
      /"ok" must be true/,
    );
  });

  test("remove rejects ok: false (not a recognised denial, not a valid success)", () => {
    expect(() =>
      validateConnectorRemove("m", { ok: false, itemsDeleted: 0, vaultKeysRemoved: [] }),
    ).toThrow(/"ok" must be true/);
  });

  test("remove accepts the approved shape with vaultKeysRemoved", () => {
    expect(
      validateConnectorRemove("m", { ok: true, itemsDeleted: 2, vaultKeysRemoved: ["a.b"] }),
    ).toEqual({ ok: true, itemsDeleted: 2, vaultKeysRemoved: ["a.b"] });
  });

  test("remove accepts the denied shape", () => {
    expect(validateConnectorRemove("m", { status: "rejected", reason: "no" })).toEqual({
      status: "rejected",
      reason: "no",
    });
  });

  test("remove rejects a non-string entry in vaultKeysRemoved", () => {
    expect(() =>
      validateConnectorRemove("m", { ok: true, itemsDeleted: 0, vaultKeysRemoved: [1] }),
    ).toThrow(/"vaultKeysRemoved" must contain only strings/);
  });

  test("addMcp rejects a missing ok as not a boolean", () => {
    expect(() => validateConnectorAddMcp("m", { serviceId: "mcp_x" })).toThrow(
      /"ok" must be a boolean/,
    );
  });

  test("remove rejects a missing vaultKeysRemoved", () => {
    expect(() => validateConnectorRemove("m", { ok: true, itemsDeleted: 0 })).toThrow(
      /expected an array/,
    );
  });

  // Same ordering contract as connector.auth: ok, then vaultKeysRemoved, then itemsDeleted.
  test("remove checks ok before vaultKeysRemoved", () => {
    expect(() =>
      validateConnectorRemove("m", { ok: false, itemsDeleted: 0, vaultKeysRemoved: [1] }),
    ).toThrow(/"ok" must be true/);
  });

  test("remove checks vaultKeysRemoved before itemsDeleted", () => {
    expect(() => validateConnectorRemove("m", { ok: true, vaultKeysRemoved: [1] })).toThrow(
      /"vaultKeysRemoved" must contain only strings/,
    );
  });
});
