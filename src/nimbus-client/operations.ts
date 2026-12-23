/**
 * Running services: delivery metrics and preflight, incidents, on-call, briefings, drift and cost.
 */

import {
  type BriefingGetResult,
  type BriefingLatestResult,
  type BriefingListParams,
  type BriefingListResult,
  type BriefingStatusResult,
  briefingListWireParams,
  validateBriefingGet,
  validateBriefingLatest,
  validateBriefingList,
  validateBriefingStatus,
} from "../briefing.js";
import {
  type CostWhyParams,
  type CostWhyResult,
  costWhyWireParams,
  validateCostWhy,
} from "../cost.js";
import {
  type BriefingReady,
  GATEWAY_EVENT_METHOD,
  type IncidentAssembled,
  readBriefingReady,
  readIncidentAssembled,
} from "../gateway-event.js";
import { type IacDriftLatestResult, validateIacDriftLatest } from "../iac.js";
import {
  type IncidentAdvisoryResult,
  type IncidentDebtOptions,
  type IncidentDebtParams,
  type IncidentDebtResult,
  type IncidentFindingsParams,
  type IncidentFindingsResult,
  type IncidentGetResult,
  type IncidentListParams,
  type IncidentListResult,
  type IncidentProposalsParams,
  type IncidentProposalsResult,
  type IncidentTimelineParams,
  type IncidentTimelineResult,
  incidentDebtWireParams,
  incidentFindingsWireParams,
  incidentListWireParams,
  incidentProposalsWireParams,
  incidentTimelineWireParams,
  validateIncidentAdvisory,
  validateIncidentDebt,
  validateIncidentFindings,
  validateIncidentGet,
  validateIncidentList,
  validateIncidentProposals,
  validateIncidentTimeline,
} from "../incident.js";
import type {
  DeployPreflightParams,
  DeployPreflightResult,
  DoraMetricsResult,
  MetricsDoraParams,
} from "../metrics.js";
import type { NimbusClientOptions } from "../nimbus-client.js";
import {
  type OncallHandoffParams,
  type OncallHandoffResult,
  type OncallNowParams,
  type OncallNowResult,
  oncallHandoffWireParams,
  oncallNowWireParams,
  validateOncallHandoff,
  validateOncallNow,
} from "../oncall.js";
import { validateDeployPreflight, validateDoraMetrics } from "../validate.js";
import { ipcOf } from "./core.js";
import { KnowledgeClient } from "./knowledge.js";
import { subscribeToNotifications } from "./subscribe.js";

export class OperationsClient extends KnowledgeClient {
  /**
   * DORA metrics for a configured service over a lookback window. An
   * unconfigured `service` still resolves — every metric comes back with
   * `value: null` and a `gap` code rather than the call rejecting.
   */
  async metricsDora(params: MetricsDoraParams): Promise<DoraMetricsResult> {
    const raw = await ipcOf(this).call("metrics.dora", {
      service: params.service,
      since: params.since,
    });
    return validateDoraMetrics("metrics.dora", raw);
  }

  /**
   * Pre-deploy readiness checks (active P1 incidents, failing CI runs, merge
   * conflicts) for a configured service. A check the gateway cannot run for a
   * configured service resolves with `count: 0` and a gap code. A `service` id
   * configured nowhere (no `[metrics.dora.<id>]` or `[ci.service.<id>]`) is
   * refused: gateway 12.7.4 rejects with a `JsonRpcError` `-32602` naming the
   * configured ids (`ipc/preflight-rpc.ts`), not a result.
   */
  async deployPreflight(params: DeployPreflightParams): Promise<DeployPreflightResult> {
    const raw = await ipcOf(this).call("deploy.preflight", {
      service: params.service,
      target_ref: params.targetRef,
      max_findings: params.maxFindings,
    });
    return validateDeployPreflight("deploy.preflight", raw);
  }

  /**
   * The stored latest Terraform drift finding per approved workdir (`iac.driftLatest`). Read-only:
   * it runs no check. **Needs a declared kind:** served only to a connection that declared `cli`,
   * `ui` or `editor` ({@link NimbusClientOptions.kind}); any other is refused with
   * `ERR_IAC_DRIFT_OWNER_ONLY`. A gateway with no drift runner (a demo gateway) refuses with
   * `ERR_IAC_DRIFT_UNAVAILABLE`.
   */
  async iacDriftLatest(): Promise<IacDriftLatestResult> {
    return validateIacDriftLatest("iac.driftLatest", await ipcOf(this).call("iac.driftLatest"));
  }

