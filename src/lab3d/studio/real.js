/* BoshPlus 3D Instrument Studio: realistic models (Three.js r147). Loaded by index.html after three.min.js. */
{
const $ = (id) => document.getElementById(id);
const fig = $('fig'), msg = $('msg');
if (!window.THREE || !THREE.OrbitControls) { msg.textContent = 'The 3D library did not load. Check the connection and reload.'; throw new Error('three missing'); }
const T = THREE;
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- renderer ---------- */
let renderer;
try { renderer = new T.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' }); } catch (e) { msg.textContent = 'This device cannot show 3D (WebGL is off).'; throw e; }
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputEncoding = T.sRGBEncoding;
renderer.toneMapping = T.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;
renderer.physicallyCorrectLights = true;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFSoftShadowMap;
fig.prepend(renderer.domElement); { const vg = document.createElement('div'); vg.className = 'vig'; renderer.domElement.after(vg); }
msg.remove();

const scene = new T.Scene();
// The studio backdrop is drawn in the scene (not CSS), so refracting glass and coloured liquid have something to bend and tint.
const backdrop = (top, mid, bottom) => { const t = (() => { const c = document.createElement('canvas'); c.width = 16; c.height = 512; const x = c.getContext('2d'); const gr = x.createLinearGradient(0, 0, 0, 512); gr.addColorStop(0, top); gr.addColorStop(0.55, mid); gr.addColorStop(1, bottom); x.fillStyle = gr; x.fillRect(0, 0, 16, 512); const tx = new T.CanvasTexture(c); tx.encoding = T.sRGBEncoding; return tx; })(); return t; };
const BACK = { chem: backdrop('#3a4290', '#1a2050', '#0b0e24'), phys: backdrop('#40557f', '#1b2740', '#0c121f'), bio: backdrop('#467565', '#1b3a33', '#0b1a17') };
scene.background = BACK.chem;
const camera = new T.PerspectiveCamera(32, 1, 0.01, 100);
const controls = new T.OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = Math.PI * 0.495; controls.minDistance = 0.25;

// Reflections: a school lab room (fluorescent ceiling tubes, a bright window, shelves, a back bench), so glass and steel
// pick up the long strip highlights and soft window light you see in photos of real lab glassware.
const labRoom = () => {
  const s = new T.Scene(), box = new T.BoxGeometry(1, 1, 1);
  const lum = (v, r = 1, g = 1, b = 1) => new T.MeshBasicMaterial({ color: new T.Color(r * v, g * v, b * v), side: T.BackSide });
  const add = (mat, x, y, z, sx, sy, sz) => { const m = new T.Mesh(box, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); s.add(m); return m; };
  add(lum(0.32, 1, 0.98, 0.95), 0, 3, 0, 22, 8, 18); // walls, ceiling, floor
  const face = (v, r, g, b) => new T.MeshBasicMaterial({ color: new T.Color(r * v, g * v, b * v) });
  add(face(0.08, 1, 1, 1), 0, -0.98, 0, 21.8, 0.02, 17.8); // dark floor
  for (let i = 0; i < 4; i++) for (const z of [-4.5, 0.5, 5.5]) add(face(22, 1, 0.98, 0.93), -6 + i * 4, 6.9, z, 0.35, 0.05, 3.6); // ceiling tubes
  add(face(6, 0.86, 0.94, 1.08), -10.9, 3.2, -1, 0.1, 3.4, 9); // window
  for (const z of [-4.4, -1, 2.4]) add(face(0.05, 1, 1, 1), -10.85, 3.2, z, 0.12, 3.5, 0.18); // window bars
  add(face(3.2, 1, 0.92, 0.82), 6, 3, 8.9, 5, 3, 0.1); // warm softbox behind the camera
  for (let i = 0; i < 9; i++) add(face(0.03 + rnd0() * 0.12, 1, 1, 1), -7 + i * 1.8, 1.4 + (i % 3) * 0.9, -8.8, 1.4, 0.7, 0.3); // shelves of bottles
  add(face(0.06, 1, 1, 1), 0, 0, -7.5, 18, 1.8, 2); // back bench
  return s;
};
const rnd0 = (() => { let s = 11; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
const pm = new T.PMREMGenerator(renderer);

scene.environment = pm.fromScene(labRoom(), 0.03).texture;
scene.add(new T.HemisphereLight(0xe8edff, 0x202230, 0.3));
const key = new T.DirectionalLight(0xfff4e6, 2.5);
key.position.set(-2.5, 6, 3.5); key.castShadow = true; key.shadow.mapSize.set(2048, 2048);
Object.assign(key.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.5, far: 20 }); key.shadow.bias = -0.0002; key.shadow.normalBias = 0.015;
scene.add(key, key.target);
const KEYDIR = key.position.clone().normalize();
const rim = new T.DirectionalLight(0xb9c8ff, 1.4); rim.position.set(3.5, 3, -4); scene.add(rim);

/* ---------- procedural textures ---------- */
const canvasTex = (w, h, draw, srgb = true) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new T.CanvasTexture(c); if (srgb) t.encoding = T.sRGBEncoding; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); return t; };
const font = (px, w = 800) => `${w} ${px}px "Nunito Sans", Arial, sans-serif`;
const rnd = (() => { let s = 7; return () => ((s = (s * 16807) % 2147483647) / 2147483647); })();
// Brushed metal: fine streaks along one direction in the roughness channel.
const brushed = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#7a7a7a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { const v = 90 + rnd() * 90; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(rnd() * w, rnd() * h, 40 + rnd() * 220, 1); } }, false);
brushed.wrapS = brushed.wrapT = T.RepeatWrapping;
// Knurling: a fine diamond pattern as a normal map.
const knurl = canvasTex(256, 256, (c, w, h) => { const img = c.createImageData(w, h); for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = Math.sin((x + y) * 0.6), b = Math.sin((x - y) * 0.6); const i = (y * w + x) * 4; img.data[i] = 128 + 80 * a; img.data[i + 1] = 128 + 80 * b; img.data[i + 2] = 255; img.data[i + 3] = 255; } c.putImageData(img, 0, 0); }, false);
knurl.wrapS = knurl.wrapT = T.RepeatWrapping;
// Cast-iron hammer finish: blotchy bumps.
const hammer = canvasTex(256, 256, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); for (let i = 0; i < 900; i++) { const v = 100 + rnd() * 60; c.fillStyle = `rgba(${v},${v},${v},.6)`; c.beginPath(); c.arc(rnd() * w, rnd() * h, 2 + rnd() * 6, 0, 7); c.fill(); } }, false);
hammer.wrapS = hammer.wrapT = T.RepeatWrapping;
// Glass: faint fingerprints and smudges in the roughness channel (mostly 0.02, patches to about 0.12).
const smudge = canvasTex(512, 512, (c, w, h) => { c.fillStyle = 'rgb(5,5,5)'; c.fillRect(0, 0, w, h); for (let i = 0; i < 70; i++) { const x = rnd() * w, y = rnd() * h, r = 6 + rnd() * 36, v = 14 + rnd() * 22; const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, `rgba(${v},${v},${v},.7)`); gr.addColorStop(1, 'rgba(5,5,5,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, 2 * r, 2 * r); } for (let k = 0; k < 7; k++) { const x = rnd() * w, y = rnd() * h, a = rnd() * 3; c.strokeStyle = 'rgba(30,30,30,.45)'; c.lineWidth = 1.2; for (let j = 0; j < 10; j++) { c.beginPath(); c.ellipse(x, y, 3 + j * 1.8, 5 + j * 2.4, a, 0, 7); c.stroke(); } } }, false);
smudge.wrapS = smudge.wrapT = T.RepeatWrapping; smudge.repeat.set(2, 1);
// Steel: hairline scratches and wipe marks (roughness about 0.08, scratches to 0.35).
const scratch = canvasTex(512, 512, (c, w, h) => { c.fillStyle = 'rgb(21,21,21)'; c.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { const x = rnd() * w, y = rnd() * h, r = 20 + rnd() * 70; const gr = c.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, 'rgba(40,40,40,.5)'); gr.addColorStop(1, 'rgba(21,21,21,0)'); c.fillStyle = gr; c.fillRect(x - r, y - r, 2 * r, 2 * r); } for (let i = 0; i < 650; i++) { const x = rnd() * w, y = rnd() * h, a = rnd() * Math.PI, l = 4 + rnd() * 50, v = 45 + rnd() * 50; c.strokeStyle = `rgba(${v},${v},${v},${0.25 + rnd() * 0.5})`; c.lineWidth = 0.4 + rnd() * 0.8; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); c.stroke(); } }, false);
scratch.wrapS = scratch.wrapT = T.RepeatWrapping;
// Bench: epoxy resin with faint mottling.
const benchTex = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#7f7f7f'; c.fillRect(0, 0, w, h); for (let i = 0; i < 4000; i++) { const v = 110 + rnd() * 40; c.fillStyle = `rgba(${v},${v},${v},.25)`; c.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 10, 2 + rnd() * 10); } }, false);
benchTex.wrapS = benchTex.wrapT = T.RepeatWrapping; benchTex.repeat.set(3, 2);

/* ---------- materials ---------- */
const M = {
  glass: (tint = 0xe6f4ee) => new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 1, roughnessMap: smudge, transmission: 1, thickness: 0.03, ior: 1.5, specularIntensity: 1, envMapIntensity: 1.8, attenuationColor: new T.Color(tint), attenuationDistance: 0.35, depthWrite: false }),
  // Liquids are drawn as clear coloured layers (not refracting), so they still show inside refracting glass.
  liquid: (tint, opacity = 0.7) => new T.MeshPhysicalMaterial({ color: tint, metalness: 0, roughness: 0.04, transparent: true, opacity, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 0.9, envMapIntensity: 1.2, depthWrite: false }),
  chrome: () => new T.MeshPhysicalMaterial({ color: 0xeef0f4, metalness: 1, roughness: 1, roughnessMap: scratch, envMapIntensity: 1.6 }),
  satin: () => new T.MeshPhysicalMaterial({ color: 0xe4e7eb, metalness: 1, roughness: 0.24, roughnessMap: brushed, envMapIntensity: 1.8 }),
  knurled: (c = 0xd5d9df, r = 0.32) => new T.MeshPhysicalMaterial({ color: c, metalness: 1, roughness: r, normalMap: knurl, normalScale: new T.Vector2(0.9, 0.9), envMapIntensity: 1.6 }),
  castIron: (c = 0x2f3644) => new T.MeshPhysicalMaterial({ color: c, metalness: 0.5, roughness: 0.55, bumpMap: hammer, bumpScale: 0.004, clearcoat: 0.4, clearcoatRoughness: 0.4 }),
  enamel: (c) => new T.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 1, clearcoatRoughnessMap: scratch }),
  plastic: (c, r = 0.42) => new T.MeshPhysicalMaterial({ color: c, metalness: 0, roughness: r, clearcoat: 0.3, clearcoatRoughness: 0.5 }),
  rubber: (c) => new T.MeshStandardMaterial({ color: c, metalness: 0, roughness: 0.92 }),
  brass: () => new T.MeshPhysicalMaterial({ color: 0xe0b866, metalness: 1, roughness: 0.22, roughnessMap: brushed, envMapIntensity: 1.6 }),
  ceramic: () => new T.MeshPhysicalMaterial({ color: 0xf2f1ec, metalness: 0, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 1, clearcoatRoughnessMap: smudge }),
  print: (tex) => new T.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.6, metalness: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 })
};
const mesh = (geo, mat, parent, x = 0, y = 0, z = 0, shadow = true) => { const m = new T.Mesh(geo, mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; if (parent) parent.add(m); return m; };
const V2 = (x, y) => new T.Vector2(x, y);
const lathe = (pts, seg = 96) => new T.LatheGeometry(pts.map(([r, y]) => V2(r, y)), seg);
const cyl = (r1, r2, h, seg = 64, open = false, ts = 0, tl = Math.PI * 2) => new T.CylinderGeometry(r1, r2, h, seg, 1, open, ts, tl);
const rrect = (w, h, r, x = 0, y = 0) => { const s = new T.Shape(); s.moveTo(x - w / 2 + r, y - h / 2); s.lineTo(x + w / 2 - r, y - h / 2); s.quadraticCurveTo(x + w / 2, y - h / 2, x + w / 2, y - h / 2 + r); s.lineTo(x + w / 2, y + h / 2 - r); s.quadraticCurveTo(x + w / 2, y + h / 2, x + w / 2 - r, y + h / 2); s.lineTo(x - w / 2 + r, y + h / 2); s.quadraticCurveTo(x - w / 2, y + h / 2, x - w / 2, y + h / 2 - r); s.lineTo(x - w / 2, y - h / 2 + r); s.quadraticCurveTo(x - w / 2, y - h / 2, x - w / 2 + r, y - h / 2); return s; };
const extrude = (shape, depth, bevel = 0.006, segs = 3) => { const g = new T.ExtrudeGeometry(shape, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: segs, curveSegments: 24 }); g.translate(0, 0, -depth / 2); return g; };
const slab = (w, h, d, r, bevel) => { const g = extrude(rrect(w, d, r), h, bevel); g.rotateX(-Math.PI / 2); return g; }; // a rounded block lying flat, h tall

