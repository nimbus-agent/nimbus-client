/**
 * The `flags.*` namespace (Nimbus Phase 8 S2a): the indexed feature flags and the stale rule
 * (owner ruling P8-6). Read-only, from the local index; no model is reached and nothing is written.
 *
 * Source: `packages/gateway/src/ipc/flags-rpc.ts` and `flags/stale-flags.ts`. A `service` filter
 * the gateway does not know is refused with `ERR_FLAGS_UNKNOWN_SERVICE`; a bare `key` that matches
 * several flags with `ERR_FLAGS_AMBIGUOUS` (pass `<service>:<key>`).
 */

import {
  arr,
  nullableNum,
  nullableStr,
  num,
  record,
  str,
  strArr,
  strictOptStr,
} from "./validate.js";

/** A flag's verdict. An unknown verdict is kept as its string. */
export type FlagVerdictKind =
  | "stale"
  | "fresh"
  | "unverifiable"
  | "cannot_judge"
  | "archived"
  | "not_applicable";

/** The stale rule a flag tripped. An unknown rule is kept as its string. */
export type FlagStaleRule =
  | "on-everywhere-unchanged"
  | "launchdarkly-temporary"
  | "unleash-stale"
  | "statsig-stale"
  | "split-single-treatment"
  | "split-killed-everywhere";

/** One indexed feature flag. Unknown keys pass through. */
export type FlagView = {
  id: string;
  service: string;
  key: string;
  title: string;
  url: string | null;
  environments: string[];
  /** The flag's own last change (ms since epoch), or `null` when the connector recorded none. */
  updatedAt: number | null;
  verdict: FlagVerdictKind | (string & {});
  /** The rules that made it stale; empty unless `verdict` is `stale`. */
  rules: (FlagStaleRule | (string & {}))[];
};

/**
 * {@link FlagView} plus what the connector recorded about the flag. `envStates`, `temporary`,
 * `stale` and `tags` are connector metadata whose shape depends on the service, so they are
 * `unknown`; each is absent when the connector recorded none.
 */
export type FlagDetail = FlagView & {
  envStates?: unknown;
  temporary?: unknown;
  stale?: unknown;
  tags?: unknown;
};

/** Parameters for {@link NimbusClient.flagsList}. */
export type FlagsListParams = {
  /** `true` lists only stale flags. */
  stale?: boolean;
  /** A service id from `nimbus.toml`; an unknown one is refused. */
  service?: string;
  environment?: string;
  /** 1 to 500; the gateway defaults to 100. */
  limit?: number;
};

/** Counts over every flag the filters selected, not just the returned page. */
export type FlagsReport = {
  stale: number;
  fresh: number;
  unverifiable: number;
  /** Keyed by reason, e.g. `no_environment_state`. */
  cannotJudge: Record<string, number>;
  archived: number;
  notApplicable: number;
};

/** Result of {@link NimbusClient.flagsList}. */
export type FlagsListResult = {
  flags: FlagView[];
  /** How many flags matched before `limit` cut the list. */
  matched: number;
  report: FlagsReport;
  staleAfterDays: number;
  /** Present only when the named `service` binds no feature flags. */
  note?: string;
};

/** Result of {@link NimbusClient.flagsShow}; `flag` is `null` when nothing matches the key. */
export type FlagsShowResult = { flag: FlagDetail | null };

export function flagsListWireParams(params: FlagsListParams): Record<string, unknown> {
  return {
    stale: params.stale,
    service: params.service,
    environment: params.environment,
    limit: params.limit,
  };
}

function flagView(method: string, v: unknown): FlagView {
  const o = record(method, v);
  return {
    ...o,
    id: str(method, o, "id"),
    service: str(method, o, "service"),
    key: str(method, o, "key"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    environments: strArr(method, o, "environments"),
    updatedAt: nullableNum(method, o, "updatedAt"),
    verdict: str(method, o, "verdict"),
    rules: strArr(method, o, "rules"),
  };
}

function report(method: string, v: unknown): FlagsReport {
  const o = record(method, v);
  const raw = record(method, o["cannotJudge"]);
  const cannotJudge: Record<string, number> = {};
  for (const k of Object.keys(raw)) cannotJudge[k] = num(method, raw, k);
  return {
    ...o,
    stale: num(method, o, "stale"),
    fresh: num(method, o, "fresh"),
    unverifiable: num(method, o, "unverifiable"),
    cannotJudge,
    archived: num(method, o, "archived"),
    notApplicable: num(method, o, "notApplicable"),
  };
}

export function validateFlagsList(method: string, v: unknown): FlagsListResult {
  const o = record(method, v);
  const note = strictOptStr(method, o, "note");
  return {
    ...o,
    flags: arr(method, o["flags"]).map((f) => flagView(method, f)),
    matched: num(method, o, "matched"),
    report: report(method, o["report"]),
    staleAfterDays: num(method, o, "staleAfterDays"),
    ...(note === undefined ? {} : { note }),
  };
}

export function validateFlagsShow(method: string, v: unknown): FlagsShowResult {
  const o = record(method, v);
  const f = o["flag"];
  return { ...o, flag: f === null ? null : flagView(method, f) };
}
