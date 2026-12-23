/**
 * The `watcher.*` namespace, reads only: the owner's watchers (a condition over the index and what
 * to do when it matches) and when each fired. Both read the local database: no model, no
 * connector call, nothing written, and no declared kind is needed. Creating, deleting, pausing
 * and resuming a watcher are not typed. The namespace is refused over the LAN.
 *
 * Source: `packages/gateway/src/ipc/automation-rpc/watcher.ts`, `automation/watcher-store.ts`
 * (`WatcherRow`, sent as stored) and `automation/watcher-history.ts`.
 */

import { arr, nullableNum, nullableStr, num, record, str } from "./validate.js";

/** One watcher, in the gateway's stored (snake_case) form. Unknown keys pass through. */
export type Watcher = {
  id: string;
  name: string;
  /** `1` on, `0` paused. */
  enabled: number;
  condition_type: string;
  /** The condition as stored JSON text; the gateway does not promise that it parses. */
  condition_json: string;
  action_type: string;
  /** The action as stored JSON text. */
  action_json: string;
  created_at: number;
  last_checked_at: number | null;
  last_fired_at: number | null;
  graph_predicate_json: string | null;
};

/** Result of {@link NimbusClient.watcherList}, ordered by name. */
export type WatcherListResult = { watchers: Watcher[] };

/** Parameters for {@link NimbusClient.watcherHistory}. */
export type WatcherHistoryParams = {
  watcherId: string;
  /** 1 to 500, default 50. Refused outside that here: the gateway would answer an empty list for 0. */
  limit?: number;
};

/** One firing. `actionResult` is `null` when none was recorded. */
export type WatcherHistoryEvent = {
  firedAt: number;
  /** What matched, as stored text. */
  conditionSnapshot: string;
  actionResult: string | null;
};

/** Result of {@link NimbusClient.watcherHistory}, newest first; empty for an unknown id too. */
export type WatcherHistoryResult = { events: WatcherHistoryEvent[] };

const HISTORY_DEFAULT = 50;
const HISTORY_MAX = 500;

/** The wire object for `watcher.listHistory`, which requires `limit`. Throws a `RangeError` on a bad one. */
export function watcherHistoryWireParams(params: WatcherHistoryParams): Record<string, unknown> {
  const { watcherId, limit = HISTORY_DEFAULT } = params;
  if (watcherId === "") throw new RangeError("watcherHistory: watcherId must not be empty");
  if (!Number.isInteger(limit) || limit < 1 || limit > HISTORY_MAX) {
    throw new RangeError(`watcherHistory: limit must be a whole number from 1 to ${HISTORY_MAX}`);
  }
  return { watcherId, limit };
}

export function validateWatcherList(method: string, v: unknown): WatcherListResult {
  return {
    watchers: arr(method, record(method, v)["watchers"]).map((x) => {
      const o = record(method, x);
      return {
        ...o,
        id: str(method, o, "id"),
        name: str(method, o, "name"),
        enabled: num(method, o, "enabled"),
        condition_type: str(method, o, "condition_type"),
        condition_json: str(method, o, "condition_json"),
        action_type: str(method, o, "action_type"),
        action_json: str(method, o, "action_json"),
        created_at: num(method, o, "created_at"),
        last_checked_at: nullableNum(method, o, "last_checked_at"),
        last_fired_at: nullableNum(method, o, "last_fired_at"),
        graph_predicate_json: nullableStr(method, o, "graph_predicate_json"),
      };
    }),
  };
}

export function validateWatcherHistory(method: string, v: unknown): WatcherHistoryResult {
  return {
    events: arr(method, record(method, v)["events"]).map((x) => {
      const o = record(method, x);
      return {
        ...o,
        firedAt: num(method, o, "firedAt"),
        conditionSnapshot: str(method, o, "conditionSnapshot"),
        actionResult: nullableStr(method, o, "actionResult"),
      };
    }),
  };
}