/* ---------- the bench ---------- */
const benchMat = new T.MeshPhysicalMaterial({ color: 0xffffff, map: benchTex, roughness: 0.5, roughnessMap: benchTex, metalness: 0, specularIntensity: 0.45, clearcoat: 0.1, clearcoatRoughness: 0.25, envMapIntensity: 0.22 });
const bench = new T.Mesh(new T.BoxGeometry(14, 0.3, 8), benchMat); bench.position.y = -0.15; bench.receiveShadow = true; scene.add(bench);
const epoxy = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#101115'; c.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { const v = 22 + rnd() * 26; c.fillStyle = `rgba(${v},${v},${v + 4},.5)`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2); } });
const epoxyR = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = 'rgb(70,70,70)'; c.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { const x = rnd() * w, y = rnd() * h, r = 60 + rnd() * 200; c.strokeStyle = `rgba(${120 + rnd() * 80},${120 + rnd() * 80},120,.18)`; c.lineWidth = 8 + rnd() * 30; c.beginPath(); c.arc(x, y, r, rnd() * 6, rnd() * 6 + 1.5); c.stroke(); } for (let i = 0; i < 30; i++) { const x = rnd() * w, y = rnd() * h, r = 10 + rnd() * 40; c.fillStyle = 'rgba(30,30,30,.5)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); } }, false);
const wood = canvasTex(2048, 1024, (c, w, h) => { const planks = 6; for (let p = 0; p < planks; p++) { const y0 = (p * h) / planks, ph = h / planks, base = [[142, 92, 52], [126, 80, 44], [150, 100, 58]][p % 3]; c.fillStyle = `rgb(${base})`; c.fillRect(0, y0, w, ph); for (let i = 0; i < 120; i++) { const yy = y0 + rnd() * ph, amp = 2 + rnd() * 6, f = 0.002 + rnd() * 0.006, dk = rnd() * 0.25; c.strokeStyle = `rgba(${base[0] * (0.55 + dk)},${base[1] * (0.5 + dk)},${base[2] * (0.45 + dk)},${0.15 + rnd() * 0.3})`; c.lineWidth = 0.6 + rnd() * 2.5; c.beginPath(); for (let x = 0; x <= w; x += 16) c.lineTo(x, yy + Math.sin(x * f + p) * amp + Math.sin(x * f * 3.1) * amp * 0.3); c.stroke(); } c.fillStyle = 'rgba(40,22,10,.7)'; c.fillRect(0, y0, w, 2); } });
const woodR = canvasTex(1024, 512, (c, w, h) => { c.fillStyle = 'rgb(95,95,95)'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { const v = 80 + rnd() * 60; c.fillStyle = `rgba(${v},${v},${v},.3)`; c.fillRect(rnd() * w, rnd() * h, 30 + rnd() * 200, 1 + rnd() * 2); } }, false);
const lam = canvasTex(1024, 1024, (c, w, h) => { c.fillStyle = '#9aa29e'; c.fillRect(0, 0, w, h); for (let i = 0; i < 16000; i++) { const v = rnd(); c.fillStyle = v < 0.5 ? `rgba(70,76,74,${0.25 + rnd() * 0.4})` : `rgba(210,214,210,${0.25 + rnd() * 0.4})`; c.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2.5, 1 + rnd() * 2.5); } });
for (const t of [epoxy, epoxyR, wood, woodR, lam]) t.wrapS = t.wrapT = T.RepeatWrapping;
epoxy.repeat.set(5, 3); epoxyR.repeat.set(2, 1.2); wood.repeat.set(1.6, 1.2); woodR.repeat.set(3, 3); lam.repeat.set(5, 3);
const BENCH = { chem: { map: epoxy, rough: epoxyR, r: 0.55, cc: 0.35 }, phys: { map: wood, rough: woodR, r: 1.6, cc: 0.12 }, bio: { map: lam, rough: benchTex, r: 0.7, cc: 0.05 } };

/* ---------- instruments ---------- */
const I = {};
const part = (name, info, meshes, at) => ({ name, info, meshes: [].concat(meshes), at });

