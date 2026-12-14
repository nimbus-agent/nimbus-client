/**
 * The `cost.*` namespace (Nimbus Phase 7, the Cost Pack). Only `cost.why` is typed here: why a
 * product's or service's cost moved, comparing a period with the same number of days immediately
 * before it, per currency (amounts are never summed across currencies), joined to the deploys, flag
 * changes and owners of the services it names.
 *
 * `cost.why` needs a connection opened with `kind` `cli`, `ui` or `editor`: any other is refused with
 * `ERR_COST_FORBIDDEN_CLIENT`. It reads the local index only: no network, no model, no egress row,
 * nothing written. A target no line or rule names, in this period or the one before, is refused
 * (`-32602`) with the known products and services in the message. The namespace is refused over the
 * LAN. A demo gateway answers from its seeded lines.
 *
 * The result is a union on `empty`, as the wire has it: with no cost line in either period the
 * gateway answers only the two windows (`empty: true`); otherwise the whole comparison.
 *
 * Source: `packages/gateway/src/ipc/cost-why-rpc.ts` (`CostWhyEmpty`, `CostWhyResult`,
 * `handleCostWhy`), `ipc/cost-views-rpc.ts` (`requireOwnerReader`, `windowOf`),
 * `finops/cost-why.ts` (`CostWhy`, `CostTarget`, `CostWhyCurrency`, `CostMover`),
 * `finops/cost-views.ts` (`CostWindow`, `CostFreshness`, `periodWindow`), `finops/cost-unpriced.ts`
 * (`CostUnpriced`), `agents/_lib/cost-why-query.ts` (`CostChangeContext`, `CostChangeDeploy`,
 * `CostChangePr`, `CostChangeFlag`) and `metrics/dora-config.ts` (`FeatureFlagService`).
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

/** Parameters for {@link NimbusClient.costWhy}. Any other key is refused by the gateway. */
export type CostWhyParams = {
  /** A product or service name, 1 to 64 characters. A product wins over a service of the same name. */
  target: string;
  /**
   * The period, ending today (UTC): `<N>d` (1 to 400, the last N days including today), `week`
   * (Monday to today) or `month` (the first to today). Default `14d`; anything else is refused.
   */
  period?: `${number}d` | "week" | "month";
};

/** A day range, `YYYY-MM-DD` inclusive at both ends, with the gateway's own label. */
export type CostWindow = { fromDay: string; toDay: string; label: string };

/** What `target` resolved to. Unknown keys pass through. */
export type CostTarget = { kind: "product" | "service" | (string & {}); name: string };

/** One part of the cost that moved. Unknown keys pass through. */
export type CostMover = {
  /** The rule's `service` output, or `null` when the rule sets none. */
  service: string | null;
  /** The provider's service name (e.g. `Amazon EC2`). */
  part: string;
  provider: string;
  current: number;
  previous: number;
  change: number;
};

/** The comparison in one currency. Unknown keys pass through. */
export type CostWhyCurrency = {
  current: number;
  previous: number;
  change: number;
  /** `null` when the previous amount is 0. */
  changePct: number | null;
  /** The day the cost rose most above the previous period's daily mean, or `null`. */
  spikeDay: string | null;
  /** At most 10; the rest are counted in `moversTruncated`. */
  movers: CostMover[];
  moversTruncated: number;
};

/** Usage a source could not price, per unit. Unknown keys pass through. */
export type CostUnpriced = { unit: string; quantity: number; lines: number };

/** How current one cost source is in the period. Unknown keys pass through. */
export type CostFreshness = {
  source: string;
  lastDay: string | null;
  /** Days from here to `lastDay` are provisional; `null` when the source has no line in the period. */
  provisionalFrom: string | null;
  /** What this source's sync could not read; absent when none. */
  gap?: string;
  /** Usage this source could not price; absent when none. */
  unpriced?: CostUnpriced[];
  /** Where the owner sets the rate that would price `unpriced`; absent when none. */
  rateHint?: string;
};

/** A cost source left out of the comparison, and why. Unknown keys pass through. */
export type CostExcludedSource = { source: string; provider: string; reason: string };

/** The pull request behind a deploy. Unknown keys pass through. */
export type CostChangePr = {
  repo: string | null;
  number: number | null;
  title: string;
  url: string | null;
  author: string | null;
};

