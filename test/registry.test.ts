import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import {
  type RegistryInfoFull,
  registryInfoWireParams,
  registrySearchWireParams,
  validateRegistryInfo,
  validateRegistryList,
  validateRegistrySearch,
} from "../src/registry.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

type R = Record<string, unknown>;

// Synthetic replies in the shape `registry-rpc.ts` returns.
const entry = (over: R = {}): R => ({
  name: "acme",
  url: "https://registry.example/index.json",
  rootFingerprint: "ab".repeat(16),
  extensionCount: null,
  lastFetchedAt: 5,
  generatedAt: "2026-01-01T00:00:00Z",
  stale: false,
  ...over,
});

const hit = (over: R = {}): R => ({
  registry: "acme",
  id: "com.acme.tool",
  name: "Tool",
  publisherId: "acme",
  latestStable: "1.0.0",
  latestBeta: null,
  blocked: false,
  verifiedPublisher: { github: "acme", verifiedAt: "2026-01-01" },
  quality: { score: 0.9, cases: 10, passed: 9 },
  ...over,
});

const ver = (over: R = {}): R => ({
  version: "1.0.0",
  channel: "stable",
  publishedAt: "2026-01-01T00:00:00Z",
  packageSizeBytes: 1234,
  blocked: false,
  quality: null,
  qualityInvalid: "bad",
  permissions: { network: [] },
  access: { networkReach: "none" },
  ...over,
});

const info = (over: R = {}): R => ({
  registry: "acme",
  id: "com.acme.tool",
  publisherId: "acme",
  publisherFingerprint: "cd".repeat(16),
  reportUrl: "https://example.com/report",
  provenance: { sourceRepository: "acme/tool" },
  funding: null,
  license: "MIT",
  evidence: { baseline: {} },
  evidenceFor: { version: "1.0.0", channel: "stable" },
  verifiedPublisher: null,
  versions: [ver()],
  ...over,
});

const missing = (o: R, k: string): R => {
  const { [k]: _gone, ...rest } = o;
  return rest;
};

