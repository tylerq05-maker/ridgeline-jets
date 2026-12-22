/* Side-by-side table of bench.js results: node table.js before.json [after.json] [columns] */
const fs = require("fs"), A = JSON.parse(fs.readFileSync(process.argv[2])), B = process.argv[3] && process.argv[3] !== "-" ? JSON.parse(fs.readFileSync(process.argv[3])) : null;
const C = (process.argv[4] || "m04_09,m098_11,rollRate,rollT90,rollStop,rollCoast,gPeak,gT90,gRate,gOff,turn180,dE180,dV180,instTurn,sustTurn,sustG,sustV,climb,Mref,M3k,Msl,decel10,brake10,stallV,stallAoA,stallBank,stallSink,stallRec,stallRecH,diveT,diveH,bankAfter,offBank,offDH").split(",");
const pad = (s, n) => String(s == null ? "-" : s).padStart(n);
console.log(pad("", 9) + C.map((c) => pad(c, 9)).join(""));
for (const id in A) { if (A[id].err) { console.log(id, A[id].err); continue; } console.log(pad(id, 9) + C.map((c) => pad(A[id][c], 9)).join("")); if (B && B[id]) console.log(pad(B[id].err ? B[id].err : " after", 9) + C.map((c) => pad(B[id][c], 9)).join("")); }
