/**
 * The `prreview.*` namespace (Nimbus Phase 10 "Automated PR pre-review"): a read-only pre-review brief
 * for one indexed pull request, or for a local branch before it has one, built from the local index
 * with no model, no synthesis and no write, and its deterministic Markdown render.
 *
 * Source: `packages/gateway/src/ipc/prreview-rpc.ts` (the method) and
 * `packages/gateway/src/agents/_lib/prreview-types.ts` (the brief). **Needs a declared kind:** served
 * only to a connection opened with `kind` `cli`, `ui` or `editor`; any other is refused with
 * `ERR_PREREVIEW_FORBIDDEN_CLIENT` before any query, because the brief quotes the owner's own past
 * review text. A URL that is not an indexed PR is refused with `-32602` and the gateway's reason.
 */

import {
  arr,
  bool,
  IpcResponseError,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strArr,
  strictOptStr,
} from "./validate.js";

/** Parameters for {@link NimbusClient.prreviewRun}. */
export type PrreviewRunParams =
  | {
      /** The pull request's URL, as indexed. Non-empty, at most 2,048 characters. */
      url: string;
      draft?: never;
    }
  | {
      /**
       * A local branch, before its pull request is indexed. Gateway 12.14.0 or later; an older one
       * refuses the call with `-32602`.
       */
      draft: PrereviewDraft;
      url?: never;
    };

/** A local branch to pre-review. The gateway validates it and refuses a bad one with `-32602`. */
export type PrereviewDraft = {
  /** The forge the repository is on. */
  service: "github" | "gitlab" | "bitbucket";
  /**
   * The forge's `owner/name`; matched ignoring case. A repository with no pull request in the index
   * is refused with `-32602` and `data.code` {@link PREREVIEW_REPO_NOT_INDEXED}.
   */
  repo: string;
  /**
   * 1 to 300 changed paths, repo-relative and `/`-separated, 131,072 characters in all. The list
   * counts as complete, so leave nothing out: a path that is missing is judged absent.
   */
  files: string[];
  /** Lines added; sent together with `deletions` or not at all. Without them no size is judged. */
  additions?: number;
  deletions?: number;
  /** One line, at most 300 characters. The gateway's default is `Your branch`. */
  title?: string;
};

/** `data.code` of the refusal of a draft whose repository has no pull request in the index. */
export const PREREVIEW_REPO_NOT_INDEXED = "ERR_PREREVIEW_REPO_NOT_INDEXED";

/** A gap the brief admits. An unknown `category` is kept as its string. */
export type PrereviewGapNote = {
  category:
    | "missing_entity_type"
    | "missing_relation_emit"
    | "missing_connector"
    | "missing_user_identity"
    | "empty_index"
    | (string & {});
  detail: string;
  remediation?: string;
};

/** One past PR, as shown beside a finding or a review note. */
export type PrereviewPrRef = {
  itemId: string;
  title: string;
  url: string | null;
  /** `merged_at` of the PR, epoch ms, or `null` when the index does not hold it. */
  mergedAtMs: number | null;
};

/** "In `count` of `cohort` merged PRs that changed `area/`, `companion` also changed." */
export type PrereviewCoChange = {
  area: string;
  companion: string;
  /** An unknown kind is kept as its string. */
  companionKind: "file" | "directory" | (string & {});
  count: number;
  cohort: number;
  examples: PrereviewPrRef[];
};

/** One of the owner's past reviews that bears on this PR. */
export type PrereviewReviewNote = {
  pr: PrereviewPrRef;
  /** The review state as indexed, upper-cased (`CHANGES_REQUESTED` or `COMMENTED`). */
  state: string;
  reviewedAtMs: number;
  /** The review body, uncapped: the gateway's renderer caps and hardens it, this field does not. */
  body: string;
};

export type PrereviewTerm = { term: string; reviews: number };

export type PrereviewSize = {
  total: number;
  cohortMedian: number;
  /** Share of comparable PRs strictly smaller than this one, 0 to 100, rounded down. */
  percentile: number;
  comparable: number;
};

/** The PR, or the local branch, being pre-reviewed. */
export type PrereviewTarget = {
  /** Empty for a draft. */
  itemId: string;
  service: string;
  repo: string;
  number: number | null;
  title: string;
  url: string | null;
  state: string | null;
  /** Touched paths as indexed; empty when no file list is indexed. */
  files: string[];
  /** True when a `pr_files_state` coverage row exists. */
  filesCovered: boolean;
  filesTruncated: boolean;
  apiFileCount: number | null;
  /** `true` for a local branch (a `draft` call); absent for an indexed pull request. */
  draft?: true;
};

export type PrereviewCounts = {
  historyUsed: number;
  historyNoCoverage: number;
  historyTruncated: number;
  areasTotal: number;
  areasCut: number;
  areasThinHistory: number;
  findingsCut: number;
  reviewsMatched: number;
};

/** The `pr_prereview` brief. Unknown keys pass through, at every level. */
export type PrereviewBrief = {
  kind: "pr_prereview";
  agentVersion: number;
  generatedAt: number;
  latencyMs: number;
  gaps: PrereviewGapNote[];
  target: PrereviewTarget;
  coChanges: PrereviewCoChange[];
  /** `null` when the service indexes no reviews (anything but GitHub). */
  reviewNotes: PrereviewReviewNote[] | null;
  reviewTerms: PrereviewTerm[];
  size: PrereviewSize | null;
  counts: PrereviewCounts;
};

