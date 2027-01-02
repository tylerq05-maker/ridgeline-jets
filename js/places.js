/* Jet City — places: one list of everywhere you can fly to, and the search over it.
 *
 * The list is made from what the world really holds: the atlas (cities, castles, estates, villages, farms …), every
 * airport, and "the nearest windmill / cabin / vineyard" for the small homes that carry no name of their own. The map (nav.js)
 * and the Places screen (ui.js) both read it, so a new location appears in both by joining the atlas.
 *
 * Search looks at a place's name, its one-line description and its search words below, forgives typing mistakes, and puts
 * the nearest of equally good answers first: "stadium", "standium" and "soccer game" all find Goalhaven.
 * A new location: add its id with a few everyday words to WORDS (or its kind to KINDS). Without them name and description
 * are still searched. */
(function (RJ) {
  "use strict";
  const PL = (RJ.places = { });

  /* ---------------- search words ---------------- */
  const CITY = "city town downtown skyline skyscrapers towers buildings streets";
  const WORDS = {
    castle: "fortress fort king knights medieval keep towers hill", dam: "water wall reservoir hydro power concrete", arch: "rock natural stone hole gap fly through",
    lighthouse: "light sea coast harbour harbor beacon cliff boats", bridge: "canyon river suspension gorge cross fly under", wreck: "crashed plane airplane crash b52 broken ruin bomber",
    airbase: "secret base military army runway land hangar", lake: "water mountain swim blue", carrier: "aircraft carrier navy ship boat sea landing deck warship",
    summit: "mountain top peak high station cable car", everest: "mountain highest tallest snow himalaya climb climbers peak top world",
    citadel: "colour color dye rainbow town terraces fabric cloth loom", darktower: "glass factory kiln kilns furnace bottles colours", firemount: "volcano lava eruption fire hot crater mountain springs",
    elfvale: "waterfall waterfalls waterwheel river valley mill music organ", skybridge: "arch stone village bridge mountain", monastery: "temple monks pillar cliff mountain",
    skyfortress: "floating flying island clouds fort sky airship", observatory: "telescope space stars radio dish science antenna mountain", redwoods: "forest trees tree giant tall woods jungle nature",
    icefortress: "ice snow frozen slide winter castle fort cold", bikini: "underwater sea ocean bottom dive submarine fish domes water", cannon: "giant gun weapon superweapon artillery big",
    ye: "kanye statue music album albums rapper monument giant bronze", dubai: CITY + " burj palm uae desert hotel", rio: CITY + " brazil christ statue beach mountain", tokyo: CITY + " japan fuji tower neon",
    hk: CITY + " china harbour harbor", chicago: CITY + " usa america illinois lake river", tampa: CITY + " usa america florida bay beach",
    emberspire: "gothic church fortress tall spire", silverspire: "white towers waterfall moat", stormspire: "floating island chains storm sky", ironmoat: "walls rings fortress moat city", hearthvale: "lava black fire keep",
    tidewatch: "sea ocean lighthouse island bridges fort", sunring: "desert golden dome sand arabian palace", cranepeak: "japanese japan samurai tenshu tower", skymonastery: "temple monks mountain peak stairs flags prayer",
    spaceport: "rocket launch space ship shuttle moon astronaut spaceship blast off", starwick: "amusement theme park roller coaster rollercoaster rides ferris wheel fair carnival fun",
    alcatraz: "prison jail rock island san francisco", goldengate: "san francisco bridge red california", sanfrancisco: CITY + " sf california usa america bay hills", nyc: CITY + " ny nyc manhattan big apple empire state liberty usa america meteor asteroid strike",
    "est-palace": "mansion estate house home rich royal king queen garden gardens maze fountain fountains", "est-cliff": "mansion house home rich villa modern glass pool pools beach sea billionaire luxury", "est-jet": "mansion house home rich villa modern hangar hangars runway airstrip planes jets billionaire luxury wing", "est-falls": "mansion house home rich villa waterfall copper forest river luxury billionaire",
    glimmerhorn: "ski resort skiing snowboard snowboarding snow winter ice slopes slope mountain chairlift gondola lift cable car tram ski jump half pipe halfpipe bobsled bobsleigh ice skating rink skating hockey sleigh stag deer reindeer statue crystal palace castle halo ring avalanche snowman snow globe christmas tree market chalet cabin lodge hotel village alps alpine train frozen lake waterfall sports sport",
    caelora: "floating islands island isles isle sky islands flying islands hovering air clouds heaven paradise waterfall waterfalls crystal crystals cave tunnel gem geode arch rings ring golden windmill windmills flowers tulips blossom hot springs pools villa mansion harbour harbor airship airships ships sky ships runway airport skylark town village fantasy magic dream",
    orrakai: "jungle temple temples rainforest lost city pyramid pyramids ruins ruin ancient explorers explorer snake serpent stone giant giants statue statues face sleeping colossus head hand ring portal gate sinkhole waterfall waterfalls cenote lagoon torches drums vines treehouse treehouses rope bridge bridges aqueduct monkey parrot parrots macaw macaws secret adventure amazon tropical forest sun glowing signs symbols",
    zambara: "safari park africa african savanna savannah plains animals animal zoo wildlife elephant elephants elephant hotel giant elephant lion lions lion mouth roaring rock cave tunnel giraffe giraffes giraffe gate zebra zebras wildebeest gnu herd migration stampede hippo hippos crocodile crocodiles rhino rhinos cheetah gazelle ostrich flamingo flamingos pink lake baobab tree house treehouse lodge rope bridge jeep jeeps camp tents bonfire campfire hot air balloon balloons nature reserve",
    velarra: "racetrack race track racing circuit grand prix speedway raceway motorsport formula cars car sports sport stadium grandstand pits pit lane finish line chequered checkered flag tyres tires wheel ferris wheel karts go kart lagoon hotel concert stage town towers airship",
    talcarra: "canyon city carved cave statues statue giant bridges bridge waterfall gate sea lanterns falcons desert", goalhaven: "stadium arena soccer football sport sports game match team teams players pitch field goal ball cup trophy crowd fans statue hotel museum park",
    leaf: "ninja village leaf japanese gate dragon faces rock island town"
  };
  const PORT = "airport airfield runway land landing planes plane terminal airstrip base";
  // homes and small places, by kind (homes-green.js, homes-wild.js, homes-small.js)
  const KINDS = {
    town: "town village church market english shops houses square", ring: "town village round circle houses arch fly through colourful", dairy: "farm cows cow barn milk animals", orchard: "farm fruit trees apples apple", flowers: "flower tulips garden colours colors rainbow farm fields",
    glass: "greenhouse glasshouse farm plants vegetables", chateau: "castle wine vineyard grapes french palace mansion", winery: "wine vineyard grapes farm", horses: "horse ranch farm stables animals riding", modern: "mansion house villa pool modern luxury hill", manor: "mansion house country big old estate",
    golf: "golf course sport sports club green grass", maze: "field picture drawing giant jet art crop circle flowers farm", concert: "music festival stage show party concert band crowd", drivein: "movie movies cinema film theater theatre screen cars",
    treetop: "tree house treehouse village forest woods bridges", lodge: "mountain cabin ski snow wood hotel", lake: "stilt houses water village lake boats fishing", camp: "camping tents tent campfire campsite woods", villa: "mansion house pool italian italy tuscany olive luxury", hacienda: "ranch farm cowboy horses cattle desert western",
    pueblo: "desert clay adobe village town houses", oasis: "desert water palms palm village", pivot: "circle circles crop farm round fields desert irrigation", mirrors: "solar power energy sun panels mirrors tower electricity plant", roadstop: "diner food restaurant burger doughnut donut gas station motel giant road stop",
    "s-adobe": "desert clay house home", "s-ark": "boat ship house upside down", "s-circles": "crop circle circles pattern farm field", "s-cottages": "village cottages houses", "s-desert": "mansion villa house pool desert", "s-garden": "garden plants flowers", "s-gate": "arch gate fly through", "s-manor": "mansion manor house garden estate", "s-modern": "mansion villa house pool modern", "s-round": "round ufo saucer house", "s-stacked": "tower house modern", "s-star": "stars telescope observatory", "s-farm": "farm barn tractor animals", "s-ranch": "ranch cows cattle cowboy", "s-cabin": "cabin hut wood forest house", "s-vine": "wine grapes vineyard farm", "s-mill": "windmill mill wind", "s-chapel": "church chapel small white steeple", "s-camp": "camp tents desert", "s-stones": "stonehenge stones circle ancient", "s-pyramid": "pyramid glass modern house"
  };
  /** Shown under the search box: a tap searches for the word. */
  PL.CHIPS = [["Cities", "city"], ["Airports", "airport"], ["Castles", "castle"], ["Mansions", "mansion"], ["Sports", "sport"], ["Theme park", "theme park"], ["Water", "water"], ["Farms", "farm"], ["Fly through", "fly through"]];

  /* ---------------- the list ---------------- */
  const norm = (t) => String(t || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
  const split = (t) => { const s = norm(t); return s ? s.split(" ") : []; };
  const title = (t) => String(t || "").toLowerCase().replace(/(^|[ -])[a-z]/g, (c) => c.toUpperCase());
  const homeOf = (id) => { const H = RJ.homes, m = /^home-(\d+)$/.exec(id); return H && H.places && m ? H.places[+m[1]] : null; };
  let list = null, stamp = "", byId = {};
  function entry(o, words) {
    const W = new Map(), put = (l, w) => l.forEach((t) => { if (!SMALL.has(t) && (W.get(t) || 0) < w) W.set(t, w); });
    if (o.apt && o.apt.kind === "intl") W.set("airport", 8); // the big ones before the little strips
    put(split(words), 7); put(split(o.sub), 3); put(split(o.name), 9);
    o.words = [...W]; o.full = norm(o.name); o.key = o.full.replace(/^the /, ""); o.marker = RJ.V3(o.x, o.y, o.z); byId[o.id] = o; list.push(o);
    return o;
  }
  const SMALL = new Set("a an the of to at in on by and or its it is with from for that i me my we go going fly flying take find where wheres show want near nearest place places location how do get towards toward please under over through".split(" "));
  /** Every place, as { id, name, sub, x, y, z, icon, big, apt?, region?, group? }. Made once, and again when the world adds places. */
  PL.all = function () {
    const A = RJ.atlas, AP = RJ.airports; if (!A) return [];
    A.ensure();
    const ports = AP && AP.all ? AP.all() : [], st = A.list.length + "|" + ports.length + "|" + ((RJ.homes && RJ.homes.places) || []).length;
    if (list && st === stamp) return list;
    list = []; byId = {}; stamp = st;
    const taken = new Set();
    for (const lm of A.list) {
      const d = lm.def, m = lm.marker; if (!d || !m) continue;
      const h = homeOf(lm.id), apt = ports.find((a) => a.name === d.name) || null; if (apt) taken.add(apt);
      entry({ id: lm.id, name: d.name, sub: d.sub || "", x: m.x, y: m.y, z: m.z, icon: d.icon, big: !h, apt, region: d.region || null, r: d.r || 1500 }, (h ? KINDS[h.k] || "" : WORDS[lm.id] || "") + (d.icon === "castle" && !/^est-|talcarra/.test(lm.id) ? " castle palace" : "") + (apt ? (apt.carrier ? " runway land landing" : " " + PORT) : ""));
    }
    for (const a of ports) if (!taken.has(a)) {
      const y = (a.elev != null ? a.elev : Math.max(0, RJ.world.ground(a.x, a.z))) + 60, L = a.runways && a.runways[0] ? Math.round(a.runways[0].len * 3.281 / 100) / 10 : 0;
      entry({ id: "apt-" + a.id, name: a.name, sub: a.kind === "strip" ? "A short strip: land with care" : L ? `Runway ${L.toFixed(1)}k ft long` : "Runway", x: a.x, y, z: a.z, icon: "base", big: true, apt: a, r: 1500 }, PORT + (a.kind === "mil" ? " military army" : ""));
    }
    // the unnamed small homes: one answer for each kind, resolved to the nearest one when asked
    const H = RJ.homes, G = {};
    if (H && H.places && H.kinds) H.places.forEach((p, no) => { const k = H.kinds[p.k]; if (!k || k.name || !k.title || (H.gone && H.gone(no))) return; (G[p.k] = G[p.k] || { k, at: [] }).at.push(p); });
    for (const id in G) { const g = G[id], p = g.at[0]; const e = entry({ id: "kind-" + id, name: title(g.k.title), sub: g.at.length > 1 ? `The nearest of ${g.at.length}` : "", x: p.x, y: p.y + 60, z: p.z, icon: "home", big: false, group: g.at, r: 500 }, KINDS[id] || "house home"); void e; }
    return list;
  };
  PL.byId = (id) => { PL.all(); return byId[id] || null; };
  /** The nearest member of a kind ("Windmill") seen from a point; other places are what they are. */
  PL.at = function (p, from) {
    if (!p || !p.group || !from) return p;
    let b = null, bd = Infinity; for (const q of p.group) { const d = Math.hypot(q.x - from.x, q.z - from.z); if (d < bd) { bd = d; b = q; } }
    return Object.assign({}, p, { x: b.x, y: b.y + 60, z: b.z, marker: RJ.V3(b.x, b.y + 60, b.z) });
  };

  /* ---------------- search ---------------- */
  // edit distance with swapped neighbours as one mistake; gives up beyond max
  function typos(a, b, max) {
    const n = a.length, m = b.length; if (Math.abs(n - m) > max) return max + 1;
    let p2 = null, p = Array.from({ length: m + 1 }, (_, j) => j);
    for (let i = 1; i <= n; i++) {
      const c = [i]; let lo = i;
      for (let j = 1; j <= m; j++) {
        let v = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, p2[j - 2] + 1);
        c[j] = v; if (v < lo) lo = v;
      }
      if (lo > max) return max + 1;
      p2 = p; p = c;
    }
    return p[m];
  }
  function like(t, w) { // how well a typed word fits one of a place's words: 0 … 1
    if (t === w) return 1;
    const n = t.length;
    if (w.startsWith(t)) return n > 2 ? 0.92 : 0.7;
    if (w.length > 3 && t.startsWith(w) && /^(s|es|ed|er|ers|ing)$/.test(t.slice(w.length))) return 0.85; // stadiums, castles
    if (n > 4 && w.includes(t)) return 0.6;
    if (n > 3) {
      const max = n > 6 ? 2 : 1; let e = typos(t, w, max);
      if (e > max && w.length > n) e = typos(t, w.slice(0, n), max); // a mistake in a word that isn't finished yet
      if (e <= max && t[0] === w[0]) return e === 1 ? 0.62 : 0.45;
      if (e === 1 && n > 5) return 0.4;
    }
    return 0;
  }
  /** Best matches for what was typed, best first. from: { x, z } to rank equals by distance. Nothing typed: the nearest places. */
  PL.search = function (text, from, max) {
    const all = PL.all(), far = (p) => (from ? Math.hypot(p.x - from.x, p.z - from.z) : 0), n = max || 40;
    let q = split(text); const q1 = q.filter((t) => !SMALL.has(t)); if (q1.length) q = q1;
    const at = (p) => PL.at(p, from), raw = norm(text);
    if (!q.length) return all.filter((p) => !p.group).map((p) => [p, far(p)]).sort((a, b) => a[1] - b[1]).slice(0, n).map((e) => e[0]);
    const whole = q.join(" "), out = [];
    for (const p0 of all) {
      let s = 0, hit = 0;
      for (const t of q) { let b = 0; for (const [w, k] of p0.words) { const v = like(t, w) * k; if (v > b) b = v; } if (b > 1.5) { hit++; s += b; } }
      if (!hit) continue;
      const p = at(p0); s /= q.length;
      if (p.full === raw || p.key === raw) s += 20; else if (p.key === whole) s += 12; else if (p.key.startsWith(whole)) s += 3; else if (p.key.includes(whole)) s += 2;
      if (p.group) s -= 2; // a place with a name of its own before "the nearest farm"
      out.push([p, hit, s + (p.big ? 0.8 : 0) - Math.min(1, far(p) / 80000) * 0.7]);
    }
    // places that fit every word come first; the rest only when nothing does
    const most = out.reduce((m, e) => Math.max(m, e[1]), 0);
    const keep = out.filter((e) => e[1] === most).sort((a, b) => b[2] - a[2]), top = keep.length ? keep[0][2] : 0;
    return keep.filter((e) => e[2] > top * 0.34).slice(0, n).map((e) => e[0]);
  };

  /** Make a place the destination: an airport also brings up its landing guidance. */
  PL.go = function (p) {
    if (!p || !RJ.nav) return;
    if (p.apt && RJ.airports) RJ.airports.select(p.apt);
    else { if (RJ.airports) RJ.airports.sel = null; RJ.nav.setWaypoint(p.x, p.z, p.name, { y: p.y, id: p.id, r: p.r }); }
  };

  /* The Hidden Leaf Village stands on its own island and never joined the atlas, so it was missing from the map. */
  if (RJ.lifekit && RJ.lifekit.start) RJ.lifekit.start(() => {
    const A = RJ.atlas, v = RJ.village && RJ.village.siteFor && RJ.village.siteFor(); if (!A || !v || A.byId.leaf) return;
    const d = { id: "leaf", name: "Hidden Leaf Village", sub: "A great village behind its gate, on an island of its own", icon: "pagoda", r: 5200, xp: 400, region: "leaf" };
    if (!A.DEFS.some((q) => q.id === "leaf")) A.DEFS.push(d);
    const lm = { id: "leaf", def: d, group: null, s: { x: v.x, z: v.z }, marker: RJ.V3(v.x, 700, v.z) }; A.list.push(lm); A.byId.leaf = lm;
  });

  /* ---------------- the search box on the map ---------------- */
  const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  /** host: the map. api: { from() → {x,z}, pick(place), hover(place|null), found(list|null), done() } */
  PL.mount = function (host, api) {
    const el = document.createElement("div"); el.className = "map-find";
    el.innerHTML = '<div class="mf-box"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/></svg>' +
      '<input id="map-q" type="text" inputmode="search" enterkeyhint="go" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Search places" placeholder="Search: stadium, castle, volcano…">' +
      '<button class="mf-x" type="button" aria-label="Clear the search" hidden>×</button></div>' +
      `<div class="mf-chips">${PL.CHIPS.map(([n, q]) => `<button type="button" class="chip" data-q="${q}">${n}</button>`).join("")}</div>` +
      '<div class="mf-head"></div><div class="mf-list" role="listbox" aria-label="Places"></div>';
    host.appendChild(el);
    const q = el.querySelector("input"), box = el.querySelector(".mf-list"), head = el.querySelector(".mf-head"), x = el.querySelector(".mf-x");
    let res = [], sel = -1, shown = "";
    const mark = () => { box.querySelectorAll(".mf-it").forEach((b, i) => { b.classList.toggle("sel", i === sel); if (i === sel) b.scrollIntoView({ block: "nearest" }); }); api.hover(res[sel] || null); };
    function render(keep) {
      const f = api.from(), t = q.value.trim(); res = PL.search(t, f, t ? 30 : 12); if (!keep) sel = t && res.length ? 0 : -1; x.hidden = !t;
      head.textContent = t ? (res.length ? `${res.length} ${res.length === 1 ? "place" : "places"}` : "Nothing found. Try another word, like castle, city or lake.") : "Closest to you";
      box.innerHTML = res.map((p, i) => { const d = f ? Math.hypot(p.x - f.x, p.z - f.z) : 0, a = f ? Math.atan2(p.x - f.x, -(p.z - f.z)) / RJ.DEG : 0;
        return `<button type="button" class="mf-it" role="option" data-i="${i}"><span class="ic">${RJ.ui && RJ.ui.icon ? RJ.ui.icon(p.icon) : ""}</span><span class="tx"><b>${esc(p.name)}</b><i>${esc(p.sub)}</i></span>${f ? `<span class="ds">${RJ.distTxt(d)}<svg viewBox="0 0 24 24" style="transform:rotate(${Math.round(a)}deg)"><path d="M12 3l6 16-6-4-6 4z"/></svg></span>` : ""}</button>`; }).join("");
      shown = t; api.found(t ? res : null); mark();
    }
    const pick = (i) => { const p = res[i]; if (!p) return; sel = i; mark(); el.classList.remove("open"); q.blur(); api.pick(p); };
    q.addEventListener("input", () => { el.classList.add("open"); box.scrollTop = 0; render(); });
    q.addEventListener("focus", () => { el.classList.add("open"); if (RJ.input) RJ.input.keys.clear(); /* a key held while clicking here would stay down */ });
    // what is typed here never reaches the flight controls
    for (const e of ["keydown", "keyup", "keypress"]) q.addEventListener(e, (ev) => {
      ev.stopPropagation(); if (e !== "keydown") return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (res.length) { sel = (sel + (ev.key === "ArrowDown" ? 1 : -1) + res.length) % res.length; mark(); } }
      else if (ev.key === "Enter") { ev.preventDefault(); if (shown !== q.value.trim()) render(); if (sel < 0 && !q.value.trim()) return; pick(Math.max(0, sel)); }
      else if (ev.key === "Escape") { ev.preventDefault(); if (q.value) { q.value = ""; render(); } else { q.blur(); el.classList.remove("open"); } }
    });
    x.addEventListener("click", () => { q.value = ""; render(); q.focus(); });
    el.querySelector(".mf-chips").addEventListener("click", (e) => { const b = e.target.closest("[data-q]"); if (!b) return; q.value = b.dataset.q; el.classList.add("open"); box.scrollTop = 0; render(); });
    box.addEventListener("click", (e) => { const b = e.target.closest("[data-i]"); if (b) pick(+b.dataset.i); });
    box.addEventListener("pointerover", (e) => { const b = e.target.closest("[data-i]"); api.hover(b ? res[+b.dataset.i] : res[sel] || null); });
    box.addEventListener("pointerleave", () => api.hover(res[sel] || null));
    for (const e of ["wheel", "pointerdown"]) el.addEventListener(e, (ev) => ev.stopPropagation(), { passive: true });
    return { el, focus() { q.focus(); q.select(); }, open() { render(); }, typing: () => document.activeElement === q };
  };
})(window.RJ);