I.titration = { title: 'Burette and conical flask', lab: 'Chemistry', kind: 'chem', dot: '#ec4899', small: 'Titration',
  desc: 'A Class B 50 cm³ burette of hydrochloric acid clamped over a 250 cm³ conical flask of sodium hydroxide with phenolphthalein. Run the acid in, then single drops, swirling, until the pink just disappears.',
  mistakes: ['Reading the top of the meniscus, or from above or below eye level.', 'Leaving the funnel in the burette while reading.', 'Running acid in fast near the end point and overshooting.'],
  cam: [[1.5, 1.2, 3.6], [0, 0.9, 0]], fit: [[0.02, 0.95, 0], 1.2], hud: 'BURETTE · cm³ DELIVERED',
  build(g) {
    const st = { d: 0, end: 22 + Math.round(Math.random() * 80) * 0.05, stream: false, swirl: 0, drops: [], patch: 0, hang: 0 };
    // Retort stand: hammer-finish cast base, chrome rod, boss head, burette clamp with rubber-lined jaws.
    const base = mesh(slab(1.0, 0.055, 0.58, 0.06, 0.012), M.castIron(), g, -0.55, 0.012, 0);
    const rod = mesh(cyl(0.02, 0.02, 3.8, 48), M.chrome(), g, -0.85, 1.92, 0);
    const boss = mesh(slab(0.11, 0.1, 0.11, 0.02, 0.006), M.castIron(0x2b2f37), g, -0.85, 2.7, 0);
    const screw1 = mesh(cyl(0.026, 0.026, 0.05, 32), M.knurled(0x1d1f24, 0.5), g, -0.85, 2.75, 0.085); screw1.rotation.x = Math.PI / 2;
    const arm = mesh(cyl(0.013, 0.013, 0.7, 32), M.chrome(), g, -0.47, 2.75, 0); arm.rotation.z = Math.PI / 2;
    const prongA = mesh(new T.TorusGeometry(0.06, 0.012, 16, 40, Math.PI * 1.1), M.chrome(), g, -0.02, 2.75, 0); prongA.rotation.set(Math.PI / 2, 0, Math.PI * 0.95);
    const pad = mesh(new T.TorusGeometry(0.055, 0.009, 12, 40, Math.PI * 1.1), M.rubber(0x1b1c20), g, -0.02, 2.75, 0); pad.rotation.copy(prongA.rotation);
    const wing = mesh(new T.BoxGeometry(0.09, 0.012, 0.03), M.chrome(), g, -0.2, 2.79, 0);
    const tile = mesh(slab(0.82, 0.022, 0.82, 0.03, 0.006), M.ceramic(), g, 0.02, 0.006, 0);
    // Burette: one hollow piece of borosilicate glass with a real wall.
    const bur = new T.Group(); g.add(bur);
    const YB = 1.0, YT = 3.56, Y0 = 3.34, PER = 0.0436;
    const tube = mesh(lathe([[0.007, 0.905], [0.03, 0.935], [0.05, YB], [0.05, YT - 0.02], [0.056, YT + 0.005], [0.056, YT + 0.02], [0.046, YT + 0.02], [0.0435, YT], [0.0435, YB + 0.008], [0.025, 0.942], [0.004, 0.91]], 96), M.glass(), bur, 0, 0, 0, false);
    // Acid column and its meniscus (a shallow dish curved up at the glass).
    const acidMat = M.liquid(0xdce8ff, 0.32);
    const acid = mesh(cyl(0.0428, 0.0428, 1, 48), acidMat, bur, 0, 0, 0, false);
    const menisc = mesh(lathe([[0.0005, -0.006], [0.02, -0.0052], [0.035, -0.002], [0.0428, 0.004], [0.0005, 0.004]], 48), acidMat, bur, 0, 0, 0, false);
    // Printed graduations (dark blue enamel) on the front of the tube.
    const gradTex = canvasTex(512, 8192, (c, w, h) => {
      c.clearRect(0, 0, w, h); c.fillStyle = '#16245e'; c.font = font(110, 800); c.textAlign = 'left';
      const span = YT - YB, top = (YT - Y0) / span * h, k = PER / span * h;
      for (let i = 0; i <= 500; i++) { const y = top + i * 0.1 * k; const len = i % 10 === 0 ? 250 : i % 5 === 0 ? 170 : 110; c.fillRect(30, y - 4, len, 8); if (i % 10 === 0) c.fillText(String(i / 10), 300, y + 38); }
      c.save(); c.translate(160, top - 260); c.font = font(70, 800); c.fillText('ml  20°C  B', 0, 0); c.fillText('± 0.05', 60, 80); c.restore();
    });
    const grad = mesh(cyl(0.0504, 0.0504, YT - YB, 48, true, -Math.PI / 4.5, Math.PI / 2.25), M.print(gradTex), bur, 0, (YT + YB) / 2, 0, false);
    // Stopcock: glass barrel, white PTFE plug, blue PTFE key and nut.
    const barrel = mesh(cyl(0.03, 0.03, 0.15, 48), M.glass(), bur, 0, 0.86, 0, false); barrel.rotation.z = Math.PI / 2;
    const plug = mesh(cyl(0.024, 0.026, 0.2, 48), M.plastic(0xf4f4f2, 0.35), bur, 0, 0.86, 0); plug.rotation.z = Math.PI / 2;
    const nut = mesh(cyl(0.032, 0.032, 0.035, 6), M.plastic(0x1f53d6, 0.3), bur, -0.115, 0.86, 0); nut.rotation.z = Math.PI / 2;
    const key = new T.Group(); key.position.set(0.11, 0.86, 0); bur.add(key);
    const keyHub = mesh(cyl(0.034, 0.034, 0.04, 40), M.plastic(0x1f53d6, 0.3), key); keyHub.rotation.z = Math.PI / 2;
    const keyBar = mesh(slab(0.035, 0.028, 0.2, 0.012, 0.004), M.plastic(0x1f53d6, 0.3), key, 0.012, -0.014, 0); keyBar.rotation.x = Math.PI / 2;
    const jet = mesh(lathe([[0.0005, 0.53], [0.0035, 0.53], [0.006, 0.6], [0.012, 0.79], [0.016, 0.8], [0.0005, 0.8]], 48), M.glass(), bur, 0, 0, 0, false);
    const hang = mesh(new T.SphereGeometry(0.009, 24, 16), M.liquid(0xe6eeff, 0.6), bur, 0, 0.523, 0, false);
    // Conical flask: hollow glass, flat rounded base, flared lip.
    const flask = new T.Group(); flask.position.set(0, 0.028, 0); g.add(flask);
    const glass = mesh(lathe([[0.0005, 0], [0.3, 0], [0.352, 0.012], [0.368, 0.04], [0.363, 0.07], [0.11, 0.58], [0.1, 0.62], [0.1, 0.84], [0.114, 0.857], [0.118, 0.875], [0.11, 0.883], [0.092, 0.875], [0.092, 0.62], [0.102, 0.582], [0.354, 0.074], [0.358, 0.045], [0.34, 0.018], [0.0005, 0.012]], 128), M.glass(), flask, 0, 0, 0, false);
    const liqMat = M.liquid(0xe0177c, 0.72);
    const r = (y) => 0.354 - (y - 0.074) * (0.252 / 0.508);
    const liq = mesh(lathe([[0.0005, 0.0125], [0.338, 0.0125], [0.355, 0.045], [0.353, 0.074], [r(0.205), 0.205], [r(0.205) - 0.01, 0.21], [0.0005, 0.21]], 128), liqMat, flask, 0, 0, 0, false);
    const printTex = canvasTex(512, 512, (c, w, h) => { c.fillStyle = 'rgba(255,255,255,.95)'; c.textAlign = 'left'; c.font = font(58, 900); c.fillText('250 ml', 150, 110); c.font = font(30, 800); c.fillText('±5%  Boro 3.3', 150, 150); for (let i = 0; i < 4; i++) { c.fillRect(150, 230 + i * 60, i % 2 ? 50 : 90, 8); c.font = font(30, 800); c.fillText(String(200 - i * 50), 260, 242 + i * 60); } });
    const label = mesh(new T.PlaneGeometry(0.16, 0.16), M.print(printTex), flask, 0, 0.33, r(0.33) + 0.006, false); label.rotation.x = -Math.atan(0.252 / 0.508);
    const patch = mesh(new T.CircleGeometry(0.06, 32), new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }), flask, 0, 0.212, 0, false); patch.rotation.x = -Math.PI / 2;
    const dropGeo = new T.SphereGeometry(0.009, 20, 14), dropMat = M.liquid(0xe6eeff, 0.7);
    const pink = new T.Color(0xe0177c), clear = new T.Color(0xf4f6ff);
    const api = {
      parts: [part('Burette', 'Borosilicate glass, Class B: 0.00 at the top, 50.00 at the bottom. Read the bottom of the meniscus at eye level, to the nearest 0.05 cm³.', [tube, grad], new T.Vector3(0.1, 2.5, 0.05)),
        part('Meniscus', 'The curved surface of the acid. Read its lowest point, level with your eye.', [menisc, acid], new T.Vector3(0.1, Y0 + 0.05, 0.05)),
        part('Stopcock', 'Glass barrel with a PTFE plug, so acid cannot make it stick. A small turn gives single drops; a full turn runs it fast.', [barrel, plug, nut, keyHub, keyBar], new T.Vector3(0.2, 0.9, 0)),
        part('Jet', 'The drawn-out tip. A hanging drop is touched off on the flask wall and washed in.', [jet, hang], new T.Vector3(0.06, 0.62, 0.05)),
        part('Conical flask', '250 cm³ borosilicate. Its sloping sides let you swirl hard without spilling.', [glass, liq, label], new T.Vector3(0.34, 0.32, 0.12)),
        part('White tile', 'Glazed ceramic: makes the faint pink easy to see disappear.', [tile], new T.Vector3(0.42, 0.03, 0.38)),
        part('Retort stand and clamp', 'Cast-iron base, chrome rod, boss head and a rubber-lined clamp that grips without cracking the glass.', [base, rod, boss, screw1, arm, prongA, pad, wing], new T.Vector3(-0.85, 3.2, 0))],
      controls: [
        { t: 'buttons', items: [['+1 drop', () => api.drop(), true], ['Open tap', () => { st.stream = !st.stream; }], ['Swirl', () => { st.swirl = 1.4; }]] },
        { t: 'buttons', items: [['Refill and new flask', () => { Object.assign(st, { d: 0, end: 22 + Math.round(Math.random() * 80) * 0.05, stream: false }); }]] }
      ],
      drop() { const dp = mesh(dropGeo, dropMat, g, 0, 0.515, 0, false); dp.userData.v = 0; st.drops.push(dp); st.d = Math.round((st.d + 0.05) * 100) / 100; },
      update(dt, t) {
        if (st.stream) { st.d += dt * 2.5; if (st.d >= 50) { st.d = 50; st.stream = false; } if (Math.random() < dt * 30) { const dp = mesh(dropGeo, dropMat, g, 0, 0.515, 0, false); dp.userData.v = 1.2; st.drops.push(dp); } }
        key.rotation.x += ((st.stream ? Math.PI / 2 : 0) - key.rotation.x) * Math.min(1, dt * 10);
        const level = Y0 - st.d * PER, bottom = YB - 0.05; acid.scale.y = Math.max(0.001, level - bottom); acid.position.y = (level + bottom) / 2; menisc.position.y = level - 0.004;
        for (const dp of st.drops.slice()) { dp.userData.v += dt * 9.8 * 0.35; dp.position.y -= dp.userData.v * dt; if (dp.position.y < 0.24) { g.remove(dp); st.drops.splice(st.drops.indexOf(dp), 1); st.patch = 0.9; } }
        hang.scale.setScalar(0.6 + 0.4 * Math.abs(Math.sin(t * 0.8)));
        st.patch = Math.max(0, st.patch - dt); const left = st.end - st.d;
        patch.material.opacity = left > 0 && left <= 1.5 ? st.patch * 0.5 : 0;
        const p = left <= 0 ? 0 : left <= 0.6 ? 0.45 : 1; liqMat.color.copy(clear).lerp(pink, p); liqMat.opacity = 0.22 + 0.5 * p;
        if (st.swirl > 0) { st.swirl = Math.max(0, st.swirl - dt); const a = reduce ? 0 : st.swirl; flask.rotation.z = Math.sin(st.swirl * 16) * 0.05 * a; flask.position.x = Math.cos(st.swirl * 16) * 0.018 * a; }
      },
      reading: () => st.d.toFixed(2),
      status() { const left = st.end - st.d; if (left < -0.05) return `Overshot by ${(-left).toFixed(2)} cm³. Refill and go drop by drop near the end.`; if (left <= 0) return 'Colourless and it stays: that drop was the end point. Record the reading.'; if (st.stream && left < 1.2) return 'Close the tap! You are within a centimetre of the end point.'; if (left <= 1.5) return 'Pink fades where the acid lands: you are close. One drop, then swirl.'; return 'Open the tap to run acid in quickly, then add single drops near the end.'; }
    };
    return api;
  } };