/** Result of {@link NimbusClient.prreviewRun}: the rendered Markdown and the brief behind it. */
export type PrreviewRunResult = {
  markdown: string;
  brief: PrereviewBrief;
};

function gap(method: string, v: unknown): PrereviewGapNote {
  const o = record(method, v);
  const remediation = strictOptStr(method, o, "remediation");
  return {
    ...o,
    category: str(method, o, "category"),
    detail: str(method, o, "detail"),
    ...(remediation === undefined ? {} : { remediation }),
  };
}

function prRef(method: string, v: unknown): PrereviewPrRef {
  const o = record(method, v);
  return {
    ...o,
    itemId: str(method, o, "itemId"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    mergedAtMs: nullableNum(method, o, "mergedAtMs"),
  };
}

function coChange(method: string, v: unknown): PrereviewCoChange {
  const o = record(method, v);
  return {
    ...o,
    area: str(method, o, "area"),
    companion: str(method, o, "companion"),
    companionKind: str(method, o, "companionKind"),
    count: num(method, o, "count"),
    cohort: num(method, o, "cohort"),
    examples: arr(method, o["examples"]).map((e) => prRef(method, e)),
  };
}

function reviewNote(method: string, v: unknown): PrereviewReviewNote {
  const o = record(method, v);
  return {
    ...o,
    pr: prRef(method, o["pr"]),
    state: str(method, o, "state"),
    reviewedAtMs: num(method, o, "reviewedAtMs"),
    body: str(method, o, "body"),
  };
}

function term(method: string, v: unknown): PrereviewTerm {
  const o = record(method, v);
  return { ...o, term: str(method, o, "term"), reviews: num(method, o, "reviews") };
}

function size(method: string, v: unknown): PrereviewSize {
  const o = record(method, v);
  return {
    ...o,
    total: num(method, o, "total"),
    cohortMedian: num(method, o, "cohortMedian"),
    percentile: num(method, o, "percentile"),
    comparable: num(method, o, "comparable"),
  };
}

function target(method: string, v: unknown): PrereviewTarget {
  const { draft, ...o } = record(method, v);
  if (draft !== undefined && typeof draft !== "boolean") {
    throw new IpcResponseError(method, '"draft" must be a boolean when present');
  }
  return {
    ...o,
    ...(draft === true ? { draft } : {}),
    itemId: str(method, o, "itemId"),
    service: str(method, o, "service"),
    repo: str(method, o, "repo"),
    number: nullableNum(method, o, "number"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    state: nullableStr(method, o, "state"),
    files: strArr(method, o, "files"),
    filesCovered: bool(method, o, "filesCovered"),
    filesTruncated: bool(method, o, "filesTruncated"),
    apiFileCount: nullableNum(method, o, "apiFileCount"),
  };
}

function counts(method: string, v: unknown): PrereviewCounts {
  const o = record(method, v);
  return {
    ...o,
    historyUsed: num(method, o, "historyUsed"),
    historyNoCoverage: num(method, o, "historyNoCoverage"),
    historyTruncated: num(method, o, "historyTruncated"),
    areasTotal: num(method, o, "areasTotal"),
    areasCut: num(method, o, "areasCut"),
    areasThinHistory: num(method, o, "areasThinHistory"),
    findingsCut: num(method, o, "findingsCut"),
    reviewsMatched: num(method, o, "reviewsMatched"),
  };
}

function brief(method: string, v: unknown): PrereviewBrief {
  const o = record(method, v);
  if (o["kind"] !== "pr_prereview") {
    throw new IpcResponseError(method, '"kind" must be "pr_prereview"');
  }
  const notes = o["reviewNotes"];
  const sz = o["size"];
  return {
    ...o,
    kind: "pr_prereview",
    agentVersion: num(method, o, "agentVersion"),
    generatedAt: num(method, o, "generatedAt"),
    latencyMs: num(method, o, "latencyMs"),
    gaps: arr(method, o["gaps"]).map((g) => gap(method, g)),
    target: target(method, o["target"]),
    coChanges: arr(method, o["coChanges"]).map((c) => coChange(method, c)),
    reviewNotes: notes === null ? null : arr(method, notes).map((n) => reviewNote(method, n)),
    reviewTerms: arr(method, o["reviewTerms"]).map((t) => term(method, t)),
    size: sz === null ? null : size(method, sz),
    counts: counts(method, o["counts"]),
  };
}

/** The wire params: exactly one of `url` and `draft`, with only a draft's known, present keys. */
export function prreviewRunWireParams(params: PrreviewRunParams): Record<string, unknown> {
  if (params.draft === undefined) return { url: params.url };
  const { service, repo, files, additions, deletions, title } = params.draft;
  return {
    draft: {
      service,
      repo,
      files,
      ...(additions === undefined ? {} : { additions }),
      ...(deletions === undefined ? {} : { deletions }),
      ...(title === undefined ? {} : { title }),
    },
  };
}

export function validatePrreviewRun(method: string, v: unknown): PrreviewRunResult {
  const o = record(method, v);
  return { ...o, markdown: str(method, o, "markdown"), brief: brief(method, o["brief"]) };
}
