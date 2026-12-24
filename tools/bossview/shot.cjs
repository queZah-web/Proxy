// Draws the chiefs from the resource pack's own files: models, pictures and movement.
//   node tools/bossview/shot.cjs <folder of three.js> <sheets.json> [?raw]
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const [, , three, sheets, raw = ""] = process.argv, rp = path.join(__dirname, "../../addon/nations_rp");
(async () => {
  const srv = http.createServer((q, s) => {
    const u = q.url.split("?")[0].slice(1), f = u.startsWith("rp/") ? path.join(rp, u.slice(3)) : u.startsWith("three/") ? path.join(three, u.slice(6)) : path.join(__dirname, "view.html");
    if (!fs.existsSync(f)) return s.writeHead(404).end();
    s.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : f.endsWith(".html") ? "text/html" : "application/octet-stream" });
    fs.createReadStream(f).pipe(s);
  }).listen(0);
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 2000, height: 1000 } });
  p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/view.html${raw}`); await p.waitForFunction("window.ready");
  for (const j of JSON.parse(fs.readFileSync(sheets))) {
    await p.evaluate((j) => sheet(j.list, j.cols, j.w, j.h, j.bg, j.yaw, j.dist, j.cy), j);
    fs.writeFileSync(j.out, Buffer.from((await p.evaluate(() => document.querySelector("canvas").toDataURL("image/png"))).split(",")[1], "base64"));
  }
  await b.close(); srv.close();
})();
