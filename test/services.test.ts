import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { validateServicesList, validateServicesShow } from "../src/services.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic replies in the shape `services-rpc.ts` returns (service-view.ts's ServiceView).
function service(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: "pay",
    declared: true,
    sources: ["nimbus.toml", "catalog-info"],
    repos: ["github:acme/pay"],
    owners: [{ value: "team-pay", source: "catalog-info" }],
    system: { value: "payments", source: "catalog-info" },
    lifecycle: null,
    catalogRef: null,
    codeowners: "found",
    notes: [],
    ...over,
  };
}

const list = (over: Record<string, unknown> = {}) => ({
  services: [service()],
  matched: 1,
  notFetched: 0,
  ...over,
});

const M = "services.list";

describe("validateServicesList", () => {
  test("accepts a reply and keeps unknown keys, top level and nested", () => {
    const out = validateServicesList(
      M,
      list({
        extra: 1,
        services: [service({ future: true, owners: [{ value: "a", source: "x", y: 1 }] })],
      }),
    );
    expect((out as Record<string, unknown>)["extra"]).toBe(1);
    const s = out.services[0] as unknown as Record<string, unknown>;
    expect(s["future"]).toBe(true);
    expect(out.services[0]?.owners[0] as unknown).toEqual({ value: "a", source: "x", y: 1 });
    expect(out.matched).toBe(1);
  });

  test("keeps an unknown source and codeowners state as strings", () => {
    const out = validateServicesList(
      M,
      list({ services: [service({ sources: ["newthing"], codeowners: "later" })] }),
    );
    expect(out.services[0]?.sources).toEqual(["newthing"]);
    expect(out.services[0]?.codeowners).toBe("later");
  });

  test("rejects a missing or mistyped top-level field", () => {
    for (const k of ["services", "matched", "notFetched"]) {
      const r = list();
      delete (r as Record<string, unknown>)[k];
      expect(() => validateServicesList(M, r)).toThrow(IpcResponseError);
    }
    expect(() => validateServicesList(M, list({ matched: "1" }))).toThrow(IpcResponseError);
    expect(() => validateServicesList(M, null)).toThrow(IpcResponseError);
  });

  test("rejects each missing or mistyped service field", () => {
    for (const k of Object.keys(service())) {
      const s = service();
      delete s[k];
      expect(() => validateServicesList(M, list({ services: [s] }))).toThrow(IpcResponseError);
    }
    const bad: Record<string, unknown> = {
      id: 1,
      declared: "yes",
      sources: [1],
      repos: "x",
      owners: [{ value: 1, source: "x" }],
      system: "x",
      lifecycle: { value: "a" },
      catalogRef: 3,
      codeowners: 1,
      notes: [2],
    };
    for (const [k, v] of Object.entries(bad)) {
      expect(() => validateServicesList(M, list({ services: [service({ [k]: v })] }))).toThrow(
        IpcResponseError,
      );
    }
  });

  test("a sourced owner needs a string source", () => {
    expect(() =>
      validateServicesList(M, list({ services: [service({ owners: [{ value: "a" }] })] })),
    ).toThrow(IpcResponseError);
  });
});

describe("validateServicesShow", () => {
  test("accepts a service and the null arm, keeping unknown keys", () => {
    expect(validateServicesShow("services.show", { service: null })).toEqual({ service: null });
    const out = validateServicesShow("services.show", { service: service(), extra: 2 });
    expect(out.service?.id).toBe("pay");
    expect((out as Record<string, unknown>)["extra"]).toBe(2);
  });

  test("rejects a missing or malformed service", () => {
    expect(() => validateServicesShow("services.show", {})).toThrow(IpcResponseError);
    expect(() => validateServicesShow("services.show", { service: 3 })).toThrow(IpcResponseError);
    expect(() => validateServicesShow("services.show", { service: service({ id: 1 }) })).toThrow(
      IpcResponseError,
    );
  });
});

describe("servicesList / servicesShow", () => {
  test("servicesList sends the filters and returns the validated reply", async () => {
    const ipc = new FakeIpc([list()]);
    const out = await makeClient(ipc).servicesList({
      ownedBy: "team-pay",
      declared: true,
      source: "backstage",
      limit: 5,
    });
    expect(ipc.calls[0]).toEqual({
      method: "services.list",
      params: { ownedBy: "team-pay", declared: true, source: "backstage", limit: 5 },
    });
    expect(out.matched).toBe(1);
  });

  test("servicesList with no params sends an empty filter set", async () => {
    const ipc = new FakeIpc([list()]);
    await makeClient(ipc).servicesList();
    expect(JSON.parse(JSON.stringify(ipc.calls[0]?.params))).toEqual({});
  });

  test("servicesShow sends the id and reads both arms", async () => {
    const ipc = new FakeIpc([{ service: service() }, { service: null }]);
    const c = makeClient(ipc);
    expect((await c.servicesShow("pay")).service?.id).toBe("pay");
    expect(await c.servicesShow("nope")).toEqual({ service: null });
    expect(ipc.calls[0]).toEqual({ method: "services.show", params: { id: "pay" } });
  });

  test("a malformed reply throws IpcResponseError", async () => {
    const c = makeClient(new FakeIpc([{ services: "x" }, {}]));
    await expect(c.servicesList()).rejects.toBeInstanceOf(IpcResponseError);
    await expect(c.servicesShow("a")).rejects.toBeInstanceOf(IpcResponseError);
  });
});

describe("MockClient services", () => {
  test("defaults and fixtures", async () => {
    expect(await new MockClient().servicesList()).toEqual({
      services: [],
      matched: 0,
      notFetched: 0,
    });
    expect(await new MockClient().servicesShow("x")).toEqual({ service: null });
    const fixture = validateServicesShow("t", { service: service() });
    expect(await new MockClient({ servicesShow: fixture }).servicesShow("pay")).toBe(fixture);
    const l = validateServicesList("t", list());
    expect(await new MockClient({ servicesList: l }).servicesList()).toBe(l);
  });
});
