import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { PREREVIEW_REPO_NOT_INDEXED, validatePrreviewRun } from "../src/prreview.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `prreview-rpc.ts` / `prreview-types.ts` return.
type R = Record<string, unknown>;

const prRef = (over: R = {}): R => ({
  itemId: "github:pr:1",
  title: "Earlier PR",
  url: "https://example.test/pr/1",
  mergedAtMs: 1000,
  ...over,
});

const coChange = (over: R = {}): R => ({
  area: "src/api",
  companion: "docs/api.md",
  companionKind: "file",
  count: 3,
  cohort: 4,
  examples: [prRef()],
  ...over,
});

const reviewNote = (over: R = {}): R => ({
  pr: prRef(),
  state: "CHANGES_REQUESTED",
  reviewedAtMs: 2000,
  body: "Please add a test.",
  ...over,
});

const target = (over: R = {}): R => ({
  itemId: "github:pr:9",
  service: "github",
  repo: "acme/app",
  number: 9,
  title: "This PR",
  url: "https://example.test/pr/9",
  state: "open",
  files: ["src/api/x.ts"],
  filesCovered: true,
  filesTruncated: false,
  apiFileCount: 1,
  ...over,
});

const size = (over: R = {}): R => ({
  total: 120,
  cohortMedian: 80,
  percentile: 70,
  comparable: 30,
  ...over,
});

const counts = (over: R = {}): R => ({
  historyUsed: 10,
  historyNoCoverage: 1,
  historyTruncated: 0,
  areasTotal: 2,
  areasCut: 0,
  areasThinHistory: 0,
  findingsCut: 0,
  reviewsMatched: 1,
  ...over,
});

const gap = (over: R = {}): R => ({ category: "missing_connector", detail: "no CI", ...over });

const brief = (over: R = {}): R => ({
  kind: "pr_prereview",
  agentVersion: 1,
  generatedAt: 5000,
  latencyMs: 12,
  gaps: [gap()],
  target: target(),
  coChanges: [coChange()],
  reviewNotes: [reviewNote()],
  reviewTerms: [{ term: "test", reviews: 2 }],
  size: size(),
  counts: counts(),
  ...over,
});

const reply = (over: R = {}): R => ({ markdown: "# Pre-review\n", brief: brief(), ...over });

const M = "prreview.run";
const ok = (b: R): void => {
  validatePrreviewRun(M, reply({ brief: b }));
};
const bad = (b: R): void => {
  expect(() => validatePrreviewRun(M, reply({ brief: b }))).toThrow(IpcResponseError);
};
function without(o: R, k: string): R {
  const c = { ...o };
  delete c[k];
  return c;
}

