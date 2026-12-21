// Arabic for Bedrock. The game draws text left to right, one glyph per
// character, with no shaping. So every Arabic string is prepared here:
//  1. wrapped into lines (the game would otherwise wrap reversed text
//     from the wrong end),
//  2. shaped: each letter replaced by its isolated / final / initial /
//     medial presentation form, lam + alef merged,
//  3. reordered for display: right-to-left runs reversed, numbers and
//     Latin words kept left-to-right, brackets mirrored,
//  4. colour and style codes (§x) re-attached to the right characters.
// Strings without Arabic letters pass through untouched.

// [isolated, final, initial, medial]; right-joining letters have no initial/medial.
const FORMS = {
  0x0621: [0xfe80],
  0x0622: [0xfe81, 0xfe82],
  0x0623: [0xfe83, 0xfe84],
  0x0624: [0xfe85, 0xfe86],
  0x0625: [0xfe87, 0xfe88],
  0x0626: [0xfe89, 0xfe8a, 0xfe8b, 0xfe8c],
  0x0627: [0xfe8d, 0xfe8e],
  0x0628: [0xfe8f, 0xfe90, 0xfe91, 0xfe92],
  0x0629: [0xfe93, 0xfe94],
  0x062a: [0xfe95, 0xfe96, 0xfe97, 0xfe98],
  0x062b: [0xfe99, 0xfe9a, 0xfe9b, 0xfe9c],
  0x062c: [0xfe9d, 0xfe9e, 0xfe9f, 0xfea0],
  0x062d: [0xfea1, 0xfea2, 0xfea3, 0xfea4],
  0x062e: [0xfea5, 0xfea6, 0xfea7, 0xfea8],
  0x062f: [0xfea9, 0xfeaa],
  0x0630: [0xfeab, 0xfeac],
  0x0631: [0xfead, 0xfeae],
  0x0632: [0xfeaf, 0xfeb0],
  0x0633: [0xfeb1, 0xfeb2, 0xfeb3, 0xfeb4],
  0x0634: [0xfeb5, 0xfeb6, 0xfeb7, 0xfeb8],
  0x0635: [0xfeb9, 0xfeba, 0xfebb, 0xfebc],
  0x0636: [0xfebd, 0xfebe, 0xfebf, 0xfec0],
  0x0637: [0xfec1, 0xfec2, 0xfec3, 0xfec4],
  0x0638: [0xfec5, 0xfec6, 0xfec7, 0xfec8],
  0x0639: [0xfec9, 0xfeca, 0xfecb, 0xfecc],
  0x063a: [0xfecd, 0xfece, 0xfecf, 0xfed0],
  0x0641: [0xfed1, 0xfed2, 0xfed3, 0xfed4],
  0x0642: [0xfed5, 0xfed6, 0xfed7, 0xfed8],
  0x0643: [0xfed9, 0xfeda, 0xfedb, 0xfedc],
  0x0644: [0xfedd, 0xfede, 0xfedf, 0xfee0],
  0x0645: [0xfee1, 0xfee2, 0xfee3, 0xfee4],
  0x0646: [0xfee5, 0xfee6, 0xfee7, 0xfee8],
  0x0647: [0xfee9, 0xfeea, 0xfeeb, 0xfeec],
  0x0648: [0xfeed, 0xfeee],
  0x0649: [0xfeef, 0xfef0],
  0x064a: [0xfef1, 0xfef2, 0xfef3, 0xfef4],
};
// lam + (alef variant) -> [isolated, final]
const LAM_ALEF = { 0x0622: [0xfef5, 0xfef6], 0x0623: [0xfef7, 0xfef8], 0x0625: [0xfef9, 0xfefa], 0x0627: [0xfefb, 0xfefc] };
const TATWEEL = 0x0640;
const MIRROR = { "(": ")", ")": "(", "[": "]", "]": "[", "<": ">", ">": "<", "{": "}", "}": "{", "«": "»", "»": "«" };

const isHarakah = (c) => (c >= 0x064b && c <= 0x065f) || c === 0x0670;
const isArabicLetter = (c) => c in FORMS || c === TATWEEL;
const joinsBoth = (c) => c === TATWEEL || (FORMS[c] && FORMS[c].length === 4);
const needsShaping = (s) => /[\u0621-\u064a]/.test(s);

/** Shape one line of {c, f} cells (logical order). */
function shape(cells) {
  const src = cells.filter((x) => !isHarakah(x.c.codePointAt(0)));
  const out = [];
  for (let i = 0; i < src.length; i++) {
    const c = src[i].c.codePointAt(0);
    if (!isArabicLetter(c)) {
      out.push(src[i]);
      continue;
    }
    const prev = i > 0 ? src[i - 1].c.codePointAt(0) : 0;
    const joinPrev = joinsBoth(prev);
    // lam-alef ligature
    if (c === 0x0644 && i + 1 < src.length && LAM_ALEF[src[i + 1].c.codePointAt(0)]) {
      const lig = LAM_ALEF[src[i + 1].c.codePointAt(0)];
      out.push({ c: String.fromCodePoint(joinPrev ? lig[1] : lig[0]), f: src[i].f });
      i++;
      continue;
    }
    if (c === TATWEEL) {
      out.push(src[i]);
      continue;
    }
    const next = i + 1 < src.length ? src[i + 1].c.codePointAt(0) : 0;
    const joinNext = joinsBoth(c) && isArabicLetter(next);
    const f = FORMS[c];
    let form;
    if (joinPrev && joinNext) form = f[3];
    else if (joinPrev) form = f[1] ?? f[0];
    else if (joinNext) form = f[2];
    else form = f[0];
    out.push({ c: String.fromCodePoint(form ?? f[0]), f: src[i].f });
  }
  return out;
}