/** A deploy of a target service in the period. Unknown keys pass through. */
export type CostChangeDeploy = {
  sha: string;
  environment: string;
  startedAtMs: number;
  finishedAtMs: number | null;
  conclusion: string;
  url: string | null;
  /** The CI run id, or `null`. */
  runId: string | null;
  /** On the spike day, the day before or the day after. */
  nearSpike: boolean;
  pr: CostChangePr | null;
};

/** The feature-flag services the gateway reads. */
export type CostFlagService = "launchdarkly" | "unleash" | "split" | "flagsmith" | "statsig";

/** A feature flag of a target service that changed in the period. Unknown keys pass through. */
export type CostChangeFlag = {
  service: CostFlagService | (string & {});
  key: string;
  name: string;
  /** The flag source's own last-change time. */
  changedAtMs: number;
  /** The environments the flag has, not those that changed. */
  environments: string[];
};

/** An owner's share of a service. Unknown keys pass through. */
export type CostChangeOwner = { label: string; share: number; resolved: boolean };

/** What changed around one of the target's services (at most three are read). Unknown keys pass through. */
export type CostChangeContext = {
  serviceId: string;
  configured: boolean;
  deploys: CostChangeDeploy[];
  deploysTruncated: number;
  flags: CostChangeFlag[];
  flagsTruncated: number;
  owners: CostChangeOwner[];
  gaps: string[];
};

/** No cost line in either period. Unknown keys pass through. */
export type CostWhyEmpty = {
  empty: true;
  range: CostWindow;
  previous: CostWindow;
  /** Always empty in this arm today. */
  context: CostChangeContext[];
};

/** The whole comparison. Unknown keys pass through. */
export type CostWhyReport = {
  empty: false;
  target: CostTarget;
  range: CostWindow;
  previous: CostWindow;
  /** Per currency code. */
  byCurrency: Record<string, CostWhyCurrency>;
  /** The target's services, those that rose first. */
  services: string[];
  provisionalFrom: string | null;
  /** Per currency, the days of each period on which any line exists. */
  coverage: Record<string, { current: number; previous: number; days: number }>;
  /** Per currency, the cost no rule assigned in each period. */
  unassigned: Record<string, { current: number; previous: number }>;
  freshness: CostFreshness[];
  excludedSources: CostExcludedSource[];
  notes: string[];
  context: CostChangeContext[];
  /** Which dbt model, Airflow task or user ran the target's warehouse queries (an estimate; text lines). */
  attribution: string[];
};

/** Result of {@link NimbusClient.costWhy}: tell the arms apart with `empty`. */
export type CostWhyResult = CostWhyEmpty | CostWhyReport;

/** The wire object for `cost.why`: an absent `period` is omitted (the gateway refuses unknown keys). */
export function costWhyWireParams(params: CostWhyParams): Record<string, unknown> {
  return params.period === undefined
    ? { target: params.target }
    : { target: params.target, period: params.period };
}

function costWindow(method: string, v: unknown): CostWindow {
  const o = record(method, v);
  return {
    ...o,
    fromDay: str(method, o, "fromDay"),
    toDay: str(method, o, "toDay"),
    label: str(method, o, "label"),
  };
}

function recordOf<T>(method: string, v: unknown, each: (x: unknown) => T): Record<string, T> {
  const o = record(method, v);
  const out: Record<string, T> = {};
  for (const [k, x] of Object.entries(o)) out[k] = each(x);
  return out;
}

function mover(method: string, v: unknown): CostMover {
  const o = record(method, v);
  return {
    ...o,
    service: nullableStr(method, o, "service"),
    part: str(method, o, "part"),
    provider: str(method, o, "provider"),
    current: num(method, o, "current"),
    previous: num(method, o, "previous"),
    change: num(method, o, "change"),
  };
}

function currency(method: string, v: unknown): CostWhyCurrency {
  const o = record(method, v);
  return {
    ...o,
    current: num(method, o, "current"),
    previous: num(method, o, "previous"),
    change: num(method, o, "change"),
    changePct: nullableNum(method, o, "changePct"),
    spikeDay: nullableStr(method, o, "spikeDay"),
    movers: arr(method, o["movers"]).map((m) => mover(method, m)),
    moversTruncated: num(method, o, "moversTruncated"),
  };
}