I.vernier = { title: 'Vernier calipers', lab: 'Physics', kind: 'phys', dot: '#3d5afe', small: 'Reads 0.01 cm',
  desc: 'Hardened stainless-steel calipers, 0–15 cm, with an engraved vernier that reads to 0.01 cm. Close the jaws on the brass rod and read where a vernier line lines up.',
  mistakes: ['Not checking the zero error with the jaws closed.', 'Squeezing too hard so the jaws tilt.', 'Reading at an angle instead of straight on.'],
  cam: [[0.5, 0.8, 3], [1.3, 0.5, 0]], fit: [[1.4, 0.55, 0], 1.4], hud: 'READING · cm',
  build(g) {
    const MM = 0.02, D = 23.4, BEAM_Y = 0.6; const st = { open: 40 };
    const steel = M.satin();
    // Beam and fixed jaws: one bevelled outline, like the real forging.
    const fs = new T.Shape(); fs.moveTo(-0.25, 0.16); fs.lineTo(-0.07, 0.16); fs.lineTo(-0.035, 0.4); fs.lineTo(0, 0.4); fs.lineTo(0, 0.16); fs.lineTo(3.1, 0.16); fs.lineTo(3.1, 0); fs.lineTo(0, 0); fs.lineTo(0, -0.48); fs.lineTo(-0.025, -0.53); fs.lineTo(-0.12, -0.42); fs.lineTo(-0.25, -0.04); fs.closePath();
    const fixed = mesh(extrude(fs, 0.03, 0.004), steel, g, 0, BEAM_Y, 0);
    const mainTex = canvasTex(8192, 256, (c, w, h) => { c.fillStyle = '#0e0f12'; c.font = font(84, 800); const span = 3.35, x0 = (0.25 / span) * w, k = (MM / span) * w; for (let i = 0; i <= 150; i++) { const x = x0 + i * k; const len = i % 10 === 0 ? 150 : i % 5 === 0 ? 110 : 75; c.fillRect(x - 3, h - len, 6, len); if (i % 10 === 0) c.fillText(String(i / 10), x + 10, 90); } c.font = font(60, 800); c.fillText('cm', x0 + 152 * k, 90); });
    const mainScale = mesh(new T.PlaneGeometry(3.35, 0.08), M.print(mainTex), g, 3.35 / 2 - 0.25, BEAM_Y + 0.12, 0.0196, false);
    // The slider: a frame round the beam with a window over the main scale, its own jaws and the engraved vernier.
    const slide = new T.Group(); g.add(slide);
    const ss = new T.Shape(); ss.moveTo(0, -0.48); ss.lineTo(0, 0.4); ss.lineTo(0.035, 0.4); ss.lineTo(0.07, 0.22); ss.lineTo(0.78, 0.22); ss.quadraticCurveTo(0.82, 0.22, 0.82, 0.18); ss.lineTo(0.82, 0.0); ss.quadraticCurveTo(0.82, -0.05, 0.78, -0.05); ss.lineTo(0.2, -0.05); ss.lineTo(0.12, -0.42); ss.lineTo(0.025, -0.53); ss.closePath();
    const win = new T.Path(); win.moveTo(0.06, 0.085); win.lineTo(0.74, 0.085); win.lineTo(0.74, 0.17); win.lineTo(0.06, 0.17); win.closePath(); ss.holes.push(win);
    const frame = mesh(extrude(ss, 0.05, 0.004), M.satin(), slide, 0, BEAM_Y, 0);
    const vTex = canvasTex(2048, 256, (c, w, h) => { c.fillStyle = '#0e0f12'; c.font = font(64, 800); const span = 0.68, k = (0.9 * MM / span) * w, x0 = (0.0 - 0.06 + 0.06) / span * w; for (let i = 0; i <= 10; i++) { const x = 4 + i * k; c.fillRect(x - 3, 0, 6, i % 5 === 0 ? 130 : 90); if (i % 5 === 0) c.fillText(String(i), x + 8, 210); } c.font = font(44, 800); c.fillText('0.1 mm', w - 260, 210); });
    const vScale = mesh(new T.PlaneGeometry(0.68, 0.085), M.print(vTex), slide, 0.06 + 0.34, BEAM_Y + 0.0425, 0.0296, false);
    const roller = mesh(cyl(0.04, 0.04, 0.028, 48), M.knurled(), slide, 0.55, BEAM_Y - 0.085, 0.0); roller.rotation.x = Math.PI / 2;
    const lockScrew = mesh(cyl(0.028, 0.028, 0.06, 40), M.knurled(), slide, 0.62, BEAM_Y + 0.26, 0);
    const rodBar = mesh(new T.BoxGeometry(1, 0.016, 0.012), M.satin(), g, 3.1, BEAM_Y + 0.08, 0);
    const brass = mesh(cyl(D * MM / 2, D * MM / 2, 0.5, 64), M.brass(), g, 0, BEAM_Y - 0.3, 0);
    const api = {
      parts: [part('Main scale', 'Engraved millimetres, numbered in centimetres. Read the last line before the vernier zero.', [fixed, mainScale], new T.Vector3(2.2, BEAM_Y + 0.25, 0.02)),
        part('Vernier scale', 'Ten divisions span nine millimetres, so each is 0.1 mm shorter. The line that lines up gives the 0.01 cm.', [frame, vScale], new T.Vector3(0.45, BEAM_Y - 0.03, 0.04)),
        part('Outside jaws', 'Knife-edged faces close on the outside of an object: rods, blocks, test tubes.', [fixed, frame], new T.Vector3(0.05, BEAM_Y - 0.45, 0.03)),
        part('Inside jaws', 'Open inside a hole or tube to measure its internal diameter.', [fixed, frame], new T.Vector3(0.02, BEAM_Y + 0.46, 0)),
        part('Thumb roller and locking screw', 'Roll the slider gently; lock it before you lift the calipers off.', [roller, lockScrew], new T.Vector3(0.62, BEAM_Y + 0.36, 0.04)),
        part('Depth rod', 'Slides out of the end to measure the depth of a hole.', [rodBar], new T.Vector3(3.4, BEAM_Y + 0.14, 0)),
        part('Brass rod (sample)', 'The object being measured: a turned brass rod 2.34 cm across.', [brass], new T.Vector3(0.25, BEAM_Y - 0.55, 0.25))],
      controls: [{ t: 'range', label: 'Jaw opening', min: 0, max: 80, step: 0.1, get: () => st.open, set: (v) => { st.open = Math.max(D, v); }, unit: (v) => `${(v / 10).toFixed(2)} cm` }],
      update() { const x = st.open * MM; slide.position.x = x; brass.position.x = (D * MM) / 2; rodBar.scale.x = Math.max(0.001, x); rodBar.position.x = 3.1 + x / 2; },
      reading: () => (Math.round(st.open) / 10).toFixed(2),
      status: () => Math.abs(st.open - D) < 0.05 ? 'The jaws touch the rod. Main scale 2.3, vernier line 4: 2.34 cm.' : 'Slide the jaw left until it just touches the rod.'
    };
    return api;
  } };

I.micrometer = { title: 'Micrometer screw gauge', lab: 'Physics', kind: 'phys', dot: '#3d5afe', small: 'Reads 0.01 mm',
  desc: 'A 0–25 mm outside micrometer: enamelled frame, carbide-faced anvil and spindle, satin-chrome sleeve and thimble. One turn moves the spindle 0.5 mm; the thimble has 50 divisions.',
  mistakes: ['Turning the thimble instead of the ratchet and crushing the wire.', 'Missing the half-millimetre line on the sleeve.', 'Forgetting to subtract a zero error.'],
  cam: [[0.5, 0.8, 2.4], [0.95, 0.5, 0]], fit: [[0.95, 0.45, 0], 1.0], hud: 'READING · mm',
  build(g) {
    const MM = 0.04, W = 0.72, AX = 0.72; const st = { gap: 6 };
    // C-frame: a thick bevelled outline with an insulating plate.
    const cs = new T.Shape(); cs.moveTo(-0.08, AX + 0.07); cs.lineTo(-0.08, AX - 0.07); cs.quadraticCurveTo(-0.16, AX - 0.1, -0.22, AX - 0.3); cs.quadraticCurveTo(-0.24, 0.05, 0.3, 0.02); cs.lineTo(0.85, 0.02); cs.quadraticCurveTo(1.12, 0.06, 1.12, AX - 0.25); cs.lineTo(1.12, AX + 0.09); cs.lineTo(0.98, AX + 0.09); cs.lineTo(0.98, AX - 0.22); cs.quadraticCurveTo(0.95, 0.2, 0.8, 0.18); cs.lineTo(0.28, 0.18); cs.quadraticCurveTo(-0.07, 0.2, -0.06, AX - 0.25); cs.lineTo(0.0, AX - 0.07); cs.lineTo(0.0, AX + 0.07); cs.closePath();
    const frame = mesh(extrude(cs, 0.12, 0.012), new T.MeshPhysicalMaterial({ color: 0x1c2740, metalness: 0.3, roughness: 0.45, bumpMap: hammer, bumpScale: 0.003, clearcoat: 0.5, clearcoatRoughness: 0.35 }), g);
    const plate = mesh(extrude(rrect(0.5, 0.12, 0.04, 0.5, 0.1), 0.125, 0.004), M.plastic(0x1a1b1f, 0.6), g);
    const anvil = mesh(cyl(0.036, 0.036, 0.12, 48), M.chrome(), g, -0.04, AX, 0); anvil.rotation.z = Math.PI / 2;
    const spindle = mesh(cyl(0.036, 0.036, 1, 48), M.chrome(), g); spindle.rotation.z = Math.PI / 2;
    const lock = mesh(cyl(0.03, 0.03, 0.05, 32), M.knurled(), g, 0.82, AX + 0.1, 0);
    const sleeve = mesh(cyl(0.065, 0.065, 0.78, 64), M.satin(), g, 0.98 + 0.39, AX, 0); sleeve.rotation.z = Math.PI / 2;
    const sTex = canvasTex(512, 4096, (c, w, h) => { c.fillStyle = '#0e0f12'; c.fillRect(w / 2 - 4, 0, 8, h); c.font = font(60, 800); const k = (MM / 0.78) * h, y0 = (0.07 / 0.78) * h; for (let i = 0; i <= 25; i++) { const y = y0 + i * k; c.fillRect(w / 2, y - 4, 150, 8); if (i % 5 === 0) { c.save(); c.translate(w / 2 + 165, y - 10); c.rotate(Math.PI / 2); c.fillText(String(i), 0, 0); c.restore(); } if (i < 25) c.fillRect(w / 2 - 110, y + k / 2 - 4, 110, 8); } });
    const sleeveScale = mesh(cyl(0.0654, 0.0654, 0.78, 48, true, -0.55, 1.1), M.print(sTex), g, 0.98 + 0.39, AX, 0, false); sleeveScale.rotation.z = Math.PI / 2;
    const thimble = new T.Group(); g.add(thimble);
    const tTex = canvasTex(4096, 512, (c, w, h) => { c.fillStyle = '#c9ced5'; c.fillRect(0, 0, w, h); c.fillStyle = '#0e0f12'; c.font = font(60, 800); for (let i = 0; i < 50; i++) { const x = (i / 50) * w; c.fillRect(x - 3, 0, 6, i % 5 === 0 ? 120 : 75); if (i % 5 === 0) { c.save(); c.translate(x + 12, 140); c.fillText(String(i), 0, 50); c.restore(); } } });
    const bevel = mesh(cyl(0.085, 0.068, 0.04, 96), M.satin(), thimble, -0.02, 0, 0); bevel.rotation.z = Math.PI / 2;
    const thScale = mesh(cyl(0.086, 0.086, 0.22, 96), new T.MeshPhysicalMaterial({ map: tTex, metalness: 0.7, roughness: 0.3 }), thimble, 0.11, 0, 0); thScale.rotation.z = Math.PI / 2;
    const grip = mesh(cyl(0.088, 0.088, 0.3, 96), M.knurled(), thimble, 0.37, 0, 0); grip.rotation.z = Math.PI / 2;
    const ratchet = mesh(cyl(0.05, 0.05, 0.14, 64), M.knurled(0xb7bcc4), thimble, 0.6, 0, 0); ratchet.rotation.z = Math.PI / 2;
    const wire = mesh(cyl(W * MM / 2, W * MM / 2, 1.2, 24), new T.MeshPhysicalMaterial({ color: 0xc8743a, metalness: 1, roughness: 0.25 }), g, 0, AX, 0); wire.rotation.x = Math.PI / 2;
    const api = {
      parts: [part('Anvil', 'The fixed, carbide-faced jaw. The wire sits between it and the spindle.', [anvil], new T.Vector3(-0.1, AX + 0.12, 0)),
        part('Spindle', 'Moves 0.5 mm for every turn of the thimble.', [spindle], new T.Vector3(0.45, AX + 0.1, 0)),
        part('Lock', 'Holds the spindle so the reading cannot change while you read it.', [lock], new T.Vector3(0.82, AX + 0.2, 0)),
        part('Sleeve scale', 'Millimetres above the datum line, half-millimetres below.', [sleeve, sleeveScale], new T.Vector3(1.25, AX + 0.12, 0)),
        part('Thimble scale', '50 divisions, each 0.01 mm. Read the line on the datum.', [thScale, bevel, grip], new T.Vector3(1.9, AX + 0.15, 0)),
        part('Ratchet', 'Turn this for the last part: it slips at the same light pressure every time.', [ratchet], new T.Vector3(2.4, AX + 0.1, 0)),
        part('Frame', 'Enamelled, with an insulating plate so the heat of your hand barely changes the reading.', [frame, plate], new T.Vector3(0.4, 0.0, 0.08)),
        part('Wire (sample)', 'A copper wire 0.72 mm across.', [wire], new T.Vector3(0, AX, 0.55))],
      controls: [{ t: 'range', label: 'Spindle gap (turn the ratchet)', min: 0, max: 25, step: 0.01, get: () => st.gap, set: (v) => { st.gap = Math.max(W, v); }, unit: (v) => `${v.toFixed(2)} mm` }],
      update() { const x = st.gap * MM, end = 0.98; spindle.scale.y = end - x + 0.05; spindle.position.set(x + (end - x + 0.05) / 2, AX, 0); thimble.position.set(end + 0.07 + x, AX, 0); thimble.rotation.x = -(st.gap / 0.5) * Math.PI * 2; },
      reading: () => st.gap.toFixed(2),
      status: () => Math.abs(st.gap - W) < 0.005 ? 'Ratchet clicks: sleeve 0.5 mm + thimble 22 = 0.72 mm.' : 'Close the spindle on the wire with the ratchet.'
    };
    return api;
  } };

