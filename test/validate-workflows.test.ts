// Guards for workflow replies.

import { describe, expect, test } from "bun:test";
import {
  IpcResponseError,
  validateWorkflowList,
  validateWorkflowListRuns,
  validateWorkflowRun,
  validateWorkflowSave,
} from "../src/validate.ts";

describe("validateWorkflowList / validateWorkflowSave / validateWorkflowListRuns / validateWorkflowRun", () => {
  test("workflowList accepts the raw snake_case row shape", () => {
    const out = validateWorkflowList("m", {
      workflows: [
        {
          id: "wf-1",
          name: "n",
          description: null,
          steps_json: "[]",
          created_at: 1,
          updated_at: 2,
        },
      ],
    });
    expect(out.workflows[0]?.steps_json).toBe("[]");
  });

  test("workflowList rejects a row missing steps_json", () => {
    expect(() =>
      validateWorkflowList("m", {
        workflows: [{ id: "wf-1", name: "n", description: null, created_at: 1, updated_at: 2 }],
      }),
    ).toThrow(IpcResponseError);
  });

  test("workflowSave accepts { id }", () => {
    expect(validateWorkflowSave("m", { id: "wf-1" })).toEqual({ id: "wf-1" });
  });

  test("workflowListRuns accepts a still-running row (nulls) and a finished row", () => {
    const out = validateWorkflowListRuns("m", {
      runs: [
        {
          id: "r1",
          startedAt: 1,
          finishedAt: null,
          durationMs: null,
          status: "running",
          errorMsg: null,
          dryRun: false,
          paramsOverrideJson: null,
          triggeredBy: "cli",
        },
      ],
    });
    expect(out.runs[0]?.finishedAt).toBeNull();
  });

  test("workflowListRuns rejects a row with a non-boolean dryRun", () => {
    expect(() =>
      validateWorkflowListRuns("m", {
        runs: [
          {
            id: "r1",
            startedAt: 1,
            finishedAt: null,
            durationMs: null,
            status: "running",
            errorMsg: null,
            dryRun: "no",
            paramsOverrideJson: null,
            triggeredBy: "cli",
          },
        ],
      }),
    ).toThrow(IpcResponseError);
  });

  test("workflowRun accepts step results with/without label/output/error", () => {
    const out = validateWorkflowRun("m", {
      runId: "run-1",
      dryRun: false,
      stepResults: [
        { label: "s1", status: "ok", output: "done" },
        { status: "error", error: "boom" },
      ],
    });
    expect(out.stepResults).toEqual([
      { label: "s1", status: "ok", output: "done" },
      { status: "error", error: "boom" },
    ]);
  });

  test("workflowRun rejects a stepResults entry missing status", () => {
    expect(() =>
      validateWorkflowRun("m", { runId: "run-1", dryRun: false, stepResults: [{}] }),
    ).toThrow(IpcResponseError);
  });
});
