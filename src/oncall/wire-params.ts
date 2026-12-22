/** The params the `oncall.*` methods put on the wire. */

import type { OncallHandoffParams, OncallNowParams } from "./types.js";

/** The wire object for `oncall.now`: absent params are omitted, never sent as `undefined`. */
export function oncallNowWireParams(params: OncallNowParams): Record<string, unknown> {
  return params.service === undefined ? {} : { service: params.service };
}

/** The wire object for `oncall.handoff`: absent params are omitted, never sent as `undefined`. */
export function oncallHandoffWireParams(params: OncallHandoffParams): Record<string, unknown> {
  return {
    ...(params.since === undefined ? {} : { since: params.since }),
    ...(params.until === undefined ? {} : { until: params.until }),
    ...(params.service === undefined ? {} : { service: params.service }),
  };
}
