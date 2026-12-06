/**
 * The `items.*` namespace (Nimbus Phase 8.5): resolve a reference to an indexed item, fetch one
 * item on demand, and read a pull request's reviews and review comments.
 *
 * `items.resolve` is served to every connection. `items.fetch` and `items.reviews` are served only
 * to a connection that declared `cli`, `ui` or `editor` ({@link NimbusClientOptions.kind}); the
 * gateway refuses any other with `ERR_ITEMS_FETCH_FORBIDDEN_CLIENT` / `ERR_ITEMS_REVIEWS_FORBIDDEN_CLIENT`.
 * The whole namespace is refused over the LAN. Field names mirror the gateway's wire shape, which
 * is why the resolve results carry a snake_case `modified_at`.
 */

import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  optStr,
  record,
  str,
} from "./validate.js";

// ---- items.resolve -------------------------------------------------------------------------

/** Parameters for {@link NimbusClient.itemsResolveRef}: find a pull request or CI run by branch or number. */
export type ItemsResolveRefParams =
  | {
      /** A branch name; a leading `refs/heads/` is stripped. */
      branch: string;
      repo: string;
      /** Required for a pull request; optional for a CI run. */
      service?: string;
      /** Default `"pr"`. */
      type?: "pr" | "ci_run";
    }
  | {
      /** A pull request number (a positive integer). */
      number: number;
      service: string;
      repo: string;
      type?: "pr";
    };

/** How a url lookup matched: the canonical url, the url without its query, or a trimmed path. */
export type ResolveMatchKind = "exact" | "query_stripped" | "path_trimmed";

/** One indexed item a url lookup found. */
export type ResolveCandidate = {
  id: string;
  service: string;
  type: string;
  title: string;
  url: string | null;
};

/**
 * Result of {@link NimbusClient.itemsResolveUrl}. `fetchable` says whether `itemsFetch` could
 * index the url now. `ambiguous` lists at most 5 candidates; past that `candidates` is empty and
 * `truncated` is true.
 */
export type ItemsResolveUrlResult =
  | {
      found: true;
      item: ResolveCandidate & { modified_at: number; branch?: string };
      matchKind: ResolveMatchKind;
    }
  | {
      found: false;
      reason: "not_indexed" | "unresolvable_url";
      service: string | null;
      fetchable: boolean;
    }
  | {
      found: false;
      reason: "ambiguous";
      service: string | null;
      fetchable: boolean;
      candidates: ResolveCandidate[];
      truncated: boolean;
    };

/** One pull request or CI run a branch or number lookup found. */
export type RefCandidate = {
  id: string;
  service: string;
  type: string;
  title: string;
  url: string | null;
  modified_at: number;
  branch?: string;
  number?: number;
  state?: string;
};

/**
 * Result of {@link NimbusClient.itemsResolveRef}. `match` is `candidates[0]`: for a pull request an
 * open one first, then the newest. A branch lookup lists at most 5; a number lookup lists 1.
 */
export type ItemsResolveRefResult =
  | { found: true; match: RefCandidate; candidates: RefCandidate[] }
  | { found: false };

const MATCH_KINDS: ReadonlySet<string> = new Set(["exact", "query_stripped", "path_trimmed"]);