I.microscope = { title: 'Light microscope', lab: 'Biology', kind: 'bio', dot: '#22C55E', small: '×40 to ×400',
  desc: 'A student compound microscope: ×10 eyepiece, three parfocal objectives, a mechanical stage and an LED lamp. Start on the lowest power, focus with the coarse knob, then switch up and use only the fine knob.',
  mistakes: ['Using the coarse knob on high power and cracking the slide.', 'Forgetting the total magnification is eyepiece × objective.', 'Drawing shading instead of clear single lines.'],
  cam: [[2.2, 1.6, 3.4], [0, 1.5, 0]], fit: [[0, 1.5, 0], 1.55], hud: 'MAGNIFICATION',
  build(g) {
    const st = { obj: 0, focus: 30 }; const OBJ = [4, 10, 40], COL = [0xd62b2b, 0xf2c230, 0x2f5bff];
    const ivory = () => M.enamel(0xeeeee8);
    const base = mesh(slab(1.45, 0.16, 1.05, 0.28, 0.035), ivory(), g, 0, 0.0, 0);
    const foot = mesh(slab(1.4, 0.03, 1.0, 0.27, 0.005), M.rubber(0x8d9096), g, 0, -0.012, 0);
    // The arm: a curved, bevelled casting from the base to the head.
    const as = new T.Shape(); as.moveTo(-0.65, 0.16); as.lineTo(-0.3, 0.16); as.quadraticCurveTo(-0.28, 1.2, -0.34, 1.75); as.quadraticCurveTo(-0.3, 2.25, 0.02, 2.36); as.lineTo(0.02, 2.62); as.quadraticCurveTo(-0.55, 2.55, -0.62, 1.9); as.quadraticCurveTo(-0.72, 1.2, -0.65, 0.16); as.closePath();
    const arm = mesh(extrude(as, 0.26, 0.03, 4), ivory(), g);
    const stage = new T.Group(); g.add(stage);
    const ps = rrect(1.0, 0.9, 0.06); const hole = new T.Path(); hole.absarc(0.05, 0, 0.07, 0, Math.PI * 2, true); ps.holes.push(hole);
    const plate = mesh(extrude(ps, 0.05, 0.008), M.plastic(0x1b1c21, 0.5), stage); plate.rotation.x = -Math.PI / 2; plate.position.set(0.05, 0, 0);
    const slide = mesh(slab(0.76, 0.012, 0.26, 0.004, 0.0015), M.glass(), stage, 0.1, 0.034, 0, false);
    const cover = mesh(slab(0.2, 0.002, 0.2, 0.002, 0), M.glass(), stage, 0.1, 0.047, 0, false);
    const spec = mesh(slab(0.16, 0.0015, 0.16, 0.02, 0), M.liquid(0xc49a3a, 0.75), stage, 0.1, 0.0425, 0, false);
    const clipA = mesh(new T.BoxGeometry(0.32, 0.012, 0.035), M.chrome(), stage, -0.24, 0.048, 0.17), clipB = mesh(new T.BoxGeometry(0.32, 0.012, 0.035), M.chrome(), stage, -0.24, 0.048, -0.17);
    const lampHouse = mesh(cyl(0.12, 0.14, 0.08, 64), ivory(), g, 0.05, 0.2, 0);
    const lens = mesh(cyl(0.085, 0.085, 0.02, 48), new T.MeshPhysicalMaterial({ color: 0xffffff, emissive: 0xfff1cc, emissiveIntensity: 3, roughness: 0.1 }), g, 0.05, 0.25, 0, false);
    const lampLight = new T.PointLight(0xfff1cc, 1.2, 1.4); lampLight.position.set(0.05, 0.4, 0); g.add(lampLight);
    const condenser = mesh(cyl(0.075, 0.075, 0.12, 48), M.plastic(0x1b1c21), g, 0.05, 1.08, 0);
    // Head: nosepiece, objectives with colour rings, inclined monocular tube and eyepiece.
    const turret = new T.Group(); turret.position.set(0.05, 2.18, 0); g.add(turret);
    const nose = mesh(lathe([[0.0005, 0.08], [0.16, 0.08], [0.23, 0.02], [0.24, -0.03], [0.0005, -0.03]], 96), M.chrome(), turret);
    const objMeshes = [];
    OBJ.forEach((m, i) => { const o = new T.Group(); const a = (i / 3) * Math.PI * 2; o.position.set(Math.sin(a) * 0.12, -0.03, Math.cos(a) * 0.12); turret.add(o); const len = 0.2 + i * 0.07;
      objMeshes.push(mesh(lathe([[0.0005, 0], [0.055, 0], [0.055, -len * 0.55], [0.045, -len * 0.75], [0.03, -len], [0.0005, -len]], 64), M.chrome(), o), mesh(cyl(0.057, 0.057, 0.022, 48), M.enamel(COL[i]), o, 0, -0.05, 0), mesh(cyl(0.031, 0.031, 0.01, 32), M.plastic(0x0d0e10), o, 0, -len - 0.003, 0)); });
    const head = mesh(cyl(0.12, 0.13, 0.62, 64), ivory(), g, -0.11, 2.48, 0); head.rotation.z = 0.55;
    const eyeTube = mesh(cyl(0.07, 0.07, 0.22, 48), M.chrome(), g, -0.33, 2.84, 0); eyeTube.rotation.z = 0.55;
    const eyecup = mesh(lathe([[0.06, 0], [0.085, 0.0], [0.09, 0.12], [0.075, 0.13], [0.06, 0.02]], 64), M.rubber(0x15161a), g, -0.41, 2.94, 0); eyecup.rotation.z = 0.55;
    const coarse = [0.2, -0.2].map((z) => { const k = mesh(cyl(0.17, 0.17, 0.09, 96), M.knurled(0x23252b, 0.55), g, -0.5, 1.35, z); k.rotation.x = Math.PI / 2; return k; });
    const fine = [0.27, -0.27].map((z) => { const k = mesh(cyl(0.085, 0.085, 0.06, 64), M.knurled(0xb7bcc4), g, -0.5, 1.35, z); k.rotation.x = Math.PI / 2; return k; });
    // Eyepiece view: onion epidermis drawn once, blurred by the focus error.
    const ec = $('eyeCv').getContext('2d'); ec.fillStyle = '#f3ecd0'; ec.fillRect(0, 0, 300, 300); ec.strokeStyle = '#a6844a'; ec.lineWidth = 5; ec.fillStyle = '#7d5a2a';
    for (let r = 0; r < 6; r++) for (let c = 0; c < 4; c++) { const x = c * 90 - (r % 2) * 40 - 10, y = r * 58 - 10; ec.strokeRect(x, y, 90, 58); ec.beginPath(); ec.ellipse(x + 30 + (c % 2) * 20, y + 28, 10, 7, 0, 0, 7); ec.fill(); }
    const target = () => 50 + st.obj * 9;
    const api = {
      parts: [part('Eyepiece', '×10 lens you look through, with a rubber eyecup. Total magnification = eyepiece × objective.', [eyeTube, eyecup], new T.Vector3(-0.45, 3.1, 0)),
        part('Objectives', 'Red ×4, yellow ×10, blue ×40. Turn the nosepiece until one clicks into place.', [nose, ...objMeshes], new T.Vector3(0.38, 2.0, 0.2)),
        part('Stage and clips', 'Holds the slide over the hole; spring clips stop it sliding.', [plate, clipA, clipB], new T.Vector3(0.62, 1.25, 0.35)),
        part('Slide and specimen', 'Onion epidermis under a coverslip, stained with iodine.', [slide, cover, spec], new T.Vector3(0.12, 1.38, 0.2)),
        part('Coarse focus knob', 'Large moves. Only on low power.', coarse, new T.Vector3(-0.5, 1.35, 0.42)),
        part('Fine focus knob', 'Small moves to sharpen, on any power.', fine, new T.Vector3(-0.5, 1.12, 0.45)),
        part('Lamp and condenser', 'An LED lights the specimen from below; the condenser focuses the light.', [lens, lampHouse, condenser], new T.Vector3(0.35, 0.55, 0.3)),
        part('Arm and base', 'Carry it by the arm with a hand under the base.', [arm, base], new T.Vector3(-0.8, 1.0, 0))],
      controls: [{ t: 'buttons', items: OBJ.map((m, i) => [`×${m} (${['red', 'yellow', 'blue'][i]})`, () => { st.obj = i; }, i === 0]) },
        { t: 'range', label: 'Focus (stage height)', min: 0, max: 100, step: 0.5, get: () => st.focus, set: (v) => { st.focus = v; }, unit: () => '' }],
      update(dt) {
        stage.position.y = 1.2 + st.focus * 0.003; coarse.forEach((k) => { k.rotation.y = st.focus * 0.08; }); fine.forEach((k) => { k.rotation.y = st.focus * 0.3; });
        const goal = -(st.obj / 3) * Math.PI * 2; turret.rotation.y += reduce ? goal - turret.rotation.y : (goal - turret.rotation.y) * Math.min(1, dt * 6);
        const err = Math.abs(st.focus - target()); const cv = $('eyeCv'); cv.style.filter = `blur(${Math.min(10, err * 0.5)}px)`; cv.style.transform = `scale(${[1, 1.8, 4][st.obj]})`;
        $('eyeTag').textContent = err <= 3 ? `In focus · ×${OBJ[st.obj] * 10}` : `×${OBJ[st.obj] * 10}`;
      },
      reading: () => `×${OBJ[st.obj] * 10}`,
      status() { const err = Math.abs(st.focus - target()); return err <= 3 ? 'Sharp. Count the cells across the field, then draw three.' : err <= 12 ? 'Nearly there: fine knob only.' : st.obj === 2 ? 'Blurry on high power: use only the fine knob.' : 'Blurry: raise the stage with the coarse knob.'; }
    };
    return api;
  } };

