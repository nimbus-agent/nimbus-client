import { describe, expect, test } from "bun:test";

import { MockClient } from "../src/mock-client.ts";
import { validatePeopleGet, validatePeopleSearch } from "../src/people.ts";
import { IpcResponseError } from "../src/validate.ts";
import { FakeIpc, makeClient } from "./_fake-ipc.ts";

// Synthetic reply in the shape `people-rpc.ts` (`personToJson`) returns.
const person = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  id: "p1",
  displayName: "Ada",
  canonicalEmail: null,
  githubLogin: "ada",
  gitlabLogin: null,
  slackHandle: null,
  linearMemberId: null,
  jiraAccountId: null,
  notionUserId: null,
  bitbucketUuid: null,
  microsoftUserId: null,
  discordUserId: null,
  linked: true,
  metadata: {},
  itemCount: 3,
  ...over,
});

describe("validatePeopleGet", () => {
  test("a bare null is the not-found arm", () => {
    expect(validatePeopleGet("people.get", null)).toBeNull();
  });

  test("accepts a person and passes unknown keys through", () => {
    const out = validatePeopleGet("people.get", person({ future: 1 }));
    expect(out?.id).toBe("p1");
    expect(out?.itemCount).toBe(3);
    expect((out as Record<string, unknown>)["future"]).toBe(1);
  });

  test("rejects a non-object, a wrapper-less undefined and an array", () => {
    for (const bad of [undefined, 3, "x", []]) {
      expect(() => validatePeopleGet("people.get", bad)).toThrow(IpcResponseError);
    }
  });

  test("rejects each mistyped field", () => {
    for (const [k, v] of [
      ["id", 1],
      ["displayName", 1],
      ["canonicalEmail", 1],
      ["githubLogin", 1],
      ["gitlabLogin", 1],
      ["slackHandle", 1],
      ["linearMemberId", 1],
      ["jiraAccountId", 1],
      ["notionUserId", 1],
      ["bitbucketUuid", 1],
      ["microsoftUserId", 1],
      ["discordUserId", 1],
      ["linked", "yes"],
      ["metadata", null],
      ["itemCount", "3"],
    ] as const) {
      expect(() => validatePeopleGet("people.get", person({ [k]: v }))).toThrow(IpcResponseError);
    }
  });

  test("rejects a missing required field", () => {
    const { id: _id, ...rest } = person();
    expect(() => validatePeopleGet("people.get", rest)).toThrow(IpcResponseError);
  });
});

describe("NimbusClient.peopleGet", () => {
  test("sends the id and returns the person", async () => {
    const ipc = new FakeIpc([person()]);
    const out = await makeClient(ipc).peopleGet("p1");
    expect(ipc.calls).toEqual([{ method: "people.get", params: { id: "p1" } }]);
    expect(out?.displayName).toBe("Ada");
  });

  test("resolves null when the gateway answers a bare null", async () => {
    const ipc = new FakeIpc();
    ipc.setResponse("people.get", null); // the FIFO queue treats null as empty
    expect(await makeClient(ipc).peopleGet("nope")).toBeNull();
  });

  test("MockClient serves its fixture", async () => {
    const p = validatePeopleGet("people.get", person());
    expect(await new MockClient({ peopleGet: p }).peopleGet("p1")).toEqual(p);
  });
});

describe("NimbusClient.peopleSearch", () => {
  test("sends the query, and the limit only when given", async () => {
    const ipc = new FakeIpc([[person({ future: 1 })], []]);
    const out = await makeClient(ipc).peopleSearch({ query: "ad" });
    expect(out.map((p) => p.id)).toEqual(["p1"]);
    expect((out[0] as unknown as Record<string, unknown>)["future"]).toBe(1);
    expect(await makeClient(ipc).peopleSearch({ query: "x", limit: 5 })).toEqual([]);
    expect(ipc.calls).toEqual([
      { method: "people.search", params: { query: "ad" } },
      { method: "people.search", params: { query: "x", limit: 5 } },
    ]);
  });

  test("rejects a non-array and a malformed entry", () => {
    for (const bad of [null, {}, [null], [person({ itemCount: "3" })]]) {
      expect(() => validatePeopleSearch("people.search", bad)).toThrow(IpcResponseError);
    }
  });

  test("MockClient serves its fixture", async () => {
    const people = validatePeopleSearch("people.search", [person()]);
    expect(await new MockClient({ peopleSearch: people }).peopleSearch({ query: "" })).toEqual(
      people,
    );
  });
});