describe("validatePrreviewRun", () => {
  test("accepts a reply and keeps unknown keys at every level", () => {
    const out = validatePrreviewRun(
      M,
      reply({
        extra: 1,
        brief: brief({
          future: 2,
          target: target({ t: 3 }),
          coChanges: [coChange({ c: 4, examples: [prRef({ p: 5 })] })],
          reviewNotes: [reviewNote({ n: 6 })],
          reviewTerms: [{ term: "x", reviews: 1, w: 7 }],
          size: size({ s: 8 }),
          counts: counts({ k: 9 }),
          gaps: [gap({ g: 10 })],
        }),
      }),
    );
    const any = (v: unknown): R => v as R;
    expect(any(out)["extra"]).toBe(1);
    expect(any(out.brief)["future"]).toBe(2);
    expect(any(out.brief.target)["t"]).toBe(3);
    expect(any(out.brief.coChanges[0])["c"]).toBe(4);
    expect(any(out.brief.coChanges[0]?.examples[0])["p"]).toBe(5);
    expect(any(out.brief.reviewNotes?.[0])["n"]).toBe(6);
    expect(any(out.brief.reviewTerms[0])["w"]).toBe(7);
    expect(any(out.brief.size)["s"]).toBe(8);
    expect(any(out.brief.counts)["k"]).toBe(9);
    expect(any(out.brief.gaps[0])["g"]).toBe(10);
    expect("remediation" in (out.brief.gaps[0] ?? {})).toBe(false);
  });

  test("accepts the null arms, an optional remediation and unknown enum members", () => {
    const out = validatePrreviewRun(
      M,
      reply({
        brief: brief({
          reviewNotes: null,
          size: null,
          gaps: [gap({ category: "novel_gap", remediation: "connect CI" })],
          coChanges: [
            coChange({ companionKind: "glob", examples: [prRef({ url: null, mergedAtMs: null })] }),
          ],
          target: target({ number: null, url: null, state: null, apiFileCount: null }),
        }),
      }),
    );
    expect(out.brief.reviewNotes).toBeNull();
    expect(out.brief.size).toBeNull();
    expect(out.brief.gaps[0]?.category).toBe("novel_gap");
    expect(out.brief.gaps[0]?.remediation).toBe("connect CI");
    expect(out.brief.coChanges[0]?.companionKind).toBe("glob");
    expect(out.brief.target.number).toBeNull();
  });

  test("a draft target is marked; an indexed one carries no draft key", () => {
    const t = (over: R) =>
      validatePrreviewRun(M, reply({ brief: brief({ target: target(over) }) }));
    expect(t({ itemId: "", draft: true }).brief.target.draft).toBe(true);
    expect("draft" in t({}).brief.target).toBe(false);
    expect("draft" in t({ draft: false }).brief.target).toBe(false);
    bad(brief({ target: target({ draft: "yes" }) }));
  });

  test("rejects a malformed envelope", () => {
    expect(() => validatePrreviewRun(M, undefined)).toThrow(IpcResponseError);
    expect(() => validatePrreviewRun(M, without(reply(), "markdown"))).toThrow(IpcResponseError);
    expect(() => validatePrreviewRun(M, without(reply(), "brief"))).toThrow(IpcResponseError);
    expect(() => validatePrreviewRun(M, reply({ markdown: 1 }))).toThrow(IpcResponseError);
  });

  test("rejects each missing brief field and a foreign kind", () => {
    for (const k of Object.keys(brief())) bad(without(brief(), k));
    bad(brief({ kind: "pr_review" }));
    bad(brief({ agentVersion: "1" }));
    bad(brief({ reviewNotes: "x" }));
    bad(brief({ size: "x" }));
  });

  test("rejects each missing or mistyped nested field", () => {
    for (const k of Object.keys(target())) bad(brief({ target: without(target(), k) }));
    bad(brief({ target: target({ files: [1] }) }));
    bad(brief({ target: target({ filesCovered: "yes" }) }));
    for (const k of Object.keys(coChange())) bad(brief({ coChanges: [without(coChange(), k)] }));
    for (const k of Object.keys(prRef())) {
      bad(brief({ coChanges: [coChange({ examples: [without(prRef(), k)] })] }));
    }
    for (const k of Object.keys(reviewNote()))
      bad(brief({ reviewNotes: [without(reviewNote(), k)] }));
    bad(brief({ reviewTerms: [{ term: "x" }] }));
    bad(brief({ reviewTerms: [{ reviews: 1 }] }));
    for (const k of Object.keys(size())) bad(brief({ size: without(size(), k) }));
    for (const k of Object.keys(counts())) bad(brief({ counts: without(counts(), k) }));
    bad(brief({ gaps: [without(gap(), "category")] }));
    bad(brief({ gaps: [without(gap(), "detail")] }));
  });

  test("rejects a mistyped optional remediation, null included", () => {
    bad(brief({ gaps: [gap({ remediation: 1 })] }));
    bad(brief({ gaps: [gap({ remediation: null })] }));
    ok(brief({ gaps: [gap({ remediation: "x" })] }));
  });
});

describe("prreviewRun", () => {
  test("sends a draft with only the keys it has, and no url", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("prreview.run", reply());
    const c = makeClient(ipc);
    const base = { service: "github", repo: "acme/app", files: ["src/a.ts"] } as const;
    await c.prreviewRun({ draft: { ...base, files: [...base.files] } });
    await c.prreviewRun({
      draft: { ...base, files: [...base.files], additions: 0, deletions: 4, title: "Fix it" },
    });
    expect(ipc.calls.map((x) => x.params)).toStrictEqual([
      { draft: base },
      { draft: { ...base, additions: 0, deletions: 4, title: "Fix it" } },
    ]);
  });

  test("the not-indexed token is the gateway's", () => {
    expect(PREREVIEW_REPO_NOT_INDEXED).toBe("ERR_PREREVIEW_REPO_NOT_INDEXED");
  });

  test("sends the url and validates the reply", async () => {
    const ipc = new FakeIpc([reply()]);
    const out = await makeClient(ipc).prreviewRun({ url: "https://example.test/pr/9" });
    expect(ipc.calls[0]).toEqual({
      method: "prreview.run",
      params: { url: "https://example.test/pr/9" },
    });
    expect(out.brief.target.repo).toBe("acme/app");
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{ markdown: "x" }]));
    await expect(c.prreviewRun({ url: "u" })).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient prreview", () => {
  test("a fixture is returned as given", async () => {
    const r = validatePrreviewRun("t", reply());
    expect(await new MockClient({ prreviewRun: r }).prreviewRun({ url: "u" })).toBe(r);
  });

  test("the default echoes a url or a draft, as the gateway does", async () => {
    const c = new MockClient();
    const byUrl = (await c.prreviewRun({ url: "u" })).brief.target;
    expect(byUrl).toMatchObject({ url: "u", files: [], filesCovered: false });
    expect("draft" in byUrl).toBe(false);
    const draft = { service: "gitlab", repo: "g/p", files: ["a.ts"] } as const;
    const byDraft = (await c.prreviewRun({ draft: { ...draft, files: [...draft.files] } })).brief;
    expect(byDraft.target).toMatchObject({
      ...draft,
      url: null,
      title: "Your branch",
      draft: true,
    });
  });
});
