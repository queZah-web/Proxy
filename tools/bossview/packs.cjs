// Draws the backpacks from the resource pack's own files.  node tools/bossview/packs.cjs <folder of three.js> <shots.json>
// shots: [{out, w, h, bg, list: [{n, worn, lid, yaw, lift, dist, cy, x}]}], every one of a list beside the other in one picture
const { chromium } = require("playwright"), http = require("http"), fs = require("fs"), path = require("path");
const [, , three, shots] = process.argv, rp = path.join(__dirname, "../../addon/nations_rp");
const html = `<body style="margin:0"><script type="importmap">{"imports":{"three":"./three/build/three.module.js"}}</script><script type="module">
import * as T from 'three';
const R=new T.WebGLRenderer({alpha:true,antialias:true,preserveDrawingBuffer:true});document.body.append(R.domElement);const D=Math.PI/180;
const boxes=(cubes,pivot,mat,W)=>{const g=new T.Group();for(const q of cubes){const[sx,sy,sz]=q.size,[ox,oy,oz]=q.origin,X0=-(ox+sx),X1=-ox,Y0=oy,Y1=oy+sy,Z0=oz,Z1=oz+sz,pos=[],uv=[],ix=[],nor=[];
const F={north:[[X1,Y1,Z0],[X0,Y1,Z0],[X1,Y0,Z0],[X0,Y0,Z0],[0,0,-1]],south:[[X0,Y1,Z1],[X1,Y1,Z1],[X0,Y0,Z1],[X1,Y0,Z1],[0,0,1]],east:[[X0,Y1,Z0],[X0,Y1,Z1],[X0,Y0,Z0],[X0,Y0,Z1],[-1,0,0]],west:[[X1,Y1,Z1],[X1,Y1,Z0],[X1,Y0,Z1],[X1,Y0,Z0],[1,0,0]],up:[[X0,Y1,Z0],[X1,Y1,Z0],[X0,Y1,Z1],[X1,Y1,Z1],[0,1,0]],down:[[X0,Y0,Z0],[X1,Y0,Z0],[X0,Y0,Z1],[X1,Y0,Z1],[0,-1,0]]};
for(const[k,f]of Object.entries(F)){const u=q.uv?q.uv[k]:{uv:[0,0],uv_size:[1,1]},n0=pos.length/3;for(let j=0;j<4;j++){pos.push(f[j][0]+pivot[0],f[j][1]-pivot[1],f[j][2]-pivot[2]);nor.push(...f[4]);uv.push((u.uv[0]+(j%2)*u.uv_size[0])/W,(u.uv[1]+(j>>1)*u.uv_size[1])/W)}ix.push(n0,n0+2,n0+1,n0+1,n0+2,n0+3)}
const G=new T.BufferGeometry();G.setAttribute('position',new T.Float32BufferAttribute(pos,3));G.setAttribute('normal',new T.Float32BufferAttribute(nor,3));G.setAttribute('uv',new T.Float32BufferAttribute(uv,2));G.setIndex(ix);g.add(new T.Mesh(G,q.c?new T.MeshLambertMaterial({color:q.c,side:2}):mat))}return g};
const MAN=[{origin:[-4,24,-4],size:[8,8,8],c:0xc99a78},{origin:[-4.3,29,-4.3],size:[8.6,3.4,8.6],c:0x3a2618},{origin:[-4,12,-2],size:[8,12,4],c:0x3c8f8a},{origin:[-8,12,-2],size:[4,12,4],c:0xc99a78},{origin:[4,12,-2],size:[4,12,4],c:0xc99a78},{origin:[-4,0,-2],size:[3.95,12,4],c:0x394a86},{origin:[.05,0,-2],size:[3.95,12,4],c:0x394a86}];
async function one(s){const g=(await(await fetch('rp/models/entity/'+s.n+'.geo.json')).json())['minecraft:geometry'][s.worn?1:0],W=g.description.texture_width,t=await new T.TextureLoader().loadAsync('rp/textures/nations/pack/'+s.n+'.png');t.magFilter=t.minFilter=T.NearestFilter;t.flipY=false;t.colorSpace=T.SRGBColorSpace;
const mat=new T.MeshLambertMaterial({map:t,alphaTest:.5,side:2}),root=new T.Group(),B={};for(const b of g.bones){const p=b.parent?B[b.parent].p:[0,0,0],o=boxes(b.cubes||[],b.pivot,mat,W);o.position.set(-(b.pivot[0]-p[0]),b.pivot[1]-p[1],b.pivot[2]-p[2]);if(b.name.endsWith('lid'))o.rotation.x=-72*D*(s.lid||0);(b.parent?B[b.parent].o:root).add(o);B[b.name]={o,p:b.pivot}}
if(s.worn)root.add(boxes(MAN,[0,0,0]));root.scale.setScalar((s.worn?.9375:s.scale)/16);return root}
window.draw=async j=>{R.setSize(j.w,j.h);const S=new T.Scene();if(j.bg)S.background=new T.Color(j.bg);else R.setClearColor(0,0);S.add(new T.HemisphereLight(0xffffff,0x8890a0,2.2));const L=new T.DirectionalLight(0xffffff,1.9);L.position.set(-3,6,7);S.add(L);
for(const s of j.list){const o=await one(s),h=new T.Group();h.add(o);h.rotation.y=(s.yaw||0)*D;h.position.x=s.x||0;S.add(h)}const C=new T.PerspectiveCamera(30,j.w/j.h,.1,100);C.position.set(0,j.cy+j.lift,j.dist);C.lookAt(0,j.cy,0);R.render(S,C)};window.ready=1</script>`;
(async () => {
  const srv = http.createServer((q, s) => {
    const u = q.url.slice(1), f = u.startsWith("rp/") ? path.join(rp, u.slice(3)) : u.startsWith("three/") ? path.join(three, u.slice(6)) : "";
    if (!f) return s.writeHead(200, { "content-type": "text/html" }).end(html);
    if (!fs.existsSync(f)) return s.writeHead(404).end();
    s.writeHead(200, { "content-type": f.endsWith(".js") ? "text/javascript" : "application/octet-stream" });
    fs.createReadStream(f).pipe(s);
  }).listen(0);
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"] }), p = await b.newPage({ viewport: { width: 2000, height: 1000 } });
  p.on("pageerror", (e) => console.log("ERR", e.message)); p.on("console", (m) => m.type() === "error" && console.log(m.text()));
  await p.goto(`http://localhost:${srv.address().port}/`); await p.waitForFunction("window.ready");
  for (const j of JSON.parse(fs.readFileSync(shots))) {
    await p.evaluate((j) => draw(j), j);
    fs.writeFileSync(j.out, Buffer.from((await p.evaluate(() => document.querySelector("canvas").toDataURL("image/png"))).split(",")[1], "base64"));
  }
  await b.close(); srv.close();
})();
