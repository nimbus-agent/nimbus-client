/**
 * The mock's side of `../nimbus-client/automation.ts`.
 */

import type { ApprovalsChanged, ApprovalsGetResult, ApprovalsListResult } from "../approvals.js";
import type {
  StandingFiresParams,
  StandingFiresResult,
  StandingListResult,
  StandingShowResult,
  StandingSuggestionsResult,
} from "../standing.js";
import type {
  WorkflowRunEvent,
  WorkflowRunStreamHandle,
  WorkflowRunStreamParams,
} from "../stream-events.js";
import {
  type WatcherHistoryParams,
  type WatcherHistoryResult,
  type WatcherListResult,
  watcherHistoryWireParams,
} from "../watchers.js";
import type {
  WorkflowCancelParams,
  WorkflowCancelResult,
  WorkflowDeleteParams,
  WorkflowListResult,
  WorkflowListRunsParams,
  WorkflowListRunsResult,
  WorkflowRunParams,
  WorkflowRunResult,
  WorkflowSaveParams,
  WorkflowScheduleListResult,
} from "../workflows.js";
import { fixturesOf } from "./core.js";
import { MockObservability } from "./observability.js";

export class MockAutomation extends MockObservability {
  /**
   * The run {@link workflowRun} reports with no fixture, and the same run
   * {@link workflowRunStream} resolves `result` to: the real client answers both
   * from one `workflow.run` RPC, so the double gives both one default. It echoes
   * `dryRun`, and a dry run reports `"preview"` as the Gateway does.
   */
  private defaultWorkflowRun(params: Pick<WorkflowRunParams, "dryRun">): WorkflowRunResult {
    return {
      runId: "mock-run",
      status: params.dryRun === true ? "preview" : "done",
      dryRun: params.dryRun ?? false,
      stepResults: [],
    };
  }

  subscribeApprovalsChanged(_handler: (ev: ApprovalsChanged) => void): { dispose(): void } {
    return { dispose: () => undefined };
  }

  approvalsList(): Promise<ApprovalsListResult> {
    return Promise.resolve(fixturesOf(this).approvalsList ?? { proposals: [] });
  }

  approvalsGet(id: string): Promise<ApprovalsGetResult> {
    return Promise.resolve(
      fixturesOf(this).approvalsGet ?? {
        id,
        state: "expired",
        actionType: "",
        wave: null,
        typedConfirm: false,
        label: null,
        labelSource: "declared",
        summary: "",
        createdAt: 0,
        expiresAt: null,
        inputLines: [],
        note: "",
      },
    );
  }

  watcherList(): Promise<WatcherListResult> {
    return Promise.resolve(fixturesOf(this).watcherList ?? { watchers: [] });
  }

  watcherHistory(params: WatcherHistoryParams): Promise<WatcherHistoryResult> {
    try {
      watcherHistoryWireParams(params);
    } catch (e) {
      return Promise.reject(e);
    }
    return Promise.resolve(fixturesOf(this).watcherHistory ?? { events: [] });
  }

  standingList(): Promise<StandingListResult> {
    return Promise.resolve(fixturesOf(this).standingList ?? { rules: [] });
  }

  standingShow(id: string): Promise<StandingShowResult> {
    return Promise.resolve(
      fixturesOf(this).standingShow ?? {
        rule: {
          id,
          state: "live",
          workflowId: "",
          workflowName: null,
          workflowSha256: "",
          stepIndex: 0,
          actionType: "",
          toolId: "",
          scope: {},
          window: null,
          createdAt: 0,
          expiresAt: 0,
          maxActions: 0,
          actionsUsed: 0,
          lastFiredAt: null,
          pausedAt: null,
          revokedAt: null,
          approvalAuditId: 0,
        },
      },
    );
  }

  standingFires(_params?: StandingFiresParams): Promise<StandingFiresResult> {
    return Promise.resolve(fixturesOf(this).standingFires ?? { fires: [] });
  }

  standingSuggestions(): Promise<StandingSuggestionsResult> {
    return Promise.resolve(fixturesOf(this).standingSuggestions ?? { suggestions: [] });
  }

  workflowList(): Promise<WorkflowListResult> {
    return Promise.resolve(fixturesOf(this).workflowList ?? { workflows: [] });
  }

  workflowScheduleList(): Promise<WorkflowScheduleListResult> {
    return Promise.resolve(fixturesOf(this).workflowScheduleList ?? { schedules: [] });
  }

  workflowSave(_params: WorkflowSaveParams): Promise<{ id: string }> {
    return Promise.resolve({ id: "mock-workflow" });
  }

  workflowDelete(_params: WorkflowDeleteParams): Promise<{ ok: boolean }> {
    return Promise.resolve({ ok: true });
  }

  workflowListRuns(_params: WorkflowListRunsParams): Promise<WorkflowListRunsResult> {
    return Promise.resolve(fixturesOf(this).workflowListRuns ?? { runs: [] });
  }

  workflowRun(params: WorkflowRunParams): Promise<WorkflowRunResult> {
    return Promise.resolve(fixturesOf(this).workflowRun ?? this.defaultWorkflowRun(params));
  }

  workflowRunStream(params: WorkflowRunStreamParams): WorkflowRunStreamHandle {
    const chunks = fixturesOf(this).workflowRunChunks ?? ["mock ", "workflow"];
    const value = fixturesOf(this).workflowRun ?? this.defaultWorkflowRun(params);
    const cancelResult = fixturesOf(this).workflowCancel ?? { cancelled: true };
    let i = 0;
    const nextResult = (): IteratorResult<WorkflowRunEvent> => {
      if (i < chunks.length) {
        const text = chunks[i] as string;
        i += 1;
        return { value: { type: "chunk", text }, done: false };
      }
      if (i === chunks.length) {
        i += 1;
        return { value: { type: "done", result: value }, done: false };
      }
      return { value: undefined as unknown as WorkflowRunEvent, done: true };
    };
    return {
      result: Promise.resolve(value),
      streamId: params.streamId ?? "mock-stream",
      cancel(): Promise<WorkflowCancelResult> {
        return Promise.resolve(cancelResult);
      },
      [Symbol.asyncIterator](): AsyncIterator<WorkflowRunEvent> {
        return {
          next(): Promise<IteratorResult<WorkflowRunEvent>> {
            return Promise.resolve(nextResult());
          },
        };
      },
    };
  }

  workflowCancel(_params: WorkflowCancelParams): Promise<WorkflowCancelResult> {
    return Promise.resolve(fixturesOf(this).workflowCancel ?? { cancelled: true });
  }
}
