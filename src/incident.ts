/**
 * The `incident.*` namespace (Nimbus Phase 10 incident records): the incident records the
 * gateway's engine assembled from the local index, their timelines, the radar's findings, and the
 * remediation proposals derived for a record, plus the advisory switch's state and the incident
 * debt scan. Only the seven reads an editor may call are typed; `assemble`, `investigate`,
 * `remediate`, `dryRun`, `undo`, `advisorySet` and the runbooks are owner-write or CLI-shaped and
 * are not.
 *
 * Source: `packages/gateway/src/ipc/incident-rpc.ts` (the methods), `incident/incident-store.ts`,
 * `incident/timeline.ts`, `incident/remediation.ts`, `incident/proposals.ts` and
 * `debt/debt-types.ts` (the shapes). **All seven need a declared kind:** served only to a connection opened with `kind` `cli`, `ui` or
 * `editor`; any other is refused with `ERR_INCIDENT_FORBIDDEN_CLIENT` before any query, because a
 * record holds titles of items from several services. The whole namespace is refused over the
 * LAN.
 *
 * `incidentProposals` is NOT a pure read: it derives the record's remediation proposals and
 * STORES them (new rows in the gateway's proposal store). From a `cli` connection it also
 * REVIVES every denied, expired, superseded or failed proposal of that record back to `proposed`
 * with a fresh TTL, undoing the owner's earlier outcome; pass `revive: false` to opt out. From a
 * `ui` or `editor` connection it stores new proposals but revives none. It never runs a
 * proposal: only `incident.remediate`, which this client does not type, can.
 *
 * Since Nimbus#2483 it can list without writing: `store: false` returns the stored proposals (a
 * lapsed `proposed` one reading `expired`) and `derived`, the drafts storing would record, and
 * writes nothing. An `editor` connection never stores, whatever it sends. An older Gateway refuses
 * the `store` key with `-32602`, and stores (without reviving) for an editor; `-32602` also means
 * a not-found, ambiguous or malformed id, so it is no version signal.
 */

export * from "./incident/lanes.js";
export * from "./incident/types.js";
export {
  validateIncidentFindings,
  validateIncidentGet,
  validateIncidentList,
  validateIncidentTimeline,
} from "./incident/validate-records.js";
export {
  validateIncidentAdvisory,
  validateIncidentDebt,
  validateIncidentProposals,
} from "./incident/validate-remediation.js";
export {
  incidentDebtWireParams,
  incidentFindingsWireParams,
  incidentListWireParams,
  incidentProposalsWireParams,
  incidentTimelineWireParams,
} from "./incident/wire-params.js";
