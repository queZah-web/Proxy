// Shape Arabic strings for files the game reads directly (the .lang file).
// Reads JSON {key: text} on stdin, prints JSON {key: shaped}.
import { ar } from "../packs/BP/scripts/lang/ar.js";
let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  const src = JSON.parse(input);
  const out = {};
  for (const [k, v] of Object.entries(src)) out[k] = ar(v, 0);
  process.stdout.write(JSON.stringify(out));
});
