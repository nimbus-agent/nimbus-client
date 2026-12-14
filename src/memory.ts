/**
 * The `memory.*` namespace (Nimbus Phase 10 long-term episodic memory): the owner's view of the
 * summaries the gateway keeps of past conversations. Only the read, `memory.list`, is typed here;
 * `memory.forget` is a write served to `cli` and `ui` connections only, and is not exposed.
 *
 * `memory.list` needs a connection opened with `kind` `cli`, `ui` or `editor`: any other (one that
 * declared nothing, or `mcp`) is refused with `ERR_MEMORY_FORBIDDEN_CLIENT`. It reads the local
 * database: no model is reached and nothing is written. On a demo gateway, or one without a session
 * memory store or with an index older than schema V107, it is refused with `ERR_MEMORY_UNAVAILABLE`.
 * It answers while `[memory] episodic = false` too (`enabled: false`). The namespace is refused over
 * the LAN.
 *
 * Source: `packages/gateway/src/ipc/memory-rpc.ts` (`MemoryListReply`, `limitOf`, `offsetOf`) and
 * `memory/episodic-store.ts` (`StoredMemory`).
 */

import { arr, bool, num, record, str } from "./validate.js";

/** Parameters for {@link NimbusClient.memoryList}. */
export type MemoryListParams = {
  /** An integer 1 to 500 (default 100); a value outside is refused, not clamped. */
  limit?: number;
  /** An integer 0 or more (default 0). Page with it until `total` memories are read. */
  offset?: number;
};

/** One stored conversation summary. Unknown keys pass through. */
export type StoredMemory = {
  /** `mem_` plus 16 hex digits. */
  id: string;
  sessionId: string;
  summary: string;
  turnCount: number;
  startedAt: number;
  endedAt: number;
  createdAt: number;
  /** Whether the summary has an embedding (and so can be recalled by similarity). */
  embedded: boolean;
};

/** Result of {@link NimbusClient.memoryList}. Unknown keys pass through. */
export type MemoryListResult = {
  /** `[memory] episodic`: whether new conversations are summarised. */
  enabled: boolean;
  retentionDays: number;
  /** Turns waiting to be summarised. */
  pendingTurns: number;
  /** Every retained memory, not just this page. */
  total: number;
  memories: StoredMemory[];
};

/** The wire object for `memory.list`: absent fields are omitted. */
export function memoryListWireParams(params: MemoryListParams): Record<string, unknown> {
  return {
    ...(params.limit === undefined ? {} : { limit: params.limit }),
    ...(params.offset === undefined ? {} : { offset: params.offset }),
  };
}

export function validateMemoryList(method: string, v: unknown): MemoryListResult {
  const o = record(method, v);
  return {
    ...o,
    enabled: bool(method, o, "enabled"),
    retentionDays: num(method, o, "retentionDays"),
    pendingTurns: num(method, o, "pendingTurns"),
    total: num(method, o, "total"),
    memories: arr(method, o["memories"]).map((m) => {
      const r = record(method, m);
      return {
        ...r,
        id: str(method, r, "id"),
        sessionId: str(method, r, "sessionId"),
        summary: str(method, r, "summary"),
        turnCount: num(method, r, "turnCount"),
        startedAt: num(method, r, "startedAt"),
        endedAt: num(method, r, "endedAt"),
        createdAt: num(method, r, "createdAt"),
        embedded: bool(method, r, "embedded"),
      };
    }),
  };
}
