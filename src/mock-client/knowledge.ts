/**
 * The mock's side of `../nimbus-client/knowledge.ts`.
 */

import type { DepsAuditHistoryParams, DepsAuditHistoryResult } from "../deps.js";
import type { FlagsListParams, FlagsListResult, FlagsShowResult } from "../flags.js";
import type {
  ItemsFetchResult,
  ItemsResolveRefParams,
  ItemsResolveRefResult,
  ItemsResolveUrlResult,
  ItemsReviewsResult,
} from "../items.js";
import type { PeopleGetResult, PeopleSearchParams, PersonView } from "../people.js";
import type { PrreviewRunParams, PrreviewRunResult } from "../prreview.js";
import type {
  QueryItemsParams,
  QueryItemsResult,
  RankedSearchItem,
  RankedSearchParams,
  RankedSearchWithRetrieval,
} from "../search.js";
import type { ServicesListParams, ServicesListResult, ServicesShowResult } from "../services.js";
import type { TourPlanOptions, TourPlanParams, TourPlanResult } from "../tour.js";
import type { TribalListParams, TribalListResult } from "../tribal.js";
import { MockAgentBrief } from "./agent-briefs.js";
import { fixturesOf } from "./core.js";

export class MockKnowledge extends MockAgentBrief {
  queryItems(_params: QueryItemsParams): Promise<QueryItemsResult> {
    const items = fixturesOf(this).items ?? [];
    return Promise.resolve({ items, meta: { limit: items.length, total: items.length } });
  }

  searchRanked(_params?: RankedSearchParams): Promise<RankedSearchItem[]> {
    return Promise.resolve(fixturesOf(this).rankedItems ?? []);
  }

  searchRankedWithRetrieval(_params?: RankedSearchParams): Promise<RankedSearchWithRetrieval> {
    const { rankedRetrieval } = fixturesOf(this);
    const retrieval =
      rankedRetrieval === undefined
        ? { vectorRanked: true, reason: null, partial: null, backfill: null }
        : rankedRetrieval;
    return Promise.resolve({
      items: fixturesOf(this).rankedItems ?? [],
      retrieval,
      notes: fixturesOf(this).rankedNotes ?? [],
    });
  }

  querySql(_sql: string): Promise<{ rows: Record<string, unknown>[] }> {
    return Promise.resolve({ rows: fixturesOf(this).sqlRows ?? [] });
  }

  itemsResolveUrl(_url: string): Promise<ItemsResolveUrlResult> {
    return Promise.resolve(
      fixturesOf(this).itemsResolveUrl ?? {
        found: false,
        reason: "not_indexed",
        service: null,
        fetchable: false,
      },
    );
  }

  itemsResolveRef(_params: ItemsResolveRefParams): Promise<ItemsResolveRefResult> {
    return Promise.resolve(fixturesOf(this).itemsResolveRef ?? { found: false });
  }

  itemsFetch(_url: string): Promise<ItemsFetchResult> {
    return Promise.resolve(fixturesOf(this).itemsFetch ?? { status: "unsupported_url" });
  }

  itemsReviews(_id: string): Promise<ItemsReviewsResult> {
    return Promise.resolve(fixturesOf(this).itemsReviews ?? { found: false });
  }

  servicesList(_params?: ServicesListParams): Promise<ServicesListResult> {
    return Promise.resolve(
      fixturesOf(this).servicesList ?? { services: [], matched: 0, notFetched: 0 },
    );
  }

  servicesShow(_id: string): Promise<ServicesShowResult> {
    return Promise.resolve(fixturesOf(this).servicesShow ?? { service: null });
  }

  flagsList(_params?: FlagsListParams): Promise<FlagsListResult> {
    return Promise.resolve(
      fixturesOf(this).flagsList ?? {
        flags: [],
        matched: 0,
        report: {
          stale: 0,
          fresh: 0,
          unverifiable: 0,
          cannotJudge: {},
          archived: 0,
          notApplicable: 0,
        },
        staleAfterDays: 90,
      },
    );
  }

  flagsShow(_key: string): Promise<FlagsShowResult> {
    return Promise.resolve(fixturesOf(this).flagsShow ?? { flag: null });
  }

  peopleGet(_id: string): Promise<PeopleGetResult> {
    return Promise.resolve(fixturesOf(this).peopleGet ?? null);
  }

  peopleSearch(_params: PeopleSearchParams): Promise<PersonView[]> {
    return Promise.resolve(fixturesOf(this).peopleSearch ?? []);
  }

  depsAuditHistory(params: DepsAuditHistoryParams): Promise<DepsAuditHistoryResult> {
    return Promise.resolve(
      fixturesOf(this).depsAuditHistory ?? {
        kind: "deps_audit_history",
        pkg: params.pkg,
        service: params.service ?? null,
        readAtMs: 0,
        repos: [],
        reposTotal: 0,
        mergedScanTruncated: false,
        localTruncated: false,
        gaps: [],
        markdown: "",
      },
    );
  }

  tribalList(_params?: TribalListParams): Promise<TribalListResult> {
    return Promise.resolve(fixturesOf(this).tribalList ?? []);
  }

  prreviewRun(params: PrreviewRunParams): Promise<PrreviewRunResult> {
    const { draft } = params;
    return Promise.resolve(
      fixturesOf(this).prreviewRun ?? {
        markdown: "",
        brief: {
          kind: "pr_prereview",
          agentVersion: 1,
          generatedAt: 0,
          latencyMs: 0,
          gaps: [],
          target: {
            itemId: "",
            service: draft?.service ?? "",
            repo: draft?.repo ?? "",
            number: null,
            title: draft === undefined ? "" : (draft.title ?? "Your branch"),
            url: params.url ?? null,
            state: null,
            files: draft?.files ?? [],
            filesCovered: draft !== undefined,
            filesTruncated: false,
            ...(draft === undefined ? {} : { draft: true as const }),
            apiFileCount: null,
          },
          coChanges: [],
          reviewNotes: null,
          reviewTerms: [],
          size: null,
          counts: {
            historyUsed: 0,
            historyNoCoverage: 0,
            historyTruncated: 0,
            areasTotal: 0,
            areasCut: 0,
            areasThinHistory: 0,
            findingsCut: 0,
            reviewsMatched: 0,
          },
        },
      },
    );
  }

  tourPlan(_params?: TourPlanParams, _opts?: TourPlanOptions): Promise<TourPlanResult> {
    return Promise.resolve(
      fixturesOf(this).tourPlan ?? { steps: [], more: [], skipped: [], t0: 0 },
    );
  }
}
