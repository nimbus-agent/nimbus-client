// Guards for index queries and ranked search.

import { describe, expect, test } from "bun:test";
import {
  IpcResponseError,
  validateAuditList,
  validateQueryItems,
  validateQuerySql,
  validateRankedItems,
} from "../src/validate.ts";

describe("validate — happy paths", () => {
  test("validateQueryItems accepts a camelCase indexed item", () => {
    expect(
      validateQueryItems("m", {
        items: [{ id: "s1", indexPrimaryKey: "s:s1", service: "s", itemType: "alert", name: "n" }],
        meta: { limit: 1, total: 1 },
      }),
    ).toEqual({
      items: [{ id: "s1", indexPrimaryKey: "s:s1", service: "s", itemType: "alert", name: "n" }],
      meta: { limit: 1, total: 1 },
    });
  });

  test("validateQueryItems keeps an item's rawMeta", () => {
    const rawMeta = { conclusion: "success", workflowName: "CI", runId: 7, nested: { a: [1] } };
    const { items } = validateQueryItems("m", {
      items: [
        { id: "r", indexPrimaryKey: "gh:r", service: "gh", itemType: "ci_run", name: "n", rawMeta },
      ],
      meta: { limit: 1, total: 1 },
    });
    expect(items[0]?.rawMeta).toEqual(rawMeta);
  });

  test("validateQueryItems drops a rawMeta that is not an object, keeping the item", () => {
    for (const rawMeta of [null, "x", 3, ["a"]]) {
      const { items } = validateQueryItems("m", {
        items: [
          { id: "r", indexPrimaryKey: "gh:r", service: "gh", itemType: "pr", name: "n", rawMeta },
        ],
        meta: { limit: 1, total: 1 },
      });
      expect(items).toHaveLength(1);
      expect(Object.hasOwn(items[0] ?? {}, "rawMeta")).toBe(false);
    }
  });

  test("validateQueryItems rejects a row that is not an indexed item", () => {
    expect(() =>
      validateQueryItems("m", { items: [{ a: 1 }], meta: { limit: 1, total: 1 } }),
    ).toThrow(IpcResponseError);
  });

  test("validateRankedItems accepts rows with the ranking fields", () => {
    const rows = validateRankedItems("m", [
      { id: "x", score: 1, indexPrimaryKey: "pk", indexedType: "file" },
    ]);
    expect(rows).toHaveLength(1);
  });

  test("validateQuerySql / validateAuditList accept arrays", () => {
    expect(validateQuerySql("m", { rows: [{ a: 1 }] })).toEqual({ rows: [{ a: 1 }] });
    expect(validateAuditList("m", [1, 2])).toEqual([1, 2]);
  });
});

describe("validate — rejections throw IpcResponseError", () => {
  test("ranked item missing required ranking fields", () => {
    expect(() => validateRankedItems("m", [{ id: "x", score: 1 }])).toThrow(/indexPrimaryKey/);
  });
});
