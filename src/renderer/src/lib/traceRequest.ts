// "Trace connection to…" from anywhere: views without a trace of their own
// (Directory, Relationships, the roster…) hand the request to the graph,
// which arms the trace and opens its person picker. A tiny module-level
// signal instead of store state: nothing persists, nothing else reacts.
import { shallowRef } from 'vue'

export interface TraceRequest {
  /** the person the trace starts from */
  id: string
  /** bumped per request, so asking twice for the same person still fires */
  seq: number
}

let seq = 0
export const traceRequest = shallowRef<TraceRequest | null>(null)

export function requestTrace(id: string): void {
  traceRequest.value = { id, seq: ++seq }
}
