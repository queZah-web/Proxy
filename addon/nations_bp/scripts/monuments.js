// One landmark per nation, drawn round (0,0) with the ground at y = 1.
// Footprint: at most 16 blocks from the centre.

/** @type {Record<string, (p: import("./blocks.js").Plan) => void>} */
export const MONUMENTS = {
  // Ishtar Gate
  iraq(p) {
    const blue = "lapis_block", glaze = "blue_concrete", gold = "yellow_terracotta", sand = "smooth_sandstone";
    p.box(-15, 1, -5, 15, 1, 5, sand);
    p.box(-15, 2, -3, 15, 13, 3, glaze);
    for (const s of [-1, 1]) {
      p.box(s * 4, 2, -5, s * 9, 21, 5, blue);
      for (const y of [4, 9, 14, 19]) p.walls(Math.min(s * 4, s * 9), y, -5, Math.max(s * 4, s * 9), y, 5, gold);
      for (const y of [6, 11, 16]) // bulls and dragons in relief
        for (const z of [-5, 5]) p.box(s * 5, y, z, s * 8, y, z, "gold_block").set(s * 8, y + 1, z, "gold_block").set(s * 5, y - 1, z, gold);
      for (let x = 4; x <= 9; x += 2) for (const z of [-5, 5]) p.box(s * x, 22, z, s * x, 23, z, blue);
      for (let z = -3; z <= 3; z += 2) for (const x of [4, 9]) p.set(s * x, 22, z, blue);
      for (let x = 10; x <= 15; x += 2) for (const z of [-3, 3]) p.set(s * x, 14, z, glaze);
      p.walls(Math.min(s * 10, s * 15), 11, -3, Math.max(s * 10, s * 15), 11, 3, gold);
    }
    p.box(-3, 14, -3, 3, 17, 3, blue).box(-3, 15, -3, 3, 15, -3, gold).box(-3, 15, 3, 3, 15, 3, gold);
    p.box(-3, 2, -3, 3, 9, 3, "air").box(-2, 10, -3, 2, 10, 3, "air").box(-1, 11, -3, 1, 11, 3, "air");
    for (let x = -3; x <= 3; x += 2) for (const z of [-3, 3]) p.set(x, 18, z, blue);
  },

  // Great Pyramid with obelisks
  egypt(p) {
    for (let i = 0; i <= 13; i++) p.box(-13 + i, 1 + i, -13 + i, 13 - i, 1 + i, 13 - i, i % 4 === 3 ? "cut_sandstone" : i > 10 ? "gold_block" : "smooth_sandstone");
    p.box(-1, 1, 8, 1, 3, 13, "air").box(-3, 1, -3, 3, 5, 7, "air").box(-1, 1, 7, 1, 3, 8, "air");
    p.box(-1, 1, -2, 1, 1, 0, "gold_block").set(0, 5, 2, "ochre_froglight");
    for (const s of [-1, 1]) p.box(s * 5, 1, 15, s * 6, 1, 16, "chiseled_sandstone").box(s * 5, 2, 15, s * 5, 9, 15, "cut_sandstone").set(s * 5, 10, 15, "gold_block");
  },

  // Eiffel Tower
  france(p) {
    const m = "waxed_exposed_copper", d = "waxed_exposed_cut_copper";
    for (let y = 1; y <= 40; y++) {
      const o = Math.round(1 + 11.5 * Math.pow(1 - y / 41, 2.4));
      if (o > 2) {
        const w = y < 12 ? 2 : 1;
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(sx * o, y, sz * o, sx * (o - w), y, sz * (o - w), y % 4 === 0 ? d : m);
        if (y % 5 === 0 && y > 12) p.walls(-o, y, -o, o, y, o, d);
      } else p.box(-1, y, -1, 1, y, 1, y % 4 === 0 ? d : m);
    }
    p.walls(-7, 9, -7, 7, 9, 7, d).box(-8, 10, -8, 8, 10, 8, d).box(-3, 10, -3, 3, 10, 3, "air").walls(-8, 11, -8, 8, 11, 8, "iron_bars");
    p.box(-4, 21, -4, 4, 21, 4, d).walls(-4, 22, -4, 4, 22, 4, "iron_bars");
    p.box(-2, 37, -2, 2, 37, 2, d).box(0, 41, 0, 0, 46, 0, "lightning_rod").set(0, 41, 0, "sea_lantern");
  },

  // Brandenburg Gate
  germany(p) {
    const s = "smooth_sandstone", c = "cut_sandstone", v = "waxed_oxidized_copper";
    p.box(-15, 1, -5, 15, 1, 5, "smooth_stone");
    for (const x of [-13, -8, -3, 3, 8, 13])
      for (const z of [-3, 3]) p.box(x - 1, 2, z - 1, x + 1, 2, z + 1, c).cyl(x, z, 1, 3, 12, "quartz_pillar").box(x - 1, 13, z - 1, x + 1, 13, z + 1, c);
    for (const x of [-13, -8, -3, 3, 8, 13]) p.box(x, 2, -2, x, 13, 2, s);
    p.box(-15, 14, -5, 15, 16, 5, s).box(-15, 15, -5, 15, 15, -5, c).box(-15, 15, 5, 15, 15, 5, c);
    p.box(-8, 17, -4, 8, 19, 4, s).box(-6, 20, -3, 6, 20, 3, c);
    for (const x of [-4, -2, 2, 4]) p.box(x, 21, 0, x, 22, 2, v).set(x, 23, 2, v); // horses
    p.box(-1, 21, -2, 1, 22, -1, v).box(0, 23, -2, 0, 25, -2, v).set(-1, 24, -2, v).set(1, 24, -2, v).box(0, 26, -2, 0, 27, -2, "gold_block");
  },

  // Saint Basil's Cathedral
  russia(p) {
    const brick = "red_nether_brick", white = "calcite";
    p.box(-13, 1, -13, 13, 1, 13, "stone_bricks").box(-9, 2, -9, 9, 8, 9, brick).walls(-9, 5, -9, 9, 5, 9, white).walls(-9, 8, -9, 9, 8, 9, white);
    const onion = [2.2, 3, 3.5, 3.5, 3, 2.3, 1.4, 0.7];
    const tower = (x, z, h, r, a, b) => {
      p.cyl(x, z, r, 2, h, brick);
      for (let y = 5; y < h; y += 4) p.cyl(x, z, r, y, y, white);
      p.cyl(x, z, r, h, h, white);
      const k = r / 3;
      p.lathe(x, z, h + 1, onion.map((v) => v * Math.max(0.9, k)), (i) => (i % 2 ? a : b));
      p.box(x, h + 9, z, x, h + 11, z, "gold_block");
    };
    tower(-9, -9, 13, 3, "blue_concrete", "white_concrete");
    tower(9, -9, 15, 3, "green_concrete", "yellow_concrete");
    tower(-9, 9, 15, 3, "red_concrete", "green_concrete");
    tower(9, 9, 13, 3, "light_blue_concrete", "white_concrete");
    tower(0, 9, 11, 2.5, "orange_concrete", "blue_concrete");
    tower(0, -9, 11, 2.5, "yellow_concrete", "red_concrete");
    p.cyl(0, 0, 4, 9, 18, brick).cyl(0, 0, 4, 14, 14, white);
    p.lathe(0, 0, 19, [4.4, 4, 3.6, 3.2, 3, 2.6, 2.2, 2, 1.6], (i) => (i % 3 ? "green_terracotta" : white));
    p.lathe(0, 0, 28, [1.6, 2.2, 2.4, 1.8, 1], "gold_block").box(0, 33, 0, 0, 36, 0, "gold_block");
    p.box(-1, 2, 9, 1, 5, 13, "air");
  },

  // Great ger camp
  mongolia(p) {
    const ger = (x, z, r, h) => {
      p.cyl(x, z, r, 1, 1, "spruce_planks").cyl(x, z, r, 2, h, "white_wool", r - 1);
      p.cyl(x, z, r, 3, 3, "orange_terracotta", r - 1).cyl(x, z, r, h, h, "light_blue_wool", r - 1);
      for (let i = 0; r - i * 2 > 1; i++) p.cyl(x, z, r - i * 2 + 0.5, h + 1 + i, h + 1 + i, i % 2 ? "light_gray_wool" : "white_wool", r - i * 2 - 2.2);
      p.box(x - 1, 2, z + r - 1, x + 1, 4, z + r + 1, "air").box(x - 2, 2, z + r, x - 2, 4, z + r, "orange_concrete").box(x + 2, 2, z + r, x + 2, 4, z + r, "orange_concrete");
      p.box(x - 2, 5, z + r, x + 2, 5, z + r, "orange_concrete").set(x, 2, z, "campfire");
    };
    ger(0, -4, 10, 6);
    ger(-10, 11, 4, 4);
    ger(10, 11, 4, 4);
    for (const s of [-1, 1]) p.box(s * 14, 1, -13, s * 14, 13, -13, "spruce_fence").box(s * 14, 10, -13, s * 12, 13, -13, "light_blue_wool").set(s * 14, 14, -13, "gold_block");
  },

  // Colosseum
  italy(p) {
    const a = "smooth_sandstone", b = "cut_sandstone";
    p.cyl(0, 0, 15.4, 1, 1, "sandstone").cyl(0, 0, 7, 1, 1, "sand");
    p.cyl(0, 0, 15.4, 2, 9, a, 13.2);
    for (let i = 0; i < 5; i++) p.cyl(0, 0, 13 - i, 2, 6 - i, b, 12 - i);
    // the taller, unbroken side
    for (let deg = 150; deg <= 390; deg += 2) {
      const c = Math.cos((deg * Math.PI) / 180), s = Math.sin((deg * Math.PI) / 180);
      const x = Math.round(15 * c), z = Math.round(15 * s);
      p.box(x, 10, z, x, deg > 185 && deg < 355 ? 16 : 13, z, a).set(x, 13, z, b);
      if (deg > 185 && deg < 355) p.set(x, 16, z, b);
    }
    for (let i = 0; i < 24; i++) {
      const t = ((i + 0.5) * Math.PI) / 12;
      for (const y of [2, 6, 10])
        for (const r of [13, 14, 15]) {
          const x = Math.round(r * Math.cos(t)), z = Math.round(r * Math.sin(t));
          if (y === 10 && r < 15) continue;
          p.box(x, y, z, x, y + 1, z, "air");
        }
    }
    p.cyl(0, 0, 15.4, 5, 5, b, 14.2).cyl(0, 0, 15.4, 9, 9, b, 14.2);
    for (const s of [-1, 1]) p.box(-1, 2, s * 8, 1, 4, s * 15, "air");
  },

  // Pagoda
  china(p) {
    p.box(-13, 1, -13, 13, 1, 13, "polished_andesite").box(-11, 2, -11, 11, 2, 11, "smooth_stone");
    let y = 3;
    for (let i = 0; i < 6; i++) {
      const r = 8 - i, e = r + 3;
      p.walls(-r, y, -r, r, y + 3, r, "red_terracotta");
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.box(sx * r, y, sz * r, sx * r, y + 3, sz * r, "stripped_mangrove_log");
      for (const s of [-1, 1]) p.box(-1, y + 1, s * r, 1, y + 2, s * r, i ? "yellow_stained_glass" : "air").box(s * r, y + 1, -1, s * r, y + 2, 1, "yellow_stained_glass");
      p.box(-e, y + 4, -e, e, y + 4, e, "dark_prismarine").walls(-r, y + 4, -r, r, y + 4, r, "gold_block").box(-r, y + 5, -r, r, y + 5, r, "dark_prismarine");
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) p.set(sx * e, y + 5, sz * e, "gold_block").set(sx * e, y + 3, sz * e, "shroomlight");
      if (i === 0) p.box(-1, y, r, 1, y + 2, r, "air");
      y += 6;
    }
    p.box(0, y, 0, 0, y + 6, 0, "gold_block").box(-1, y, -1, 1, y, 1, "gold_block");
  },

  // Ottoman mosque
  turkey(p) {
    const w = "calcite", q = "quartz_block", r = "prismarine_bricks";
    p.box(-15, 1, -15, 15, 1, 15, "polished_diorite").box(-10, 2, -10, 10, 11, 10, w).box(-9, 2, -9, 9, 11, 9, "air");
    p.walls(-10, 11, -10, 10, 11, 10, q).box(-10, 12, -10, 10, 12, 10, r).cyl(0, 0, 8, 12, 12, "air");
    for (const s of [-1, 1])
      for (const v of [-6, 0, 6]) p.box(v - 1, 5, s * 10, v + 1, 8, s * 10, "light_blue_stained_glass").box(s * 10, 5, v - 1, s * 10, 8, v + 1, "light_blue_stained_glass");
    p.box(-1, 2, 10, 1, 5, 10, "air").cyl(0, 0, 8.6, 12, 14, w, 7.5).dome(0, 0, 8, 15, r);
    p.box(0, 24, 0, 0, 26, 0, "gold_block");
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        p.dome(sx * 8, sz * 8, 2, 13, r);
        p.cyl(sx * 14, sz * 14, 1, 2, 27, w).cyl(sx * 14, sz * 14, 2, 16, 16, q).cyl(sx * 14, sz * 14, 2, 24, 24, q);
        p.box(sx * 14, 28, sz * 14, sx * 14, 31, sz * 14, r).set(sx * 14, 32, sz * 14, "gold_block");
      }
    p.box(0, 12, 0, 0, 22, 0, "iron_chain").set(0, 11, 0, "sea_lantern").box(-9, 1, -9, 9, 1, 9, "red_wool");
  },

  // Torii in a cherry garden
  japan(p) {
    const r = "red_concrete", k = "black_concrete";
    p.box(-15, 1, -15, 15, 1, 15, "moss_block").box(-2, 1, -15, 2, 1, 15, "polished_andesite");
    for (const s of [-1, 1]) p.cyl(s * 8, 0, 1.5, 1, 2, k).cyl(s * 8, 0, 1, 3, 18, r).box(s * 8, 14, 0, s * 11, 15, 0, r);
    p.box(-8, 14, 0, 8, 15, 0, r).box(0, 16, 0, 0, 18, 0, "gold_block");
    p.box(-12, 19, -1, 12, 20, 1, r).box(-13, 21, -1, 13, 21, 1, k);
    for (const s of [-1, 1]) p.box(s * 13, 22, -1, s * 15, 22, 1, k).box(s * 12, 21, -1, s * 14, 21, 1, r);
    for (const [x, z] of [[-10, -10], [10, -11], [-11, 10], [11, 10]]) {
      p.lathe(x, z, 6, [3, 4, 4, 3, 1.5], "cherry_leaves", 9).box(x, 2, z, x, 8, z, "cherry_log");
    }
    for (const s of [-1, 1]) for (const z of [-7, 7]) p.box(s * 4, 2, z, s * 4, 3, z, "stone_brick_wall").set(s * 4, 4, z, "ochre_froglight").set(s * 4, 5, z, "stone_brick_slab");
  },

  // Maqam Echahid
  algeria(p) {
    const w = "white_concrete";
    p.cyl(0, 0, 15.4, 1, 1, "smooth_sandstone").cyl(0, 0, 13, 1, 1, "polished_diorite");
    for (let i = 0; i < 3; i++) {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a);
      for (let y = 2; y <= 42; y++) {
        const t = (y - 2) / 40, r = 1.5 + 11 * Math.pow(1 - t, 2.1), half = 0.6 + 3.2 * Math.pow(1 - t, 0.8);
        for (let v = -half; v <= half; v += 0.5)
          for (const e of [0, 0.7, 1.4]) p.set(Math.round((r + e) * c - v * s), y, Math.round((r + e) * s + v * c), w);
      }
    }
    p.cyl(0, 0, 4, 20, 20, "smooth_quartz").cyl(0, 0, 4, 21, 24, "light_gray_stained_glass", 3).cyl(0, 0, 4, 25, 25, "smooth_quartz").dome(0, 0, 3, 26, "light_gray_concrete");
    p.set(0, 21, 0, "sea_lantern").cyl(0, 0, 2, 2, 2, "polished_blackstone").set(0, 3, 0, "campfire");
  },

  // Burj Khalifa
  uae(p) {
    const g = "light_blue_stained_glass", s = "smooth_quartz", m = "iron_block";
    p.cyl(0, 0, 15.4, 1, 1, "smooth_quartz").cyl(0, 0, 14, 1, 1, "light_gray_concrete");
    const H = 74;
    for (let y = 2; y <= H; y++) {
      const band = y % 6 === 0;
      for (let i = 0; i < 3; i++) {
        const len = Math.max(0, 12 - Math.floor((y + i * 7) / 7) * 1.15);
        if (len < 1) continue;
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 3, c = Math.cos(a), z = Math.sin(a), w = len > 5 ? 2 : 1;
        for (let r = 0; r <= len; r += 0.5)
          for (let v = -w; v <= w; v += 0.5) p.set(Math.round(r * c - v * z), y, Math.round(r * z + v * c), band ? s : Math.abs(v) === w ? m : g);
      }
      if (y < H - 6) p.cyl(0, 0, 2, y, y, band ? s : g);
      else p.cyl(0, 0, 1, y, y, m);
    }
    p.box(0, H + 1, 0, 0, H + 10, 0, m).set(0, H + 11, 0, "sea_lantern");
  },
};
