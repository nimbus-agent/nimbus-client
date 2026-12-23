/**
 * The mock's side of `../nimbus-client/operations.ts`.
 */

import type {
  BriefingGetResult,
  BriefingLatestResult,
  BriefingListParams,
  BriefingListResult,
  BriefingStatusResult,
} from "../briefing.js";
import type { CostWhyParams, CostWhyResult } from "../cost.js";
import type { BriefingReady, IncidentAssembled } from "../gateway-event.js";
import type { IacDriftLatestResult } from "../iac.js";
import type {
  IncidentAdvisoryResult,
  IncidentDebtOptions,
  IncidentDebtParams,
  IncidentDebtResult,
  IncidentFindingsParams,
  IncidentFindingsResult,
  IncidentGetResult,
  IncidentListParams,
  IncidentListResult,
  IncidentProposalsParams,
  IncidentProposalsResult,
  IncidentTimelineParams,
  IncidentTimelineResult,
} from "../incident.js";
import type {
  DeployPreflightParams,
  DeployPreflightResult,
  DoraMetricsResult,
  MetricsDoraParams,
} from "../metrics.js";
import type {
  OncallHandoffParams,
  OncallHandoffResult,
  OncallNowParams,
  OncallNowResult,
} from "../oncall.js";
import { fixturesOf } from "./core.js";
import { MockKnowledge } from "./knowledge.js";

export class MockOperations extends MockKnowledge {
  metricsDora(_params: MetricsDoraParams): Promise<DoraMetricsResult> {
    return Promise.resolve(
      fixturesOf(this).metricsDora ?? {
        service: "mock",
        since_ms: 0,
        computed_at: new Date(0).toISOString(),
        metrics: {
          deployment_frequency: {
            value: null,
            unit: "deploys_per_day",
            sample: 0,
            gap: "no_repos",
          },
          lead_time_for_changes: {
            value: null,
            unit: "seconds_median",
            sample: 0,
            gap: "no_repos",
          },
          change_failure_rate: { value: null, unit: "ratio", sample: 0, gap: "no_repos" },
          mttr: { value: null, unit: "seconds_median", sample: 0, gap: "no_repos" },
        },
      },
    );
  }

  deployPreflight(_params: DeployPreflightParams): Promise<DeployPreflightResult> {
    return Promise.resolve(
      fixturesOf(this).deployPreflight ?? {
        service: "mock",
        target_ref: "main",
        computed_at: new Date(0).toISOString(),
        verdict: "ok",
        checks: {
          active_p1_incidents: { count: 0, findings: [], gap: "no_pagerduty_mapping" },
          failing_ci_runs: { count: 0, findings: [], gap: "no_repos" },
          merge_conflicts: { count: 0, findings: [], gap: "no_repos" },
        },
      },
    );
  }

  iacDriftLatest(): Promise<IacDriftLatestResult> {
    return Promise.resolve(fixturesOf(this).iacDriftLatest ?? { findings: [] });
  }

  incidentList(_params?: IncidentListParams): Promise<IncidentListResult> {
    return Promise.resolve(
      fixturesOf(this).incidentList ?? { status: "no_data", records: [], sources: [] },
    );
  }

  incidentGet(_id: string): Promise<IncidentGetResult> {
    return Promise.resolve(fixturesOf(this).incidentGet ?? { record: null, reason: "no_item" });
  }

  incidentTimeline(_params: IncidentTimelineParams): Promise<IncidentTimelineResult> {
    return Promise.resolve(
      fixturesOf(this).incidentTimeline ?? {
        recordId: "mock",
        version: 1,
        currentVersion: 1,
        events: [],
        notes: [],
      },
    );
  }

  incidentFindings(_params?: IncidentFindingsParams): Promise<IncidentFindingsResult> {
    return Promise.resolve(fixturesOf(this).incidentFindings ?? { findings: [] });
  }

