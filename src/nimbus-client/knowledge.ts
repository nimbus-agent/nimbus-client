/**
 * Reads of what the gateway has indexed: search, items, services, flags, people and pre-reviews.
 */

import {
  type DepsAuditHistoryParams,
  type DepsAuditHistoryResult,
  depsAuditHistoryWireParams,
  validateDepsAuditHistory,
} from "../deps.js";
import {
  type FlagsListParams,
  type FlagsListResult,
  type FlagsShowResult,
  flagsListWireParams,
  validateFlagsList,
  validateFlagsShow,
} from "../flags.js";
import {
  type ItemsFetchResult,
  type ItemsResolveRefParams,
  type ItemsResolveRefResult,
  type ItemsResolveUrlResult,
  type ItemsReviewsResult,
  validateItemsFetch,
  validateItemsResolveRef,
  validateItemsResolveUrl,
  validateItemsReviews,
} from "../items.js";
import type { NimbusClient, NimbusClientOptions } from "../nimbus-client.js";
import {
  type PeopleGetResult,
  type PeopleSearchParams,
  type PersonView,
  validatePeopleGet,
  validatePeopleSearch,
} from "../people.js";
import {
  type PrreviewRunParams,
  type PrreviewRunResult,
  prreviewRunWireParams,
  validatePrreviewRun,
} from "../prreview.js";
import type {
  QueryItemsParams,
  QueryItemsResult,
  RankedSearchItem,
  RankedSearchParams,
  RankedSearchWithRetrieval,
} from "../search.js";
import {
  type ServicesListParams,
  type ServicesListResult,
  type ServicesShowResult,
  servicesListWireParams,
  validateServicesList,
  validateServicesShow,
} from "../services.js";
import {
  type TourPlanOptions,
  type TourPlanParams,
  type TourPlanResult,
  tourPlanWireParams,
  validateTourPlan,
} from "../tour.js";
import {
  type TribalListParams,
  type TribalListResult,
  tribalListWireParams,
  validateTribalList,
} from "../tribal.js";
import {
  validateQueryItems,
  validateQuerySql,
  validateRankedItems,
  validateRankedSearchWithRetrieval,
} from "../validate.js";
import { AgentBriefClient } from "./agent-briefs.js";
import { ipcOf } from "./core.js";

/** Keeps the hits inside `params`' modification-time window; all of them when it has none. */
function withinWindow<T extends { modifiedAt?: number }>(
  items: T[],
  params: RankedSearchParams,
): T[] {
  const { sinceMs, untilMs } = params;
  if (sinceMs === undefined && untilMs === undefined) return items;
  return items.filter(
    (it) =>
      it.modifiedAt !== undefined &&
      (sinceMs === undefined || it.modifiedAt >= sinceMs) &&
      (untilMs === undefined || it.modifiedAt <= untilMs),
  );
}

/**
 * The `index.searchRanked` wire params for a {@link RankedSearchParams}. Both
 * {@link NimbusClient.searchRanked} and {@link NimbusClient.searchRankedWithRetrieval}
 * send these (the latter adds `envelope`), so a field added to `RankedSearchParams`
 * reaches the Gateway from both methods, not only from the one that was edited.
 */
function rankedSearchWireParams(params: RankedSearchParams): Record<string, unknown> {
  return {
    name: params.name,
    service: params.service,
    itemType: params.itemType,
    limit: params.limit,
    semantic: params.semantic,
    contextChunks: params.contextChunks,
    sinceMs: params.sinceMs,
    untilMs: params.untilMs,
  };
}

export class KnowledgeClient extends AgentBriefClient {
  async queryItems(params: QueryItemsParams): Promise<QueryItemsResult> {
    const raw = await ipcOf(this).call("index.queryItems", {
      services: params.services,
      types: params.types,
      sinceMs: params.sinceMs,
      untilMs: params.untilMs,
      limit: params.limit,
      cursor:
        params.cursor === undefined
          ? undefined
          : {
              modifiedAt: params.cursor.modifiedAt,
              indexPrimaryKey: params.cursor.indexPrimaryKey,
            },
    });
    return validateQueryItems("index.queryItems", raw);
  }

