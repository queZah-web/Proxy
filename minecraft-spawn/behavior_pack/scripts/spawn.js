// Entry point for generating the spawn: runs the phases in order.
import { phase1, simplifyInterior } from "./generator.js";
import { phase2 } from "./structures.js";
import { phase3 } from "./decor.js";

export const AVAILABLE_PHASES = 3;

// phases: highest phase to include (1..AVAILABLE_PHASES)
export function* generate(G, phases = AVAILABLE_PHASES) {
  yield* phase1(G);
  yield* simplifyInterior(G);
  if (phases >= 2) yield* phase2(G);
  if (phases >= 3) yield* phase3(G);
}
