/* Jet City — expanded roster.
 * New real aircraft flown on downloaded airframes (Sketchfab, CC BY 4.0; credits in assets/CREDITS-A.md, on the
 * main menu and in the hangar), better airframes for jets that were procedural, and the categories they sit in.
 * Every glTF airframe is fitted to a simple procedural stand-in built here to its real length, span and engine
 * layout; the stand-in shows only while the model loads (or if it fails), and sets where the exhaust plumes start.
 * The fictional sixth-generation interpretations and Jet City originals are in js/future-jets.js. */
(function (RJ) {
  "use strict";
  const P = RJ.acParts, B = RJ.AC_BUILDERS, A = RJ.AIRCRAFT, Mo = RJ.models;
  const { lathe, plate, fin, finPair, blob, moving, engine, cockpit, tips, pair, propeller } = P;

  /* ---------- stand-in airframe ----------
   * o: L length, S span, r fuselage radius, wz wing centre (0 nose .. 1 tail), c0 / ct root / tip chord, sw LE sweep
   * (tan), tail "single" | "twin" | "none", fh fin height, canard, eng [[x, y], ...] nozzle centres, er nozzle radius */
  B.std = (g, M, o) => {
    const L = o.L, hl = L / 2, r = o.r || L * 0.055, hs = o.S / 2;
    lathe(g, [[-hl, 0], [-hl + L * 0.07, r * 0.42], [-hl + L * 0.22, r * 0.85], [-hl + L * 0.42, r], [hl - L * 0.14, r * 0.96], [hl - L * 0.02, r * 0.86]], M.body, { sx: o.sx || 1.25, sy: o.sy || 0.85, segs: 18 });
    blob(g, r * 0.42, r * 0.5, L * 0.065, 0, r * 0.72, -hl + L * (o.cz || 0.22), M.glass);
    const c0 = o.c0 || L * 0.32, ct = o.ct != null ? o.ct : c0 * 0.28, sw = o.sw != null ? o.sw : 0.75;
    const wz = -hl + L * (o.wz || 0.58), rLE = wz - c0 / 2, tLE = rLE + (hs - r) * sw;
    plate(g, [[r * 0.8, rLE], [hs, tLE], [hs, tLE + ct], [r * 0.8, rLE + c0]], o.wt || 0.14, M.body, { y: o.wy || 0, dihedral: o.dih || 0 });
    const fh = o.fh || L * 0.17, fz = hl - L * 0.17;
    if (!o.delta && o.tail !== "none") {
      const sh = o.sh || hs * 0.42, sc = o.sc || L * 0.12;
      const pz = hl - L * 0.08;
      moving(g, [[r * 0.6, pz - sc * 0.45], [sh, pz + sc * 0.05], [sh, pz + sc * 0.4], [r * 0.6, pz + sc * 0.55]], 0.1, M.body, pz, { y: o.sy0 || 0 });
    }
    const cz0 = -hl + L * 0.3;
    if (o.canard) moving(g, [[r * 0.6, cz0 - L * 0.03], [r + hs * 0.22, cz0 + L * 0.01], [r + hs * 0.22, cz0 + L * 0.035], [r * 0.6, cz0 + L * 0.04]], 0.08, M.body, cz0, { y: r * 0.2, canard: true });
    const finPts = [[fz - L * 0.08, 0], [fz + L * 0.04, fh], [fz + L * 0.1, fh], [fz + L * 0.12, 0]];
    if (o.tail === "twin") finPair(g, finPts, M.trim, o.fx || r * 0.9, o.cant || 0.3, { y: r * 0.4 });
    else if (o.tail !== "none") fin(g, finPts, M.trim, { thick: 0.16, y: r * 0.5 });
    const er = o.er || r * 0.55;
    for (const [x, y] of o.eng || [[0, 0]]) engine(g, M, er, x, y, hl - 0.05, o.engOpts || {});
    if (o.prop) propeller(g, M, -hl - 0.1, o.prop, 4);
    cockpit(g, r * 0.75, -hl + L * (o.cz || 0.22));
    tips(g, hs, o.wy || 0, tLE + ct * 0.5);
  };

  /* ---------- categories ---------- */
  const CAT = RJ.CATEGORIES, at = CAT.findIndex((c) => c[0] === "historic") + 1;
  CAT.splice(at, 0, ["eastern", "Russian and Chinese fighters"], ["europe", "European fighters"], ["coldwar", "Cold War icons and interceptors"]);
  if (A.su57) A.su57.cat = "eastern";

  const GUN = {
    gsh30: { name: "GSh-30-1 30 mm", rate: 25, dmg: 12, heat: 0.016, spread: 0.0025, speed: 870 },
    gsh23: { name: "GSh-23L 23 mm", rate: 55, dmg: 7, heat: 0.012, spread: 0.003, speed: 930 },
    gsh623: { name: "GSh-6-23 23 mm", rate: 95, dmg: 6.5, heat: 0.012, spread: 0.003, speed: 900 },
    bk27: { name: "Mauser BK-27 27 mm", rate: 28, dmg: 10, heat: 0.014, spread: 0.0022, speed: 1025 },
    defa: { name: "DEFA 554 30 mm", rate: 30, dmg: 11, heat: 0.014, spread: 0.0026, speed: 800 },
    giat: { name: "GIAT 30M791 30 mm", rate: 40, dmg: 11, heat: 0.015, spread: 0.0024, speed: 1025 },
    aden: { name: "2× ADEN 30 mm", rate: 40, dmg: 10, heat: 0.015, spread: 0.003, speed: 790 },
    m61: { name: "M61 Vulcan 20 mm", rate: 100, dmg: 6, heat: 0.0085, spread: 0.0022, speed: 1050 },
    gsh301j: { name: "GSh-301 30 mm", rate: 25, dmg: 12, heat: 0.016, spread: 0.0025, speed: 870 },
    t23: { name: "Type 23-3 23 mm", rate: 55, dmg: 7, heat: 0.012, spread: 0.003, speed: 930 }
  };
  const jet = (pitch) => ({ type: "jet", pitch });
  const add = (id, o, inertia) => RJ.addAircraft(id, Object.assign({ unlock: { start: true } }, o), inertia);

  /* ---------- Russian and Chinese ---------- */
  add("su27", { name: "Su-27 Flanker", short: "Su-27", cat: "eastern", role: "Heavy air superiority", status: "Active · Russian Aerospace Forces", year: 1985,
    desc: "Huge, long-legged Soviet answer to the F-15 with a wide blended body and tunnelled engines. Holds energy beautifully and carries ten missiles.",
    colors: { body: 0xb9c6d3, trim: 0x6f8aa8, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 21.9, S: 14.7, r: 1.05, wz: 0.58, c0: 7.2, sw: 0.8, tail: "twin", fx: 2.1, cant: 0.05, fh: 3.1, eng: [[1.15, -0.25], [-1.15, -0.25]], er: 0.6 },
    flight: { vmax: 690, ref: 11000, mil: 7.6, ab: 14.5, vstall: 58, gmax: 9, roll: 270, pitch: 36, yaw: 26, ind: 0.65, eng: "jet" },
    hp: 165, stealth: 1, radar: 10000, gun: GUN.gsh30, msl: { n: 10, name: "R-27 + R-73", lock: 1.0, cone: 45, range: 8000 }, flares: 32, sound: jet(0.86) }, 1.1);
  add("mig29", { name: "MiG-29 Fulcrum", short: "MiG-29", cat: "eastern", role: "Lightweight air superiority", status: "Active · many air forces", year: 1983,
    desc: "Compact twin-engine dogfighter with big leading-edge extensions and a helmet-cued R-73: the widest off-boresight seeker cone of the classic fighters.",
    colors: { body: 0x9aa4ac, trim: 0x707b85, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 17.3, S: 11.4, r: 0.9, wz: 0.6, c0: 5.4, sw: 0.75, tail: "twin", fx: 1.5, cant: 0.12, fh: 2.6, eng: [[0.9, -0.2], [-0.9, -0.2]], er: 0.5 },
    flight: { vmax: 680, ref: 11000, mil: 8.0, ab: 14.2, vstall: 60, gmax: 9, roll: 280, pitch: 39, yaw: 28, ind: 0.55, eng: "jet" },
    hp: 125, stealth: 1, radar: 8000, gun: GUN.gsh30, msl: { n: 6, name: "R-27 + R-73", lock: 0.95, cone: 55, range: 6500 }, flares: 30, sound: jet(0.95) }, 0.9);
  add("j20", { name: "J-20 Mighty Dragon", short: "J-20", cat: "eastern", role: "Stealth air superiority", status: "Active · PLA Air Force", year: 2017,
    desc: "Long, canard-delta stealth fighter built for range: lifting chines, all-moving canted fins and a deep internal bay for long-range missiles.",
    colors: { body: 0x5f666e, trim: 0x4a5058, glass: 0x8f7a3a }, build: "std", buildOpts: { L: 20.4, S: 13.0, r: 1.0, wz: 0.62, c0: 8, sw: 0.95, delta: true, canard: true, tail: "twin", fx: 1.6, cant: 0.4, fh: 2.4, eng: [[0.7, -0.05], [-0.7, -0.05]], er: 0.55 },
    flight: { vmax: 620, ref: 11000, mil: 7.8, ab: 13.6, vstall: 58, gmax: 9, roll: 250, pitch: 36, yaw: 24, ind: 0.6, eng: "jet" },
    hp: 140, stealth: 1.5, radar: 12000, gun: null, msl: { n: 6, name: "PL-15 + PL-10", lock: 0.8, cone: 45, range: 9500 }, flares: 30, sound: jet(0.9) }, 1.0);
  add("j10", { name: "J-10S Vigorous Dragon", short: "J-10S", cat: "eastern", role: "Canard-delta multirole · two-seat", status: "Active · PLA Air Force", year: 2006,
    desc: "Single-engine canard delta with a ventral intake: unstable by design and very quick to point. This is the two-seat J-10S.",
    colors: { body: 0xaab4ba, trim: 0x7f8a92, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 16.4, S: 9.8, r: 0.85, wz: 0.64, c0: 6.6, sw: 1.0, delta: true, canard: true, fh: 2.7, eng: [[0, 0]], er: 0.55 },
    flight: { vmax: 640, ref: 11000, mil: 7.0, ab: 13.0, vstall: 60, gmax: 9, roll: 290, pitch: 40, yaw: 27, ind: 0.55, eng: "jet" },
    hp: 115, stealth: 1, radar: 8500, gun: GUN.t23, msl: { n: 6, name: "PL-12 + PL-8", lock: 0.95, cone: 40, range: 7000 }, flares: 30, sound: jet(1.0) }, 0.9);

  /* ---------- European ---------- */
  add("typhoon", { name: "Eurofighter Typhoon", short: "Typhoon", cat: "europe", role: "Agile air superiority", status: "Active · UK, Germany, Italy, Spain", year: 2003,
    desc: "Canard-delta built for climb and turn: enormous thrust for its weight, supercruise, and the long-burning Meteor ramjet missile.",
    colors: { body: 0x8d969e, trim: 0x6f7880, glass: 0x8a6f2c }, build: "std", buildOpts: { L: 15.96, S: 10.95, r: 0.85, wz: 0.66, c0: 7.2, sw: 1.0, delta: true, canard: true, fh: 2.9, eng: [[0.48, -0.35], [-0.48, -0.35]], er: 0.48 },
    flight: { vmax: 640, ref: 11000, mil: 8.6, ab: 15.0, vstall: 56, gmax: 9, roll: 300, pitch: 40, yaw: 28, ind: 0.5, eng: "jet" },
    hp: 135, stealth: 1.1, radar: 11000, gun: GUN.bk27, msl: { n: 8, name: "Meteor + ASRAAM", lock: 0.85, cone: 45, range: 10500 }, flares: 30, sound: jet(1.02) }, 0.85);
  add("rafale", { name: "Dassault Rafale", short: "Rafale", cat: "europe", role: "Omnirole · carrier capable", status: "Active · France and export", year: 2001,
    desc: "Close-coupled canards and a cranked delta give it superb low-speed handling; it lands on carriers and lugs a huge load.",
    colors: { body: 0x7e868d, trim: 0x636b72, glass: 0x8a6f2c }, build: "std", buildOpts: { L: 15.27, S: 10.9, r: 0.82, wz: 0.66, c0: 6.8, sw: 0.95, delta: true, canard: true, fh: 2.6, eng: [[0.45, -0.3], [-0.45, -0.3]], er: 0.46 },
    flight: { vmax: 590, ref: 11000, mil: 7.8, ab: 13.8, vstall: 50, gmax: 9, roll: 290, pitch: 41, yaw: 29, ind: 0.5, eng: "jet" },
    hp: 135, stealth: 1.1, radar: 10000, gun: GUN.giat, msl: { n: 6, name: "MICA + Meteor", lock: 0.85, cone: 45, range: 9500 }, flares: 32, sound: jet(1.0) }, 0.85);
  add("gripen", { name: "Saab JAS 39 Gripen", short: "Gripen", cat: "europe", role: "Light multirole", status: "Active · Sweden and export", year: 1996,
    desc: "Small, cheap to run and built to fly from roads: canard delta, short take-off and landing, and the snappiest roll of the European jets.",
    colors: { body: 0x9aa3aa, trim: 0x7c858c, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 14.1, S: 8.4, r: 0.75, wz: 0.66, c0: 5.6, sw: 0.95, delta: true, canard: true, fh: 2.5, eng: [[0, 0]], er: 0.48 },
    flight: { vmax: 600, ref: 11000, mil: 7.0, ab: 12.6, vstall: 52, gmax: 9, roll: 305, pitch: 40, yaw: 28, ind: 0.45, eng: "jet" },
    hp: 105, stealth: 1.1, radar: 9000, gun: GUN.bk27, msl: { n: 6, name: "IRIS-T + Meteor", lock: 0.85, cone: 45, range: 9000 }, flares: 30, sound: jet(1.08) }, 0.8);
  add("m2000", { name: "Mirage 2000-5", short: "M2000", cat: "europe", role: "Delta-wing interceptor", status: "Active · France and export", year: 1984,
    desc: "Pure tailless delta with fly-by-wire: fast, high-flying and a sharp turner that bleeds speed quickly in a hard pull.",
    colors: { body: 0x8f9ba7, trim: 0x6c7b8a, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 14.36, S: 9.13, r: 0.8, wz: 0.66, c0: 7.4, sw: 1.25, delta: true, fh: 3.0, eng: [[0, 0]], er: 0.52 },
    flight: { vmax: 680, ref: 11000, mil: 6.8, ab: 12.6, vstall: 62, gmax: 9, roll: 270, pitch: 38, yaw: 26, ind: 0.55, eng: "jet" },
    hp: 115, stealth: 1, radar: 8500, gun: GUN.defa, msl: { n: 4, name: "MICA + Magic II", lock: 0.95, cone: 40, range: 7000 }, flares: 30, sound: jet(1.0) }, 0.9);

  /* ---------- Cold War icons and interceptors ---------- */
  add("mig21", { name: "MiG-21 Fishbed", short: "MiG-21", cat: "coldwar", role: "Point-defence interceptor", status: "Retired from most air forces", year: 1959,
    desc: "The most-produced supersonic jet ever: a tailed delta with a shock-cone nose. Light, fast in a straight line, and twitchy at the edges.",
    colors: { body: 0xc3c8cc, trim: 0x8f979d, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 14.5, S: 7.15, r: 0.65, wz: 0.6, c0: 5.0, sw: 1.2, tail: "single", fh: 2.6, eng: [[0, 0]], er: 0.45 },
    flight: { vmax: 615, ref: 11000, mil: 6.2, ab: 11.5, vstall: 76, gmax: 7, roll: 230, pitch: 30, yaw: 22, ind: 0.65, eng: "jet" },
    hp: 90, stealth: 1, radar: 4500, gun: GUN.gsh23, msl: { n: 2, name: "R-60 + R-3S", lock: 1.4, cone: 25, range: 3500 }, flares: 18, sound: jet(1.05) }, 0.9);
  add("f104", { name: "F-104 Starfighter", short: "F-104", cat: "coldwar", role: "Mach 2 interceptor", status: "Retired · 2004", year: 1958,
    desc: "“The missile with a man in it”: tiny razor-thin wings, a T-tail and one big engine. Blistering climb and roll, a wide turning circle and a high landing speed.",
    colors: { body: 0xb7bcc0, trim: 0x8a9095, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 16.7, S: 6.4, r: 0.68, wz: 0.55, c0: 2.9, ct: 1.6, sw: 0.1, tail: "single", fh: 3.2, eng: [[0, 0]], er: 0.5 },
    flight: { vmax: 620, ref: 11000, mil: 6.8, ab: 12.2, vstall: 86, gmax: 7.3, roll: 300, pitch: 26, yaw: 20, ind: 0.7, eng: "jet" },
    hp: 95, stealth: 1, radar: 5000, gun: GUN.m61, msl: { n: 2, name: "AIM-9B", lock: 1.5, cone: 22, range: 3200 }, flares: 18, sound: jet(1.1) }, 0.95);
  add("lightning", { name: "English Electric Lightning F.6", short: "Lightning", cat: "coldwar", role: "Supersonic interceptor", status: "Retired · RAF 1988", year: 1960,
    desc: "Two engines stacked one above the other behind a nose intake: a rocket-like climb to 36,000 ft in under three minutes, and very little fuel.",
    colors: { body: 0x8f978b, trim: 0x5f6b55, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 16.8, S: 10.6, r: 0.8, wz: 0.62, c0: 5.4, ct: 2.4, sw: 1.1, tail: "single", fh: 3.2, eng: [[0, 0.35], [0, -0.45]], er: 0.42 },
    flight: { vmax: 640, ref: 11000, mil: 9.2, ab: 16.2, vstall: 70, gmax: 7, roll: 210, pitch: 32, yaw: 22, ind: 0.65, eng: "jet" },
    hp: 115, stealth: 1, radar: 6000, gun: GUN.aden, msl: { n: 2, name: "Red Top", lock: 1.3, cone: 30, range: 5000 }, flares: 16, sound: jet(0.95) }, 1.0);
  add("mig31", { name: "MiG-31 Foxhound", short: "MiG-31", cat: "coldwar", role: "Long-range Mach 2.8 interceptor", status: "Active · Russian Aerospace Forces", year: 1981,
    desc: "Built to chase down cruise missiles and SR-71s: enormous engines, a phased-array radar and the 160 km R-33. Fast and stable, not a dogfighter.",
    colors: { body: 0x9aa0a6, trim: 0x70767c, glass: 0x5d6f80 }, build: "std", buildOpts: { L: 22.7, S: 13.5, r: 1.1, wz: 0.6, c0: 6.6, sw: 0.75, tail: "twin", fx: 2.0, cant: 0.1, fh: 3.0, eng: [[0.85, -0.1], [-0.85, -0.1]], er: 0.65 },
    flight: { vmax: 830, ref: 17500, mil: 7.0, ab: 15.0, vstall: 80, gmax: 5, roll: 150, pitch: 22, yaw: 14, ind: 0.9, eng: "jet" },
    hp: 200, stealth: 1, radar: 16000, gun: GUN.gsh623, msl: { n: 4, name: "R-33", lock: 1.3, cone: 40, range: 14000, speed: 1300 }, flares: 30, sound: jet(0.78) }, 1.7);

  /* ---------- bombers and experimental ---------- */
  add("tu160", { name: "Tu-160 Blackjack", short: "Tu-160", cat: "bomber", role: "Supersonic swing-wing bomber", status: "Active · Russian Aerospace Forces", year: 1987,
    desc: "The heaviest combat aircraft ever flown and the largest swing-wing: four afterburning engines, Mach 2 at altitude and the nickname “White Swan”.",
    colors: { body: 0xeef0f0, trim: 0xc9cdd0, glass: 0x1a2430 }, build: "std", buildOpts: { L: 54.1, S: 35.6, r: 2.4, wz: 0.55, c0: 14, ct: 3.5, sw: 0.55, tail: "single", fh: 9, eng: [[2.0, -1.6], [3.4, -1.6], [-2.0, -1.6], [-3.4, -1.6]], er: 0.75 },
    flight: { vmax: 615, ref: 12000, mil: 5.0, ab: 9.6, vstall: 80, gmax: 2.5, roll: 50, pitch: 9, yaw: 7, ind: 1.5, eng: "jet" },
    hp: 500, stealth: 1, radar: 9000, gun: null, msl: { n: 4, name: "Defensive missiles (fictional)", lock: 1.2, cone: 180, range: 6000 }, flares: 80, bombs: 24, sound: jet(0.6) }, 4.0);
  add("vulcan", { name: "Avro Vulcan B.2", short: "Vulcan", cat: "bomber", role: "Delta-wing V-bomber", status: "Retired · RAF 1984", year: 1960,
    desc: "Britain's huge delta nuclear bomber, famous for its howl and for being rolled at air shows. Surprisingly nimble for its size.",
    colors: { body: 0x6e7560, trim: 0x8e8f8a, glass: 0x1a2430 }, build: "std", buildOpts: { L: 29.6, S: 33.8, r: 1.6, wz: 0.55, c0: 20, ct: 3, sw: 0.95, delta: true, fh: 5.5, eng: [[1.3, -0.2], [2.4, -0.2], [-1.3, -0.2], [-2.4, -0.2]], er: 0.5 },
    flight: { vmax: 285, ref: 12000, mil: 4.6, ab: 0, vstall: 55, gmax: 3, roll: 70, pitch: 12, yaw: 9, ind: 1.4, eng: "jet" },
    hp: 400, stealth: 1, radar: 7000, gun: null, msl: { n: 0 }, flares: 60, bombs: 21, sound: { type: "heavy", pitch: 0.85 } }, 3.4);
  add("su47", { name: "Su-47 Berkut", short: "Su-47", cat: "recon", role: "Forward-swept-wing demonstrator", status: "Prototype · 1 built", year: 1997,
    desc: "Experimental fighter with wings swept forward: the airflow stays on the ailerons far past the normal stall, so it keeps rolling at angles that leave others helpless. The prototype was unarmed; this loadout is fictional.",
    colors: { body: 0x2a2d31, trim: 0x1c1e21, glass: 0x3a4652 }, build: "std", buildOpts: { L: 22.6, S: 15.2, r: 1.05, wz: 0.58, c0: 6.5, sw: -0.55, canard: true, tail: "twin", fx: 1.9, cant: 0.05, fh: 3.0, eng: [[1.0, -0.2], [-1.0, -0.2]], er: 0.62 },
    flight: { vmax: 500, ref: 11000, mil: 9.0, ab: 15.0, vstall: 48, gmax: 9, roll: 270, pitch: 42, yaw: 30, ind: 0.55, eng: "jet", tvc: true },
    hp: 140, stealth: 1, radar: 9000, gun: GUN.gsh30, msl: { n: 6, name: "Missiles (fictional loadout)", lock: 0.95, cone: 45, range: 7500 }, flares: 30, sound: jet(0.88) }, 1.05);
  const CHAR = { su27: 0.2, mig29: 0.25, j20: 0.1, j10: 0.15, typhoon: 0.05, rafale: 0.05, gripen: 0.08, m2000: 0.3, mig21: 0.7, f104: 0.9, lightning: 0.55, mig31: 0.6, su47: 0.05 };
  for (const id in CHAR) A[id].flight.depart = CHAR[id];

  /* ---------- order: new jets sit next to their peers ---------- */
  const O = RJ.AIRCRAFT_ORDER, move = (id, after) => { const i = O.indexOf(id); if (i >= 0) O.splice(i, 1); O.splice(O.indexOf(after) + 1, 0, id); };
  move("tu160", "b1b"); move("vulcan", "b52"); move("su47", "x15");

  /* ---------- airframes (Sketchfab, CC BY 4.0) ---------- */
  const SF = "assets/aircraft/", R = Math.PI, H = Math.PI / 2;
  const reg = (id, o) => Mo.register(id, Object.assign({ url: SF + id + ".glb" }, o));
  // jets that were procedural, or whose file was replaced
  reg("f15c", { rotY: R, dropGear: true, credit: "F-15 Eagle by RaduCarstean (CC BY 4.0)" });
  reg("f15ex", { dx: 1.05, jets: [[0.61, 0.86, 7.05, 0.42]], quat: [-0.0382, 0.9652, -0.1752, 0.1902], dropGear: true, credit: "McDonnell Douglas F-15E Strike Eagle by Spark_Customs (CC BY 4.0)" });
  reg("fa18e", { rotY: H, dropGear: true, credit: "Boeing F/A-18E/F Super Hornet by andertan (CC BY 4.0)" });
  reg("ea18g", { rotY: H, dropGear: true, credit: "F/A-18E + EA-18G Growler by Rhine_Lab_Muelsyse (CC BY 4.0)" });
  reg("f4", { rotY: H, dropGear: true, hideProc: ["metal"], credit: "McDonnell Douglas F-4 Phantom II by andertan (CC BY 4.0)" });
  reg("p51", { rotY: R, dropGear: true, surf: { elev: true, prop: { z: 0.075, r: 0.034 } }, credit: "P-51 (Low Poly) by Din-Gabisi (CC BY 4.0)" });
  reg("b1b", { rotY: 0, dropGear: true, jets: [[2.88, -0.35, 10.6, 0.5], [4.4, -0.35, 10.6, 0.5]], surf: { elev: true, sweep: { x: 0.25, rad: 0.9 } }, credit: "Rockwell B-1B Lancer by MirzaArrafiERV_45 (CC BY 4.0)" });
  // new jets
  reg("su27", { rotY: H, dropGear: true, credit: "Sukhoi Su-27 Flanker by andertan (CC BY 4.0)" });
  reg("mig29", { rotY: -H, dropGear: true, credit: "MiG-29 Fulcrum Fighter Jet by Carlos.Maciel (CC BY 4.0)" });
  reg("j20", { rotY: R, dropGear: true, surf: { canard: true, stab: false }, credit: "J-20 Mighty Dragon by Chenzoss (CC BY 4.0)" });
  reg("j10", { rotY: 0, dropGear: true, surf: { canard: true, stab: false }, credit: "Chengdu J-10S by MirzaArrafiERV_45 (CC BY 4.0)" });
  reg("typhoon", { rotY: H, dropGear: true, surf: { canard: true, stab: false }, credit: "Eurofighter Typhoon EF-2000 by andertan (CC BY 4.0)" });
  reg("rafale", { rotY: -H, dropGear: true, surf: { canard: true, stab: false }, credit: "Dassault Rafale by andertan (CC BY 4.0)" });
  reg("gripen", { rotY: -H, dropGear: true, surf: { canard: true, stab: false }, credit: "Saab Jas 39 Gripen by urgo (CC BY 4.0)" });
  reg("m2000", { rotY: 0, dropGear: true, surf: { stab: false }, credit: "Ukrainian Mirage 2000-5F by 42manako (CC BY 4.0)" });
  reg("mig21", { rotY: R, dropGear: true, credit: "Croatian MiG-21bis by 42manako (CC BY 4.0)" });
  reg("f104", { rotY: R, dropGear: true, credit: "F-104 Starfighter by Mikhail_Zelenov (CC BY 4.0)" });
  reg("lightning", { quat: [0.0011, -0.8564, 0.0208, 0.5159], dropGear: true, credit: "Lightning by manilov.ap (CC BY 4.0)" });
  reg("mig31", { quat: [0.0022, -0.8538, -0.0203, 0.5203], dropGear: true, credit: "Mig31 by manilov.ap (CC BY 4.0)" });
  reg("tu160", { rotY: R, dropGear: true, surf: { sweep: { x: 0.3, rad: 0.72 } }, credit: "Tupolev TU-160 by ioai25312 (CC BY 4.0)" });
  reg("vulcan", { rotY: 0, dropGear: true, surf: { stab: false }, credit: "Avro698 by manilov.ap (CC BY 4.0)" });
  reg("su47", { rotY: R, dropGear: true, credit: "Sukhoi SU-47 by Rhine_Lab_Muelsyse (CC BY 4.0)" });
  // the YF-12 is the SR-71's interceptor sibling: same airframe family, so it borrows the Blackbird file
  Mo.register("yf12", Object.assign({}, Mo.REG.sr71, { credit: Mo.REG.sr71.credit + " (YF-12 uses the SR-71 airframe)" }));
})(window.RJ);