  /**
   * The stored incident records, newest first (`incident.list`). Read-only, from the local
   * index. **Needs a declared kind:** served only to a connection that declared `cli`, `ui` or
   * `editor` ({@link NimbusClientOptions.kind}); any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`. An empty `records` is read through `status`
   * (`none` / `no_data`).
   */
  async incidentList(params: IncidentListParams = {}): Promise<IncidentListResult> {
    const raw = await ipcOf(this).call("incident.list", incidentListWireParams(params));
    return validateIncidentList("incident.list", raw);
  }

  /**
   * One stored incident record by record id or trigger item id (`incident.get`). Resolves
   * `{ record: null, reason }` when none is stored (`no_item`, or `not_assembled` with the
   * `triggerItemId`). An ambiguous id is refused with `ERR_INCIDENT_AMBIGUOUS` and an item that
   * is not a trigger with `ERR_INCIDENT_NOT_A_TRIGGER`. Read-only. **Needs a declared kind**
   * (`cli`, `ui` or `editor`): any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentGet(id: string): Promise<IncidentGetResult> {
    return validateIncidentGet("incident.get", await ipcOf(this).call("incident.get", { id }));
  }

  /**
   * The timeline of a stored record (`incident.timeline`), for its current version or a stored
   * one. A record that is not stored is refused with `ERR_INCIDENT_NOT_FOUND`. Read-only.
   * **Needs a declared kind** (`cli`, `ui` or `editor`): any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentTimeline(params: IncidentTimelineParams): Promise<IncidentTimelineResult> {
    const raw = await ipcOf(this).call("incident.timeline", incidentTimelineWireParams(params));
    return validateIncidentTimeline("incident.timeline", raw);
  }

  /**
   * The radar's and the anomaly baseline's findings (`incident.findings`): open ones first,
   * newest first, then cleared ones with `all`. Read-only. **Needs a declared kind** (`cli`,
   * `ui` or `editor`): any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentFindings(params: IncidentFindingsParams = {}): Promise<IncidentFindingsResult> {
    const raw = await ipcOf(this).call("incident.findings", incidentFindingsWireParams(params));
    return validateIncidentFindings("incident.findings", raw);
  }

  /**
   * Whether advisory mode is on (`incident.advisory`): while it is, `incident.remediate` refuses
   * every proposal. Read-only; switching it (`incident.advisorySet`) is the owner's, at the CLI or
   * the desktop, and is not typed here. **Needs a declared kind** (`cli`, `ui` or `editor`): any
   * other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT`. A gateway with no remediation service
   * refuses with `-32000` `ERR_REMEDIATION_UNAVAILABLE`.
   */
  async incidentAdvisory(): Promise<IncidentAdvisoryResult> {
    const raw = await ipcOf(this).call("incident.advisory", {});
    return validateIncidentAdvisory("incident.advisory", raw);
  }

  /**
   * Incident debt (`incident.debt`): code symbols tied to at least `minIncidents` incident records
   * in the last `since` days whose files have gone `untouched` days without a commit. Writes
   * nothing and reaches no model, but it **runs `git log` on the gateway's machine** over the
   * owner's own git-aware `[[filesystem.roots]]` (never a path from the caller; the params only
   * filter). Each param is an integer and the gateway refuses one out of range with `-32602`.
   * **Needs a declared kind** (`cli`, `ui` or `editor`): any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`. A gateway without the scan refuses with `-32000`
   * `ERR_DEBT_UNAVAILABLE`. Each root costs up to three `git` calls of 30 s each, so a scan over
   * several roots can outlast the connection's default timeout: pass `opts.timeoutMs`.
   */
  async incidentDebt(
    params: IncidentDebtParams = {},
    opts: IncidentDebtOptions = {},
  ): Promise<IncidentDebtResult> {
    const raw = await ipcOf(this).call(
      "incident.debt",
      incidentDebtWireParams(params),
      opts.timeoutMs === undefined ? undefined : { timeoutMs: opts.timeoutMs },
    );
    return validateIncidentDebt("incident.debt", raw);
  }

  /**
   * The remediation proposals for a stored record (`incident.proposals`). **It may WRITE:** from
   * a `cli` or `ui` connection it derives the proposals and stores them in the gateway, and from a
   * `cli` connection it also revives every denied, expired, superseded or failed proposal of the
   * record back to `proposed` with a fresh TTL, undoing the owner's earlier outcome; pass
   * `revive: false` to opt out. Pass `store: false` to list without writing: the stored proposals
   * (a lapsed `proposed` one reading `expired`) plus `derived`, the drafts storing would record.
   * Since Nimbus#2483 an `editor` connection never stores, whatever it sends; an older Gateway
   * stores (but never revives) for an editor, and refuses the `store` key with `-32602`. `derived`
   * present means nothing was stored. It never runs a proposal. **Needs a declared kind** (`cli`, `ui` or `editor`): any other is refused with
   * `ERR_INCIDENT_FORBIDDEN_CLIENT`.
   */
  async incidentProposals(params: IncidentProposalsParams): Promise<IncidentProposalsResult> {
    const raw = await ipcOf(this).call("incident.proposals", incidentProposalsWireParams(params));
    return validateIncidentProposals("incident.proposals", raw);
  }