  async searchRanked(params: RankedSearchParams = {}): Promise<RankedSearchItem[]> {
    const raw = await ipcOf(this).call("index.searchRanked", rankedSearchWireParams(params));
    return withinWindow(validateRankedItems("index.searchRanked", raw), params);
  }

  /**
   * {@link searchRanked} plus the Gateway's disclosure of what the search actually did: whether it was
   * vector-ranked, why not (the model still loading, a timed-out query embedding, embeddings off, …),
   * and whether a background embedding pass may make the results incomplete. Use it wherever a result
   * reaches a person, so a keyword-only or mid-backfill answer is not presented as complete.
   *
   * A Gateway that predates the disclosure ignores the `envelope` flag and answers a bare array. That
   * is accepted and reported as `retrieval: null`, not rejected.
   */
  async searchRankedWithRetrieval(
    params: RankedSearchParams = {},
  ): Promise<RankedSearchWithRetrieval> {
    const raw = await ipcOf(this).call("index.searchRanked", {
      ...rankedSearchWireParams(params),
      envelope: true,
    });
    const out = validateRankedSearchWithRetrieval("index.searchRanked", raw);
    return { ...out, items: withinWindow(out.items, params) };
  }

  async querySql(sql: string): Promise<{ rows: Record<string, unknown>[] }> {
    const raw = await ipcOf(this).call("index.querySql", { sql });
    return validateQuerySql("index.querySql", raw);
  }

  /** Find the indexed item a url names (`items.resolve` with `url`). Served to every connection. */
  async itemsResolveUrl(url: string): Promise<ItemsResolveUrlResult> {
    const raw = await ipcOf(this).call("items.resolve", { url });
    return validateItemsResolveUrl("items.resolve", raw);
  }

  /**
   * Find a pull request or CI run by branch, or a pull request by number (`items.resolve`).
   * Served to every connection.
   */
  async itemsResolveRef(params: ItemsResolveRefParams): Promise<ItemsResolveRefResult> {
    const raw = await ipcOf(this).call("items.resolve", { ...params });
    return validateItemsResolveRef("items.resolve", raw);
  }

  /**
   * Fetch one item by url from its service now and index it (`items.fetch`). An outbound request,
   * recorded in the egress ledger. Served only to `cli`, `ui` and `editor` connections.
   */
  async itemsFetch(url: string): Promise<ItemsFetchResult> {
    const raw = await ipcOf(this).call("items.fetch", { url });
    return validateItemsFetch("items.fetch", raw);
  }

  /**
   * A pull request's reviews and review comments from the index, by the PR's item id
   * (`items.reviews`). Served only to `cli`, `ui` and `editor` connections.
   */
  async itemsReviews(id: string): Promise<ItemsReviewsResult> {
    const raw = await ipcOf(this).call("items.reviews", { id });
    return validateItemsReviews("items.reviews", raw);
  }

  /**
   * The services the gateway knows, merged from `nimbus.toml`, a Backstage catalog and fetched
   * repo files (`services.list`). Read-only, from the local index.
   */
  async servicesList(params: ServicesListParams = {}): Promise<ServicesListResult> {
    const raw = await ipcOf(this).call("services.list", servicesListWireParams(params));
    return validateServicesList("services.list", raw);
  }

  /** One service by id (`services.show`); `{ service: null }` when none has it. Read-only. */
  async servicesShow(id: string): Promise<ServicesShowResult> {
    const raw = await ipcOf(this).call("services.show", { id });
    return validateServicesShow("services.show", raw);
  }

  /**
   * The indexed feature flags with their stale verdicts (`flags.list`). Read-only. An unknown
   * `service` is refused with `ERR_FLAGS_UNKNOWN_SERVICE`.
   */
  async flagsList(params: FlagsListParams = {}): Promise<FlagsListResult> {
    const raw = await ipcOf(this).call("flags.list", flagsListWireParams(params));
    return validateFlagsList("flags.list", raw);
  }

  /**
   * One flag by key (`flags.show`); `{ flag: null }` when nothing matches. A key several flags
   * share is refused with `ERR_FLAGS_AMBIGUOUS`: pass `<service>:<key>`. Read-only.
   */
  async flagsShow(key: string): Promise<FlagsShowResult> {
    const raw = await ipcOf(this).call("flags.show", { key });
    return validateFlagsShow("flags.show", raw);
  }