function freshness(method: string, v: unknown): CostFreshness {
  const o = record(method, v);
  const gap = strictOptStr(method, o, "gap");
  const rateHint = strictOptStr(method, o, "rateHint");
  const unpricedRaw = o["unpriced"];
  const out: CostFreshness = {
    ...o,
    source: str(method, o, "source"),
    lastDay: nullableStr(method, o, "lastDay"),
    provisionalFrom: nullableStr(method, o, "provisionalFrom"),
  };
  if (gap !== undefined) out.gap = gap;
  if (rateHint !== undefined) out.rateHint = rateHint;
  if (unpricedRaw !== undefined) {
    out.unpriced = arr(method, unpricedRaw).map((u) => {
      const r = record(method, u);
      return {
        ...r,
        unit: str(method, r, "unit"),
        quantity: num(method, r, "quantity"),
        lines: num(method, r, "lines"),
      };
    });
  }
  return out;
}

function pr(method: string, v: unknown): CostChangePr | null {
  if (v === null) return null;
  const o = record(method, v);
  return {
    ...o,
    repo: nullableStr(method, o, "repo"),
    number: nullableNum(method, o, "number"),
    title: str(method, o, "title"),
    url: nullableStr(method, o, "url"),
    author: nullableStr(method, o, "author"),
  };
}

function context(method: string, v: unknown): CostChangeContext {
  const o = record(method, v);
  return {
    ...o,
    serviceId: str(method, o, "serviceId"),
    configured: bool(method, o, "configured"),
    deploys: arr(method, o["deploys"]).map((d) => {
      const r = record(method, d);
      return {
        ...r,
        sha: str(method, r, "sha"),
        environment: str(method, r, "environment"),
        startedAtMs: num(method, r, "startedAtMs"),
        finishedAtMs: nullableNum(method, r, "finishedAtMs"),
        conclusion: str(method, r, "conclusion"),
        url: nullableStr(method, r, "url"),
        runId: nullableStr(method, r, "runId"),
        nearSpike: bool(method, r, "nearSpike"),
        pr: pr(method, r["pr"]),
      };
    }),
    deploysTruncated: num(method, o, "deploysTruncated"),
    flags: arr(method, o["flags"]).map((f) => {
      const r = record(method, f);
      return {
        ...r,
        service: str(method, r, "service"),
        key: str(method, r, "key"),
        name: str(method, r, "name"),
        changedAtMs: num(method, r, "changedAtMs"),
        environments: strArr(method, r, "environments"),
      };
    }),
    flagsTruncated: num(method, o, "flagsTruncated"),
    owners: arr(method, o["owners"]).map((w) => {
      const r = record(method, w);
      return {
        ...r,
        label: str(method, r, "label"),
        share: num(method, r, "share"),
        resolved: bool(method, r, "resolved"),
      };
    }),
    gaps: strArr(method, o, "gaps"),
  };
}

export function validateCostWhy(method: string, v: unknown): CostWhyResult {
  const o = record(method, v);
  const empty = o["empty"];
  const ctx = arr(method, o["context"]).map((c) => context(method, c));
  if (empty === true) {
    return {
      ...o,
      empty: true,
      range: costWindow(method, o["range"]),
      previous: costWindow(method, o["previous"]),
      context: ctx,
    };
  }
  if (empty !== false) throw new IpcResponseError(method, '"empty" must be a boolean');
  const t = record(method, o["target"]);
  return {
    ...o,
    empty: false,
    target: { ...t, kind: str(method, t, "kind"), name: str(method, t, "name") },
    range: costWindow(method, o["range"]),
    previous: costWindow(method, o["previous"]),
    byCurrency: recordOf(method, o["byCurrency"], (c) => currency(method, c)),
    services: strArr(method, o, "services"),
    provisionalFrom: nullableStr(method, o, "provisionalFrom"),
    coverage: recordOf(method, o["coverage"], (c) => {
      const r = record(method, c);
      return {
        ...r,
        current: num(method, r, "current"),
        previous: num(method, r, "previous"),
        days: num(method, r, "days"),
      };
    }),
    unassigned: recordOf(method, o["unassigned"], (c) => {
      const r = record(method, c);
      return { ...r, current: num(method, r, "current"), previous: num(method, r, "previous") };
    }),
    freshness: arr(method, o["freshness"]).map((f) => freshness(method, f)),
    excludedSources: arr(method, o["excludedSources"]).map((e) => {
      const r = record(method, e);
      return {
        ...r,
        source: str(method, r, "source"),
        provider: str(method, r, "provider"),
        reason: str(method, r, "reason"),
      };
    }),
    notes: strArr(method, o, "notes"),
    context: ctx,
    attribution: strArr(method, o, "attribution"),
  };
}