  /**
   * Who is on call right now, from the local index (`oncall.now`). Read-only: no model, no
   * connector call. Needs no declared kind. An empty `shifts` is never "nobody is on call": read
   * `status` (`none_on_call`, `no_match` with `known` names to retry, `no_data`).
   */
  async oncallNow(params: OncallNowParams = {}): Promise<OncallNowResult> {
    const raw = await ipcOf(this).call("oncall.now", oncallNowWireParams(params));
    return validateOncallNow("oncall.now", raw);
  }

  /**
   * The on-call handoff brief (`oncall.handoff`): what happened in a shift window and what the
   * next person inherits, from the local index. Read-only: no model, no connector call. The
   * window may be at most 31 days and `since` must be earlier than `until`. `records` (the
   * incident-record sections) is present only for a connection that declared `cli`, `ui` or
   * `editor` ({@link NimbusClientOptions.kind}), and only when `status` is `ok`; otherwise it is
   * absent.
   */
  async oncallHandoff(params: OncallHandoffParams = {}): Promise<OncallHandoffResult> {
    const raw = await ipcOf(this).call("oncall.handoff", oncallHandoffWireParams(params));
    return validateOncallHandoff("oncall.handoff", raw);
  }

  /**
   * The newest successful briefing run with its Markdown (`briefing.latest`); `run` is `null`
   * when none has succeeded. Read-only, from the briefing store: no model, no connector call, and
   * it composes nothing (`briefing.runNow` is CLI-only and is not exposed).
   */
  async briefingLatest(): Promise<BriefingLatestResult> {
    const raw = await ipcOf(this).call("briefing.latest", {});
    return validateBriefingLatest("briefing.latest", raw);
  }

  /**
   * Stored briefing runs, newest first and without their Markdown (`briefing.list`). `limit` is an
   * integer 1 to 100 (default 20); anything else is refused. Read-only.
   */
  async briefingList(params: BriefingListParams = {}): Promise<BriefingListResult> {
    const raw = await ipcOf(this).call("briefing.list", briefingListWireParams(params));
    return validateBriefingList("briefing.list", raw);
  }

  /**
   * One stored briefing run with its Markdown (`briefing.get`). Read-only. An unknown id is
   * refused with `ERR_BRIEFING_NOT_FOUND` (-32602), not answered `null`.
   */
  async briefingGet(id: string): Promise<BriefingGetResult> {
    const raw = await ipcOf(this).call("briefing.get", { id });
    return validateBriefingGet("briefing.get", raw);
  }

  /**
   * The briefing's configuration echo, next fire time, last run, deadline-scan state and the
   * services behind each section (`briefing.status`). Read-only.
   */
  async briefingStatus(): Promise<BriefingStatusResult> {
    const raw = await ipcOf(this).call("briefing.status", {});
    return validateBriefingStatus("briefing.status", raw);
  }

  /**
   * Observe briefings being composed (`gateway.event` of kind `briefing.ready`), scheduled or by
   * hand. Read one with {@link NimbusClient.briefingGet}. A malformed event is dropped.
   */
  subscribeBriefingReady(handler: (ev: BriefingReady) => void): { dispose(): void } {
    return subscribeToNotifications(
      ipcOf(this),
      [[GATEWAY_EVENT_METHOD, readBriefingReady]],
      handler,
    );
  }

  /**
   * Observe incident records being created or getting a new version (`gateway.event` of kind
   * `incident.assembled`). Read one with {@link NimbusClient.incidentGet}. A malformed event is
   * dropped.
   */
  subscribeIncidentAssembled(handler: (ev: IncidentAssembled) => void): { dispose(): void } {
    return subscribeToNotifications(
      ipcOf(this),
      [[GATEWAY_EVENT_METHOD, readIncidentAssembled]],
      handler,
    );
  }

  /**
   * Why a product's or service's cost moved (`cost.why`): the period (default `14d`) against the
   * same number of days before it, per currency, with the deploys, flag changes and owners of up to
   * three of its services. A union on `empty`: with no cost line in either period it resolves only
   * the two windows (`empty: true`). Needs a connection opened with `kind` `cli`, `ui` or
   * `editor`: any other is refused with `ERR_COST_FORBIDDEN_CLIENT`. Reads the local index only: no
   * network, no model, nothing written. An unknown target is refused (`-32602`), naming the known
   * products and services. The namespace is refused over the LAN.
   */
  async costWhy(params: CostWhyParams): Promise<CostWhyResult> {
    const raw = await ipcOf(this).call("cost.why", costWhyWireParams(params));
    return validateCostWhy("cost.why", raw);
  }
}