  /**
   * One person record by id (`people.get`), from the local index. Read-only: no model, no
   * connector call. Resolves `null` (the gateway's bare `null`, not a wrapper object) when no
   * person has the id.
   */
  async peopleGet(id: string): Promise<PeopleGetResult> {
    const raw = await ipcOf(this).call("people.get", { id });
    return validatePeopleGet("people.get", raw);
  }

  /**
   * People whose name, e-mail or service handle contains `query`, ignoring case
   * (`people.search`), from the local index: no model, no connector call. Ordered by id, not by
   * relevance; a blank `query` lists people instead of matching none. The gateway counts each
   * person's items, so a large `limit` is slow. A result carries `canonicalEmail`: treat it as
   * personal data.
   */
  async peopleSearch(params: PeopleSearchParams): Promise<PersonView[]> {
    const { query, limit } = params;
    const raw = await ipcOf(this).call("people.search", {
      query,
      ...(limit === undefined ? {} : { limit }),
    });
    return validatePeopleSearch("people.search", raw);
  }

  /**
   * One package's version history per repository (`deps.auditHistory`), with the incidents opened
   * near each version. Read-only, from the local index: no model, no connector call. Needs a
   * connection of kind `cli`, `ui` or `editor`. Gateway 12.12.0 or later.
   */
  async depsAuditHistory(params: DepsAuditHistoryParams): Promise<DepsAuditHistoryResult> {
    const raw = await ipcOf(this).call("deps.auditHistory", depsAuditHistoryWireParams(params));
    return validateDepsAuditHistory("deps.auditHistory", raw);
  }

  /**
   * The tribal-knowledge question clusters (`tribal.list`), newest `lastSeen` first: every
   * cluster, or those in one `status`. Read-only, from the local database: no model, no connector,
   * nothing written, no declared kind needed. Each row is a copy without the gateway's
   * `representativeVec` (the raw embedding). The namespace is refused over the LAN, and exists only
   * while `[tribal].enabled`: a gateway with it off answers `Method not found`.
   */
  async tribalList(params: TribalListParams = {}): Promise<TribalListResult> {
    const raw = await ipcOf(this).call("tribal.list", tribalListWireParams(params));
    return validateTribalList("tribal.list", raw);
  }

  /**
   * A read-only pre-review (`prreview.run`) of one indexed pull request (`url`) or, on gateway
   * 12.14.0 or later, of a local branch before it has one (`draft`): co-change history, the
   * owner's own past reviews that bear on it, and its size against comparable PRs, plus the
   * gateway's Markdown render. No model is reached and nothing is written. **Needs a declared
   * kind:** served only to a connection that declared `cli`, `ui` or `editor`
   * ({@link NimbusClientOptions.kind}); any other is refused with `ERR_PREREVIEW_FORBIDDEN_CLIENT`.
   * A URL that is not an indexed PR is refused with `-32602`, and so is a draft whose repository has
   * no indexed PR (`data.code` `ERR_PREREVIEW_REPO_NOT_INDEXED`).
   */
  async prreviewRun(params: PrreviewRunParams): Promise<PrreviewRunResult> {
    const raw = await ipcOf(this).call("prreview.run", prreviewRunWireParams(params));
    return validatePrreviewRun("prreview.run", raw);
  }

  /**
   * The `nimbus wow` guided tour plan over the local index (`tour.plan`). Writes nothing and
   * reaches no model, but **may run `git config`** (a local subprocess) to resolve who "me" is for
   * the `standup` step. `steps` is an integer 1 to 6 (default 3); a value outside is refused, not
   * clamped. `opts.timeoutMs` overrides the connection's request timeout for this call (`0`
   * disables it).
   */
  async tourPlan(params: TourPlanParams = {}, opts: TourPlanOptions = {}): Promise<TourPlanResult> {
    const raw = await ipcOf(this).call(
      "tour.plan",
      tourPlanWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateTourPlan("tour.plan", raw);
  }
}