describe("validateRegistryList", () => {
  test("accepts entries, null and numeric lastFetchedAt, keeps unknown keys", () => {
    const out = validateRegistryList("registry.list", {
      registries: [entry({ future: 1 }), entry({ lastFetchedAt: null })],
    });
    expect(out.registries[1]?.lastFetchedAt).toBeNull();
    expect((out.registries[0] as R)["future"]).toBe(1);
    expect(validateRegistryList("registry.list", { registries: [] }).registries).toEqual([]);
  });

  test("rejects a non-object and a missing array", () => {
    for (const bad of [null, [], 3, {}, { registries: {} }]) {
      expect(() => validateRegistryList("registry.list", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing and each mistyped field", () => {
    for (const k of Object.keys(entry())) {
      expect(() =>
        validateRegistryList("registry.list", { registries: [missing(entry(), k)] }),
      ).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["name", 1],
      ["url", 1],
      ["rootFingerprint", 1],
      ["extensionCount", "1"],
      ["lastFetchedAt", "5"],
      ["generatedAt", 1],
      ["stale", "no"],
    ] as const) {
      expect(() =>
        validateRegistryList("registry.list", { registries: [entry({ [k]: v })] }),
      ).toThrow(IpcResponseError);
    }
  });
});

describe("validateRegistrySearch", () => {
  const body = (over: R = {}): R => ({ results: [hit()], errors: [], ...over });

  test("accepts results, keeps unknown keys, and an absent builtinSkippedForAirGap stays absent", () => {
    const out = validateRegistrySearch("registry.search", body({ extra: 1 }));
    expect(out.results[0]?.quality?.passed).toBe(9);
    expect("builtinSkippedForAirGap" in out).toBe(false);
    expect((out as R)["extra"]).toBe(1);
  });

  test("accepts null quality and publisher, errors, and the air-gap flag", () => {
    const out = validateRegistrySearch(
      "registry.search",
      body({
        results: [hit({ quality: null, verifiedPublisher: null, latestStable: null })],
        errors: [{ registry: "r", error: "down" }],
        builtinSkippedForAirGap: true,
      }),
    );
    expect(out.results[0]?.quality).toBeNull();
    expect(out.errors).toEqual([{ registry: "r", error: "down" }]);
    expect(out.builtinSkippedForAirGap).toBe(true);
  });

  test("rejects a mistyped builtinSkippedForAirGap and non-objects", () => {
    expect(() =>
      validateRegistrySearch("registry.search", body({ builtinSkippedForAirGap: "yes" })),
    ).toThrow(IpcResponseError);
    for (const bad of [null, [], {}, { results: [] }, { errors: [] }]) {
      expect(() => validateRegistrySearch("registry.search", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each missing and each mistyped result field", () => {
    for (const k of Object.keys(hit())) {
      expect(() =>
        validateRegistrySearch("registry.search", body({ results: [missing(hit(), k)] })),
      ).toThrow(IpcResponseError);
    }
    for (const [k, v] of [
      ["registry", 1],
      ["id", 1],
      ["name", 1],
      ["publisherId", 1],
      ["latestStable", 1],
      ["latestBeta", 1],
      ["blocked", "no"],
      ["verifiedPublisher", "x"],
      ["verifiedPublisher", { github: 1, verifiedAt: "d" }],
      ["quality", "x"],
      ["quality", { score: "1", cases: 1, passed: 1 }],
    ] as const) {
      expect(() =>
        validateRegistrySearch("registry.search", body({ results: [hit({ [k]: v })] })),
      ).toThrow(IpcResponseError);
    }
  });

  test("rejects a malformed error row", () => {
    expect(() =>
      validateRegistrySearch("registry.search", body({ errors: [{ registry: "r" }] })),
    ).toThrow(IpcResponseError);
  });
});

describe("validateRegistryInfo", () => {
  test("reportOnly arm: needs registry, id, nullable reportUrl; keeps unknown keys", () => {
    const out = validateRegistryInfo(
      "registry.info",
      { registry: "a", id: "x", reportUrl: null, future: 1 },
      true,
    );
    expect(out as R).toEqual({ registry: "a", id: "x", reportUrl: null, future: 1 });
    for (const bad of [
      { id: "x", reportUrl: null },
      { registry: "a", reportUrl: null },
      { registry: "a", id: "x" },
      { registry: "a", id: "x", reportUrl: 1 },
      null,
    ]) {
      expect(() => validateRegistryInfo("registry.info", bad, true)).toThrow(IpcResponseError);
    }
  });

  test("full arm: accepts, keeps unknown keys on the reply and on a version, parses optional parts", () => {
    const out = validateRegistryInfo(
      "registry.info",
      info({ future: 1, versions: [ver({ extra: 2 })] }),
      false,
    ) as RegistryInfoFull;
    expect(out.versions[0]?.qualityInvalid).toBe("bad");
    expect(out.versions[0]?.permissions).toEqual({ network: [] });
    expect((out as R)["license"]).toBe("MIT");
    expect((out as R)["future"]).toBe(1);
    expect((out.versions[0] as R)["extra"]).toBe(2);
  });

  test("a version without the optional keys has them absent; null provenance is kept", () => {
    const { qualityInvalid: _q, permissions: _p, access: _a, ...bare } = ver();
    const out = validateRegistryInfo(
      "registry.info",
      info({ provenance: null, versions: [bare] }),
      false,
    ) as RegistryInfoFull;
    expect(out.provenance).toBeNull();
    expect(Object.keys(out.versions[0] as R)).not.toContain("qualityInvalid");
    expect("permissions" in (out.versions[0] as R)).toBe(false);
    expect("access" in (out.versions[0] as R)).toBe(false);
  });

  test("a full reply is not accepted as the reportOnly arm's absence: missing fields throw", () => {
    for (const k of [
      "registry",
      "id",
      "publisherId",
      "publisherFingerprint",
      "reportUrl",
      "provenance",
      "evidence",
      "evidenceFor",
      "verifiedPublisher",
      "versions",
    ]) {
      expect(() => validateRegistryInfo("registry.info", missing(info(), k), false)).toThrow(
        IpcResponseError,
      );
    }
  });

  test("rejects mistyped full-arm fields, including per version", () => {
    for (const [k, v] of [
      ["registry", 1],
      ["publisherId", 1],
      ["publisherFingerprint", 1],
      ["reportUrl", 1],
      ["provenance", "x"],
      ["evidence", []],
      ["evidenceFor", { version: 1, channel: "stable" }],
      ["verifiedPublisher", 3],
      ["versions", {}],
    ] as const) {
      expect(() => validateRegistryInfo("registry.info", info({ [k]: v }), false)).toThrow(
        IpcResponseError,
      );
    }
    for (const [k, v] of [
      ["version", 1],
      ["channel", 1],
      ["publishedAt", 1],
      ["packageSizeBytes", "1"],
      ["blocked", 1],
      ["quality", 3],
      ["qualityInvalid", 3],
      ["permissions", "x"],
      ["access", []],
    ] as const) {
      expect(() =>
        validateRegistryInfo("registry.info", info({ versions: [ver({ [k]: v })] }), false),
      ).toThrow(IpcResponseError);
    }
    for (const k of [
      "version",
      "channel",
      "publishedAt",
      "packageSizeBytes",
      "blocked",
      "quality",
    ]) {
      expect(() =>
        validateRegistryInfo("registry.info", info({ versions: [missing(ver(), k)] }), false),
      ).toThrow(IpcResponseError);
    }
  });
});

describe("wire params", () => {
  test("search omits an absent includeBuiltin", () => {
    expect(registrySearchWireParams({ query: "x" })).toEqual({ query: "x" });
    expect(Object.keys(registrySearchWireParams({ query: "x" }))).toEqual(["query"]);
    expect(registrySearchWireParams({ query: "x", includeBuiltin: false })).toEqual({
      query: "x",
      includeBuiltin: false,
    });
  });

  test("info omits every absent optional", () => {
    expect(Object.keys(registryInfoWireParams({ id: "x" }))).toEqual(["id"]);
    expect(
      registryInfoWireParams({ id: "x", registry: "r", reportOnly: false, liveness: false }),
    ).toEqual({ id: "x", registry: "r", reportOnly: false, liveness: false });
  });
});

describe("NimbusClient registry", () => {
  test("registryList sends an empty object and no options", async () => {
    const ipc = new FakeIpc([{ registries: [entry()] }]);
    const out = await makeClient(ipc).registryList();
    expect(ipc.calls).toEqual([{ method: "registry.list", params: {} }]);
    expect(out.registries[0]?.name).toBe("acme");
  });

  test("registrySearch: params on the wire, no options when none, timeoutMs forwarded (0 too)", async () => {
    const ipc = new FakeIpc([
      { results: [], errors: [] },
      { results: [], errors: [] },
      { results: [], errors: [] },
    ]);
    const c = makeClient(ipc);
    await c.registrySearch({ query: "tool", includeBuiltin: true });
    await c.registrySearch({ query: "tool" }, { timeoutMs: 60000 });
    await c.registrySearch({ query: "tool" }, { timeoutMs: 0 });
    expect(ipc.calls[0]).toEqual({
      method: "registry.search",
      params: { query: "tool", includeBuiltin: true },
    });
    expect("opts" in (ipc.calls[0] as R)).toBe(false);
    expect(ipc.calls.map((x) => x.opts)).toEqual([
      undefined,
      { timeoutMs: 60000 },
      { timeoutMs: 0 },
    ]);
  });

  test("registrySearch with an options object lacking timeoutMs forwards none", async () => {
    const ipc = new FakeIpc([{ results: [], errors: [] }]);
    await makeClient(ipc).registrySearch({ query: "x" }, {});
    expect("opts" in (ipc.calls[0] as R)).toBe(false);
  });

  test("registryInfo: reportOnly validates the short arm, otherwise the full arm", async () => {
    const ipc = new FakeIpc([{ registry: "a", id: "x", reportUrl: "https://r" }, info(), {}]);
    const c = makeClient(ipc);
    const short = await c.registryInfo({ id: "x", reportOnly: true });
    expect(short).toEqual({ registry: "a", id: "x", reportUrl: "https://r" });
    const full = await c.registryInfo(
      { id: "x", registry: "acme", liveness: false },
      { timeoutMs: 0 },
    );
    expect("versions" in full).toBe(true);
    expect(ipc.calls[0]).toEqual({
      method: "registry.info",
      params: { id: "x", reportOnly: true },
    });
    expect(ipc.calls[1]).toEqual({
      method: "registry.info",
      params: { id: "x", registry: "acme", liveness: false },
      opts: { timeoutMs: 0 },
    });
    await expect(c.registryInfo({ id: "x", reportOnly: true })).rejects.toThrow(IpcResponseError);
  });

  test("a full reply asked as reportOnly=false but missing versions rejects", async () => {
    const ipc = new FakeIpc([{ registry: "a", id: "x", reportUrl: null }]);
    await expect(makeClient(ipc).registryInfo({ id: "x" })).rejects.toThrow(IpcResponseError);
  });

  test("MockClient serves fixtures", async () => {
    const l = validateRegistryList("registry.list", { registries: [entry()] });
    const s = validateRegistrySearch("registry.search", { results: [hit()], errors: [] });
    const i = validateRegistryInfo("registry.info", info(), false);
    const m = new MockClient({ registryList: l, registrySearch: s, registryInfo: i });
    expect(await m.registryList()).toEqual(l);
    expect(await m.registrySearch({ query: "x" })).toEqual(s);
    expect(await m.registryInfo({ id: "x" })).toEqual(i);
  });
});