const meter = (kind) => ({ title: kind === 'A' ? 'Ammeter' : 'Voltmeter', lab: 'Physics', kind: 'phys', dot: '#3d5afe', small: kind === 'A' ? '0–1 A, in series' : '0–3 V, in parallel',
  desc: kind === 'A' ? 'A moving-coil ammeter, 0–1 A, 0.02 A per division, in a moulded case with a mirror-backed scale. Connect it in series; current enters at the red terminal.' : 'A moving-coil voltmeter, 0–3 V, 0.1 V per division, with a mirror-backed scale. Connect it in parallel across the component.',
  mistakes: kind === 'A' ? ['Connecting it in parallel (it can burn out).', 'Reading at an angle: line the needle up with its reflection in the mirror strip.', 'Ignoring a needle that does not sit on zero.'] : ['Connecting it in series with the component.', 'Swapping the terminals so the needle kicks backwards.', 'Reading the wrong scale on a two-range meter.'],
  cam: [[0.6, 1.1, 2.6], [0, 0.55, 0]], hud: kind === 'A' ? 'CURRENT · A' : 'P.D. · V',
  build(g) {
    const max = kind === 'A' ? 1 : 3, divs = kind === 'A' ? 50 : 30; const st = { v: max * 0.42, shown: 0 };
    // Case: a moulded box with rounded edges, its face sloped back.
    const cs = new T.Shape(); cs.moveTo(-0.38, 0); cs.lineTo(0.38, 0); cs.lineTo(0.38, 0.62); cs.quadraticCurveTo(0.38, 0.95, 0.05, 0.95); cs.lineTo(-0.38, 0.95); cs.closePath();
    const body = mesh(extrude(cs, 1.25, 0.03, 4), M.plastic(0x23262d, 0.5), g); body.rotation.y = -Math.PI / 2;
    const dialTex = canvasTex(2048, 1400, (c, w, h) => { c.fillStyle = '#f6f3ea'; c.fillRect(0, 0, w, h); const cx = w / 2, cy = h * 0.9, R = h * 0.7; c.fillStyle = '#121418'; c.strokeStyle = '#121418'; c.textAlign = 'center';
      c.fillStyle = '#b9bec7'; c.beginPath(); c.arc(cx, cy, R + 38, -Math.PI / 2 - 0.92, -Math.PI / 2 + 0.92); c.arc(cx, cy, R + 14, -Math.PI / 2 + 0.92, -Math.PI / 2 - 0.92, true); c.fill();
      c.fillStyle = '#121418'; c.font = font(90, 800);
      for (let i = 0; i <= divs; i++) { const a = -Math.PI / 2 - 0.9 + (i / divs) * 1.8; const len = i % 5 === 0 ? 110 : 60; c.lineWidth = i % 5 === 0 ? 8 : 5; c.beginPath(); c.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.lineTo(cx + Math.cos(a) * (R - len), cy + Math.sin(a) * (R - len)); c.stroke(); if (i % 10 === 0) c.fillText(String(+(i / divs * max).toFixed(1)), cx + Math.cos(a) * (R - 190), cy + Math.sin(a) * (R - 190) + 30); }
      c.font = font(220, 900); c.fillText(kind, cx, cy - 320); c.font = font(50, 700); c.fillText('DC  ·  class 2.5', cx, cy - 210); });
    const faceGroup = new T.Group(); faceGroup.position.set(0, 0.48, 0.415); g.add(faceGroup);
    const bz = rrect(1.1, 0.76, 0.06); bz.holes.push(rrect(1.0, 0.68, 0.04)); const bezel = mesh(extrude(bz, 0.03, 0.008), M.plastic(0x15171c, 0.35), faceGroup, 0, 0, 0.0);
    const face = mesh(new T.PlaneGeometry(1.0, 0.68), new T.MeshStandardMaterial({ map: dialTex, roughness: 0.55 }), faceGroup, 0, 0, 0.002);
    const pivot = new T.Group(); pivot.position.set(0, -0.68 / 2 + 0.68 * 0.1, 0.008); faceGroup.add(pivot);
    const needle = mesh(new T.BoxGeometry(0.006, 0.5, 0.003), M.plastic(0x0b0b0c, 0.3), pivot, 0, 0.25, 0); const tip = mesh(new T.BoxGeometry(0.003, 0.12, 0.003), M.plastic(0xd02020, 0.3), pivot, 0, 0.46, 0.001);
    const hub = mesh(cyl(0.03, 0.03, 0.02, 32), M.plastic(0x0b0b0c), pivot); hub.rotation.x = Math.PI / 2;
    const window = mesh(new T.PlaneGeometry(1.0, 0.68), new T.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.02, clearcoat: 1, envMapIntensity: 2, depthWrite: false }), faceGroup, 0, 0, 0.02, false);
    const post = (x, cap) => { const p = new T.Group(); p.position.set(x, 0.95, 0.25); g.add(p); const s = mesh(cyl(0.022, 0.022, 0.16, 24), M.chrome(), p, 0, 0.08, 0); const n = mesh(cyl(0.055, 0.055, 0.07, 6), M.plastic(cap, 0.35), p, 0, 0.1, 0); const k = mesh(cyl(0.045, 0.045, 0.06, 48), M.knurled(cap === 0xc81e1e ? 0xc81e1e : 0x18191d, 0.45), p, 0, 0.17, 0); return [s, n, k]; };
    const red = post(0.3, 0xc81e1e), black = post(-0.3, 0x18191d);
    const zero = mesh(cyl(0.035, 0.035, 0.02, 32), M.plastic(0x18191d), faceGroup, 0, -0.43, 0.01); zero.rotation.x = Math.PI / 2;
    const api = {
      parts: [part('Scale', `0 to ${max} ${kind}, ${divs} divisions: each is ${(max / divs).toFixed(2)} ${kind}.`, [face], new T.Vector3(0.42, 0.74, 0.42)),
        part('Needle', 'A light pointer on the moving coil, red-tipped. It settles after a moment: read it then.', [needle, tip, hub], new T.Vector3(0.05, 0.55, 0.42)),
        part('Mirror strip', 'Line the needle up with its reflection so you read straight on (no parallax).', [face], new T.Vector3(-0.44, 0.84, 0.42)),
        part('Terminals', 'Red (+) and black (−) knurled terminals. Current goes in at red.', [...red, ...black], new T.Vector3(0.3, 1.18, 0.25)),
        part('Zero adjuster', 'Turn with a screwdriver until the needle sits on zero before you start.', [zero], new T.Vector3(0, 0.05, 0.45)),
        part('Case', 'Moulded, insulating case with a glass window.', [body, bezel, window], new T.Vector3(-0.62, 0.3, 0))],
      controls: [{ t: 'range', label: kind === 'A' ? 'Current in the circuit' : 'P.d. across the lamp', min: 0, max, step: max / 200, get: () => st.v, set: (v) => { st.v = v; }, unit: (v) => `${v.toFixed(kind === 'A' ? 2 : 1)} ${kind}` }],
      update(dt, t) { st.shown += reduce ? st.v - st.shown : (st.v - st.shown) * Math.min(1, dt * 5); const jitter = reduce ? 0 : Math.sin(t * 13) * 0.002; pivot.rotation.z = 0.9 - (st.shown / max) * 1.8 + jitter; },
      reading: () => (Math.round(st.v / (max / divs)) * (max / divs)).toFixed(kind === 'A' ? 2 : 1),
      status: () => `Nearest division: ${(Math.round(st.v / (max / divs)) * (max / divs)).toFixed(kind === 'A' ? 2 : 1)} ${kind}. Read straight on, with the needle over its reflection.`
    };
    return api;
  } });
I.ammeter = meter('A');
I.voltmeter = meter('V');

