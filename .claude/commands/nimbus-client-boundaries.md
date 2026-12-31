---
name: nimbus-client-boundaries
description: >
  Where this package ends and the sdk, gateway and consumers begin — and which
  of its gates prove less than they look. Use when adding a `NimbusClientLike`
  method, writing or loosening a validator in `src/validate.ts`, promoting a
  gateway agent onto this surface, working out why a fresh clone fails
  typecheck, or debugging a release/publish.
---

# nimbus-client — boundaries, guards, and what the gates miss

`CLAUDE.md` and `CONTRIBUTING.md` already carry the rules: `IPCClient.call<T>` is an
unchecked cast so responses go through `src/validate.ts`; `NimbusClient` and
`MockClient` both `implements NimbusClientLike`; the sdk floor lives in
`scripts/check-package-identity.test.ts`; the release is OIDC. **Those two files
win on doctrine** — this one is the part that is expensive to rediscover: which
guard is load-bearing and which is theatre, and what a change here has to touch
in the other three repos.

## 1. A `feat` here reaches nobody on its own

Pins verified **2026-12-27**, with `0.34.1` on npm. Re-derive the column before relying on it: it
sat a full minor behind reality for several releases, which is the exact failure this section
exists to describe.

| Consumer | Pins | Reality |
| --- | --- | --- |
| `Nimbus` — **one site**, `packages/cli/package.json` (the root `package.json` pin was removed as unused in `nimbus-agent/Nimbus#1432`) | `^0.24.0` | a caret on `0.x` is minor-locked and **cannot** cross to a later minor; its own pin bump moves it |
| `nimbus-vscode` | `^0.34.1` | the next minor will not reach it either until its own pin bump |
| `@nimbus-dev/sdk` (this package's only runtime dep) | `package.json` range `^4.2.0`; floor `4.2.0`, asserted in `scripts/check-package-identity.test.ts` | never `workspace:*`, never add a second runtime dep |

Under `0.x` every `feat` is a **minor** bump, and a caret pin cannot cross a minor —
so publishing a method here is half the job. The follow-up PRs must bump the Nimbus pin
in `packages/cli/package.json` and the `nimbus-vscode` pin; neither consumer sees the
new minor until then.

**`engines` is a live trap.** This package declares `node >= 18`, but the sdk
declared no `engines` at 1.6.0 and `>= 22` from **1.7.0 onward** (2.0.0 included). The
declared range's minimum is well past 1.7.0, so every install resolves an sdk that
declares Node 22, and a Node 18 or 20 install reports `EBADENGINE` against the
transitive dependency. Nothing tests this — the CJS smoke runs Node 22.

**`src/paths.ts` is a third copy, and nothing keeps the three in step.** The other two are
`Nimbus/packages/gateway/src/platform/paths.ts` and `Nimbus/packages/cli/src/paths.ts`.
All three honour `NIMBUS_CONFIG_DIR` and `NIMBUS_GATEWAY_SOCKET` (this copy since #166). Discovery
takes an explicit `override` first, then the `socketPath` recorded in `gateway.json`, then
`NIMBUS_GATEWAY_SOCKET`, then the platform default. **Only the other two honour `NIMBUS_DEMO`.** A
demo gateway (`NIMBUS_DEMO=1`, Nimbus invariant I41) writes `gateway.json` under
`<dataDir>/demo/data` and binds an endpoint whose name hashes the demo root, so this
client reaches it only through an explicit `override`. Diff against both before
touching path resolution here.

## 2. Validators fail in one direction only

The asymmetry in the guards is the whole design (`readCoverageVector` in
`src/validate/egress.ts`):

- **Required field missing or mistyped → throw `IpcResponseError`.** Loud, at the
  call site.
- **Additive gateway change → absorb it.** Unknown object keys pass through; an
  unknown enum member reads as the weakest value; an unknown *class* in a vector is
  ignored.
- **A newer validator passes unknown keys through** at every level, and an optional field that
  is present but mistyped (`null` included) throws: use the `strictOpt*` readers of
  `src/validate/readers.ts`, not `optStr` / `optNum`, which drop it silently.
- **Unknown means "claim nothing", never "claim the safe-sounding thing".**
  `indeterminate` defaults to `true` when absent — a gateway too old to send it is
  exactly a gateway whose coverage this client cannot vouch for.

The precedent is worth stating precisely, because the useful part is what *didn't*
happen. **0.15.x validated a scalar `tier` field strictly.** When the gateway
**removed** that field (`nimbus-agent/Nimbus#1057`), every published-client consumer
*would* have hard-failed — `nimbus-vscode` included. It never broke in the wild
only because it was pre-empted by a coordinated three-part release, of which 0.16.0
was the loosening. `src/validate/egress.ts` still says so at the fallback:
*"Throwing instead is what 0.15.x did with `tier`."* A field **removal** is the
motivating case, not an addition, and the fix shipped ahead of the break rather than
after it.

Conformance fixtures are the counterweight to hand-transcription:
`test/query-items-conformance.test.ts` and `test/agents-conformance.test.ts` pin the
guards to payloads real gateway code produced. When one fails, **the fixture is right
and the client is wrong.**

## 3. The surface guards

**Exported names.** `docs/api-surface.txt` lists every name the entry exports, marked `value` or
`type`. `scripts/check-api-surface.test.ts` compares it with the source and with the entry's runtime
keys; `bun run api:surface` rewrites it. The reader knows only `export { … } from` lists and
`export * from` a relative file, so `src/index.ts` and `src/public/*.ts` hold nothing else. A
`src/public/` file keeps an explicit list: the domain modules also export internal validators, and
`export * from` one of them would publish those. A group of types only is re-exported with
`export type *`, so the built entry imports no empty module.

**Client methods.** `scripts/check-readme-surface.test.ts` derives member names from the interface and
asserts each appears in `README.md`. Two details are load-bearing:

- **It matches on `\b` identifier boundaries, not `readme.includes(name)`.** A
  substring test lets a longer documented name vouch for a shorter undocumented one —
  `egressHead` in the table would answer for any member ending in `Head`, which is the
  guard failing open in the exact direction it exists for.
- **The member-count floor is the anti-vacuity assertion.** A regex scan's failure
  mode is matching nothing and passing; the floor is what makes the real assertion
  mean something. Reformat the interface and the floor fails first and loudly. Do not
  quote today's count anywhere — that comment used to name a figure that was eleven
  too high.

Anywhere in the README counts; `close` is documented only in a prose example, and that
is deliberate. The same file also checks the reverse: a method still named in the
README's `| Namespace | Methods |` table after the interface dropped it fails, because a
removal keeps the forward check green.

`test/nimbus-client-surface.test.ts` is a **second, weaker** guard: a frozen
hand-written list of prototype method names. It is the "frozen copy is the bug" shape
the README guard was written to replace. Adding a method makes the derived guard fail
and this one pass, so do not mistake its green for coverage.

**`test/_fake-ipc.ts` is a structural fake, not a typed one.** It hand-mirrors only
the `IPCClient` members the stream helpers touch (`call`, `onNotification`/`off…`,
`onClose`/`off…`, `disconnect`). Reach for a *new* `IPCClient` member from
`ask-stream.ts` or `workflow-stream.ts` and every stream test dies at runtime with
`ipc.onClose is not a function` — the comment in that file is a scar from exactly
that.

**Socket-backed tests go through `test/_socket-harness.ts`** (`tempEndpoint`,
`serveNdjson`, `serveAndCapture`, `closeTestServers`), which is built on `node:net`
because that is the one API that speaks both a POSIX unix socket and a **Windows named
pipe**. `Bun.listen({ unix })` cannot open a named pipe, and standing one up privately
is why 19 transport tests carried `test.skipIf(isWin)` — skipped on the only OS whose
CI leg exercises the named-pipe branch of `src/ipc-transport.ts` at all. They run
everywhere now; do not reintroduce a private server. `test/ipc-transport-net.test.ts`
uses the same harness to drive both `node:net` dials on every OS. Bound every wait in a
socket test the way that file's `within()` helper does: on Windows, Bun 1.3.14 can hang
the whole `bun test` run on an awaited promise that never settles instead of failing
it at the 5 s per-test timeout. It did so with nothing else keeping the event loop busy;
with sockets still open the timeout fired, and Linux fails it at 5 s either way. Windows
is a required CI leg. Note both helpers under `test/` are `_`-prefixed and are **not**
`*.test.ts`, so Biome lints them with the full `src/` ruleset (no `console`, no `!`) —
see `CLAUDE.md`.

## 4. Promoting a gateway agent onto this surface

The gateway serves **24** brief kinds plus `agents.whyPeek` (`AGENTS_RPC_HANDLERS` in
`Nimbus/packages/gateway/src/ipc/agents-rpc.ts`), and since sdk 4.0.0 this client wraps
all **18** the sdk's `AGENT_NAMES` models. The six not in it are `security`, `supplyChain`,
`accessReview`, `posture`, `securityIncident` and `depsUpdate`. So the first question for a new agent is always
*is it already in `AGENT_NAMES`?* That list is the set of brief shapes the sdk models, not
the gateway's roster, so the answer can be no for an agent that ships.

The sdk owns **four** SSoTs, not three, and the fourth is the one that bites:

1. `AGENT_NAMES`, a `BRIEF_GUARDS` entry, the `BriefFor` mapping, **and `AGENT_KIND`**
   (`nimbus-sdk` → `sdks/typescript/src/agents/agent-names.ts`). `AGENT_KIND` is **not
   derivable from the name**: every entry is the identity except `conflicts → "conflict"`,
   and `test/agents-conformance.test.ts` asserts `findings.kind === AGENT_KIND[agent]`.
   Then raise the floor asserted in `scripts/check-package-identity.test.ts` to the sdk
   release that added the agent (and the `package.json` range too, if it is still below
   that), recording the reason beside it as each past bump is. This is the "client starts
   using a newer sdk API" case that `CLAUDE.md` reserves floor bumps for.
2. Here: an entry in `AgentParamsMap` and in `SUPPORTED_AGENTS` (`src/agents.ts`). The
   latter `satisfies Record<SupportedAgentName, true>`, so forgetting it is a compile
   error, and `SupportedAgentName` wraps the map's keys in `KnownToTheSdk`, so a name
   the installed sdk does not know fails to compile; step 1 really is first. Then the
   `agentsX` method on the interface, the class and `MockClient`, an `agentBriefs`
   key, and the README row. `test/agents-conformance.test.ts` also pins, by name, the
   agents the sdk knows but this client does not implement; drop the promoted one from
   that expected list.
3. Regenerate `test/fixtures/agent-briefs.json` from the Nimbus repo
   (`bun run scripts/gen-agent-brief-fixtures.ts`), after adding the agent to that
   script's `PARAMS` table, since it emits only the agents listed there.
   `test/agents-conformance.test.ts` requires the fixture's keys to equal
   `SUPPORTED_AGENT_NAMES`, so it stays red until you do. **Never hand-edit the fixture
   to make it green** — that destroys the only link between these hand-written parsers
   and what the gateway actually emits.
   `test/fixtures/README.md` lists what the gate does *not* catch (added fields,
   `gaps[]` element shape, agent-specific composite fields).

One more string with no compile-time protection: the method name in
`test/connector-methods.test.ts` (`"connector.listStatus"`) is the only thing tying
this package to that gateway method. Nothing else in the repo catches a typo in it.

## 5. Build first — and why a fresh clone fails typecheck

`ci.yml` runs **Build → Typecheck → Lint → Test → built-package check**, and that order is not cosmetic. `test/node-compat.test.ts` carries
`typeof import("../dist/index.js")`, `tsconfig.json` includes `test/**`, and `dist/`
is gitignored — so `bun run typecheck` resolves `dist/index.d.ts` and fails
`TS2307: Cannot find module '../dist/index.js'` until a build has run.

```bash
bun run build && bun run typecheck && bun run lint && bun test
```

There is no `preflight` script. The meta-checks under `scripts/` (`check-api-surface`,
`check-dist`, `check-license`, `check-package-identity`, `check-readme-surface`,
`verify-against-local-sdk`) are
ordinary `*.test.ts` files picked up by the default `bun test` glob — they are part of
the whole-suite run, not a separate command.

**`scripts/` is `sonar.sources`, and only `**/*.test.ts` is reclassified as test.** So
a non-test helper added there is analysed as production source, appears in
`coverage/lcov.info` only if a test loads it (bun instruments only what it loads), and
otherwise lands as uncovered **new code** on the PR that adds it — against a "Sonar way"
gate that requires ≥80% coverage on new code and is a required check. So a script's checks are
exported functions with their own tests.

**All three OS legs are required on `main` here** — `build-test` on ubuntu-24.04,
macos-latest and windows-latest, plus `Analyze (javascript-typescript)`,
`SonarQube Cloud analysis` and `cla`. A Windows-only or macOS-only failure blocks. The
Nimbus monorepo gates its OS legs too, but through a single aggregator context, so a
matrix change there needs no ruleset edit; here every leg is its own required context.

Those six contexts are stored as **literal strings** in the repo's `General` ruleset,
and three of them embed the matrix value — `build-test (ubuntu-24.04)`, not a job id.
Rename the job, or move a leg to `ubuntu-latest`, and GitHub does not remap: the
required context simply never reports, and the PR is stuck pending rather than red (only an
organisation admin, the ruleset's one bypass actor, could merge it). Editing the `os:` matrix or the job name in `ci.yml` means
editing the ruleset in the same change. The ruleset also sets the strict status-check
policy, so a PR must be up to date with `main` before it can merge.

**`bun run check:dist`** (`scripts/check-dist.ts`, after a build) is what CI and the release run
on the built package:

- both entries load under Node, and their runtime keys are the `value` names of
  `docs/api-surface.txt`;
- **the embedded-path check**: no `file:///…` in `dist/index.cjs`. Loading cannot catch a
  build-machine path, because it runs on the machine that baked it — 0.7.0 shipped with
  `/home/runner/work/...` frozen into the artifact and threw `ERR_INVALID_FILE_URL_PATH` for every
  `require` consumer while CI stayed green.

There is no `bunfig.toml`, so `bun test --coverage` enforces **no** threshold locally.
The only coverage floor is SonarCloud's gate with `sonar.qualitygate.wait=true`, and
`SONAR_TOKEN` is a live **org** secret — the analysis really runs here, it does not
silently skip. Bun's lcov carries line and function records only, with no branch
records (`BRDA`), so the coverage Sonar gates on is line coverage; an untested branch
arm on an executed line is invisible to it. That gate is why
`test/mock-client-defaults.test.ts` exists: every `MockClient` stub reads
`fixturesOf(this).X ?? <default>` (under `src/mock-client/`), and the default is a branch nothing else reaches.

## 6. Gates that prove less than they look

- **`test/node-compat.test.ts` runs in one CI job only.** It is the only test written against a
  real gateway process (`node:test`, importing the built `dist/index.js`). It is skipped unless
  `NIMBUS_GATEWAY_BIN` is set, which only the `real-gateway` job in `ci.yml` does, with one Nimbus
  release pinned by version and digest: it says nothing about a newer gateway until that pin moves.
  Everywhere else, `bun test` included, it reports one skip. It is Linux only, and refuses to run
  elsewhere: on Linux each test gets a gateway whose folders, socket and credentials are all under
  one temporary folder (`HOME`, the `XDG_*` folders and `TMPDIR`, for the test process and the
  child), with a sealed-file vault because a runner has no keyring. There is no LLM, so it covers
  the stream call and its cancel, not an answer. The job also checks that the test fails when the
  gateway cannot start and that it leaves nothing in the runner's own folders. The job is not a
  required check until its name is added to the ruleset. The Node dial itself
  (`connectUnixNode()` in `src/ipc-transport.ts`) is also covered by
  `test/ipc-transport-net.test.ts`, on every OS.
- **`src/stream-events.ts` is type-only and invisible to coverage.** No executable
  statement means no `SF:` record in lcov, so runtime logic added there ships unmeasured
  and Sonar never notices. Put runtime logic in a covered module.
- **Most `MockClient` `subscribe*` methods are inert** — all but
  `subscribeShareApprovalRequest` (driven by `emitShareApprovalRequest`) return a working
  `dispose` and never call the handler. A downstream test asserting "my notification
  handler fired" passes vacuously against the mock. The agent methods are the honest
  exception: they *reject* without a fixture rather than fabricating a brief shape.
- **`bun run verify:sdk` was dead for the whole life of the sdk monorepo** and is worth
  knowing about even now it works. `resolveSiblingSdk` resolved `../nimbus-sdk` and read
  *that root's* `package.json` — which is `@nimbus-dev/sdk-monorepo`, `private`, **with
  no `version`** since the publishable package moved to `sdks/typescript`. `bun pm pack`
  failed on every invocation, so the documented pre-release integration check verified
  nothing. Its unit test passed throughout, because it injects the `exists` predicate:
  **the resolution logic was tested, the resolved path was not.** It now resolves the
  packable package and guards on a missing `name`/`version`. Two properties to preserve
  if you touch it: it runs `bun test test/` only (never `scripts/`, one of which
  correctly fails while the dep points at a tarball), and it restores `package.json` +
  `bun.lock` in a `finally` — so never `process.exit()` inside `runVerification`, which
  returns the exit code for the `import.meta.main` block to hand to `process.exit`.
  The failure paths are covered now (`scripts/verify-against-local-sdk.test.ts` injects
  a `VerificationEnv`), including the one that is invisible in the exit code:
  `restore()`'s reconciling `bun install` can fail, leaving `package.json` on the
  published floor while `node_modules` still holds the unpacked tarball. It reports
  that; the run still exits with the verification's own answer.
- **`test/ipc-transport.test.ts` "call() without params omits params key from the
  request" cannot fail.** Make the assignment unconditional and it stays green:
  `JSON.stringify` drops undefined-valued keys, so both versions put identical bytes on
  the wire. The `if (params !== undefined)` it guards has no observable effect. Left in
  place as documentation of intent — just do not read its green as evidence.

## 7. `dist/index.cjs` contains the sdk's TypeScript source

The two entry points are built by different tools and are not equivalent:

- `dist/index.js` and the modules it imports are `tsc` output. `@nimbus-dev/sdk/ipc` stays an
  **external** import resolved at the consumer's runtime — which is why the sdk must remain a real
  `dependencies` entry.
- `dist/index.cjs` (97,574 B built here on 2026-10-03 against sdk 2.0.0 — the figure
  tracks the installed sdk, not this repo) is `bun build --bundle --conditions=bun`.
  The sdk's `bun` export condition points at `./src/**/*.ts`, so the bundle **inlines
  the sdk's source** — grep it for `nimbus-dev/sdk` and you get
  `…/src/ipc/ndjson-line-reader`, `…/src/agents/guard-factory`.

So moving the sdk (the range, or just the version the lockfile resolves) changes what
is *inside* the published CJS artifact, and any module-scope side effect in sdk
source — the `fileURLToPath(import.meta.url)` that caused 0.7.0 — gets frozen into it.
That is what the embedded-path check guards.

## 8. Releasing: the merge model

**Getting this wrong costs a release.** This repo is squash-only with
`squash_title = PR_TITLE` and `squash_msg = PR_BODY`, the same as Nimbus and every
other repo in the org (unified 2026-12-12; before that this repo kept the commit
messages, so older history differs). The **PR title** is the commit subject
release-please parses, and a `Release-As:` trailer must be the last line of the
**PR description** — a trailer in a branch commit is discarded.

Version arithmetic is `0.x` with `bump-minor-pre-major: true`, so the one thing worth
remembering is **`feat!` → minor, not 1.0.0** (0.15.1 → 0.16.0 for the coverage-vector
break). Tags are `client-v*`, protected by the `Protected release tags` ruleset
(`deletion`/`non_fast_forward`/`update`, **no bypass actors**). A failed release is
abandoned and superseded, never retagged.

`release.yml` publishes with **npm trusted publishing (OIDC)**:

- **Never add `NODE_AUTH_TOKEN` or an npm token.** There is no long-lived credential;
  the trusted-publisher binding authenticates the workflow and attaches provenance. The
  job preflights `ACTIONS_ID_TOKEN_REQUEST_TOKEN` and npm ≥ 11.5.1 *before* publishing,
  because npm cannot unpublish after 72 h.
- **A laptop publish is not just discouraged — it skips gates.** `prepublishOnly` runs `build`,
  `check:dist`, `typecheck` and `bun test`, on one OS and without lint. It also rebuilds `dist/`, so
  what npm gets is what `check:dist` read last. The version would land without provenance and be
  unrecoverable after 72 h.
- A publish job can go red *after* a successful publish: the tarball-signature step
  retries install+audit eight times because the packument and the attestation propagate
  independently. Both have already reddened a good release (0.6.0, 0.6.1). Re-running
  will not turn it green — the version is immutable on npm. Land the fix and cut the
  next version.

## 9. The gateway proof is a fourth copy of shared constants

`src/ipc-proof.ts` duplicates what the Nimbus gateway, the Nimbus CLI and the desktop bridge
(Rust) also hold: the secret-carrying methods (thirteen since 0.21), both proof labels, the HMAC layout and the
key-file name. Nothing in THIS repo can see the others, so the fixed vectors in
`src/ipc-proof.test.ts` are the contract, and Nimbus's
`packages/cli/src/lib/ipc-proof/client-proof-parity.test.ts` imports this package's exports (`SECRET_IPC_METHODS`, `PROOF_LABEL_*`, `computeProof`,
`parseHex32`, `proofKeyFileName`) to hold them equal to the CLI's copy, which Nimbus holds equal to the gateway's. It runs against
the version Nimbus pins (§ 1). So those exports are load-bearing for Nimbus CI; removing one breaks
it at the next pin bump. `connectorAuth()` is the only secret method
on `NimbusClient`; `ProvingIPCClient` holds the whole list for direct transport users, and proves
before every `honeytoken.` method too (`needsProvenConnection`). A gateway that adds a secret method
changes all four copies in the same release train.

