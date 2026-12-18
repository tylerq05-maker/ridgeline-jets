# Third-party assets and code (agent A: aircraft, materials, lighting)

| Asset | File(s) | Source | Author | License |
|---|---|---|---|---|
| HDRI "Kloofendal 48d Partly Cloudy (Pure Sky)", 1k .hdr | `assets/env/kloofendal_48d_partly_cloudy_puresky_1k.hdr` | https://polyhaven.com/a/kloofendal_48d_partly_cloudy_puresky (downloaded from https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/kloofendal_48d_partly_cloudy_puresky_1k.hdr) | Greg Zaal (Poly Haven) | CC0 1.0 |
| three.js r128 RGBELoader | `js/vendor/RGBELoader.js` | https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/RGBELoader.js | three.js authors | MIT |
| three.js r128 GLTFLoader | `js/vendor/GLTFLoader.js` | https://cdn.jsdelivr.net/npm/three@0.128.0/examples/js/loaders/GLTFLoader.js | three.js authors | MIT |

## Aircraft models

No third-party aircraft meshes are shipped. All aircraft are procedural (js/aircraft.js).

Checked: NASA 3D Resources (https://github.com/nasa/NASA-3D-Resources, public domain) contains no model of any
aircraft in the game's roster (its only airplane is the X-57 Maxwell). No other source with a clear CC0 / public-domain /
CC-BY license and a reachable download was found for the F-22, F-35, F-16, F/A-18 or B-2. `js/models.js` can swap in a
.glb (place it in `assets/aircraft/`, add a row above, and call `RJ.models.register(id, { url })`).


## Aircraft models (CC BY 4.0, from Sketchfab; textures downscaled to <= 2048 px, F-35 gear-down/rail variants hidden)
- F-22 Raptor — "Lockheed Martin F-22 "Raptor"" by andertan — https://sketchfab.com/3d-models/lockheed-martin-f-22-raptor-7e7b3c372e374dda98e70208d09cfdcf — CC BY 4.0
- Su-57 Felon — "Sukhoi Su-57 "Felon"" by andertan — https://sketchfab.com/3d-models/sukhoi-su-57-felon-09d546b4355c4fa6882ca46e05069bee — CC BY 4.0
- SR-71 — "Sr71" by manilov.ap — https://sketchfab.com/3d-models/sr71-908985d8ec544638bcd661bc315597ad — CC BY 4.0
- B-2 Spirit — "B2 Spirit" by dannzjs — https://sketchfab.com/3d-models/b2-spirit-d1fb2607daa44dde8efcdcd870655262 — CC BY 4.0 (assets/aircraft/b2s.glb, used unmodified; replaces the earlier low-poly B-2 by SIpriv)
- F-35 — "F-35 Lightning II" by CloudHub — https://sketchfab.com/3d-models/f-35-lightning-ii-938c9a60d6894f9090a69e8ea5de2c3d — CC BY 4.0
- F-117 Nighthawk — "F-117 Nighthawk with GBU-12" by Jeyhun1985 — https://sketchfab.com/3d-models/f-117-nighthawk-with-gbu-12-c9a2211f357d48bbb3d1cd0bc790e4c0 — CC BY 4.0
- Blue Angels F/A-18 — "Blue Angels FA/18" by Aidan McTaggart — https://sketchfab.com/3d-models/blue-angels-fa18-af0fde87125844bb947322526a9611fe — CC BY 4.0
- YF-23 — "YF-23 Black Jet Fighter" by Mymeria — https://sketchfab.com/3d-models/yf-23-black-jet-fighter-fc92d4ffd1d7455ebc4f4dcfd9bd7cc9 — CC BY 4.0
- XB-70 — "North American XB-70 Valkyrie" by Muhamad Mirza Arrafi — https://sketchfab.com/3d-models/north-american-xb-70-valkyrie-d33aff9d58f8469cbd1073c60b19f152 — CC BY 4.0
- B-52 — "Boeing B-52 Stratofortress" by hruschak30 — https://sketchfab.com/3d-models/boeing-b-52-stratofortress-44b4fdb01ef640c0ad7c5ba0f9ac30ca — CC BY 4.0
- X-15 — "North American X-15 Plane" by cmoreau — https://sketchfab.com/3d-models/north-american-x-15-plane-bf491206ba844282949734b48b938c53 — CC BY 4.0
- F-16C — "F16-C Falcon" by Carlos.Maciel — https://sketchfab.com/3d-models/f16-c-falcon-4bc2ff75dc584af2afd0aa6bd8b79015 — CC BY 4.0
- A-10 — "A10 Thunderbolt II" by blarg — https://sketchfab.com/3d-models/a10-thunderbolt-ii-77f1687fbdf3413aad9557233bb23ade — CC BY 4.0
- F-14 — "F-14 TOMCAT" by Ryan.Qin — https://sketchfab.com/3d-models/f-14-tomcat-082e08 — CC BY 4.0
- A380 — "Airbus A380 - 841 Lufthansa 100th Year" by Nobilis 2 — https://sketchfab.com/nobilishornet2 — CC BY 4.0

## Weapon models (CC BY-NC-SA 4.0 — non-commercial; adaptations under the same licence)
- "Missile & Bomb Collection - Fighter Jets - Free" by bohmerang — https://sketchfab.com/3d-models/missile-bomb-collection-fighter-jets-free-d203b678424a43568703bf85ba680f47 — CC BY-NC-SA 4.0. Adapted: textures downscaled to <= 512 px (assets/weapons/pack.glb, same licence); split into separate weapons at runtime.
- Fat Man — "Fat Man Bomb" by raphi14 — https://sketchfab.com/3d-models/fat-man-bomb-721603c94a5248db988e2396c65296ad — CC BY 4.0 (textures downscaled)

## Landmarks
- Hidden Leaf Village — "Naruto hiddenly village" by kyrox — https://sketchfab.com/3d-models/naruto-hiddenly-village-bd95c17d67c44756b4fa5097bce9a547 — CC BY 4.0 (fan art of the Naruto setting; texture recompressed)
- Black dragon — "Black Dragon with Idle Animation" by 3DHaupt — https://sketchfab.com/3d-models/black-dragon-with-idle-animation-fb0053a2e59b43868e934c239bf4eb36 — CC BY-NC 4.0 (non-commercial; textures downscaled)

## Surface textures and sky (Poly Haven, CC0 — no attribution required)
- rock_face (cliffs), aerial_grass_rock, aerial_rocks_02, snow_02, aerial_beach_01, concrete_floor_02, aerial_asphalt_01, metal_plate_02, rusty_metal_sheet — https://polyhaven.com (CC0), downscaled to 1K in assets/tex/
- Kloppenheim 05 HDRI — https://polyhaven.com/a/kloppenheim_05 (CC0), downscaled to 1K (assets/tex/sky_clear_1k.hdr)

## Beast Hunt creatures (assets/beasts/, CC BY 4.0, textures downscaled, materials converted and recoloured in-game)
- Cinderhound: "Hell Wolf" by Fubbi (electricToy) — https://sketchfab.com/3d-models/hell-wolf-551f8788eb3f4b09b644ddf9b6f76db8
- Riftmoth: "Animated Flying Fluttering Butterfly Loop" by LasquetiSpice — https://sketchfab.com/3d-models/animated-flying-fluttering-butterfly-loop-80f8d9a6dadc411e89ca366cb0cfb0d9
- Ironback: "Animated 3D Grey Rhino Running Loop" by LasquetiSpice — https://sketchfab.com/3d-models/animated-3d-grey-rhino-running-loop-2345603eec5e4e54a293c39833684525
- Voltgeist: "White Tiger (RIGGED ANIMATED)" by CGJAY1111 — https://sketchfab.com/3d-models/white-tiger-rigged-animated-9dd099d283e54f99b7cbd40b531b1a29
- Mirrorwing: "Animated Dragon Three Motion Loops" by LasquetiSpice — https://sketchfab.com/3d-models/animated-dragon-three-motion-loops-eca98cf6cd084c1596cecf716e110c29
- Hivecrown: "Mantis" by Seyquil (Leyde) — https://sketchfab.com/3d-models/mantis-dd631c02928540f49bab339c6adbd4ff
- Aurelion: "phoenix bird" by NORBERTO-3D — https://sketchfab.com/3d-models/phoenix-bird-844ba0cf144a413ea92c779f18912042
- Tidewyrm: "Leviathan - Normal Material" by oliverwstevens — https://sketchfab.com/3d-models/leviathan-normal-material-531f6c585b194f9bb32f70cf23c8477b (normal maps re-encoded as JPEG, animations resampled)
- Obsidian Titan: "bull walk cycle" by C44t — https://sketchfab.com/3d-models/bull-walk-cycle-d59e56bc90a34bcd826d02798a54ac96 (untextured model; the obsidian and lava look is a shader in js/beasts.js)

## Aircraft models added in the roster expansion (all CC BY 4.0, Sketchfab)
Textures downscaled to <= 2048 px (1024 px for the B-1B, J-10S and F-104), PNG textures without alpha re-encoded as JPEG,
and spec-gloss materials converted to metal-rough so they render on three.js r150+. Geometry is unmodified; landing gear
baked into the files is hidden at runtime and control surfaces are cut out of the mesh at runtime (js/models.js).
- F-15C (assets/aircraft/f15c.glb) — "F-15 Eagle No Textures" by RaduCarstean — https://sketchfab.com/3d-models/f-15-eagle-no-textures-2ccc179201f844fb97ebeefd15183b64
- F-15EX (f15ex.glb) — "McDonnell Douglas F-15E Strike Eagle" by Spark_Customs — https://sketchfab.com/3d-models/mcdonnell-douglas-f-15e-strike-eagle-4b8a5abf87a34373af4b0c8adaf18b11
- F/A-18E (fa18e.glb; replaces the CC BY-NC-SA file) — "Boeing F/A-18E/F Super Hornet" by andertan — https://sketchfab.com/3d-models/boeing-fa-18ef-super-hornet-f71e9fea01e24fea9b1b380161d21d38
- EA-18G (ea18g.glb) — "McDonnell Douglas F/A-18E+Boeing EA-18G Growler" by Rhine_Lab_Muelsyse — https://sketchfab.com/3d-models/d69153c8e91744cab2bad239a2cb5d98
- F-4 (f4.glb) — "McDonnell Douglas F-4 Phantom II" by andertan — https://sketchfab.com/3d-models/1ea38a66a59048529d27b24a570c5e07
- P-51 (p51.glb) — "P-51 (Low Ploy)" by Din-Gabisi — https://sketchfab.com/3d-models/fb4c5b00a7de40a2a8222ec3d049f0e8
- B-1B (b1b.glb) — "Rockwell B-1B Lancer" by MirzaArrafiERV_45 — https://sketchfab.com/3d-models/d32a5cbbd16f4521bdd37e8b4b1c79bc
- Su-27 (su27.glb) — "Sukhoi Su-27 Flanker" by andertan — https://sketchfab.com/3d-models/2541c1dbc6c1499cb7b38b5bf1314750
- MiG-29 (mig29.glb) — "MiG-29 Fulcrum Fighter Jet" by Carlos.Maciel — https://sketchfab.com/3d-models/ec6c1fcfe35f4cc8a638bd85463a34f2
- MiG-21 (mig21.glb) — "Croatian MiG-21bis" by 42manako — https://sketchfab.com/3d-models/d7f418f8941a4b368aaab5cfd5e351ab
- MiG-31 (mig31.glb) — "Mig31" by manilov.ap — https://sketchfab.com/3d-models/61911bc14a1445359e2f1847717b4bb6
- Tu-160 (tu160.glb) — "Tupolev TU-160" by ioai25312 — https://sketchfab.com/3d-models/d3af9e67f8024dcc9b23a3e91d492e40
- J-20 (j20.glb) — "J-20 Mighty Dragon china" by Chenzoss — https://sketchfab.com/3d-models/ca31a24bd7b543c888c203babb3a53e8
- J-10S (j10.glb) — "Chengdu J-10S" by MirzaArrafiERV_45 — https://sketchfab.com/3d-models/aa7c517fbded47439a526cafb78b4618
- Eurofighter Typhoon (typhoon.glb) — "Eurofighter Typhoon EF-2000" by andertan — https://sketchfab.com/3d-models/84c33660f1824d14babc9267967af865
- Rafale (rafale.glb) — "Dassault Rafale" by andertan — https://sketchfab.com/3d-models/fabb8472bc2e413282c80406b13ff1a7
- Gripen (gripen.glb) — "Saab Jas 39 Gripen" by urgo — https://sketchfab.com/3d-models/3c90b2acdf204599b45bf91a09740be9
- Mirage 2000 (m2000.glb) — "Ukrainian Mirage 2000-5F" by 42manako — https://sketchfab.com/3d-models/808fc97e2cc640ea90b8401348e82c5e
- F-104 (f104.glb) — "F-104 Starfighter" by Mikhail_Zelenov — https://sketchfab.com/3d-models/96e60f2f463b4b1c8822079f1b2e21eb
- Lightning (lightning.glb) — "Lightning" by manilov.ap — https://sketchfab.com/3d-models/554c430e2df94023923b1aa12e0a912a
- Vulcan (vulcan.glb) — "Avro698" by manilov.ap — https://sketchfab.com/3d-models/5259b4b3852a4cb4ad4b1745913ed039
- Su-47 (su47.glb) — "Sukhoi SU-47" by Rhine_Lab_Muelsyse — https://sketchfab.com/3d-models/a2fb10b3692649d396f7b2c84452d296
- YF-12 reuses the SR-71 file above.
The sixth-generation interpretations and Jet City originals (js/future-jets.js) are generated in code; no third-party models.

## Hangar ground equipment, crew and scenery (assets/hangar/, all CC BY 4.0, Sketchfab)
Loaded only when the jet picker builds a hangar, shared between copies, and fitted over the code-built props (which
stay as the fallback). Textures downscaled to <= 1024 px (512 px for the crate, barrel and tool cart); the boarding
ladder was decimated from 29k to 17k triangles and the fuel truck from 99k to 21k; the tow tractor's ground plane, the palm set's other four trees and
the worker's fight/death/run clips were removed; the tropical plant's spec-gloss material was converted to metal-rough.
The worker's outfit is recoloured per hangar in a shader at runtime.
- Ground crew — "Mapontes - Animated Worker / Rigged Character" by Marcelo-Apontes — https://sketchfab.com/3d-models/mapontes-animated-worker-rigged-character-41dd5a856d454c8aa5834541971cb87e (walk and idle clips used)
- Tow tractor — "Aircraft_Tug" by Chukk007 — https://sketchfab.com/3d-models/aircraft-tug-ac1c0a974a734864a27fe84dbbcb0de8
- Fuel truck — "Ural ATZ-5-4320 Fuel truck" by Hsu.Pei.Ge — https://sketchfab.com/3d-models/ural-atz-5-4320-fuel-truck-7bc58316824740ab94e9784f17f9f777 (decimated from 99k to 21k triangles)
- Fire truck — "Low Poly Fire Truck" by jg-3d — https://sketchfab.com/3d-models/low-poly-fire-truck-688b7c17a0e54a05b0b2d51a8aee061b
- Power cart — "GPU (Aiport Ground Power Unit)" by omri_ha_muglob — https://sketchfab.com/3d-models/gpu-aiport-ground-power-unit-b18e62dda2e04e97a95312bb6a284f1c
- Tool cart — "[Free] Drawer Tool Cart (Used)" by rprispil — https://sketchfab.com/3d-models/free-drawer-tool-cart-used-da8955e5c8c448e58b013951f48148a0
- Missile trolley — "cart with "R-27ET" A-A soviet missiles" by Tiltow — https://sketchfab.com/3d-models/cart-with-r-27et-a-a-soviet-missiles-fadb1f9ef8cd4425aeada7d918255200
- Boarding ladder — "Mig-31 Boarding Ladder" by guifly — https://sketchfab.com/3d-models/mig-31-boarding-ladder-666a25c52ff9422988a0385fcc251259
- Boarding stairs — "Unmotorised airstairs(less detailed)" by ilikechesburgers131 — https://sketchfab.com/3d-models/unmotorised-airstairsless-detailed-613826c7a684416ab3649cf6fbf8c459
- Crates — "Wooden Crate" by Memorie — https://sketchfab.com/3d-models/wooden-crate-2a3ac54357bb4b92bfbc119111c09fd1
- Barrels — "Barrel" by blackalder — https://sketchfab.com/3d-models/barrel-efc2e72aec0f441692e0e78cb61cfa42
- Palm trees — "Realistic Palm Tree Low Poly" by hamzaunity3d — https://sketchfab.com/3d-models/realistic-palm-tree-low-poly-dc894acc16544bc69630e9a5232cf74c
- Jungle plants — "Tropical Plant" by alint — https://sketchfab.com/3d-models/tropical-plant-3ee280726f1f496e9b2377d43b4cbb2d
- Radar dishes — "Low-Poly Radar Dish" by joe_carrot — https://sketchfab.com/3d-models/low-poly-radar-dish-ed6850e61792430581c8f9851fb7b4c5
- Military trucks — "Ural 4320" by davidbroutian — https://sketchfab.com/3d-models/ural-4320-f953c51a5dbc4a15949f4dcc0905c4e8

## City landmarks (assets/landmarks/, all CC BY 4.0, Sketchfab)
Loaded when the camera comes within ~9-14 km, fitted to the code-built landmark's position and height (its collision,
lights and minimap entry are kept; the code-built version stays as the fallback). Textures <= 2048 px; the Golden Gate
was decimated from 160k to 50k triangles. The Golden Gate file draws its towers taller
than the real proportions, so it is scaled separately in length (tower to tower = 1,280 m) and height (227 m).
- Statue of Liberty — "Statue Of Liberty" by gravityjack — https://sketchfab.com/3d-models/statue-of-liberty-84094e8d5e724b5c882cf576ca12e44e
- Brooklyn Bridge — "Brooklyn Bridge" by krprom — https://sketchfab.com/3d-models/brooklyn-bridge-a1ea746e42d6499080d73db514848d6b
- Empire State Building — "Empire State Building" by augustgamer1808 — https://sketchfab.com/3d-models/empire-state-building-1861035217f44bd4aab593aa73d85106
- Chrysler Building — "Chrysler Building" by augustgamer1808 — https://sketchfab.com/3d-models/chrysler-building-82832cf291434b37b1887931da27ae00
- Golden Gate Bridge — "Golden Gate Bridge" by juang3d — https://sketchfab.com/3d-models/golden-gate-bridge-a0ee5a9c285849c0819af5f366be3835
- Transamerica Pyramid — "Transamerica Pyramid" by AlexBurstein — https://sketchfab.com/3d-models/transamerica-pyramid-cb15ad619df74b12a619e584e34116f4
- Burj Khalifa — "Burj Khalifa" by NanoRay — https://sketchfab.com/3d-models/burj-khalifa-5c82941a56cc49a9918effce9d20ca82
- Tokyo Tower — "Tokyo Tower/Japanese Radio Tower" by zebadiahsantos — https://sketchfab.com/3d-models/tokyo-towerjapanese-radio-tower-5eb3686fb3364ffa8f956eabfa388da6
- Not added: the Eiffel Tower (Paris) and Big Ben (London) — neither city is on the game's world map.

