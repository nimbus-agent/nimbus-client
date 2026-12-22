import { describe, expect, test } from "bun:test";

import {
  IpcResponseError,
  strArr,
  strictOptBool,
  strictOptNum,
  strictOptStr,
  validateAgentInvoke,
  validateAgentSession,
  validateAuditList,
  validateEgressHead,
  validateOk,
  validateQuerySql,
} from "../src/validate.ts";

describe("validate — happy paths", () => {
  test("validateAgentInvoke accepts a record with/without reply", () => {
    expect(validateAgentInvoke("m", { reply: "hi", extra: 1 })).toEqual({ reply: "hi", extra: 1 });
    expect(validateAgentInvoke("m", {})).toEqual({});
  });

  test("validateOk accepts { ok }", () => {
    expect(validateOk("m", { ok: true })).toEqual({ ok: true });
  });
});

describe("validate — rejections throw IpcResponseError", () => {
  test("non-object where object expected", () => {
    expect(() => validateOk("egress.head", 42)).toThrow(IpcResponseError);
    expect(() => validateOk("egress.head", null)).toThrow(/Invalid egress.head/);
    expect(() => validateOk("m", [])).toThrow(/expected an object/);
  });

  test("wrong field types", () => {
    expect(() => validateEgressHead("m", { head: 1, count: 2 })).toThrow(/"head" must be a string/);
    expect(() => validateEgressHead("m", { head: "h", count: "2" })).toThrow(/finite number/);
    expect(() => validateOk("m", { ok: "yes" })).toThrow(/"ok" must be a boolean/);
    expect(() => validateAgentInvoke("m", { reply: 5 })).toThrow(/"reply" must be a string/);
  });

  test("non-array where array expected", () => {
    expect(() => validateAuditList("m", { not: "array" })).toThrow(/expected an array/);
    expect(() => validateQuerySql("m", { rows: "nope" })).toThrow(/expected an array/);
  });
});

describe("validateAgentSession", () => {
  test("accepts a well-formed session envelope", () => {
    expect(validateAgentSession("agents.expert", { sessionId: "expert_1_ab" })).toEqual({
      sessionId: "expert_1_ab",
    });
  });

  test("rejects a missing sessionId", () => {
    expect(() => validateAgentSession("agents.expert", {})).toThrow(IpcResponseError);
  });

  test("rejects a non-object", () => {
    expect(() => validateAgentSession("agents.expert", "nope")).toThrow(IpcResponseError);
  });
});

describe("strict optional readers (spec D3)", () => {
  const M = "test.method";

  test("absent → undefined", () => {
    expect(strictOptStr(M, {}, "k")).toBeUndefined();
    expect(strictOptNum(M, {}, "k")).toBeUndefined();
    expect(strictOptBool(M, {}, "k")).toBeUndefined();
  });

  test("present and well-typed → the value", () => {
    expect(strictOptStr(M, { k: "" }, "k")).toBe("");
    expect(strictOptNum(M, { k: 0 }, "k")).toBe(0);
    expect(strictOptBool(M, { k: false }, "k")).toBe(false);
  });

  test("present and mistyped → IpcResponseError, null included", () => {
    for (const bad of [null, 1, true, {}, []]) {
      expect(() => strictOptStr(M, { k: bad }, "k")).toThrow(IpcResponseError);
    }
    for (const bad of [null, "1", true, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => strictOptNum(M, { k: bad }, "k")).toThrow(IpcResponseError);
    }
    for (const bad of [null, "true", 1]) {
      expect(() => strictOptBool(M, { k: bad }, "k")).toThrow(IpcResponseError);
    }
  });

  test("strArr is exported: strings pass, anything else throws", () => {
    expect(strArr(M, { k: ["a", "b"] }, "k")).toEqual(["a", "b"]);
    expect(() => strArr(M, { k: ["a", 1] }, "k")).toThrow(IpcResponseError);
    expect(() => strArr(M, {}, "k")).toThrow(IpcResponseError);
  });
});
