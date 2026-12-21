// Minecraft now draws Arabic natively (joined letters, right-to-left), so text
// is written as-is. Only item lore needs help: it never wraps by itself.

/** Split long lines at spaces so no line is wider than `width` characters. */
export function wrapLines(lines, width = 32) {
  const out = [];
  for (const line of lines) {
    const m = /^((?:§.)*)/.exec(line);
    const fmt = m ? m[1] : "";
    let cur = "";
    for (const word of line.slice(fmt.length).split(" ")) {
      if (cur && (cur + " " + word).replace(/§./g, "").length > width) {
        out.push(fmt + cur);
        cur = word;
      } else cur = cur ? `${cur} ${word}` : word;
    }
    out.push(fmt + cur);
  }
  return out;
}