I.bunsen = { title: 'Bunsen burner', lab: 'Chemistry', kind: 'chem', dot: '#ec4899', small: 'Air hole and flame',
  desc: 'A laboratory gas burner: cast base, chrome barrel and a brass collar over the air hole. Closed gives a yellow, sooty safety flame; open gives the hot blue roaring flame used for heating.',
  mistakes: ['Lighting it with the air hole open (it can strike back).', 'Leaving a blue flame unattended: it is hard to see.', 'Heating with the yellow flame, which coats glass in soot.'],
  cam: [[1.4, 1.4, 2.8], [0, 0.85, 0]], hud: 'AIR HOLE · %',
  build(g) {
    const st = { air: 0, gas: true };
    const base = mesh(lathe([[0.0005, 0], [0.33, 0], [0.34, 0.02], [0.32, 0.06], [0.12, 0.1], [0.09, 0.14], [0.0005, 0.14]], 96), M.castIron(0x30343d), g);
    const barrel = mesh(cyl(0.066, 0.066, 1.06, 96), M.chrome(), g, 0, 0.67, 0); const lip = mesh(new T.TorusGeometry(0.064, 0.008, 16, 64), M.chrome(), g, 0, 1.2, 0); lip.rotation.x = Math.PI / 2;
    const collar = new T.Group(); collar.position.set(0, 0.26, 0); g.add(collar);
    const ring = mesh(cyl(0.078, 0.078, 0.16, 96), M.brass(), collar);
    const holes = [0, Math.PI].map((a) => { const h = mesh(new T.CircleGeometry(0.03, 32), new T.MeshBasicMaterial({ color: 0x050506 }), collar, Math.sin(a) * 0.0795, 0, Math.cos(a) * 0.0795, false); h.rotation.y = a; return h; });
    const inlet = mesh(cyl(0.03, 0.022, 0.42, 48), M.chrome(), g, 0.3, 0.09, 0); inlet.rotation.z = Math.PI / 2;
    const ribs = [0.42, 0.46, 0.5].map((x) => { const r = mesh(new T.TorusGeometry(0.026, 0.006, 12, 32), M.chrome(), g, x, 0.09, 0); r.rotation.y = Math.PI / 2; return r; });
    const hosePath = new T.CatmullRomCurve3([[0.48, 0.09, 0], [0.8, 0.07, 0.05], [1.2, 0.045, 0.4], [1.9, 0.045, 0.55]].map((p) => new T.Vector3(...p)));
    const hose = mesh(new T.TubeGeometry(hosePath, 64, 0.045, 24), new T.MeshPhysicalMaterial({ color: 0xc4562a, roughness: 0.55, clearcoat: 0.3, transmission: 0 }), g);
    // The flame: a shader cone that flickers, yellow and lazy when the air hole is shut, blue with an inner cone when open.
    const flameShader = (inner) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide,
      uniforms: { uTime: { value: 0 }, uAir: { value: 0 }, uOn: { value: 1 }, uInner: { value: inner ? 1 : 0 } },
      vertexShader: `uniform float uTime; uniform float uAir; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ vUv = uv; vec3 p = position; float h = uv.y; float wob = (1.6 - uAir) * h * h;
          p.x += sin(uTime * 9.0 + h * 11.0) * 0.012 * wob + sin(uTime * 23.0 + h * 30.0) * 0.004 * h;
          p.z += cos(uTime * 7.0 + h * 9.0) * 0.012 * wob;
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vV = normalize(-mv.xyz); vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uAir; uniform float uOn; uniform float uInner; varying vec2 vUv; varying vec3 vN; varying vec3 vV;
        void main(){ float edge = pow(abs(dot(vN, vV)), 1.3); float h = vUv.y;
          vec3 yellow = mix(vec3(1.0, 0.55, 0.12), vec3(1.0, 0.85, 0.35), h); vec3 blue = mix(vec3(0.25, 0.4, 1.0), vec3(0.55, 0.45, 1.0), h);
          vec3 c = uInner > 0.5 ? vec3(0.35, 0.65, 1.0) : mix(yellow, blue, uAir);
          float a = edge * smoothstep(1.0, 0.25, h) * smoothstep(0.0, 0.06, h);
          a *= uInner > 0.5 ? uAir * 1.4 : mix(0.95, 0.42, uAir);
          gl_FragColor = vec4(c * a * uOn, a * uOn); }` });
    const outer = new T.Mesh(new T.ConeGeometry(0.075, 0.6, 64, 16, true), flameShader(false)); g.add(outer);
    const inner = new T.Mesh(new T.ConeGeometry(0.05, 0.22, 64, 8, true), flameShader(true)); g.add(inner);
    const glow = new T.PointLight(0xffa64a, 2.4, 3); glow.position.set(0, 1.5, 0); g.add(glow);
    const api = {
      parts: [part('Barrel', 'The chrome tube where gas and air mix before burning at the top.', [barrel, lip], new T.Vector3(0.12, 0.9, 0)),
        part('Collar and air hole', 'A brass sleeve: turn it to line its holes up with the barrel’s. More air: hotter, blue flame.', [ring, ...holes], new T.Vector3(0.14, 0.26, 0.12)),
        part('Gas inlet and hose', 'Ribbed so the rubber hose grips. Connects to the gas tap on the bench.', [inlet, ...ribs, hose], new T.Vector3(1.0, 0.12, 0.25)),
        part('Base', 'Heavy cast iron so the burner does not tip over.', [base], new T.Vector3(-0.3, 0.08, 0.25)),
        part('Flame', 'Yellow (air closed) is the safety flame. Blue (air open) is for heating; its hottest point is just above the inner blue cone.', [outer, inner], new T.Vector3(0.2, 1.55, 0))],
      controls: [{ t: 'range', label: 'Air hole (turn the collar)', min: 0, max: 100, step: 1, get: () => st.air, set: (v) => { st.air = v; }, unit: (v) => `${v}% open` },
        { t: 'buttons', items: [['Gas on / off', () => { st.gas = !st.gas; }, true]] }],
      update(dt, t) { const a = st.air / 100; collar.rotation.y = a * Math.PI * 0.5;
        for (const m of [outer, inner]) { m.material.uniforms.uTime.value = reduce ? 0 : t; m.material.uniforms.uAir.value = a; m.material.uniforms.uOn.value = st.gas ? 1 : 0; }
        const hOut = 0.75 - a * 0.25; outer.scale.set(1 + (1 - a) * 0.45, hOut / 0.6, 1 + (1 - a) * 0.45); outer.position.y = 1.2 + hOut / 2;
        const hIn = 0.08 + a * 0.16; inner.scale.set(1, hIn / 0.22, 1); inner.position.y = 1.2 + hIn / 2;
        glow.intensity = st.gas ? 2.6 * (1 - a) + 0.4 * a + (reduce ? 0 : Math.sin(t * 17) * 0.15) : 0; glow.color.setHex(a > 0.5 ? 0x8fa6ff : 0xffa64a); },
      reading: () => `${st.air}%`,
      status: () => !st.gas ? 'Gas off.' : st.air < 30 ? 'Yellow luminous flame: safe to leave, too sooty for heating.' : st.air < 75 ? 'Partly open: the flame turns blue and quieter.' : 'Blue roaring flame: hottest just above the inner cone.'
    };
    return api;
  } };

/* ---------- the rest of the catalogue (extra.js) ---------- */
if (window.VLAB_EXTRA) window.VLAB_EXTRA({ T, M, mesh, cyl, lathe, rrect, extrude, slab, canvasTex, font, part, reduce, I, V2, knurl, brushed, hammer, smudge, scratch, rnd });
const DOT = { Physics: '#3d5afe', Chemistry: '#ec4899', Biology: '#22C55E' }, KIND = { Physics: 'phys', Chemistry: 'chem', Biology: 'bio' };
for (const d of Object.values(I)) { d.dot = d.dot || DOT[d.lab]; d.kind = d.kind || KIND[d.lab]; d.cam = d.cam || [[0.5, 0.8, 3], [0, 0.4, 0]]; d.hud = d.hud || 'READING'; d.mistakes = d.mistakes || []; d.small = d.small || ''; }

/* ---------- switching, labels, picking ---------- */
const LABS = ['Chemistry', 'Physics', 'Biology'];
const order = LABS.flatMap((l) => Object.keys(I).filter((k) => I[k].lab === l));
const groups = {}; let cur = null, api = null, selected = -1, showLabels = true, spin = false, labFilter = 'All', query = '';
$('nav').innerHTML = `<div class="navtools"><div class="chips" role="group" aria-label="Lab">${['All', ...LABS].map((l) => `<button class="chip" data-lab="${l}" aria-pressed="${l === 'All'}">${l}</button>`).join('')}</div><input id="q" type="search" placeholder="Search ${order.length} instruments" aria-label="Search instruments"></div>`
  + LABS.map((l) => `<h3 class="navh" data-h="${l}">${l} <span>${order.filter((k) => I[k].lab === l).length}</span></h3>` + order.filter((k) => I[k].lab === l).map((k) => `<button class="inst" data-k="${k}" data-l="${l}" aria-pressed="false"><span class="dot" style="background:${I[k].dot}"></span><span>${I[k].title}<small>${I[k].small}</small></span></button>`).join('')).join('');
