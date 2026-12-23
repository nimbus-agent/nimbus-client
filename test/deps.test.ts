import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

import { validateDepsAuditHistory } from "../src/deps.ts";
import { MockClient } from "../src/mock-client.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type Rec = Record<string, unknown>;

/** A fresh copy of the reply real Gateway 12.14.0 code produced (see fixtures/README.md). */
const captured = (): Rec =>
  JSON.parse(
    readFileSync(new URL("./fixtures/deps-audit-history.json", import.meta.url), "utf8"),
  ) as Rec;

const at = (o: unknown, path: (string | number)[]): Rec => {
  let cur = o;
  for (const k of path) cur = (cur as Rec)[k];
  return cur as Rec;
};

const METHOD = "deps.auditHistory";
const VERSION = ["repos", 0, "versions", 1];

describe("validateDepsAuditHistory", () => {
  test("accepts a reply the gateway produced, unchanged", () => {
    expect(validateDepsAuditHistory(METHOD, captured()) as unknown).toEqual(captured());
  });

  test("rejects a missing or mistyped field at every level", () => {
    const levels: [(string | number)[], string[]][] = [
      [[], Object.keys(captured())],
      [
        ["repos", 0],
        ["repoUrn", "root", "owningServices", "versions", "versionsTotal"],
      ],
      [VERSION, Object.keys(at(captured(), VERSION))],
      [
        [...VERSION, "pr"],
        ["number", "title", "url"],
      ],
      [
        [...VERSION, "incidents", 0],
        ["service", "title", "openedAtMs"],
      ],
      [
        ["gaps", 0],
        ["code", "reason", "subject", "count"],
      ],
    ];
    for (const [path, keys] of levels) {
      for (const key of keys) {
        for (const bad of [undefined, Symbol("bad")]) {
          const r = captured();
          at(r, path)[key] = bad;
          expect(() => validateDepsAuditHistory(METHOD, r)).toThrow(IpcResponseError);
        }
      }
    }
  });

  test("rejects another kind and a non-object", () => {
    for (const bad of [null, [], "x", { ...captured(), kind: "other" }]) {
      expect(() => validateDepsAuditHistory(METHOD, bad)).toThrow(IpcResponseError);
    }
  });

  test("keeps unknown keys, an unknown source and an unknown gap code", () => {
    const r = captured();
    r["future"] = 1;
    Object.assign(at(r, VERSION), { source: "container_image", future: 2 });
    at(r, ["gaps", 0])["code"] = "new_gap";
    expect(validateDepsAuditHistory(METHOD, r) as unknown).toEqual(r);
  });
});

describe("depsAuditHistory", () => {
  test("sends pkg, and service only when given", async () => {
    const ipc = new FakeIpc([captured(), captured()]);
    const c = makeClient(ipc);
    expect((await c.depsAuditHistory({ pkg: "lodash" })).reposTotal).toBe(2);
    await c.depsAuditHistory({ pkg: "lodash", service: "pay" });
    expect(ipc.calls).toEqual([
      { method: METHOD, params: { pkg: "lodash" } },
      { method: METHOD, params: { pkg: "lodash", service: "pay" } },
    ]);
  });

  test("the mock answers an empty history of the package, then the fixture", async () => {
    const empty = await new MockClient().depsAuditHistory({ pkg: "lodash" });
    expect(empty).toMatchObject({ pkg: "lodash", service: null, repos: [], reposTotal: 0 });
    expect(validateDepsAuditHistory(METHOD, empty)).toEqual(empty);
    const scoped = await new MockClient().depsAuditHistory({ pkg: "lodash", service: "pay" });
    expect(scoped.service).toBe("pay");
    const fixture = validateDepsAuditHistory(METHOD, captured());
    const c = new MockClient({ depsAuditHistory: fixture });
    expect(await c.depsAuditHistory({ pkg: "x" })).toBe(fixture);
  });
});
