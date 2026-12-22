// Guards for ping, diagnostics and admin status.

import { describe, expect, test } from "bun:test";
import {
  validateDiagSnapshot,
  validateDiagVersion,
  validateGatewayPing,
  validateGatewayStatus,
  validateIndexMetrics,
} from "../src/validate.ts";
import { DIAG_SNAPSHOT_WIRE, GATEWAY_STATUS_WIRE, INDEX_METRICS } from "./_validate-wire.ts";

describe("validate — happy paths", () => {
  test("validateGatewayPing accepts the core shape, optional drift, and passes extras through", () => {
    const out = validateGatewayPing("m", {
      version: "0.22.0",
      uptime: 100,
      agentLimits: { maxAgentDepth: 6, maxToolCallsPerSession: 40 },
      drift: { lines: ["a"] },
      embeddingModel: "minilm",
    });
    expect(out.version).toBe("0.22.0");
    expect(out.drift).toEqual({ lines: ["a"] });
    expect(out["embeddingModel"]).toBe("minilm");
  });

  test("validateGatewayPing accepts a response with no drift", () => {
    const out = validateGatewayPing("m", {
      version: "0.22.0",
      uptime: 1,
      agentLimits: { maxAgentDepth: 6, maxToolCallsPerSession: 40 },
    });
    expect(out.drift).toBeUndefined();
  });

  test("validateDiagVersion accepts null commit/buildId", () => {
    expect(
      validateDiagVersion("m", { version: "0.22.0", commit: null, buildId: null, uptimeMs: 1 }),
    ).toEqual({ version: "0.22.0", commit: null, buildId: null, uptimeMs: 1 });
  });

  test("validateIndexMetrics accepts the full field list", () => {
    expect(validateIndexMetrics("m", INDEX_METRICS)).toEqual(INDEX_METRICS);
  });

  test("validateDiagSnapshot accepts the full nested shape incl. optional auto_update", () => {
    const withAutoUpdate = {
      ...DIAG_SNAPSHOT_WIRE,
      extensions: {
        disabled_pre_t2: 0,
        signature_disabled_count: 0,
        auto_update: { cached_updates_count: 1, interval_hours: 24, air_gap_blocked: true },
      },
    };
    const out = validateDiagSnapshot("m", withAutoUpdate);
    expect(out.extensions.auto_update).toEqual({
      cached_updates_count: 1,
      interval_hours: 24,
      air_gap_blocked: true,
    });
    expect(out.sandbox.linux_helper).toEqual({ available: true, reason: null });
  });

  test("validateDiagSnapshot accepts a null linux_helper and no auto_update", () => {
    // The shared fixture carries a PRESENT linux_helper, so this test used to pass
    // it straight through and never take the null arm its name promised.
    const out = validateDiagSnapshot("m", {
      ...DIAG_SNAPSHOT_WIRE,
      sandbox: { ...DIAG_SNAPSHOT_WIRE.sandbox, linux_helper: null },
    });
    expect(out.sandbox.linux_helper).toBeNull();
    expect(out.extensions.auto_update).toBeUndefined();
  });

  test("validateDiagSnapshot carries every optional connector-health field and a fired watcher", () => {
    const health = {
      connectorId: "slack",
      state: "backoff",
      backoffAttempt: 3,
      retryAfterMs: 1500,
      backoffUntilMs: 1_700_000_001_500,
      lastError: "429 Too Many Requests",
      lastSuccessfulSyncMs: 1_700_000_000_000,
      lastSyncAttemptMs: 1_700_000_000_900,
    };
    const watcher = { id: "w2", name: "deploys", enabled: false, lastFiredAtMs: 1_700_000_000_123 };
    const out = validateDiagSnapshot("m", {
      ...DIAG_SNAPSHOT_WIRE,
      connectorHealth: [health],
      watchers: [watcher],
    });
    expect(out.connectorHealth).toEqual([health]);
    expect(out.watchers).toEqual([watcher]);
  });

  test("validateGatewayStatus carries every optional field when the Gateway sends it", () => {
    const wire = {
      ...GATEWAY_STATUS_WIRE,
      policy: {
        signatureValid: true,
        pendingRestart: true,
        source: "peer" as const,
        org: "acme",
        version: 7,
        lastFetchedMs: 1_700_000_000_000,
      },
      peers: [{ peerId: "p1", reachable: false, lastSeenMs: 1_700_000_000_100 }],
      connectors: [
        { id: "c1", enabled: true, blockedByPolicy: true, health: "degraded", lastSyncMs: 99 },
      ],
      namespaces: [{ name: "ns", subscribers: 2, lastPropagateMs: 1_700_000_000_200 }],
      identity: { operatorValid: true, externalId: "okta|42" },
    };
    expect(validateGatewayStatus("m", wire)).toEqual(wire);
  });

  test("validateGatewayStatus accepts the full snapshot", () => {
    const out = validateGatewayStatus("m", GATEWAY_STATUS_WIRE);
    expect(out.policy.source).toBe("anchor");
    expect(out.peers).toHaveLength(1);
    expect(out.identity).toEqual({ operatorValid: true });
  });
});

