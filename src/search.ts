/** Types for querying and ranked search over the local index (`index.*`). */

import type { NimbusItem } from "@nimbus-dev/sdk";

/** Parameters for {@link NimbusClient.searchRanked}. */
export type RankedSearchParams = {
  /** Free-text name/title query. Empty/omitted returns the top-ranked items. */
  name?: string;
  /** Restrict results to a single connector/service id. */
  service?: string;
  /** Restrict results to a single item type (e.g. "file", "email"). */
  itemType?: string;
  /** Max results. The Gateway clamps to 1..500; default 20. */
  limit?: number;
  /** Blend semantic (vector) ranking with keyword search. Defaults to true on the Gateway. */
  semantic?: boolean;
  /** Neighbouring chunks to include per hit. The Gateway clamps to 0..8; default 2. */
  contextChunks?: number;
  /**
   * Only items modified at or after this time (ms since epoch, a non-negative integer). With
   * `untilMs`, an inclusive window on the item's modification time. The client also drops any hit
   * outside the window, or with no `modifiedAt`, so a gateway older than the window (which ignores
   * it) never returns an item the window excludes; it can return fewer than `limit`.
   */
  sinceMs?: number;
  /** Only items modified at or before this time; must be at least `sinceMs`. See `sinceMs`. */
  untilMs?: number;
};

/**
 * An indexed item as `index.queryItems` returns it: a NimbusItem plus the
 * gateway's composite index key (`service:external_id`). `NimbusItem.id` is the
 * bare external id and is not unique across services, so use `indexPrimaryKey`
 * for identity. Mirrors {@link RankedSearchItem}.
 */
export type IndexedItem = NimbusItem & { indexPrimaryKey: string };

/** Parameters for {@link NimbusClient.queryItems}. */
export type QueryItemsParams = {
  services?: string[];
  types?: string[];
  sinceMs?: number;
  untilMs?: number;
  limit?: number;
  /** The `nextCursor` of the previous page; omit for the first page. */
  cursor?: QueryItemsCursor;
};

/** A position in `index.queryItems`' order (newest modified first), as the gateway returns it. */
export type QueryItemsCursor = { modifiedAt: number; indexPrimaryKey: string };

/**
 * Result of {@link NimbusClient.queryItems}. `meta.total` is this page's length. `hasMore` and
 * `nextCursor` come from a gateway that pages (Nimbus 12.3.0 and later): pass `nextCursor` back as
 * `cursor` for the next page. From an older gateway both are absent and `cursor` is ignored, so
 * stop when `hasMore` is not `true`.
 */
export type QueryItemsResult = {
  items: IndexedItem[];
  meta: { limit: number; total: number };
  hasMore?: boolean;
  nextCursor?: QueryItemsCursor | null;
};

/**
 * A ranked index hit: a {@link NimbusItem} enriched with ranking metadata.
 * Mirrors the Gateway's `index.searchRanked` result shape.
 */
export type RankedSearchItem = NimbusItem & {
  score: number;
  indexPrimaryKey: string;
  indexedType: string;
  canonicalUrl?: string;
  duplicates?: readonly string[];
  semanticSnippet?: string;
  bm25Rank?: number | null;
  vectorRank?: number | null;
};

/**
 * Why a ranked search was NOT vector-ranked, as the Gateway reports it. Typed as the known values plus
 * `string`: a newer Gateway may add a reason, and an unrecognised one must not fail validation.
 */
export type SearchRetrievalReason =
  | "no_query"
  | "semantic_off"
  | "no_embedding_runtime"
  | "vec_unavailable"
  | "warming"
  | "timeout"
  | "unavailable"
  | (string & {});

/** What a ranked search actually did: the Gateway's `retrieval` block. */
export type SearchRetrieval = {
  /** True only when a query vector was actually used for ranking. */
  vectorRanked: boolean;
  /** Set when `vectorRanked` is false. */
  reason: SearchRetrievalReason | null;
  /** A hybrid result ranked on one dimension only, because the other half timed out. */
  partial: "local_timeout" | "remote_timeout" | (string & {}) | null;
  /**
   * Progress of the background embedding pass running NOW (items processed this pass, of those that
   * had no vector when it started) — not index coverage. Present only while a pass runs.
   */
  backfill: { done: number; total: number } | null;
};

/** Result of {@link NimbusClient.searchRankedWithRetrieval}. */
export type RankedSearchWithRetrieval = {
  items: RankedSearchItem[];
  /**
   * `null` when the Gateway predates the retrieval disclosure and answered a bare array: nothing is
   * known about how the results were ranked, which is not the same as a complete result.
   */
  retrieval: SearchRetrieval | null;
  /** The Gateway's own plain-language notes for `retrieval`; empty when there is nothing to disclose. */
  notes: string[];
};