  incidentAdvisory(): Promise<IncidentAdvisoryResult> {
    return Promise.resolve(fixturesOf(this).incidentAdvisory ?? { advisory: false });
  }

  incidentDebt(
    _params?: IncidentDebtParams,
    _opts?: IncidentDebtOptions,
  ): Promise<IncidentDebtResult> {
    return Promise.resolve(
      fixturesOf(this).incidentDebt ?? {
        status: "no_incidents",
        windowDays: 365,
        untouchedDays: 180,
        minIncidents: 2,
        symbols: [],
        omitted: 0,
        gaps: [],
        counts: { incidentsScanned: 0, rootsScanned: 0, filesJudged: 0 },
      },
    );
  }

  incidentProposals(_params: IncidentProposalsParams): Promise<IncidentProposalsResult> {
    return Promise.resolve(
      fixturesOf(this).incidentProposals ?? {
        recordId: "mock",
        version: 1,
        advisory: false,
        proposals: [],
        unavailable: [],
      },
    );
  }

  oncallNow(_params?: OncallNowParams): Promise<OncallNowResult> {
    return Promise.resolve(
      fixturesOf(this).oncallNow ?? {
        status: "no_data",
        asOfMs: 0,
        query: null,
        resolvedVia: null,
        youAreOnCall: false,
        sources: [],
        shifts: [],
        next: [],
        known: [],
        gaps: [],
      },
    );
  }

  oncallHandoff(_params?: OncallHandoffParams): Promise<OncallHandoffResult> {
    const empty = { items: [], total: 0 };
    return Promise.resolve(
      fixturesOf(this).oncallHandoff ?? {
        status: "ok",
        asOfMs: 0,
        window: { fromMs: 0, toMs: 0, basis: "default", reason: "" },
        service: null,
        known: [],
        shift: { status: "no_data", mine: [], onCallNow: [], next: [], sources: [] },
        events: empty,
        deployments: empty,
        stillOpen: empty,
        watch: { flagged: empty, deploysWithIncidents: empty, due: empty },
        freshness: [],
        historyStartsMs: null,
        gaps: [],
      },
    );
  }

  briefingLatest(): Promise<BriefingLatestResult> {
    return Promise.resolve(fixturesOf(this).briefingLatest ?? { run: null });
  }

  briefingList(_params?: BriefingListParams): Promise<BriefingListResult> {
    return Promise.resolve(fixturesOf(this).briefingList ?? { runs: [] });
  }

  briefingGet(id: string): Promise<BriefingGetResult> {
    return Promise.resolve(
      fixturesOf(this).briefingGet ?? {
        run: {
          id,
          firedAt: 0,
          firedBy: "manual",
          status: "ok",
          headline: "",
          counts: null,
          toastOutcome: null,
          slotAt: null,
          errorMsg: null,
          markdown: null,
        },
      },
    );
  }

  subscribeBriefingReady(_handler: (ev: BriefingReady) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  subscribeIncidentAssembled(_handler: (ev: IncidentAssembled) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  briefingStatus(): Promise<BriefingStatusResult> {
    return Promise.resolve(
      fixturesOf(this).briefingStatus ?? {
        enabled: false,
        schedule: "",
        tz: "UTC",
        sections: [],
        retentionDays: 0,
        nextFireMs: null,
        lastRun: null,
        deadlines: {
          enabled: false,
          leadHours: 0,
          quietHours: 0,
          lastScanMs: null,
          lastCandidateCount: null,
          lastNoticeCount: null,
        },
        sources: [],
        toastDelivers: false,
        demo: false,
      },
    );
  }

  costWhy(_params: CostWhyParams): Promise<CostWhyResult> {
    const day = { fromDay: "1970-01-01", toDay: "1970-01-01", label: "" };
    return Promise.resolve(
      fixturesOf(this).costWhy ?? { empty: true, range: day, previous: day, context: [] },
    );
  }
}