function resolveCandidate(method: string, v: unknown): ResolveCandidate {
  const o = record(method, v);
  return {
    id: str(method, o, "id"),
    service: str(method, o, "service"),
    type: str(method, o, "type"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
  };
}

export function validateItemsResolveUrl(method: string, v: unknown): ItemsResolveUrlResult {
  const o = record(method, v);
  if (bool(method, o, "found")) {
    const item = record(method, o["item"]);
    const matchKind = str(method, o, "matchKind");
    if (!MATCH_KINDS.has(matchKind)) {
      throw new IpcResponseError(method, `unknown matchKind "${matchKind}"`);
    }
    const out: ResolveCandidate & { modified_at: number; branch?: string } = {
      ...resolveCandidate(method, item),
      modified_at: num(method, item, "modified_at"),
    };
    const branch = optStr(item, "branch");
    if (branch !== undefined) out.branch = branch;
    return { found: true, item: out, matchKind: matchKind as ResolveMatchKind };
  }
  const reason = str(method, o, "reason");
  const service = nullableStr(method, o, "service");
  const fetchable = bool(method, o, "fetchable");
  if (reason === "ambiguous") {
    return {
      found: false,
      reason,
      service,
      fetchable,
      candidates: arr(method, o["candidates"]).map((c) => resolveCandidate(method, c)),
      truncated: bool(method, o, "truncated"),
    };
  }
  if (reason === "not_indexed" || reason === "unresolvable_url") {
    return { found: false, reason, service, fetchable };
  }
  throw new IpcResponseError(method, `unknown reason "${reason}"`);
}

function refCandidate(method: string, v: unknown): RefCandidate {
  const o = record(method, v);
  const out: RefCandidate = {
    ...resolveCandidate(method, o),
    modified_at: num(method, o, "modified_at"),
  };
  const branch = optStr(o, "branch");
  if (branch !== undefined) out.branch = branch;
  if (o["number"] !== undefined) out.number = num(method, o, "number");
  const state = optStr(o, "state");
  if (state !== undefined) out.state = state;
  return out;
}

export function validateItemsResolveRef(method: string, v: unknown): ItemsResolveRefResult {
  const o = record(method, v);
  if (!bool(method, o, "found")) return { found: false };
  return {
    found: true,
    match: refCandidate(method, o["match"]),
    candidates: arr(method, o["candidates"]).map((c) => refCandidate(method, c)),
  };
}

// ---- items.fetch ---------------------------------------------------------------------------

/** Why a targeted fetch found nothing to index. */
export type FetchMissReason =
  | "no_credential"
  | "unauthorized"
  | "absent"
  | "unreachable"
  | "upstream_error";

/**
 * Result of {@link NimbusClient.itemsFetch}: the item was indexed (`itemId`), or why not. The
 * fetch is an outbound request, so the gateway records it in the egress ledger first.
 */
export type ItemsFetchResult =
  | { status: "indexed"; itemId: string }
  | { status: "not_found"; reason: FetchMissReason }
  | { status: "unsupported_url" }
  | { status: "no_targeted_fetch"; service: string }
  | { status: "not_configured"; service?: string }
  | { status: "rate_limited" };

const MISS_REASONS: ReadonlySet<string> = new Set([
  "no_credential",
  "unauthorized",
  "absent",
  "unreachable",
  "upstream_error",
]);

export function validateItemsFetch(method: string, v: unknown): ItemsFetchResult {
  const o = record(method, v);
  const status = str(method, o, "status");
  switch (status) {
    case "indexed":
      return { status, itemId: str(method, o, "itemId") };
    case "not_found": {
      const reason = str(method, o, "reason");
      if (!MISS_REASONS.has(reason)) {
        throw new IpcResponseError(method, `unknown reason "${reason}"`);
      }
      return { status, reason: reason as FetchMissReason };
    }
    case "unsupported_url":
    case "rate_limited":
      return { status };
    case "no_targeted_fetch":
      return { status, service: str(method, o, "service") };
    case "not_configured": {
      const service = optStr(o, "service");
      return service === undefined ? { status } : { status, service };
    }
    default:
      throw new IpcResponseError(method, `unknown status "${status}"`);
  }
}

// ---- items.reviews -------------------------------------------------------------------------

/** A review or review comment on a pull request. */
export type ReviewEntry = {
  id: string;
  authorId: string | null;
  authorName: string | null;
  /** On a review: `approved`, `changes_requested`, `commented` or `dismissed`; else `null`. */
  state: string | null;
  /** On a review comment: its kind; else `null`. */
  kind: string | null;
  path: string | null;
  line: number | null;
  /** The item id of the entry this one answers, or `null`. */
  inReplyTo: string | null;
  body: string | null;
  url: string | null;
  modifiedAt: number;
};

/**
 * Result of {@link NimbusClient.itemsReviews}. Both lists are oldest first: the newest 100 reviews
 * (`reviewsTruncated` when there were more) and the newest 500 review comments (`truncated`).
 */
export type ItemsReviewsResult =
  | { found: false }
  | {
      found: true;
      pr: { id: string; service: string; title: string; url: string | null };
      reviews: ReviewEntry[];
      reviewsTruncated: boolean;
      comments: ReviewEntry[];
      truncated: boolean;
    };

function reviewEntry(method: string, v: unknown): ReviewEntry {
  const o = record(method, v);
  return {
    id: str(method, o, "id"),
    authorId: nullableStr(method, o, "authorId"),
    authorName: nullableStr(method, o, "authorName"),
    state: nullableStr(method, o, "state"),
    kind: nullableStr(method, o, "kind"),
    path: nullableStr(method, o, "path"),
    line: nullableNum(method, o, "line"),
    inReplyTo: nullableStr(method, o, "inReplyTo"),
    body: nullableStr(method, o, "body"),
    url: nullableStr(method, o, "url"),
    modifiedAt: num(method, o, "modifiedAt"),
  };
}

export function validateItemsReviews(method: string, v: unknown): ItemsReviewsResult {
  const o = record(method, v);
  if (!bool(method, o, "found")) return { found: false };
  const pr = record(method, o["pr"]);
  return {
    found: true,
    pr: {
      id: str(method, pr, "id"),
      service: str(method, pr, "service"),
      title: str(method, pr, "title"),
      url: nullableStr(method, pr, "url"),
    },
    reviews: arr(method, o["reviews"]).map((e) => reviewEntry(method, e)),
    reviewsTruncated: bool(method, o, "reviewsTruncated"),
    comments: arr(method, o["comments"]).map((e) => reviewEntry(method, e)),
    truncated: bool(method, o, "truncated"),
  };
}
