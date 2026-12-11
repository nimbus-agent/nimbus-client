import { describe, expect, test } from "bun:test";

import { validateConsentHistory } from "../src/consent-history.js";
import { IpcResponseError } from "../src/validate.js";

const decisionRow = (answerSource: unknown): Record<string, unknown> => ({
  auditId: 1,
  actionType: "x",
  decision: "approved",
  answerSource,
  timestamp: 1,
});

// A malformed page must fail at the boundary with a message naming the offending field, so a
// gateway/client skew is diagnosable instead of surfacing later as a wrong-typed value.
describe("validateConsentHistory wire checks", () => {
  test("an answerSource that is neither a string nor null is rejected", () => {
    const page = { decisions: [decisionRow(7)], hasMore: false, nextCursor: null };
    expect(() => validateConsentHistory("audit.consentHistory", page)).toThrow(IpcResponseError);
    expect(() => validateConsentHistory("audit.consentHistory", page)).toThrow(
      /"answerSource" must be a string or null/,
    );
  });

  test("a non-boolean hasMore is rejected", () => {
    const page = { decisions: [], hasMore: "yes", nextCursor: null };
    expect(() => validateConsentHistory("audit.consentHistory", page)).toThrow(IpcResponseError);
    expect(() => validateConsentHistory("audit.consentHistory", page)).toThrow(
      /"hasMore" must be a boolean/,
    );
  });

  test("a well-formed page still passes (guards against the checks rejecting everything)", () => {
    const out = validateConsentHistory("audit.consentHistory", {
      decisions: [decisionRow(null)],
      hasMore: false,
      nextCursor: null,
    });
    expect(out.decisions[0]?.answerSource).toBeNull();
    expect(out.hasMore).toBe(false);
  });
});
