/* Is everybody standing on something? Finds people of a location who float, stand on water, are buried or got lost (NaN).
 * node tools/transform/feet.js http://127.0.0.1:9461/index.html dam lighthouse lake bridge
 * WITH=id: also count what this other place has built as ground (the people of caelora stand on caelora-isles).
 * Prints per location: people, how many are wrong, and for each: number, act, w(alker) or s(tanding), x, y, z, gap in metres
 * (plus: floating, minus: buried), in how many of 6 looks. One or two looks on a ramp are harmless; 6 of 6 is a real fault. */
const { chromium } = require("playwright");
(async () => {
  const [url, ...ids] = process.argv.slice(2), b = await chromium.launch({ args: ["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] }), p = await b.newPage({ viewport: { width: 640, height: 360 } });
  await p.addInitScript(() => { try { localStorage.setItem("rj3-settings", JSON.stringify({ gfxV: 4, keysV2: true, quality: "medium", smooth: false, gfxAuto: false, dynRes: false, muted: true, compOn: false })); } catch (e) { /* no storage */ } });
  await p.goto(url + "?nointro", { waitUntil: "load", timeout: 300000 }); await p.waitForFunction(() => window.RJ && RJ.state && RJ.state.mode === "menu", null, { timeout: 300000 });
  await p.evaluate((start) => RJ.startGame("free", { aircraft: "f22", activity: "roam", region: "mountains", time: "morning", weather: "clear", start }), process.env.START || "air"); await p.waitForFunction(() => RJ.state.mode === "playing", null, { timeout: 300000 });
  for (const id of ids) {
    await p.evaluate(async ([id, w]) => { window.WITH = w; const S = RJ.lifekit.sites.find((s) => s.id === id), T = RJ.lifekit.sites.find((s) => s.id === w); if (T) await RJ.lifekit.load(T); await RJ.lifekit.load(S); if (S.close) await S.close(); /* people belong to the near version */ }, [id, process.env.WITH || ""]); await p.waitForTimeout(4000);
    const o = await p.evaluate((id) => {
const L=RJ.lifekit,S=L.sites.find(s=>s.id===id);RJ.camera.position.set(S.x+100,S.y+150,S.z+100);RJ.camera.updateMatrixWorld();
const cell=6,H=new Map(),v=new THREE.Vector3(),m4=new THREE.Matrix4(),inv=S.group.matrixWorld.clone().invert();const add=(geo,mat)=>{const a=geo.attributes.position,ix=geo.index;const P=new Float32Array(a.count*3);
      for(let i=0;i<a.count;i++){v.fromBufferAttribute(a,i).applyMatrix4(mat);P[i*3]=v.x;P[i*3+1]=v.y;P[i*3+2]=v.z}const n=ix?ix.count:a.count;
      for(let i=0;i<n;i+=3){const q=[0,1,2].map(k=>(ix?ix.getX(i+k):i+k)*3);const x=q.map(j=>P[j]),y=q.map(j=>P[j+1]),z=q.map(j=>P[j+2]);const ar=(x[1]-x[0])*(z[2]-z[0])-(x[2]-x[0])*(z[1]-z[0]);if(Math.abs(ar)<1e-4)continue;const t=[x,y,z,ar];const x0=Math.floor(Math.min(...x)/cell),x1=Math.floor(Math.max(...x)/cell),z0=Math.floor(Math.min(...z)/cell),z1=Math.floor(Math.max(...z)/cell);if((x1-x0)*(z1-z0)>30000)continue;
      for(let c=x0;c<=x1;c++)for(let d=z0;d<=z1;d++){const k=c*100003+d;let l=H.get(k);if(!l)H.set(k,l=[]);l.push(t)}}};
const T=L.sites.find(s=>s.id===window.WITH);for(const e of S.lods.concat(T?T.lods:[]).flatMap(e=>e.C?e.C.map(c=>({g:e.g,M:c.M})):[e])){const m=e.M[0];if(!m)continue;e.g.updateMatrixWorld(true);m.updateMatrixWorld(true);const w=inv.clone().multiply(m.matrixWorld);if(m.isInstancedMesh){for(let i=0;i<m.count;i++){m.getMatrixAt(i,m4);add(m.geometry,w.clone().multiply(m4))}}else add(m.geometry,w)}
const top=(x,y,z)=>{let b=-1e9;
      for(const t of H.get(Math.floor(x/cell)*100003+Math.floor(z/cell))||[]){const [X,Y,Z,ar]=t;const u=((x-X[0])*(Z[2]-Z[0])-(X[2]-X[0])*(z-Z[0]))/ar,w=((X[1]-X[0])*(z-Z[0])-(x-X[0])*(Z[1]-Z[0]))/ar;if(u<-0.001||w<-0.001||u+w>1.001)continue;const h=Y[0]+u*(Y[1]-Y[0])+w*(Y[2]-Y[0]);if(h<y+0.7&&h>b)b=h}return Math.max(b,(()=>{const g=S.world(x,0,z);return RJ.world.gen.height(g[0],g[2])-S.y /* not RJ.world.ground: the test jet is far away, so its tiles here are coarse and up to 2 m off */})())};
const bad=new Map();
      for(let r=0;r<6;r++){for(let i=0;i<120;i++)L.update(0.1,RJ.camera);S.people.forEach((q,i)=>{if(q.hide||q.air||q.vip)return;const t=Math.max(0,L.now-q.t0),x=q.x+q.vx*t,y=q.y+q.vy*t,z=q.z+q.vz*t,h=top(x,y,z),d=y-h;if(!(d<=0.8&&d>=-0.6)){const k=i;if(!bad.has(k))bad.set(k,[i,q.act,q.brain?"w":"s",x.toFixed(1),y.toFixed(1),z.toFixed(1),"gap",d.toFixed(1),1]);else bad.get(k)[8]++}})}return [id,S.people.length,"bad",bad.size,[...bad.values()].slice(0,70)]
    }, id); console.log(o[0], "people", o[1], "wrong", o[3]); for (const r of o[4]) console.log("  ", r.join(" "));
  }
  await b.close();
})();
