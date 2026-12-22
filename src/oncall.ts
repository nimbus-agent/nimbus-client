/**
 * The `oncall.*` namespace (Nimbus Phase 10 on-call): who is on call now, and the shift handoff
 * brief. Both are read-only, from the local index: no model, no connector call, no write.
 *
 * Source: `packages/gateway/src/ipc/oncall-now-rpc.ts` and `oncall-handoff-rpc.ts`, with the
 * result shapes in `index/oncall-now-query.ts`, `index/oncall-handoff-query.ts` and
 * `incident/handoff-records.ts`. Neither method needs a declared kind. The whole namespace is
 * refused over the LAN. {@link OncallHandoffResult.records} is attached only for a connection
 * that declared `cli`, `ui` or `editor` (an owner read: a record holds titles of items from
 * several services), so it is optional and absent otherwise, and also when the window answered
 * `no_match`.
 */

export * from "./oncall/types.js";
export { validateOncallHandoff } from "./oncall/validate-handoff.js";
export { validateOncallNow } from "./oncall/validate-now.js";
export { oncallHandoffWireParams, oncallNowWireParams } from "./oncall/wire-params.js";
