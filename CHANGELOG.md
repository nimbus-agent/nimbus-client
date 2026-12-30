# @nimbus-dev/client Changelog

All notable changes to `@nimbus-dev/client` are documented in this file. release-please appends new entries between this header and the most recent version below when a release PR merges.

## [0.36.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.35.1...client-v0.36.0) (2026-12-30)


### Features

* **client:** read connector sign-in options from catalog.list ([#184](https://github.com/nimbus-agent/nimbus-client/issues/184)) ([53726f3](https://github.com/nimbus-agent/nimbus-client/commit/53726f3a72484a741bc4e1eebf3f6e24687ab1e5))
* **egress:** know all fifteen classes that a gateway observes ([#182](https://github.com/nimbus-agent/nimbus-client/issues/182)) ([b7f87e3](https://github.com/nimbus-agent/nimbus-client/commit/b7f87e3ede00aff5b01ff771fd784f74dc9375c4))


### Bug Fixes

* **mock-client:** askStream honors cancellation ([#181](https://github.com/nimbus-agent/nimbus-client/issues/181)) ([27e1c0a](https://github.com/nimbus-agent/nimbus-client/commit/27e1c0aae0e94087daf1616f6634dfa3f310e290))

## [0.35.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.35.0...client-v0.35.1) (2026-12-28)


### Bug Fixes

* **paths:** honor Nimbus config and gateway socket environment overrides ([#166](https://github.com/nimbus-agent/nimbus-client/issues/166)) ([d2f5967](https://github.com/nimbus-agent/nimbus-client/commit/d2f5967c04be7f9b6956b36b669928eb1acac2ed))

## [0.35.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.34.1...client-v0.35.0) (2026-12-28)


### Features

* pass on three newer brief types, on SDK 4.2 ([#169](https://github.com/nimbus-agent/nimbus-client/issues/169)) ([034ffd4](https://github.com/nimbus-agent/nimbus-client/commit/034ffd429366bcf4acd7e658be402ad5ee044c11))


### Bug Fixes

* keep the connection when a handler throws, and prove before honeytoken methods ([#153](https://github.com/nimbus-agent/nimbus-client/issues/153)) ([05ccf35](https://github.com/nimbus-agent/nimbus-client/commit/05ccf35a488623ad93f60df63f77a4b9f74d4fd1))

## [0.34.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.34.0...client-v0.34.1) (2026-12-25)


### Bug Fixes

* **workflows:** a run is not cut off by the request timeout ([#150](https://github.com/nimbus-agent/nimbus-client/issues/150)) ([23d9b55](https://github.com/nimbus-agent/nimbus-client/commit/23d9b5570c9e522f7338ecd4a71557d74cb62a1b))

## [0.34.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.33.0...client-v0.34.0) (2026-12-23)


### Features

* read the last answer's explanation, watchers and incident record lanes ([#147](https://github.com/nimbus-agent/nimbus-client/issues/147)) ([18d23e9](https://github.com/nimbus-agent/nimbus-client/commit/18d23e93f89e35ab59b33f7deda06a9321c20739))

## [0.33.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.32.0...client-v0.33.0) (2026-12-23)


### Features

* **ask-stream:** show when a streamed answer waits for an approval ([#145](https://github.com/nimbus-agent/nimbus-client/issues/145)) ([6545321](https://github.com/nimbus-agent/nimbus-client/commit/65453212155afd5f91c46d0cd5dcae46b75f3239))

## [0.32.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.31.0...client-v0.32.0) (2026-12-23)


### ⚠ BREAKING CHANGES

* `IncidentListResult.groups` and `IncidentRecordDetail.cascade` are typed instead of `Record<string, unknown>`; a malformed group or cascade now throws `IpcResponseError` instead of passing through.

### Features

* type the open cascade and add peopleSearch ([#143](https://github.com/nimbus-agent/nimbus-client/issues/143)) ([905751e](https://github.com/nimbus-agent/nimbus-client/commit/905751e9b572c88f6c4c680264c4840470de5702))

## [0.31.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.30.0...client-v0.31.0) (2026-12-23)


### Features

* package history, incident and briefing events, and which agent answered ([#141](https://github.com/nimbus-agent/nimbus-client/issues/141)) ([a6517af](https://github.com/nimbus-agent/nimbus-client/commit/a6517af889545aa1a3f5cff2b123d5001b716fa2))

## [0.30.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.29.0...client-v0.30.0) (2026-12-22)


### Features

* pre-review a local branch, and scope a secret scan to a folder ([#139](https://github.com/nimbus-agent/nimbus-client/issues/139)) ([01b55aa](https://github.com/nimbus-agent/nimbus-client/commit/01b55aa568fe2966819d1dbddbffb70402f603de))

## [0.29.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.28.0...client-v0.29.0) (2026-12-22)


### Features

* subscribeApprovalsChanged ([#138](https://github.com/nimbus-agent/nimbus-client/issues/138)) ([38ae51b](https://github.com/nimbus-agent/nimbus-client/commit/38ae51bac32ce7f050300ba0c8a130239ed1ef2c))
* tourPlan takes a root folder ([#136](https://github.com/nimbus-agent/nimbus-client/issues/136)) ([f363c58](https://github.com/nimbus-agent/nimbus-client/commit/f363c58002868450a89bb3cb3e0d6633971f9340))

## [0.28.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.27.0...client-v0.28.0) (2026-12-22)


### Features

* share approval for the caller, and incident proposals without storing ([#133](https://github.com/nimbus-agent/nimbus-client/issues/133)) ([f318e4d](https://github.com/nimbus-agent/nimbus-client/commit/f318e4d1bc86d084887426f588e71a69e29d98dc))

## [0.27.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.26.0...client-v0.27.0) (2026-12-21)


### Features

* workflowScheduleList, incidentAdvisory and incidentDebt ([#131](https://github.com/nimbus-agent/nimbus-client/issues/131)) ([70360f3](https://github.com/nimbus-agent/nimbus-client/commit/70360f30a58daddcbc832361cfe24b6080a53266))

## [0.26.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.25.0...client-v0.26.0) (2026-12-14)


### ⚠ BREAKING CHANGES

* nine more agent briefs, on @nimbus-dev/sdk 4 ([#127](https://github.com/nimbus-agent/nimbus-client/issues/127))

### Features

* nine more agent briefs, on @nimbus-dev/sdk 4 ([#127](https://github.com/nimbus-agent/nimbus-client/issues/127)) ([10f777f](https://github.com/nimbus-agent/nimbus-client/commit/10f777ff40692ab6d9237b010d38ae65fdf62705))

## [0.25.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.24.1...client-v0.25.0) (2026-12-14)


### Features

* approvals, registry, standing, memory, tribal, cost and share ([#125](https://github.com/nimbus-agent/nimbus-client/issues/125)) ([d6900f2](https://github.com/nimbus-agent/nimbus-client/commit/d6900f24b7742a9f1300e249154279939a407c99))
* on-call and incident reads ([#123](https://github.com/nimbus-agent/nimbus-client/issues/123)) ([8cd7124](https://github.com/nimbus-agent/nimbus-client/commit/8cd7124a663f2f9f4d8db8883dfc573861339369))
* peopleGet, the briefing reads and tourPlan ([#124](https://github.com/nimbus-agent/nimbus-client/issues/124)) ([2afeb10](https://github.com/nimbus-agent/nimbus-client/commit/2afeb10885377b9692bb158b5e324fb5985ad67b))
* per-call timeouts, deploy preflight's risk and six gaps, brief synthesis provenance ([#120](https://github.com/nimbus-agent/nimbus-client/issues/120)) ([ef383ca](https://github.com/nimbus-agent/nimbus-client/commit/ef383ca0aa92cbdde99792d2a7f4100b23a0daf2))
* prreviewRun, iacDriftLatest and a securityScan handle ([#122](https://github.com/nimbus-agent/nimbus-client/issues/122)) ([7dc1471](https://github.com/nimbus-agent/nimbus-client/commit/7dc14716a58e52ab85a0c8d03d635a4df16678f5))
* servicesList, servicesShow, flagsList and flagsShow ([#121](https://github.com/nimbus-agent/nimbus-client/issues/121)) ([d304ee8](https://github.com/nimbus-agent/nimbus-client/commit/d304ee8c87cdcb48a796f436781615d5928806a5))

## [0.24.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.24.0...client-v0.24.1) (2026-12-07)


### Bug Fixes

* keep each item's rawMeta in index.queryItems ([#114](https://github.com/nimbus-agent/nimbus-client/issues/114)) ([a7a42f9](https://github.com/nimbus-agent/nimbus-client/commit/a7a42f97f172f9a90e698d96620b3fa7221f26b5))

## [0.24.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.23.1...client-v0.24.0) (2026-12-06)


### Features

* declare the connection's kind, and session titles and pins (Nimbus Phase 8.5) ([#111](https://github.com/nimbus-agent/nimbus-client/issues/111)) ([9265667](https://github.com/nimbus-agent/nimbus-client/commit/9265667624acff6932e8fdb2fcb73fa8cfb4bcf2))
* items.resolve, items.fetch, items.reviews, audit.consentHistory, egress.appended, the queryItems cursor and the searchRanked window (Nimbus Phase 8.5) ([#113](https://github.com/nimbus-agent/nimbus-client/issues/113)) ([170fa03](https://github.com/nimbus-agent/nimbus-client/commit/170fa03503010498feff2984dc4c48e0d60667b9))

## [0.23.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.23.0...client-v0.23.1) (2026-12-03)


### Bug Fixes

* one link budget for physicalPath; check the socket folder again once connected (Nimbus IPC secrets S5) ([#109](https://github.com/nimbus-agent/nimbus-client/issues/109)) ([310b7e7](https://github.com/nimbus-agent/nimbus-client/commit/310b7e70144176e1444cff8ec24d2997c5e7e54a))

## [0.23.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.22.0...client-v0.23.0) (2026-12-03)


### Features

* check a socket folder reached through a link at the folder; export the socket-folder helpers (Nimbus IPC secrets S5) ([#107](https://github.com/nimbus-agent/nimbus-client/issues/107)) ([1fdc578](https://github.com/nimbus-agent/nimbus-client/commit/1fdc578409460d4ed3e31a66abde11d588fe033a))

## [0.22.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.21.0...client-v0.22.0) (2026-12-03)


### Features

* check the private socket folder before dialling (Nimbus IPC secrets S5) ([#105](https://github.com/nimbus-agent/nimbus-client/issues/105)) ([72bb931](https://github.com/nimbus-agent/nimbus-client/commit/72bb931638ab2137803c3143dd75d829b78665a8))

## [0.21.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.20.1...client-v0.21.0) (2026-12-03)


### Features

* hold data.export, data.import and federation.pair until the gateway is proven ([#103](https://github.com/nimbus-agent/nimbus-client/issues/103)) ([8505f2c](https://github.com/nimbus-agent/nimbus-client/commit/8505f2c310102ea9cbe40d20006b3226cf3715f3))

## [0.20.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.20.0...client-v0.20.1) (2026-12-03)


### Bug Fixes

* a gateway error that says it timed out is a refusal; re-check the connection before a secret ([#101](https://github.com/nimbus-agent/nimbus-client/issues/101)) ([4e3360b](https://github.com/nimbus-agent/nimbus-client/commit/4e3360b0da31057784371892d9f40101475340d4))

## [0.20.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.19.0...client-v0.20.0) (2026-12-03)


### Features

* prove the gateway before connectorAuth sends a secret ([#100](https://github.com/nimbus-agent/nimbus-client/issues/100)) ([a07577c](https://github.com/nimbus-agent/nimbus-client/commit/a07577c9a7baeacb1daf620bb8c30a9fb90a6863))


### Bug Fixes

* ignore a disconnected socket's late close after a reconnect ([#98](https://github.com/nimbus-agent/nimbus-client/issues/98)) ([dc0fb41](https://github.com/nimbus-agent/nimbus-client/commit/dc0fb41de59c9eef14bf01d60b8a6a7f7aac5141))

## [0.19.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.18.0...client-v0.19.0) (2026-11-16)


### Features

* type the consent reply's typed confirmation and answer source ([#95](https://github.com/nimbus-agent/nimbus-client/issues/95)) ([f810840](https://github.com/nimbus-agent/nimbus-client/commit/f8108409149661fb2946f0b80c49c6e8c42314f7))

## [0.18.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.17.3...client-v0.18.0) (2026-09-18)


### Features

* **search:** add searchRankedWithRetrieval for the retrieval disclosure envelope ([#90](https://github.com/nimbus-agent/nimbus-client/issues/90)) ([2f11d3d](https://github.com/nimbus-agent/nimbus-client/commit/2f11d3d1aff32651320f859e7926bff55b392948))


### Bug Fixes

* **test:** assert the SDK floor instead of an exact pin ([#81](https://github.com/nimbus-agent/nimbus-client/issues/81)) ([cd4baf0](https://github.com/nimbus-agent/nimbus-client/commit/cd4baf04552722db6c65ffdb966244ae9d2a18d4))

## [0.17.3](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.17.2...client-v0.17.3) (2026-08-16)


### Bug Fixes

* **scripts:** resolve the packable sdk package so verify:sdk can actually run ([#69](https://github.com/nimbus-agent/nimbus-client/issues/69)) ([080ec5f](https://github.com/nimbus-agent/nimbus-client/commit/080ec5ff24247b8843a95107bb1426c453936f8d))

## [0.17.2](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.17.1...client-v0.17.2) (2026-08-15)


### Bug Fixes

* **ask-stream:** end the stream when the transport dies instead of hanging ([#66](https://github.com/nimbus-agent/nimbus-client/issues/66)) ([292df0a](https://github.com/nimbus-agent/nimbus-client/commit/292df0a731d297de41cc54beb2c803024d87a0c3))

## [0.17.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.17.0...client-v0.17.1) (2026-08-15)


### Reverts

* **ci:** drop environment: release from the npm publish job ([#64](https://github.com/nimbus-agent/nimbus-client/issues/64)) ([50631ad](https://github.com/nimbus-agent/nimbus-client/commit/50631ad200b5077cb7b16ac2533de013e2185ffe))

## [0.17.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.16.0...client-v0.17.0) (2026-08-13)


### Features

* type workflow chunk tagging and add workflowCancel ([#60](https://github.com/nimbus-agent/nimbus-client/issues/60)) ([cdd92bc](https://github.com/nimbus-agent/nimbus-client/commit/cdd92bcdaa9129bf808e232ff78b378cd8095d98))

## [0.16.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.15.1...client-v0.16.0) (2026-08-11)


### ⚠ BREAKING CHANGES

* replace EgressCompleteness.tier with the per-class coverage vector ([#58](https://github.com/nimbus-agent/nimbus-client/issues/58))

### Features

* replace EgressCompleteness.tier with the per-class coverage vector ([#58](https://github.com/nimbus-agent/nimbus-client/issues/58)) ([43b52f2](https://github.com/nimbus-agent/nimbus-client/commit/43b52f26a11a9152d2445502e620d1928343ee29))

## [0.15.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.15.0...client-v0.15.1) (2026-08-01)


### Bug Fixes

* **ipc:** clear 3 SonarCloud findings and pin the close-handler snapshot ([#50](https://github.com/nimbus-agent/nimbus-client/issues/50)) ([5d6cad6](https://github.com/nimbus-agent/nimbus-client/commit/5d6cad65b5df5e61bad61fa68bf9cb56b0f24f08))

## [0.15.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.14.0...client-v0.15.0) (2026-07-31)


### Features

* **ipc:** notify consumers when the transport closes unexpectedly ([#48](https://github.com/nimbus-agent/nimbus-client/issues/48)) ([7adb9ab](https://github.com/nimbus-agent/nimbus-client/commit/7adb9aba7cb37053ef1b8e03f1452773a7e82d81))

## [0.14.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.13.0...client-v0.14.0) (2026-07-29)


### Features

* **ipc:** preserve JSON-RPC code and data on rejection ([#44](https://github.com/nimbus-agent/nimbus-client/issues/44)) ([61aa4fb](https://github.com/nimbus-agent/nimbus-client/commit/61aa4fb86ff528904c202a128aa443740cac160a))

## [0.13.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.12.1...client-v0.13.0) (2026-07-27)


### Features

* surface connector.configChanged and workflow.run streaming ([#39](https://github.com/nimbus-agent/nimbus-client/issues/39)) ([16c5425](https://github.com/nimbus-agent/nimbus-client/commit/16c5425e869094c1c6d0fa8694df3c1776b96c51))

## [0.12.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.12.0...client-v0.12.1) (2026-07-24)


### Bug Fixes

* **mock-client:** throw instead of return Promise.reject (S7746) ([#33](https://github.com/nimbus-agent/nimbus-client/issues/33)) ([12b110f](https://github.com/nimbus-agent/nimbus-client/commit/12b110f7482e32febedf61240197a390a033d4c1))

## [0.12.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.11.0...client-v0.12.0) (2026-07-24)


### Features

* expose agents.why + agents.whyPeek (client 0.12.0) ([#31](https://github.com/nimbus-agent/nimbus-client/issues/31)) ([a19e17a](https://github.com/nimbus-agent/nimbus-client/commit/a19e17ac477461b569f2e46113b406904f724a7d))

## [0.11.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.10.0...client-v0.11.0) (2026-07-23)


### Features

* expose connector.* and workflow.* (Stage 1, waves 1g + 1h — completes Stage 1) ([#28](https://github.com/nimbus-agent/nimbus-client/issues/28)) ([8cee842](https://github.com/nimbus-agent/nimbus-client/commit/8cee842a4a93be06f619a82b8e9183e6f647b5f0))

## [0.10.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.9.0...client-v0.10.0) (2026-07-23)


### Features

* **session,metrics:** expose session.*, metrics.dora, and deploy.preflight RPC methods (Stage 1, waves 1d + 1f) ([#26](https://github.com/nimbus-agent/nimbus-client/issues/26)) ([8c1d354](https://github.com/nimbus-agent/nimbus-client/commit/8c1d35470da13235decfafe60c8d124453a8f7f0))

## [0.9.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.8.0...client-v0.9.0) (2026-07-23)


### Features

* **audit:** expose audit.verify, audit.getSummary, and audit.toolCalls ([#23](https://github.com/nimbus-agent/nimbus-client/issues/23)) ([4c0a78c](https://github.com/nimbus-agent/nimbus-client/commit/4c0a78c88ead8a9880f55e7a6a33d05ac8a9141d))

## [0.8.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.7.1...client-v0.8.0) (2026-07-23)


### Features

* expose consent.respond and the diagnostics methods (Stage 1, waves 1b + 1c) ([#19](https://github.com/nimbus-agent/nimbus-client/issues/19)) ([4275785](https://github.com/nimbus-agent/nimbus-client/commit/427578563bb5c2465ba9adfbcaf5dd2fe5890289))


### Bug Fixes

* **tsconfig:** put test files in the editor's project ([#21](https://github.com/nimbus-agent/nimbus-client/issues/21)) ([94c059c](https://github.com/nimbus-agent/nimbus-client/commit/94c059c04d11388726b423701164d450f6502d1c))

## [0.7.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.7.0...client-v0.7.1) (2026-07-23)


### Bug Fixes

* **build:** rebuild against sdk 1.5.1; reject build-machine paths in the bundle ([#17](https://github.com/nimbus-agent/nimbus-client/issues/17)) ([2eac35a](https://github.com/nimbus-agent/nimbus-client/commit/2eac35a8457371251e74a7109b7acbaff7bd69a1))

## [0.7.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.6.2...client-v0.7.0) (2026-07-23)


### Features

* **agents:** expose the agents.* namespace ([#14](https://github.com/nimbus-agent/nimbus-client/issues/14)) ([3d41a3d](https://github.com/nimbus-agent/nimbus-client/commit/3d41a3d90dacd4c1a6c64c3696e005ad86085ec9))

## [0.6.2](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.6.1...client-v0.6.2) (2026-07-23)


### Bug Fixes

* **ci:** widen the publish-verification retry budget and defeat the cached packument ([#13](https://github.com/nimbus-agent/nimbus-client/issues/13)) ([e98952c](https://github.com/nimbus-agent/nimbus-client/commit/e98952cfbf225424d1931ceb213810665a8cd80e))

## [0.6.1](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.6.0...client-v0.6.1) (2026-07-22)


### Bug Fixes

* **ci:** retry the provenance audit, not just the install ([#10](https://github.com/nimbus-agent/nimbus-client/issues/10)) ([642d19b](https://github.com/nimbus-agent/nimbus-client/commit/642d19ba8e2b65bd5a2a3ceb6235fcd18a04e985))

## [0.6.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.5.0...client-v0.6.0) (2026-07-22)


### ⚠ BREAKING CHANGES

* queryItems returns validated IndexedItem[] instead of raw rows ([#6](https://github.com/nimbus-agent/nimbus-client/issues/6))

### Features

* queryItems returns validated IndexedItem[] instead of raw rows ([#6](https://github.com/nimbus-agent/nimbus-client/issues/6)) ([8e373d0](https://github.com/nimbus-agent/nimbus-client/commit/8e373d0bea6e207641fbdb5782a677ff44b57ce5))


### Bug Fixes

* **ci:** mint release-please token from the App, and keep 0.x pre-1.0 ([#8](https://github.com/nimbus-agent/nimbus-client/issues/8)) ([d21fb0b](https://github.com/nimbus-agent/nimbus-client/commit/d21fb0bc5c4934d62c734f7ae98e04fd67182b2a))

## [0.5.0](https://github.com/nimbus-agent/nimbus-client/compare/client-v0.4.0...client-v0.5.0) (2026-07-16)


### Miscellaneous Chores

* cut first standalone release 0.5.0 ([d6309cf](https://github.com/nimbus-agent/nimbus-client/commit/d6309cf6f72eaf153185ca2db13775b81801ea07))

## [0.4.0](https://github.com/nimbus-agent/Nimbus/compare/client-v0.3.0...client-v0.4.0) (2026-07-14)


### Features

* **client:** expose egress ledger reads on NimbusClient + MockClient ([#751](https://github.com/nimbus-agent/Nimbus/issues/751)) ([31c05b2](https://github.com/nimbus-agent/Nimbus/commit/31c05b25c17b858d14980455ad8800fbfb99e875))

## [0.3.0](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.6...client-v0.3.0) (2026-06-23)


### Features

* **client:** add searchRanked to NimbusClient + MockClient ([#742](https://github.com/nimbus-agent/Nimbus/issues/742)) ([a378884](https://github.com/nimbus-agent/Nimbus/commit/a378884360c50b55f1d76bcd61492c1594327b86))


### Bug Fixes

* add repository field to client, sdk, and root for npm provenance ([#633](https://github.com/nimbus-agent/Nimbus/issues/633)) ([f0e7f07](https://github.com/nimbus-agent/Nimbus/commit/f0e7f075d755c8b4a006911b513979f289fa192f))
* **client:** bundle sdk via the "bun" condition so the publish build resolves ([#638](https://github.com/nimbus-agent/Nimbus/issues/638)) ([c1f36d2](https://github.com/nimbus-agent/Nimbus/commit/c1f36d2e1cee0f02430aab5f48e517a9882ccf4d))
* **client:** widen node-compat askStream streamId poll to STREAM_TIMEOUT_MS ([#624](https://github.com/nimbus-agent/Nimbus/issues/624)) ([e86014f](https://github.com/nimbus-agent/Nimbus/commit/e86014f3ae3b2a865a0e589eda2eb997b33ca727))
* **sonar:** clear the SonarCloud board — S5906 sweep + long-tail code smells ([#731](https://github.com/nimbus-agent/Nimbus/issues/731)) ([3a87e54](https://github.com/nimbus-agent/Nimbus/commit/3a87e54a7335c1be87ecb582673183b242b97c88))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @nimbus-dev/sdk bumped to 1.2.1

## [0.2.6](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.5...client-v0.2.6) (2026-06-23)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @nimbus-dev/sdk bumped to 1.2.1

## [0.2.5](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.4...client-v0.2.5) (2026-06-23)


### Bug Fixes

* **sonar:** clear the SonarCloud board — S5906 sweep + long-tail code smells ([#731](https://github.com/nimbus-agent/Nimbus/issues/731)) ([3a87e54](https://github.com/nimbus-agent/Nimbus/commit/3a87e54a7335c1be87ecb582673183b242b97c88))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @nimbus-dev/sdk bumped to 1.2.1

## [0.2.4](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.3...client-v0.2.4) (2026-06-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @nimbus-dev/sdk bumped to 1.2.0

## [0.2.3](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.2...client-v0.2.3) (2026-06-15)


### Bug Fixes

* **client:** bundle sdk via the "bun" condition so the publish build resolves ([#638](https://github.com/nimbus-agent/Nimbus/issues/638)) ([c1f36d2](https://github.com/nimbus-agent/Nimbus/commit/c1f36d2e1cee0f02430aab5f48e517a9882ccf4d))

## [0.2.2](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.1...client-v0.2.2) (2026-06-14)


### Bug Fixes

* add repository field to client, sdk, and root for npm provenance ([#633](https://github.com/nimbus-agent/Nimbus/issues/633)) ([f0e7f07](https://github.com/nimbus-agent/Nimbus/commit/f0e7f075d755c8b4a006911b513979f289fa192f))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @nimbus-dev/sdk bumped to 1.1.2

## [0.2.1](https://github.com/nimbus-agent/Nimbus/compare/client-v0.2.0...client-v0.2.1) (2026-06-14)


### Bug Fixes

* **client:** widen node-compat askStream streamId poll to STREAM_TIMEOUT_MS ([#624](https://github.com/nimbus-agent/Nimbus/issues/624)) ([e86014f](https://github.com/nimbus-agent/Nimbus/commit/e86014f3ae3b2a865a0e589eda2eb997b33ca727))

## [0.2.0] - 2026-05-13

- Pre-automation snapshot. The `0.2.0` version was bumped in `package.json` ahead of the first automated release; no `client-v0.2.0` tag was published. The next release-please-managed entry will prepend above this line.