const dirOf = (ch) => {
  if (/[\u0600-\u06ff\ufe70-\ufeff]/.test(ch)) return "R";
  if (/[A-Za-z0-9\u0660-\u0669]/.test(ch)) return "L";
  return "N";
};

/** Reorder a shaped line for left-to-right display. */
function visual(cells) {
  const base = cells.map((x) => dirOf(x.c));
  // Number punctuation (42%, 3.5, +10, 12:30) belongs to its number.
  for (let i = 0; i < base.length; i++) {
    if (base[i] !== "N" || !/[%.,:+\-]/.test(cells[i].c)) continue;
    const digit = (j) => j >= 0 && j < cells.length && /[0-9]/.test(cells[j].c);
    if (digit(i - 1) || digit(i + 1)) base[i] = "L";
  }
  // Brackets around left-to-right content stay with it: "(42%)".
  const stack = [];
  for (let i = 0; i < cells.length; i++) {
    if (cells[i].c === "(" || cells[i].c === "[") stack.push(i);
    else if ((cells[i].c === ")" || cells[i].c === "]") && stack.length) {
      const o = stack.pop();
      const inner = base.slice(o + 1, i);
      if (inner.includes("L") && !inner.includes("R")) base[o] = base[i] = "L";
    }
  }
  const dirs = [...base];
  // Neutrals take the direction of their surroundings: LTR only if both
  // nearest strong neighbours are LTR (so "5 E/s" stays together).
  for (let i = 0; i < dirs.length; i++) {
    if (base[i] !== "N") continue;
    let a = i - 1;
    while (a >= 0 && base[a] === "N") a--;
    let b = i + 1;
    while (b < base.length && base[b] === "N") b++;
    const left = a >= 0 ? base[a] : "R";
    const right = b < base.length ? base[b] : "R";
    dirs[i] = left === "L" && right === "L" ? "l" : "R";
  }
  const runs = [];
  for (let i = 0; i < cells.length; i++) {
    const d = dirs[i] === "R" ? "R" : "L";
    if (!runs.length || runs[runs.length - 1].d !== d) runs.push({ d, cells: [] });
    runs[runs.length - 1].cells.push(cells[i]);
  }
  const out = [];
  for (const run of runs.reverse()) {
    if (run.d === "L") out.push(...run.cells);
    else for (const x of run.cells.reverse()) out.push(MIRROR[x.c] ? { c: MIRROR[x.c], f: x.f } : x);
  }
  return out;
}

/** Turn text into cells carrying their active format codes. */
function parse(text) {
  const cells = [];
  let color = "";
  let style = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "§" && i + 1 < text.length) {
      const code = text[i + 1].toLowerCase();
      i++;
      if (code === "k" || code === "l" || code === "o") style += `§${code}`;
      else if (code === "r") {
        color = "";
        style = "";
      } else {
        color = `§${code}`;
        style = "";
      }
      continue;
    }
    cells.push({ c: ch, f: color + style });
  }
  return cells;
}

function emit(cells) {
  let s = "";
  let cur = "";
  for (const x of cells) {
    if (x.f !== cur) {
      s += "§r" + x.f;
      cur = x.f;
    }
    s += x.c;
  }
  return s;
}

/** Split cells into lines on \n, wrapping at `width` visible characters. */
function lines(cells, width) {
  const out = [];
  let line = [];
  for (const x of cells) {
    if (x.c === "\n") {
      out.push(line);
      line = [];
    } else line.push(x);
  }
  out.push(line);
  if (!width) return out;
  const wrapped = [];
  for (const l of out) {
    let rest = l;
    while (rest.length > width) {
      let cut = width;
      while (cut > width * 0.5 && rest[cut].c !== " ") cut--;
      if (rest[cut].c !== " ") cut = width;
      wrapped.push(rest.slice(0, cut));
      rest = rest.slice(rest[cut]?.c === " " ? cut + 1 : cut);
    }
    wrapped.push(rest);
  }
  return wrapped;
}

const cache = new Map();

/**
 * Prepare a string for display. `width` = wrap length in characters (0 =
 * no wrapping, for titles, buttons and the action bar).
 * @param {string} text
 * @param {number} [width]
 */
export function ar(text, width = 0) {
  if (typeof text !== "string" || !needsShaping(text)) return text;
  const k = `${width}|${text}`;
  const hit = cache.get(k);
  if (hit !== undefined) return hit;
  // The result holds only presentation forms, so it is never shaped twice.
  const result =
    lines(parse(text), width)
      .map((l) => {
        const cells = visual(shape(l));
        return emit(cells);
      })
      .join("\n");
  if (cache.size > 2000) cache.clear();
  cache.set(k, result);
  return result;
}