describe("validate — rejections throw IpcResponseError", () => {
  test("validateGatewayPing rejects a missing agentLimits", () => {
    expect(() => validateGatewayPing("m", { version: "v", uptime: 1 })).toThrow(
      /expected an object/,
    );
  });

  test("validateGatewayPing rejects malformed drift lines", () => {
    expect(() =>
      validateGatewayPing("m", {
        version: "v",
        uptime: 1,
        agentLimits: { maxAgentDepth: 1, maxToolCallsPerSession: 1 },
        drift: { lines: [1, 2] },
      }),
    ).toThrow(/drift "lines" must be strings/);
  });

  test("validateDiagVersion rejects a non-string/non-null commit", () => {
    expect(() =>
      validateDiagVersion("m", { version: "v", commit: 7, buildId: null, uptimeMs: 1 }),
    ).toThrow(/"commit" must be a string or null/);
  });

  test("validateDiagVersion rejects a non-string/non-null buildId", () => {
    expect(() =>
      validateDiagVersion("m", { version: "v", commit: null, buildId: 7, uptimeMs: 1 }),
    ).toThrow(/"buildId" must be a string or null/);
  });

  test("validateIndexMetrics rejects a non-numeric itemCountByService value", () => {
    expect(() =>
      validateIndexMetrics("m", { ...INDEX_METRICS, itemCountByService: { github: "many" } }),
    ).toThrow(/"itemCountByService" values must be numbers/);
  });

  test("validateIndexMetrics rejects a non-number/non-null lastSuccessfulSyncByConnector value", () => {
    expect(() =>
      validateIndexMetrics("m", {
        ...INDEX_METRICS,
        lastSuccessfulSyncByConnector: { github: "never" },
      }),
    ).toThrow(/"lastSuccessfulSyncByConnector" values must be a number or null/);
  });

  test("validateDiagSnapshot rejects an invalid sandbox network value", () => {
    expect(() =>
      validateDiagSnapshot("m", {
        ...DIAG_SNAPSHOT_WIRE,
        sandbox: {
          ...DIAG_SNAPSHOT_WIRE.sandbox,
          platform_capabilities: { network: "bogus", reason: null },
        },
      }),
    ).toThrow(/"network" must be/);
  });

  test("validateDiagSnapshot rejects a non-number/non-null lastFiredAtMs", () => {
    expect(() =>
      validateDiagSnapshot("m", {
        ...DIAG_SNAPSHOT_WIRE,
        watchers: [{ ...DIAG_SNAPSHOT_WIRE.watchers[0], lastFiredAtMs: "never" }],
      }),
    ).toThrow(/"lastFiredAtMs" must be a number or null/);
  });

  test("validateDiagSnapshot rejects a non-finite lastFiredAtMs, not only a non-number", () => {
    // Reachable from the wire: JSON has no Infinity literal, but an overflowing
    // number does parse to one. NaN is the other value a number type check lets by.
    const overflowed = JSON.parse("1e999") as number;
    expect(overflowed).toBe(Number.POSITIVE_INFINITY);
    for (const lastFiredAtMs of [overflowed, Number.NaN]) {
      expect(() =>
        validateDiagSnapshot("m", {
          ...DIAG_SNAPSHOT_WIRE,
          watchers: [{ ...DIAG_SNAPSHOT_WIRE.watchers[0], lastFiredAtMs }],
        }),
      ).toThrow(/"lastFiredAtMs" must be a number or null/);
    }
  });

  test("validateDiagSnapshot rejects a non-string/non-null platform reason", () => {
    expect(() =>
      validateDiagSnapshot("m", {
        ...DIAG_SNAPSHOT_WIRE,
        sandbox: {
          ...DIAG_SNAPSHOT_WIRE.sandbox,
          platform_capabilities: { network: "per_host", reason: 7 },
        },
      }),
    ).toThrow(/platform_capabilities "reason" must be a string or null/);
  });

  test("validateDiagSnapshot rejects a non-string/non-null Linux helper reason", () => {
    expect(() =>
      validateDiagSnapshot("m", {
        ...DIAG_SNAPSHOT_WIRE,
        sandbox: {
          ...DIAG_SNAPSHOT_WIRE.sandbox,
          linux_helper: { available: true, reason: 7 },
        },
      }),
    ).toThrow(/linux_helper "reason" must be a string or null/);
  });

  test("validateGatewayStatus rejects an invalid policy source", () => {
    expect(() =>
      validateGatewayStatus("m", {
        ...GATEWAY_STATUS_WIRE,
        policy: { ...GATEWAY_STATUS_WIRE.policy, source: "bogus" },
      }),
    ).toThrow(/"source" must be "anchor", "peer", or "none"/);
  });
});