function filterNav() { for (const b of $('nav').querySelectorAll('button.inst')) { const d = I[b.dataset.k]; const ok = (labFilter === 'All' || d.lab === labFilter) && (!query || (d.title + ' ' + d.small + ' ' + d.lab).toLowerCase().includes(query)); b.hidden = !ok; } for (const h of $('nav').querySelectorAll('.navh')) h.hidden = labFilter !== 'All' && h.dataset.h !== labFilter; for (const c of $('nav').querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(c.dataset.lab === labFilter)); }
$('nav').addEventListener('click', (e) => { const c = e.target.closest('button[data-lab]'); if (c) { labFilter = c.dataset.lab; filterNav(); return; } const b = e.target.closest('button[data-k]'); if (b) open(b.dataset.k); });
$('q').addEventListener('input', (e) => { query = e.target.value.trim().toLowerCase(); filterNav(); });
const box3 = new T.Box3(), sph = new T.Sphere();
// Light and contact shadow fitted to the instrument, so shadows are sharp near the base and soft further away.
const CS = { res: 512, h: 0.7, blur: 2.2 };
const csGroup = new T.Group(); scene.add(csGroup);
const csRT = new T.WebGLRenderTarget(CS.res, CS.res), csRT2 = new T.WebGLRenderTarget(CS.res, CS.res); csRT.texture.generateMipmaps = csRT2.texture.generateMipmaps = false;
const csPlane = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(Math.PI / 2), new T.MeshBasicMaterial({ map: csRT.texture, transparent: true, opacity: 0.85, depthWrite: false })); csPlane.renderOrder = 1; csGroup.add(csPlane);
const csBlurPlane = new T.Mesh(new T.PlaneGeometry(1, 1).rotateX(Math.PI / 2)); csBlurPlane.visible = false; csGroup.add(csBlurPlane);
const csCam = new T.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0, CS.h); csCam.rotation.x = Math.PI / 2; csGroup.add(csCam);
const csDepth = new T.MeshDepthMaterial(); csDepth.depthTest = csDepth.depthWrite = false;
csDepth.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );', 'gl_FragColor = vec4( vec3( 0.0 ), pow( 1.0 - fragCoordZ, 2.2 ) * 1.6 );'); };
const blurMat = (hz) => new T.ShaderMaterial({ uniforms: { tDiffuse: { value: null }, d: { value: 1 / 256 } }, depthTest: false, depthWrite: false,
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform float d; varying vec2 vUv; void main(){ vec4 s = vec4(0.0); ${[[-4, 0.051], [-3, 0.0918], [-2, 0.12245], [-1, 0.1531], [0, 0.1633], [1, 0.1531], [2, 0.12245], [3, 0.0918], [4, 0.051]].map(([o, w]) => `s += texture2D(tDiffuse, vUv + vec2(${hz ? `${o}.0 * d, 0.0` : `0.0, ${o}.0 * d`})) * ${w};`).join(' ')} gl_FragColor = s; }` });
const csH = blurMat(true), csV = blurMat(false);
function csBlur(a) { csBlurPlane.visible = true; csBlurPlane.material = csH; csH.uniforms.tDiffuse.value = csRT.texture; csH.uniforms.d.value = a / 256; renderer.setRenderTarget(csRT2); renderer.render(csBlurPlane, csCam); csBlurPlane.material = csV; csV.uniforms.tDiffuse.value = csRT2.texture; csV.uniforms.d.value = a / 256; renderer.setRenderTarget(csRT); renderer.render(csBlurPlane, csCam); csBlurPlane.visible = false; }
const csHidden = [];
function contactShadow() {
  bench.visible = false; csPlane.visible = false; csHidden.length = 0;
  groups[cur].group.traverse((o) => { if (!o.isMesh || !o.visible) return; const m = [].concat(o.material)[0]; if (m.transmission > 0 || (m.transparent && m.opacity < 0.95) || m.blending === T.AdditiveBlending) { o.visible = false; csHidden.push(o); } });
  const bg = scene.background; scene.background = null; scene.overrideMaterial = csDepth;
  const ca = renderer.getClearAlpha(); renderer.setClearAlpha(0); renderer.setRenderTarget(csRT); renderer.clear(); renderer.render(scene, csCam);
  scene.overrideMaterial = null; csBlur(CS.blur); csBlur(CS.blur * 0.4);
  renderer.setRenderTarget(null); renderer.setClearAlpha(ca); scene.background = bg;
  for (const o of csHidden) o.visible = true; bench.visible = true; csPlane.visible = true;
}
function fitLights() {
  box3.setFromObject(groups[cur].group); box3.getBoundingSphere(sph); const c = sph.center, R = sph.radius * 1.08;
  key.target.position.copy(c); key.position.copy(c).addScaledVector(KEYDIR, R + 6); Object.assign(key.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 0.1, far: 2 * R + 8 }); key.shadow.camera.updateProjectionMatrix();
  const w = box3.max.x - box3.min.x, dz = box3.max.z - box3.min.z, S = Math.max(w, dz) + 0.9;
  csGroup.position.set((box3.min.x + box3.max.x) / 2, 0.0015, (box3.min.z + box3.max.z) / 2); csPlane.scale.set(S, -1, S); csBlurPlane.scale.set(S, 1, S); csBlurPlane.position.y = CS.h / 2;
  Object.assign(csCam, { left: -S / 2, right: S / 2, top: S / 2, bottom: -S / 2 }); csCam.updateProjectionMatrix();
}
function resetView() {
  const [p, t] = I[cur].cam; if (I[cur].fit) { sph.center.set(...I[cur].fit[0]); sph.radius = I[cur].fit[1]; } else { box3.setFromObject(groups[cur].group); box3.getBoundingSphere(sph); }
  const dir = new T.Vector3(...p).sub(new T.Vector3(...t)).normalize();
  const vf = (camera.fov * Math.PI) / 360, hf = Math.atan(Math.tan(vf) * camera.aspect);
  const dist = (sph.radius * 1.05) / Math.sin(Math.min(vf, hf));
  controls.target.copy(sph.center); camera.position.copy(sph.center).addScaledVector(dir, dist); controls.maxDistance = dist * 2.5; controls.update();
}
function open(k) {
  if (cur) groups[cur].group.visible = false;
  if (!groups[k]) { const group = new T.Group(); scene.add(group); groups[k] = { group, api: I[k].build(group) }; group.updateMatrixWorld(true); }
  cur = k; api = groups[k].api; groups[k].group.visible = true; selected = -1;
  const d = I[k]; fig.className = 'fig' + (d.kind === 'chem' ? '' : ' ' + d.kind); { const b = BENCH[d.kind]; benchMat.map = b.map; benchMat.roughnessMap = b.rough; benchMat.roughness = b.r; benchMat.clearcoat = b.cc; } scene.background = BACK[d.kind]; fitLights();
  $('eye').style.display = k === 'microscope' ? 'block' : 'none';
  for (const b of $('nav').querySelectorAll('button.inst')) b.setAttribute('aria-pressed', String(b.dataset.k === k));
  $('lab').textContent = d.lab; $('name').textContent = d.title; $('desc').textContent = d.desc; $('hudLabel').textContent = d.hud;
  $('mistakes').innerHTML = d.mistakes.map((m) => `<li>${m}</li>`).join('');
  resetView(); buildControls(); buildParts(); render();
  try { localStorage.setItem('vlab-inst', k); } catch (e) {}
  try { if (location.hash !== '#' + k) history.replaceState(null, '', '#' + k); } catch (e) {}
}
function buildControls() {
  const box = $('ctl'); box.innerHTML = ''; api.controls.forEach((c, ci) => {
    if (c.t === 'range') { const id = `r${ci}`; const wrap = document.createElement('div'); wrap.innerHTML = `<label for="${id}"><span>${c.label}</span><output id="${id}o"></output></label><input id="${id}" type="range" min="${c.min}" max="${c.max}" step="${c.step}">`; box.append(wrap); const inp = wrap.querySelector('input'); inp.value = c.get(); inp.addEventListener('input', () => { c.set(+inp.value); inp.value = c.get(); render(); }); }
    else { const row = document.createElement('div'); row.className = 'row'; c.items.forEach(([label, fn, main]) => { const b = document.createElement('button'); b.textContent = label; if (main) b.className = 'main'; b.addEventListener('click', () => { fn(); render(); }); row.append(b); }); box.append(row); }
  });
}
function buildParts() {
  $('parts').innerHTML = api.parts.map((p, i) => `<li><button data-i="${i}" aria-pressed="false"><i>${i + 1}</i>${p.name}</button></li>`).join('');
  $('labels').innerHTML = api.parts.map((p, i) => `<span class="lbl" data-i="${i}"><i>${i + 1}</i>${p.name}</span>`).join('');
  $('partInfo').textContent = 'Tap a part in the list or on the model.';
}
const glowCol = new T.Color(0x0e6a7a);
function select(i) {
  selected = selected === i ? -1 : i;
  const on = new Set(selected >= 0 ? api.parts[selected].meshes : []);
  api.parts.forEach((p) => p.meshes.forEach((m) => [].concat(m.material).forEach((mt) => { if (!mt.emissive) return; if (mt.userData.e0 === undefined) { mt.userData.e0 = mt.emissive.getHex(); mt.userData.ei = mt.emissiveIntensity; } if (on.has(m)) { mt.emissive.copy(glowCol); mt.emissiveIntensity = 1; } else { mt.emissive.setHex(mt.userData.e0); mt.emissiveIntensity = mt.userData.ei; } })));
  for (const b of $('parts').querySelectorAll('button')) b.setAttribute('aria-pressed', String(+b.dataset.i === selected));
  for (const l of $('labels').children) l.classList.toggle('on', +l.dataset.i === selected);
  $('partInfo').textContent = selected < 0 ? 'Tap a part in the list or on the model.' : api.parts[selected].info;
}
$('parts').addEventListener('click', (e) => { const b = e.target.closest('button[data-i]'); if (b) select(+b.dataset.i); });
$('labels').addEventListener('click', (e) => { const l = e.target.closest('.lbl'); if (l) select(+l.dataset.i); });
const ray = new T.Raycaster(), ptr = new T.Vector2(); let down = null;
renderer.domElement.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
renderer.domElement.addEventListener('pointerup', (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return; const r = renderer.domElement.getBoundingClientRect();
  ptr.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera);
  for (const hit of ray.intersectObjects(groups[cur].group.children, true)) { const i = api.parts.findIndex((p) => p.meshes.includes(hit.object)); if (i >= 0) { select(i); return; } }
});
$('tLabels').addEventListener('click', (e) => { showLabels = !showLabels; e.currentTarget.setAttribute('aria-pressed', String(showLabels)); $('labels').style.display = showLabels ? '' : 'none'; });
$('tSpin').addEventListener('click', (e) => { spin = !spin; e.currentTarget.setAttribute('aria-pressed', String(spin)); controls.autoRotate = spin && !reduce; });
$('tReset').addEventListener('click', resetView);
function render() {
  $('hudValue').textContent = api.reading(); $('status').textContent = api.status();
  api.controls.forEach((c, ci) => { if (c.t === 'range') { const o = $(`r${ci}o`); if (o) o.textContent = c.unit(c.get()); } });
}

/* ---------- loop ---------- */
const v = new T.Vector3(); let last = performance.now(), statusT = 0, clock = 0, fitted = '';
function size() { const w = fig.clientWidth, h = fig.clientHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); const k = `${cur}:${(w / h).toFixed(2)}`; if (cur && fitted !== k) { fitted = k; resetView(); } }
new ResizeObserver(size).observe(fig);
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now; clock += dt;
  api.update(dt, clock); controls.update(); contactShadow(); renderer.render(scene, camera);
  if (showLabels) { const w = fig.clientWidth, h = fig.clientHeight; const ls = $('labels').children; api.parts.forEach((p, i) => { v.copy(p.at).applyMatrix4(groups[cur].group.matrixWorld).project(camera); const el = ls[i]; if (!el) return; el.style.display = v.z < 1 ? '' : 'none'; el.style.transform = `translate(${(v.x * 0.5 + 0.5) * w}px, ${(-v.y * 0.5 + 0.5) * h}px) translate(-50%, -50%)`; }); }
  statusT += dt; if (statusT > 0.15) { statusT = 0; render(); }
  requestAnimationFrame(frame);
}
let start = 'titration'; try { start = localStorage.getItem('vlab-inst') || start; } catch (e) {}
const fromHash = location.hash.slice(1); if (order.includes(fromHash)) start = fromHash;
// In the app the page says which instrument to open first (the hash may not be settable on an about:blank page).
if (order.includes(window.LAB3D_START)) start = window.LAB3D_START; if (!order.includes(start)) start = 'titration';
addEventListener('hashchange', () => { const k = location.hash.slice(1); if (order.includes(k) && k !== cur) open(k); });
// For the app bridge (bridge.js): switch instruments and say which is open, without going through the hash.
window.lab3dStudio = { open: (k) => { if (order.includes(k) && k !== cur) open(k); }, current: () => cur };
size(); open(start); requestAnimationFrame(frame);
}
