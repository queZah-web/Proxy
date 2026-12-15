// Generates the whole spawn (terrain + structures + decor) in one go.
import { phase1, simplifyInterior } from "./generator.js";
import { phase2 } from "./structures.js";
import { phase3 } from "./decor.js";

export function* generate(G) {
  yield* phase1(G);
  yield* simplifyInterior(G);
  yield* phase2(G);
  yield* phase3(G);
}
