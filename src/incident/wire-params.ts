/** The params each `incident.*` method puts on the wire. */

import type {
  IncidentDebtParams,
  IncidentFindingsParams,
  IncidentListParams,
  IncidentProposalsParams,
  IncidentTimelineParams,
} from "./types.js";

/** The wire object for `incident.list`: absent params are omitted, never sent as `undefined`. */
export function incidentListWireParams(params: IncidentListParams): Record<string, unknown> {
  return {
    ...(params.open === undefined ? {} : { open: params.open }),
    ...(params.service === undefined ? {} : { service: params.service }),
    ...(params.source === undefined ? {} : { source: params.source }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
    ...(params.cascade === undefined ? {} : { cascade: params.cascade }),
  };
}

/** The wire object for `incident.timeline`. */
export function incidentTimelineWireParams(
  params: IncidentTimelineParams,
): Record<string, unknown> {
  return {
    id: params.id,
    ...(params.version === undefined ? {} : { version: params.version }),
  };
}

/** The wire object for `incident.findings`. */
export function incidentFindingsWireParams(
  params: IncidentFindingsParams,
): Record<string, unknown> {
  return {
    ...(params.all === undefined ? {} : { all: params.all }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
  };
}

/** The wire object for `incident.debt`: only the keys given. */
export function incidentDebtWireParams(params: IncidentDebtParams): Record<string, unknown> {
  return {
    ...(params.since === undefined ? {} : { since: params.since }),
    ...(params.untouched === undefined ? {} : { untouched: params.untouched }),
    ...(params.minIncidents === undefined ? {} : { minIncidents: params.minIncidents }),
    ...(params.limit === undefined ? {} : { limit: params.limit }),
  };
}

/** The wire object for `incident.proposals`. */
export function incidentProposalsWireParams(
  params: IncidentProposalsParams,
): Record<string, unknown> {
  return {
    id: params.id,
    ...(params.revive === undefined ? {} : { revive: params.revive }),
    ...(params.store === undefined ? {} : { store: params.store }),
  };
}