## Giant castles (assets/castles/, all CC BY 4.0, Sketchfab)
Nine castles scaled up to 500 m – 1.1 km and placed round the map as landmarks of their own (js/castles-giant.js);
Highkeep is unchanged. Each file was simplified with gltf-transform/meshoptimizer, its normal and roughness maps
dropped, textures re-encoded as WebP at <= 1024 px and geometry quantized; a ~6k-triangle copy (`*_far.glb`) is drawn
at long range. Some are brightened in-game (their albedo is much darker than the terrain's).
- Emberspire Citadel — "Fantasy Castle" by Hawtor Studio — https://sketchfab.com/3d-models/fantasy-castle-1b3756460dde44399fd7b9bb3b78127c (255k → ~98k triangles)
- Silverspire Keep — "Fantastic castle" by lepkarepka — https://sketchfab.com/3d-models/fantastic-castle-08a018e4e7b3486dbec7b0341be3aeb4 (54k triangles)
- Stormspire Pinnacle — "WIP Fantasy Castle" by Thomas Andris — https://sketchfab.com/3d-models/wip-fantasy-castle-367debf3eef749d985109125c8c3da34 (321k → ~117k triangles)
- Ironmoat Bastion — "Medieval Castle" by Uğur Yakışık — https://sketchfab.com/3d-models/medieval-castle-2964776c3847493ba908fd192e071ca3 (64k triangles)
- Hearthvale Hold — "Medieval castle with village" by Iso Game Lab — https://sketchfab.com/3d-models/medieval-castle-with-village-5109b5e46e064790badecedf8f6d2ef6 (50k triangles)
- Tidewatch Sea Keep — "Fantasy Sea Keep" by JesseL — https://sketchfab.com/3d-models/fantasy-sea-keep-daa54937ce844ed390101fa9318843ba (168k → ~95k triangles; the file's sky dome, sea and sand discs removed)
- Rocca Altavetta — "Castle of Rocca Calascio" by 333DDD — https://sketchfab.com/3d-models/castle-of-rocca-calascio-a2c736d016994ca7b90561516ded119a (831k → ~119k triangles)
- Sunring Fortress — "Bellver castle" by 333DDD — https://sketchfab.com/3d-models/bellver-castle-70ef075a31ef44ac97bc1459baee7a18 (541k → 110k triangles)
- Crane Peak Castle — "Japanese Castle" by Zorodroger — https://sketchfab.com/3d-models/japanese-castle-a37d9de4c8dc4f2da25698bb2028b10a (344k → ~90k triangles)
