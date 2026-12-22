/** Guards for index queries, ranked search and SQL. */

import type {
  IndexedItem,
  QueryItemsResult,
  RankedSearchItem,
  RankedSearchWithRetrieval,
  SearchRetrieval,
} from "../search.js";
import {
  arr,
  bool,
  IpcResponseError,
  isRecord,
  nullableStr,
  num,
  optNum,
  optStr,
  record,
  str,
} from "./readers.js";

/**
 * The gateway maps V3 rows through rowToItem before answering
 * index.queryItems, so the wire is already camelCase NimbusItem plus
 * indexPrimaryKey. This validates that shape — it does NOT translate one.
 * Key translation belongs in the gateway, where the mapping already exists;
 * a second copy here is what drifted last time.
 *
 * `itemType` passes through verbatim: ItemType is an open enum, and rewriting
 * an unrecognised type would be data corruption.
 */
export function validateQueryItems(method: string, v: unknown): QueryItemsResult {
  const o = record(method, v);

  const items = arr(method, o["items"]).map((raw): IndexedItem => {
    const r = record(method, raw);
    const item: IndexedItem = {
      id: str(method, r, "id"),
      indexPrimaryKey: str(method, r, "indexPrimaryKey"),
      service: str(method, r, "service"),
      itemType: str(method, r, "itemType"),
      name: str(method, r, "name"),
    };
    const mimeType = optStr(r, "mimeType");
    if (mimeType !== undefined) item.mimeType = mimeType;
    const sizeBytes = optNum(r, "sizeBytes");
    if (sizeBytes !== undefined) item.sizeBytes = sizeBytes;
    const createdAt = optNum(r, "createdAt");
    if (createdAt !== undefined) item.createdAt = createdAt;
    const modifiedAt = optNum(r, "modifiedAt");
    if (modifiedAt !== undefined) item.modifiedAt = modifiedAt;
    const url = optStr(r, "url");
    if (url !== undefined) item.url = url;
    const parentId = optStr(r, "parentId");
    if (parentId !== undefined) item.parentId = parentId;
    // Connector-specific metadata (a ci_run's `conclusion`, `workflowName`, …). Its keys are
    // the connector's own and pass through as they are; anything but an object is dropped
    // rather than failing the page, like the other optional fields.
    const rawMeta = r["rawMeta"];
    if (isRecord(rawMeta)) item.rawMeta = rawMeta;
    return item;
  });

  const meta = record(method, o["meta"]);
  const out: QueryItemsResult = {
    items,
    meta: { limit: num(method, meta, "limit"), total: num(method, meta, "total") },
  };
  // A gateway older than the cursor sends neither field; one that pages sends both.
  if (o["hasMore"] !== undefined) {
    out.hasMore = bool(method, o, "hasMore");
    const next = o["nextCursor"];
    if (next === null || next === undefined) {
      out.nextCursor = null;
    } else {
      const c = record(method, next);
      out.nextCursor = {
        modifiedAt: num(method, c, "modifiedAt"),
        indexPrimaryKey: str(method, c, "indexPrimaryKey"),
      };
    }
    if (out.hasMore !== (out.nextCursor !== null)) {
      throw new IpcResponseError(method, `"nextCursor" must be set exactly when "hasMore" is true`);
    }
  }
  return out;
}

export function validateRankedItems(method: string, v: unknown): RankedSearchItem[] {
  return arr(method, v).map((it) => {
    const o = record(method, it);
    // Validate the ranking fields this client adds on top of NimbusItem.
    num(method, o, "score");
    str(method, o, "indexPrimaryKey");
    str(method, o, "indexedType");
    return o as unknown as RankedSearchItem;
  });
}

function validateSearchRetrieval(method: string, v: unknown): SearchRetrieval {
  const o = record(method, v);
  const backfillRaw = o["backfill"];
  let backfill: SearchRetrieval["backfill"] = null;
  if (backfillRaw !== null && backfillRaw !== undefined) {
    const b = record(method, backfillRaw);
    backfill = { done: num(method, b, "done"), total: num(method, b, "total") };
  }
  // `reason` and `partial` are validated as strings, not against the known values: a newer Gateway
  // may add one, and rejecting the whole response for it would hide the results as well.
  return {
    vectorRanked: bool(method, o, "vectorRanked"),
    reason: o["reason"] === undefined ? null : nullableStr(method, o, "reason"),
    partial: o["partial"] === undefined ? null : nullableStr(method, o, "partial"),
    backfill,
  };
}

/**
 * `index.searchRanked` with `envelope: true`. Also accepts the bare array an older Gateway returns
 * when it ignores the flag, reporting `retrieval: null` — unknown, never "complete".
 */
export function validateRankedSearchWithRetrieval(
  method: string,
  v: unknown,
): RankedSearchWithRetrieval {
  if (Array.isArray(v)) {
    return { items: validateRankedItems(method, v), retrieval: null, notes: [] };
  }
  const o = record(method, v);
  const notes = arr(method, o["notes"] ?? []).map((n) => {
    if (typeof n !== "string") throw new IpcResponseError(method, `"notes" must be strings`);
    return n;
  });
  return {
    items: validateRankedItems(method, o["items"]),
    retrieval: validateSearchRetrieval(method, o["retrieval"]),
    notes,
  };
}

export function validateQuerySql(method: string, v: unknown): { rows: Record<string, unknown>[] } {
  const o = record(method, v);
  return { rows: arr(method, o["rows"]).map((r) => record(method, r)) };
}
