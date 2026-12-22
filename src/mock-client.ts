/**
 * The in-memory double. Like the real client it is one class per domain, under `mock-client/`, chained
 * from `MockCore`.
 */

import type { WhyBrief } from "@nimbus-dev/sdk";
import { MockSharing } from "./mock-client/sharing.js";
import type { NimbusClientLike } from "./nimbus-client/client-like.js";

export type { MockClientFixtures } from "./mock-client/fixtures.js";

/**
 * In-memory stub for scripts/tests without a running Gateway.
 * Implements {@link NimbusClientLike}, so it stays in sync with the real client.
 */
export class MockClient extends MockSharing implements NimbusClientLike {}

/**
 * High-fidelity `WhyBrief` sample: one finding per `WhyLane`, for consumers
 * that want a realistic fixture instead of constructing their own. Null/empty
 * variants stay the consumer's own test to build (YAGNI) — this is the one
 * rich fixture the client ships.
 */
export const WHY_BRIEF_FIXTURE: WhyBrief = {
  agentVersion: 1,
  generatedAt: 1,
  latencyMs: 5,
  gaps: [],
  kind: "why",
  query: { ref: "src/retry.ts", line: 42 },
  subject: { repoRoot: "/repo", filePath: "src/retry.ts", lineNo: 42, symbol: "retryBackoff" },
  findings: (
    ["authorship", "pull_request", "ticket", "discussion", "driver", "downstream"] as const
  ).map((lane, i) => ({
    lane,
    title: `${lane} finding`,
    detail: `${lane} detail`,
    url: `https://x/${lane}`,
    occurredAt: 1_700_000_000_000 + i,
    entityId: `e${i}`,
  })),
};
