/**
 * The `tribal.*` namespace (Nimbus Phase 6 tribal knowledge): clusters of questions that keep being
 * asked in the watched chat channels, each a candidate for a knowledge-base page. Only the read,
 * `tribal.list`, is typed here; starting, stopping, scanning, dismissing and capturing are not
 * exposed.
 *
 * `tribal.list` reads the local database: no model, no connector call, nothing written, and no
 * declared kind is needed. The namespace is refused over the LAN, and exists only while
 * `[tribal].enabled`: a gateway with it off answers `Method not found`.
 *
 * The gateway's rows also carry `representativeVec`, the cluster's raw embedding. This client drops
 * it: {@link validateTribalList} builds a copy of each row without it and never mutates the wire
 * object.
 *
 * Source: `packages/gateway/src/ipc/tribal-rpc.ts`, `tribal/tribal-boot.ts` (`rpcCtx.list`,
 * `VALID_STATUSES`) and `tribal/cluster-store.ts` (`TribalCluster`).
 */

import { arr, nullableNum, nullableStr, num, record, str } from "./validate.js";

/** Where a cluster is in its life: seen, offered to the channel, written up, or dismissed. */
export type TribalClusterStatus = "pending" | "suggested" | "captured" | "dismissed";

/** Parameters for {@link NimbusClient.tribalList}. */
export type TribalListParams = {
  /** Only clusters in this state; otherwise every cluster. */
  status?: TribalClusterStatus;
};

/** One question cluster, without its embedding. Unknown keys pass through. */
export type TribalCluster = {
  clusterId: string;
  representativeQuestion: string;
  occurrenceCount: number;
  firstSeen: number;
  lastSeen: number;
  status: TribalClusterStatus | (string & {});
  channelId: string;
  platform: string;
  suggestedAt: number | null;
  cooldownUntil: number | null;
  /** The knowledge-base page written for it, once captured. */
  capturedPageRef: string | null;
};

/** Result of {@link NimbusClient.tribalList}: a bare array, newest `lastSeen` first. */
export type TribalListResult = TribalCluster[];

/** The wire object for `tribal.list`: an absent `status` is omitted. */
export function tribalListWireParams(params: TribalListParams): Record<string, unknown> {
  return params.status === undefined ? {} : { status: params.status };
}

export function validateTribalList(method: string, v: unknown): TribalListResult {
  return arr(method, v).map((c) => {
    const { representativeVec: _vec, ...rest } = record(method, c);
    return {
      ...rest,
      clusterId: str(method, rest, "clusterId"),
      representativeQuestion: str(method, rest, "representativeQuestion"),
      occurrenceCount: num(method, rest, "occurrenceCount"),
      firstSeen: num(method, rest, "firstSeen"),
      lastSeen: num(method, rest, "lastSeen"),
      status: str(method, rest, "status"),
      channelId: str(method, rest, "channelId"),
      platform: str(method, rest, "platform"),
      suggestedAt: nullableNum(method, rest, "suggestedAt"),
      cooldownUntil: nullableNum(method, rest, "cooldownUntil"),
      capturedPageRef: nullableStr(method, rest, "capturedPageRef"),
    };
  });
}
