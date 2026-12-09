/* BoshPlus 3D Instrument Studio: the rest of the catalogue. Registered into real.js through window.VLAB_EXTRA. 1 unit = 10 cm. */
window.VLAB_EXTRA = (L) => {
const { T, M, mesh, cyl, lathe, rrect, extrude, slab, canvasTex, font, part, reduce, I, knurl, V2, smudge, scratch, rnd } = L;
const V3 = (x, y, z) => new T.Vector3(x, y, z);

/* ---------- shared builders ---------- */
// A vessel of real wall thickness from its outer profile ([r, y] from the base centre upwards), with a rolled, fire-polished rim.
const vessel = (outer, wall) => { const y0 = outer[0][1], [rT, yT] = outer[outer.length - 1]; const inner = outer.slice(1).reverse().map(([r, y]) => [Math.max(0.0005, r - wall), Math.max(y, y0 + wall)]); const rb = wall * 0.75, cx = rT - wall / 2, lip = []; for (let i = 1; i < 10; i++) { const a = (i / 10) * Math.PI; lip.push([cx + Math.cos(a) * (wall / 2 + rb * 0.25), yT + Math.sin(a) * rb]); } return [...outer, ...lip, ...inner, [0.0005, y0 + wall]]; };
const radiusAt = (outer, y) => { for (let i = 1; i < outer.length; i++) { const [r0, y0] = outer[i - 1], [r1, y1] = outer[i]; if (y1 !== y0 && y >= Math.min(y0, y1) && y <= Math.max(y0, y1)) return r0 + ((r1 - r0) * (y - y0)) / (y1 - y0); } return outer[outer.length - 1][0]; };
const liquidPts = (outer, wall, level) => { const y0 = outer[0][1] + wall + 0.002, ri = (y) => Math.max(0.0005, radiusAt(outer, y) - wall - 0.002); const mid = outer.filter(([, y]) => y > y0 && y < level).map(([r, y]) => [Math.max(0.0005, r - wall - 0.002), y]); return [[0.0005, y0], [ri(y0), y0], ...mid, [ri(level), level], [0.0005, level]]; };
const setLiquid = (m, outer, wall, level) => { m.geometry.dispose(); m.geometry = lathe(liquidPts(outer, wall, Math.max(outer[0][1] + wall + 0.004, level)), 64); };
// A printed band of graduations wrapped round a cylinder. draw(ctx, w, h, yToPx).
const band = (parent, r, yA, yB, draw, o = {}) => { const arc = o.arc || Math.PI / 2.2; const tex = canvasTex(o.w || 512, o.h || 4096, (c, w, h) => draw(c, w, h, (y) => ((yB - y) / (yB - yA)) * h)); return mesh(cyl(r, r, yB - yA, 48, true, -arc / 2 + (o.turn || 0), arc), M.print(tex), parent, o.x || 0, (yA + yB) / 2, o.z || 0, false); };
const ticks = (color = '#16245e') => (c, w, h, Y, marks) => { c.fillStyle = color; c.font = font(90, 800); for (const [y, len, label] of marks) { const py = Y(y); c.fillRect(20, py - 5, len, 10); if (label !== undefined) c.fillText(String(label), len + 40, py + 32); } };
// Retort stand with boss and arm.
const stand = (g, x, z, h = 2.6, armY = 1.8, reach = 0.42) => { const base = mesh(slab(0.8, 0.05, 0.5, 0.05, 0.01), M.castIron(), g, x + 0.1, 0.025, z); const rod = mesh(cyl(0.018, 0.018, h, 40), M.chrome(), g, x - 0.15, h / 2, z); const boss = mesh(slab(0.1, 0.09, 0.1, 0.02, 0.005), M.castIron(0x2b2f37), g, x - 0.15, armY - 0.045, z); const arm = mesh(cyl(0.012, 0.012, reach, 24), M.chrome(), g, x - 0.15 + reach / 2, armY, z); arm.rotation.z = Math.PI / 2; return [base, rod, boss, arm]; };
const gauzeTex = canvasTex(512, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.strokeStyle = '#6c6f76'; c.lineWidth = 2; for (let i = 0; i < w; i += 10) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, h); c.stroke(); c.beginPath(); c.moveTo(0, i); c.lineTo(w, i); c.stroke(); } c.fillStyle = '#e9e6df'; c.beginPath(); c.arc(w / 2, h / 2, 150, 0, 7); c.fill(); });
const tripod = (g, x, z, top = 0.75, gauze = true) => { const iron = M.castIron(0x30343d); const ring = mesh(new T.TorusGeometry(0.22, 0.012, 12, 48), iron, g, x, top, z); ring.rotation.x = Math.PI / 2; const legs = [0, 1, 2].map((i) => { const a = (i * 2 * Math.PI) / 3; const l = mesh(cyl(0.011, 0.011, top + 0.03, 12), iron, g, x + Math.cos(a) * 0.25, top / 2, z + Math.sin(a) * 0.25); l.rotation.set(-Math.sin(a) * 0.1, 0, Math.cos(a) * 0.1); return l; }); const out = [ring, ...legs]; if (gauze) out.push(mesh(new T.PlaneGeometry(0.56, 0.56), new T.MeshStandardMaterial({ map: gauzeTex, transparent: true, alphaTest: 0.3, side: T.DoubleSide, metalness: 0.4, roughness: 0.6 }), g, x, top + 0.014, z)); if (gauze) out[out.length - 1].rotation.x = -Math.PI / 2; return out; };
const flameMat = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide });
const burner = (g, x, z) => { const b = mesh(lathe([[0.0005, 0], [0.16, 0], [0.16, 0.03], [0.05, 0.06], [0.0005, 0.06]], 64), M.castIron(0x30343d), g, x, 0, z); const tube = mesh(cyl(0.035, 0.035, 0.55, 48), M.chrome(), g, x, 0.33, z); const fo = new T.Mesh(new T.ConeGeometry(0.045, 0.26, 32, 1, true), flameMat(0x5f7bff, 0.45)); fo.position.set(x, 0.74, z); g.add(fo); const fi = new T.Mesh(new T.ConeGeometry(0.028, 0.1, 32, 1, true), flameMat(0x8fb4ff, 0.9)); fi.position.set(x, 0.66, z); g.add(fi); return { meshes: [b, tube], flame: [fo, fi] }; };
const beam = (parent, a, b, color = 0xfff2b0, r = 0.006, op = 0.9) => { const d = new T.Vector3().subVectors(b, a); const m = new T.Mesh(cyl(r, r, d.length(), 8, true), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: T.AdditiveBlending, depthWrite: false })); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()); parent.add(m); return m; };
const lcd = (w, h, color = '#1f2a1a', bg = '#a9b99a') => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); const tex = new T.CanvasTexture(c); tex.encoding = T.sRGBEncoding; let last = null; const set = (text, small = '') => { if (text + small === last) return; last = text + small; x.fillStyle = bg; x.fillRect(0, 0, w, h); x.fillStyle = color; x.textAlign = 'right'; x.font = `700 ${h * 0.5}px "Courier New", monospace`; x.fillText(text, w - 20, h * 0.72); if (small) { x.font = `700 ${h * 0.2}px Arial`; x.textAlign = 'left'; x.fillText(small, 16, h * 0.28); } tex.needsUpdate = true; }; return { tex, set }; };
const label = (text, sub = '', w = 512, h = 256, bg = '#f4efe2') => canvasTex(w, h, (c) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = '#b44'; c.lineWidth = 6; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = '#1b1d24'; c.font = font(64, 900); c.textAlign = 'center'; c.fillText(text, w / 2, h / 2 + 10); c.font = font(30, 700); c.fillText(sub, w / 2, h / 2 + 60); });
const ok = (s) => () => s; // a fixed status line

/* ---------- organic modelling: noise, sculpted tubes, petals, painted vertex colour ---------- */
const hash3 = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
const noise3 = (x, y, z) => { const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z); const fx = x - X, fy = y - Y, fz = z - Z; const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), w = fz * fz * (3 - 2 * fz); const l = (a, b, t) => a + (b - a) * t; const h = (i, j, k) => hash3(X + i, Y + j, Z + k); return l(l(l(h(0, 0, 0), h(1, 0, 0), u), l(h(0, 1, 0), h(1, 1, 0), u), v), l(l(h(0, 0, 1), h(1, 0, 1), u), l(h(0, 1, 1), h(1, 1, 1), u), v), w); };
// Colours are written as sRGB hex but vertex colours are linear light: convert, or everything looks washed out.
const lin = (h) => new T.Color(h).convertSRGBToLinear();
const fbm = (x, y, z) => noise3(x, y, z) * 0.55 + noise3(x * 2.1 + 5, y * 2.1, z * 2.1) * 0.3 + noise3(x * 4.3 + 9, y * 4.3, z * 4.3) * 0.15;
// Push vertices in and out along their normals with smooth noise, and paint a mottled colour (with optional darker spots).
const organic = (geo, { amp = 0.01, freq = 6, col = 0xffffff, mott = 0.25, spots = 0, spotCol = 0x000000, spotAt = 0.66, seed = 0 } = {}) => {
  const p = geo.attributes.position, n = geo.attributes.normal, c = lin(col), sc = lin(spotCol), tmp = new T.Color(), cols = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), d = (fbm(x * freq + seed, y * freq, z * freq) - 0.5) * amp;
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d);
    tmp.copy(c).multiplyScalar(1 - mott / 2 + mott * fbm(x * freq * 2.3 + 17 + seed, y * freq * 2.3, z * freq * 2.3));
    if (spots) { const sp = noise3(x * spots + seed, y * spots + 3, z * spots); if (sp > spotAt) tmp.lerp(sc, Math.min(1, (sp - spotAt) * 7)); }
    cols.set([tmp.r, tmp.g, tmp.b], i * 3);
  }
  geo.setAttribute('color', new T.BufferAttribute(cols, 3)); geo.computeVertexNormals(); return geo;
};
// Re-colour vertices: fn(colour, x, y, z, u, v) may read and change the colour already there.
const paint = (geo, fn) => { const p = geo.attributes.position, uv = geo.attributes.uv; let a = geo.attributes.color; if (!a) { a = new T.BufferAttribute(new Float32Array(p.count * 3).fill(1), 3); geo.setAttribute('color', a); } const c = new T.Color(); c.setHex = function (h) { T.Color.prototype.setHex.call(this, h); return this.convertSRGBToLinear(); }; for (let i = 0; i < p.count; i++) { c.setRGB(a.getX(i), a.getY(i), a.getZ(i)); fn(c, p.getX(i), p.getY(i), p.getZ(i), uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0); a.setXYZ(i, c.r, c.g, c.b); } return geo; };
// A tube along a curve whose radius changes along its length: r(t). sx/sy squash the cross-section.
const tubeVar = (curve, segs, radial, rFn, { sx = 1, sy = 1 } = {}) => {
  const fr = curve.computeFrenetFrames(segs, false), pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) { const t = i / segs, P = curve.getPointAt(t), N = fr.normals[i], B = fr.binormals[i], r = rFn(t); for (let j = 0; j <= radial; j++) { const a = (j / radial) * Math.PI * 2, cx = -Math.cos(a) * r * sx, cy = Math.sin(a) * r * sy; pos.push(P.x + cx * N.x + cy * B.x, P.y + cx * N.y + cy * B.y, P.z + cx * N.z + cy * B.z); uv.push(t, j / radial); } }
  for (let i = 0; i < segs; i++) for (let j = 0; j < radial; j++) { const a = i * (radial + 1) + j, b = a + radial + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
const curve = (pts) => new T.CatmullRomCurve3(pts.map((p) => (p.isVector3 ? p : V3(...p))));
// A petal or leaf: grows along +y, cupped towards +z, tip bending away from +z.
const petalGeo = (W, Lg, { cup = 0.3, bend = 0.1, ripple = 0, shape = (v) => Math.sin(Math.PI * Math.pow(v, 0.75)), nu = 14, nv = 28 } = {}) => {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) { const v = j / nv, w = W * Math.max(0.002, shape(v)); for (let i = 0; i <= nu; i++) { const u = (i / nu) * 2 - 1; pos.push(u * w, v * Lg, cup * w * u * u - bend * Lg * v * v + ripple * Math.sin(u * 7 + v * 5) * Math.abs(u) * v); uv.push((u + 1) / 2, v); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i, b = a + nu + 1; idx.push(a, a + 1, b, a + 1, b + 1, b); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
};
// Put a petal or leaf on a pivot: spun round the stem by `a`, raised `tilt` radians above horizontal.
const onPivot = (parent, geo, mat, x, y, z, a, tilt, roll = 0) => { const pv = new T.Group(); pv.position.set(x, y, z); pv.rotation.y = a; parent.add(pv); const r = new T.Group(); r.rotation.z = roll; pv.add(r); const m = mesh(geo, mat, r); m.rotation.x = -(Math.PI / 2 - tilt); m.userData.front = -Math.cos(a) > 0.05; return m; };
const petalTex = (base, mid, tip, vein, veins = 16) => canvasTex(256, 512, (c, w, h) => { const gr = c.createLinearGradient(0, h, 0, 0); gr.addColorStop(0, base); gr.addColorStop(0.28, mid); gr.addColorStop(1, tip); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.strokeStyle = vein; for (let i = 0; i < veins; i++) { const u = (i + 0.5) / veins; c.lineWidth = 0.8 + rnd() * 1.6; c.globalAlpha = 0.25 + rnd() * 0.35; c.beginPath(); c.moveTo(w / 2, h); c.bezierCurveTo(w / 2 + (u - 0.5) * w * 0.3, h * 0.65, u * w, h * 0.35, u * w + (rnd() - 0.5) * 12, 0); c.stroke(); } c.globalAlpha = 1; for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(255,255,255,${rnd() * 0.07})`; c.fillRect(rnd() * w, rnd() * h, 2, 2); } });
const leafTex = (light, dark, vein = 'rgba(215,240,170,.8)') => canvasTex(256, 512, (c, w, h) => { const gr = c.createLinearGradient(0, 0, w, 0); gr.addColorStop(0, dark); gr.addColorStop(0.5, light); gr.addColorStop(1, dark); c.fillStyle = gr; c.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(0,35,0,${rnd() * 0.09})`; c.fillRect(rnd() * w, rnd() * h, 2, 2); } c.strokeStyle = vein; c.lineWidth = 6; c.beginPath(); c.moveTo(w / 2, h); c.lineTo(w / 2, 0); c.stroke(); c.lineWidth = 2.2; c.globalAlpha = 0.7; for (let i = 1; i < 10; i++) { const y = h - i * (h / 10.5); for (const s of [-1, 1]) { c.beginPath(); c.moveTo(w / 2, y + 30); c.quadraticCurveTo(w / 2 + s * w * 0.22, y, w / 2 + s * w * 0.47, y - 46); c.stroke(); } } c.globalAlpha = 0.35; c.lineWidth = 1; for (let i = 0; i < 160; i++) { const x = rnd() * w, y = rnd() * h; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (rnd() - 0.5) * 30, y + (rnd() - 0.5) * 30); c.stroke(); } c.globalAlpha = 1; });
const flesh = ({ r = 0.42, cc = 0.6, side = T.FrontSide, sheen = 0, sheenColor = 0xffffff, color = 0xffffff } = {}) => new T.MeshPhysicalMaterial({ vertexColors: true, color, roughness: r, clearcoat: cc, clearcoatRoughness: 0.3, side, sheen, sheenColor: new T.Color(sheenColor), sheenRoughness: 0.5 });

/* =================================================================== PHYSICS */

I.pendulum = { title: 'Simple pendulum', lab: 'Physics', small: 'T = 2π√(l/g)',
  desc: 'A brass bob on a light thread, held between two halves of a split cork in a clamp. Pull it aside a few degrees, release, and time 20 oscillations past the fiducial mark.',
  mistakes: ['Swinging it through a large angle (keep it under 10°).', 'Timing one swing instead of 20.', 'Measuring the length to the top of the bob, not its centre.'],
  cam: [[0.4, 1.3, 3.4], [0, 1.0, 0]], hud: 'PERIOD · s',
  build(g) {
    const st = { l: 60, on: false, t: 0, count: 0, phase: 0 }; const TOP = 2.1;
    const st2 = stand(g, -0.1, 0, 2.5, TOP, 0.3);
    const cork = [mesh(new T.BoxGeometry(0.05, 0.1, 0.06), new T.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.9 }), g, -0.022, TOP - 0.02, 0), mesh(new T.BoxGeometry(0.05, 0.1, 0.06), new T.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.9 }), g, 0.022, TOP - 0.02, 0)];
    const pivot = new T.Group(); pivot.position.set(0, TOP - 0.07, 0); g.add(pivot);
    const thread = mesh(cyl(0.002, 0.002, 1, 8), new T.MeshStandardMaterial({ color: 0xe8e2d0, roughness: 0.9 }), pivot);
    const bob = mesh(new T.SphereGeometry(0.06, 48, 32), M.brass(), pivot); const hook = mesh(new T.TorusGeometry(0.012, 0.003, 8, 20), M.brass(), pivot);
    const mark = mesh(cyl(0.004, 0.004, 0.3, 12), M.plastic(0x2f5bff), g, 0, 0.15, 0.12); const markBase = mesh(slab(0.12, 0.02, 0.12, 0.02, 0.004), M.castIron(), g, 0, 0.01, 0.12);
    const api = {
      parts: [part('Bob', 'A dense brass sphere: its centre of mass is where the length is measured to.', [bob, hook], V3(0.1, 1.1, 0)), part('Thread', 'Light and inextensible. Its length l is from the cork to the centre of the bob.', [thread], V3(0.06, 1.7, 0)), part('Split cork', 'Grips the thread so the pivot is a fixed point.', cork, V3(0.1, TOP + 0.05, 0)), part('Fiducial mark', 'A fixed pointer below the rest position. Count each time the bob passes it in the same direction.', [mark, markBase], V3(0.1, 0.32, 0.12)), part('Retort stand', 'Holds the clamp rigidly so the support does not swing too.', st2, V3(-0.25, 1.0, 0))],
      controls: [{ t: 'range', label: 'Length l', min: 20, max: 100, step: 1, get: () => st.l, set: (v) => { st.l = v; }, unit: (v) => `${v} cm` }, { t: 'buttons', items: [['Release', () => { st.on = true; st.t = 0; st.count = 0; }, true], ['Stop', () => { st.on = false; }]] }],
      period: () => 2 * Math.PI * Math.sqrt(st.l / 100 / 9.81),
      update(dt) { const Lu = 0.4 + (st.l / 100) * 1.5; thread.scale.y = Lu - 0.06; thread.position.y = -(Lu - 0.06) / 2; bob.position.y = -Lu; hook.position.y = -Lu + 0.066; if (st.on) { st.t += dt; st.count = Math.floor(st.t / api.period()); } pivot.rotation.z = st.on && !reduce ? (8 * Math.PI / 180) * Math.cos((2 * Math.PI * st.t) / api.period()) : 0; },
      reading: () => api.period().toFixed(2),
      status: () => st.on ? `Oscillations: ${Math.min(st.count, 99)}. Time for 20 would be ${(20 * api.period()).toFixed(1)} s.` : 'Pull the bob aside under 10°, then release.'
    };
    return api;
  } };

I.metrerule = { title: 'Metre rule', lab: 'Physics', small: '0–100 cm, 1 mm divisions',
  desc: 'A hardwood metre rule with millimetre graduations on both edges, balanced on a knife edge. Move the pivot: it only balances at the centre of mass.',
  mistakes: ['Reading with your eye not straight above the mark (parallax).', 'Measuring from the worn end instead of a clear mark.', 'Reading to the nearest centimetre instead of the nearest millimetre.'],
  cam: [[0, 2.2, 3.4], [0, 0.5, 0]], fit: [[0, 0.5, 0], 5.1], hud: 'PIVOT · cm',
  build(g) {
    const st = { p: 50, tilt: 0 };
    const scaleTex = canvasTex(8192, 256, (c, w, h) => { c.fillStyle = '#d8b27a'; c.fillRect(0, 0, w, h); for (let i = 0; i < 400; i++) { c.fillStyle = `rgba(120,80,40,${0.04 + Math.random() * 0.05})`; c.fillRect(0, Math.random() * h, w, 1 + Math.random() * 3); } c.fillStyle = '#121212'; c.font = font(56, 800); for (let i = 0; i <= 1000; i++) { const x = 40 + (i / 1000) * (w - 80); const len = i % 10 === 0 ? 70 : i % 5 === 0 ? 50 : 30; c.fillRect(x - 1.5, 0, 3, len); c.fillRect(x - 1.5, h - len, 3, len); if (i % 10 === 0) c.fillText(String(i / 10), x + 4, 128); } });
    const wood = new T.MeshPhysicalMaterial({ map: scaleTex, roughness: 0.55, clearcoat: 0.3, clearcoatRoughness: 0.4 });
    const beamG = new T.Group(); beamG.position.y = 0.62; g.add(beamG);
    const rule = mesh(new T.BoxGeometry(10.08, 0.03, 0.26), [M.plastic(0xc49a62), M.plastic(0xc49a62), wood, M.plastic(0xc49a62), M.plastic(0xc49a62), M.plastic(0xc49a62)], beamG);
    const caps = [-5.04, 5.04].map((x) => mesh(new T.BoxGeometry(0.02, 0.034, 0.264), M.brass(), beamG, x, 0, 0));
    const knifeShape = new T.Shape(); knifeShape.moveTo(-0.12, 0); knifeShape.lineTo(0.12, 0); knifeShape.lineTo(0, 0.6); knifeShape.closePath();
    const knife = mesh(extrude(knifeShape, 0.3, 0.005), M.castIron(0x30343d), g, 0, 0, 0);
    const api = {
      parts: [part('Scale', 'Millimetres on both edges; numbers every centimetre. Read straight down to avoid parallax.', [rule], V3(-2, 0.75, 0.1)), part('Brass end caps', 'Protect the ends so zero stays sharp. Still, measure between two clear marks.', caps, V3(4.9, 0.75, 0)), part('Knife edge', 'A sharp pivot so the rule balances on a line, not a surface.', [knife], V3(0.25, 0.3, 0.1))],
      controls: [{ t: 'range', label: 'Pivot position', min: 30, max: 70, step: 0.5, get: () => st.p, set: (v) => { st.p = v; }, unit: (v) => `${v.toFixed(1)} cm` }],
      update(dt) { const off = (st.p - 50) / 10; beamG.position.x = -off; const goal = Math.abs(st.p - 50) < 0.6 ? 0 : Math.sign(st.p - 50) * 0.05; st.tilt += reduce ? goal - st.tilt : (goal - st.tilt) * Math.min(1, dt * 4); beamG.rotation.z = st.tilt; beamG.position.y = 0.62 + Math.abs(off) * Math.sin(Math.abs(st.tilt)) * 0; knife.position.x = 0; },
      reading: () => st.p.toFixed(1),
      status: () => Math.abs(st.p - 50) < 0.6 ? 'Balanced: its centre of mass is at 50.0 cm.' : `It tips ${st.p > 50 ? 'left' : 'right'}: the centre of mass is not over the pivot.`
    };
    return api;
  } };

I.rheostat = { title: 'Rheostat', lab: 'Physics', small: '0–20 Ω, sliding contact',
  desc: 'A variable resistor: bare constantan wire wound on a ceramic tube, with a sliding contact on a bar above. Sliding it changes how much wire the current passes through.',
  mistakes: ['Connecting both end terminals: then sliding changes nothing.', 'Starting with the slider at zero resistance and a large current.', 'Touching the coil after a long run: it gets hot.'],
  cam: [[0.6, 1.0, 2.6], [0, 0.3, 0]], hud: 'RESISTANCE · Ω',
  build(g) {
    const st = { pos: 0.6 }; const LEN = 1.6;
    const coilTex = canvasTex(64, 2048, (c, w, h) => { c.fillStyle = '#e9e4d8'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { const gr = c.createLinearGradient(0, y, 0, y + 7); gr.addColorStop(0, '#8a5a2b'); gr.addColorStop(0.5, '#e8b276'); gr.addColorStop(1, '#7a4a22'); c.fillStyle = gr; c.fillRect(0, y, w, 6); } });
    const coil = mesh(cyl(0.15, 0.15, LEN, 64), new T.MeshPhysicalMaterial({ map: coilTex, metalness: 0.7, roughness: 0.35 }), g, 0, 0.3, 0); coil.rotation.z = Math.PI / 2;
    const ends = [-1, 1].map((s) => mesh(slab(0.06, 0.5, 0.34, 0.03, 0.006), M.enamel(0x2a2d36), g, s * (LEN / 2 + 0.05), 0.0, 0));
    ends.forEach((e) => { e.position.y = 0.25; });
    const bar = mesh(new T.BoxGeometry(LEN + 0.1, 0.035, 0.035), M.chrome(), g, 0, 0.52, 0);
    const slider = new T.Group(); g.add(slider);
    const sBody = mesh(slab(0.12, 0.08, 0.1, 0.02, 0.006), M.enamel(0x1a1b20), slider, 0, 0.52, 0);
    const knob = mesh(cyl(0.03, 0.035, 0.06, 32), M.plastic(0xc81e1e), slider, 0, 0.6, 0);
    const contact = mesh(new T.BoxGeometry(0.02, 0.07, 0.03), M.brass(), slider, 0, 0.45, 0);
    const posts = [[-LEN / 2 - 0.05, 0.04, 0.17, 0x18191d], [LEN / 2 + 0.05, 0.04, 0.17, 0x18191d], [LEN / 2 + 0.05, 0.56, 0.0, 0xc81e1e]].map(([x, y, z, c]) => mesh(cyl(0.035, 0.035, 0.06, 32), M.knurled(c, 0.45), g, x, y, z));
    const api = {
      parts: [part('Resistance wire', 'Constantan, wound on a ceramic tube. Its resistance barely changes as it warms.', [coil], V3(0.3, 0.5, 0.15)), part('Sliding contact', 'A sprung brass shoe that touches the bare wire. Moving it changes the length of wire in the circuit.', [sBody, knob, contact], V3(0, 0.7, 0)), part('Slider bar', 'Carries the current from the contact to the top terminal.', [bar], V3(-0.6, 0.6, 0)), part('Terminals', 'Use one end terminal and the top terminal for a variable resistor.', posts, V3(0.9, 0.62, 0.05)), part('End frames', 'Hold the tube and bar, and keep the hot coil off the bench.', ends, V3(-0.9, 0.3, 0.2))],
      controls: [{ t: 'range', label: 'Slider position', min: 0, max: 1, step: 0.01, get: () => st.pos, set: (v) => { st.pos = v; }, unit: (v) => `${Math.round(v * 100)}%` }],
      update() { slider.position.x = -LEN / 2 + st.pos * LEN; },
      reading: () => (st.pos * 20).toFixed(1),
      status: () => `Between the left terminal and the slider: ${(st.pos * 20).toFixed(1)} Ω of wire in circuit.`
    };
    return api;
  } };

I.resistors = { title: 'Resistors', lab: 'Physics', small: 'Colour-coded, ±5%',
  desc: 'Carbon-film resistors. The colour bands give the value: first digit, second digit, multiplier, then tolerance (gold ±5%).',
  mistakes: ['Reading the bands from the tolerance end.', 'Forgetting the third band is a multiplier, not a digit.', 'Using a resistor beyond its power rating so it overheats.'],
  cam: [[0.3, 0.6, 1.4], [0, 0.15, 0]], fit: [[0, 0.15, 0], 0.55], hud: 'RESISTANCE · Ω',
  build(g) {
    const COLS = [0x1a1a1a, 0x7a4a22, 0xd62b2b, 0xf28c1e, 0xf2d21e, 0x27a35a, 0x2f5bff, 0x8a3fd1, 0x8d8f96, 0xf4f4f4]; const GOLD = 0xd4af37;
    const VALUES = [[1, 0, 1, '100 Ω'], [4, 7, 1, '470 Ω'], [1, 0, 3, '10 kΩ']]; const st = { v: 1 };
    const body = mesh(lathe([[0.0005, -0.18], [0.04, -0.18], [0.055, -0.14], [0.05, -0.1], [0.046, -0.06], [0.046, 0.06], [0.05, 0.1], [0.055, 0.14], [0.04, 0.18], [0.0005, 0.18]], 64), M.plastic(0xd9c6a0, 0.5), g, 0, 0.2, 0); body.rotation.z = Math.PI / 2;
    const bandMats = [0, 1, 2, 3].map(() => M.plastic(0x000000, 0.4));
    const bands = [-0.11, -0.05, 0.01, 0.12].map((x, i) => { const r = i === 0 ? 0.057 : 0.049; const b = mesh(cyl(r, r, 0.03, 48), bandMats[i], g, x, 0.2, 0); b.rotation.z = Math.PI / 2; return b; });
    const leadCurve = (s) => new T.CatmullRomCurve3([V3(s * 0.18, 0.2, 0), V3(s * 0.3, 0.2, 0), V3(s * 0.36, 0.15, 0), V3(s * 0.38, 0.0, 0)]);
    const leads = [-1, 1].map((s) => mesh(new T.TubeGeometry(leadCurve(s), 24, 0.006, 8), M.chrome(), g));
    const board = mesh(slab(1.0, 0.03, 0.5, 0.03, 0.005), M.plastic(0xf3f0e6, 0.6), g, 0, -0.01, 0);
    const api = {
      parts: [part('Colour bands', 'Digit, digit, multiplier (× 10ⁿ), then tolerance. Gold = ±5%.', bands, V3(-0.05, 0.34, 0)), part('Body', 'Ceramic rod with a carbon film; the spiral cut in the film sets the value.', [body], V3(0.05, 0.1, 0.1)), part('Leads', 'Tinned copper wires to solder or clip to.', leads, V3(0.38, 0.05, 0))],
      controls: [{ t: 'buttons', items: VALUES.map((v, i) => [v[3], () => { st.v = i; }, i === 1]) }],
      update() { const [a, b, m] = VALUES[st.v]; bandMats[0].color.setHex(COLS[a]); bandMats[1].color.setHex(COLS[b]); bandMats[2].color.setHex(COLS[m]); bandMats[3].color.setHex(GOLD); },
      reading: () => VALUES[st.v][3],
      status: () => { const [a, b, m, n] = VALUES[st.v]; return `${['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'][a]}, ${['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white'][b]}, ×10^${m}: ${a}${b} × 10^${m} = ${n} ±5%.`; }
    };
    return api;
  } };

const lensProfile = (R, centre, edge, convex) => { const pts = []; const N = 24; const y = (r) => convex ? edge / 2 + (centre - edge) / 2 * (1 - (r / R) ** 2) : centre / 2 + (edge - centre) / 2 * (r / R) ** 2; for (let i = 0; i <= N; i++) { const r = Math.max(0.0005, (i / N) * R); pts.push([r, -y(r)]); } for (let i = N; i >= 0; i--) { const r = Math.max(0.0005, (i / N) * R); pts.push([r, y(r)]); } return pts; };
const lensBuild = (convex) => (g) => {
  const st = { f: convex ? 15 : -10 }; const Y = 0.75;
  const holder = new T.Group(); holder.position.set(0, Y, 0); g.add(holder);
  const glassMat = M.glass(0xdff5ef);
  const lens = mesh(lathe(lensProfile(0.25, convex ? 0.07 : 0.015, convex ? 0.01 : 0.07, convex), 96), glassMat, holder, 0, 0, 0, false); lens.rotation.z = Math.PI / 2;
  const ring = mesh(new T.TorusGeometry(0.255, 0.018, 16, 64), M.enamel(0x1d1f24), holder); ring.rotation.y = Math.PI / 2;
  const rod = mesh(cyl(0.015, 0.015, Y - 0.25, 24), M.chrome(), g, 0, (Y - 0.25) / 2 + 0.03, 0);
  const base = mesh(slab(0.4, 0.05, 0.3, 0.04, 0.008), M.castIron(), g, 0, 0.025, 0);
  const rays = new T.Group(); g.add(rays); let made = null;
  const draw = () => { rays.clear(); const f = st.f / 10; [-0.15, 0, 0.15].forEach((h) => { beam(rays, V3(-1.6, Y + h, 0), V3(0, Y + h, 0)); const end = convex ? V3(f, Y, 0) : V3(1.2, Y + h + (h * 1.2) / Math.abs(f), 0); if (convex) { beam(rays, V3(0, Y + h, 0), end); beam(rays, end, V3(f + (f), Y - h, 0), 0xfff2b0, 0.006, 0.5); } else { beam(rays, V3(0, Y + h, 0), end); } }); if (convex) { const dot = mesh(new T.SphereGeometry(0.02, 16, 12), new T.MeshBasicMaterial({ color: 0xffd24a }), rays, f, Y, 0, false); } made = st.f; };
  return {
    parts: [part(convex ? 'Convex lens' : 'Concave lens', convex ? 'Thicker in the middle: it converges parallel rays to the principal focus F.' : 'Thinner in the middle: parallel rays spread out as if from a virtual focus on the near side.', [lens], V3(0, Y + 0.32, 0.05)), part('Lens holder', 'Holds the lens upright and centred on the axis.', [ring, rod, base], V3(0.1, 0.25, 0.15)), part('Rays', convex ? 'Parallel rays meet at F, one focal length from the lens.' : 'Traced back, the diverging rays seem to come from F on the left.', [], V3(convex ? 0.9 : 0.9, Y + 0.25, 0))],
    controls: [{ t: 'buttons', items: (convex ? [10, 15] : [-10, -15]).map((f, i) => [`f = ${f} cm`, () => { st.f = f; }, i === 1]) }],
    update() { if (made !== st.f) draw(); },
    reading: () => `${st.f > 0 ? '+' : ''}${st.f}`,
    status: ok(convex ? 'Parallel rays converge to the principal focus.' : 'Parallel rays diverge; the focus is virtual.')
  };
};
I.convexlens = { title: 'Convex lens', lab: 'Physics', small: 'Converging, f = 10 or 15 cm', hud: 'FOCAL LENGTH · cm', desc: 'A biconvex crown-glass lens in a holder, with three parallel rays from a ray box. Thicker in the middle, it brings them to a real focus.', mistakes: ['Measuring to the edge of the lens instead of its centre.', 'Using a non-parallel beam to find f.', 'Touching the glass: fingerprints scatter light.'], cam: [[0.2, 1.2, 3.2], [0, 0.75, 0]], fit: [[0, 0.7, 0], 1.7], build: lensBuild(true) };
I.concavelens = { title: 'Concave lens', lab: 'Physics', small: 'Diverging, f = −10 cm', hud: 'FOCAL LENGTH · cm', desc: 'A biconcave lens in a holder. Thinner in the middle, it spreads parallel rays out as if they came from a virtual focus.', mistakes: ['Giving a concave focal length a positive sign.', 'Expecting a real image on a screen.'], cam: [[0.2, 1.2, 3.2], [0, 0.75, 0]], fit: [[0, 0.7, 0], 1.7], build: lensBuild(false) };

I.prism = { title: 'Glass prism', lab: 'Physics', small: 'Refraction and dispersion',
  desc: 'An equilateral crown-glass prism. White light bends at each face and spreads into a spectrum, violet bent most.',
  mistakes: ['Drawing the ray bending away from the normal on entering glass.', 'Forgetting it bends again on leaving.'],
  cam: [[0.3, 1.2, 2.6], [0.2, 0.3, 0]], fit: [[0.2, 0.3, 0], 1.3], hud: 'ANGLE · °',
  build(g) {
    const s = new T.Shape(); const a = 0.45; s.moveTo(-a / 2, 0); s.lineTo(a / 2, 0); s.lineTo(0, a * 0.866); s.closePath();
    const prism = mesh(extrude(s, 0.4, 0.004), M.glass(0xe6f6f0), g, 0, 0.002, 0, false);
    const rays = new T.Group(); g.add(rays);
    beam(rays, V3(-1.3, 0.05, 0), V3(-0.12, 0.2, 0), 0xffffff, 0.008);
    beam(rays, V3(-0.12, 0.2, 0), V3(0.13, 0.18, 0), 0xffffff, 0.008, 0.6);
    [0xff3030, 0xff8a1e, 0xffe21e, 0x3ccf4e, 0x2f6bff, 0x7a3cff].forEach((c, i) => beam(rays, V3(0.13, 0.18, 0), V3(1.4, -0.05 - i * 0.07, 0.02 * i), c, 0.007, 0.85));
    return {
      parts: [part('Prism', '60° equilateral, crown glass (n ≈ 1.5). Light bends towards the normal on entering, away on leaving.', [prism], V3(0, 0.45, 0.2)), part('White ray', 'A narrow beam from a single slit.', [], V3(-0.8, 0.2, 0)), part('Spectrum', 'Red bends least, violet most: the colours separate (dispersion).', [], V3(1.2, -0.05, 0.1))],
      controls: [], update() {}, reading: () => '60', status: ok('Red, orange, yellow, green, blue, violet: violet is deviated most.')
    };
  } };

I.raybox = { title: 'Ray box', lab: 'Physics', small: '1 or 3 slits',
  desc: 'A lamp in a ventilated metal box with a lens and a slit plate in front. It sends narrow beams across the paper for optics experiments.',
  mistakes: ['Marking the ray with a thick pencil line.', 'Leaving the room lights bright so rays are faint.', 'Touching the hot top after a long run.'],
  cam: [[0.4, 1.6, 2.4], [1.0, 0.1, 0]], fit: [[1.0, 0.1, 0], 1.45], hud: 'SLITS',
  build(g) {
    const st = { slits: 3 };
    const box = mesh(slab(0.5, 0.3, 0.32, 0.03, 0.008), M.enamel(0x22252c), g, 0, 0.15, 0);
    const ventTex = canvasTex(256, 128, (c, w, h) => { c.fillStyle = '#22252c'; c.fillRect(0, 0, w, h); c.fillStyle = '#05060a'; for (let x = 20; x < w - 10; x += 22) c.fillRect(x, 20, 10, h - 40); });
    const vents = mesh(new T.PlaneGeometry(0.3, 0.12), new T.MeshStandardMaterial({ map: ventTex, roughness: 0.6 }), g, 0, 0.19, 0.162);
    const lensM = mesh(cyl(0.07, 0.07, 0.03, 48), M.glass(), g, 0.265, 0.15, 0, false); lensM.rotation.z = Math.PI / 2;
    const plate = mesh(new T.BoxGeometry(0.01, 0.22, 0.24), M.satin(), g, 0.29, 0.13, 0);
    const glow = mesh(cyl(0.06, 0.06, 0.01, 32), new T.MeshBasicMaterial({ color: 0xfff4c8 }), g, 0.282, 0.15, 0, false); glow.rotation.z = Math.PI / 2;
    const cable = mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V3(-0.25, 0.08, 0), V3(-0.5, 0.03, 0.1), V3(-0.9, 0.02, 0.4)]), 30, 0.015, 10), M.rubber(0x111214), g);
    const paper = mesh(new T.PlaneGeometry(2.2, 1.2), new T.MeshStandardMaterial({ color: 0xf7f6f1, roughness: 0.9 }), g, 1.3, 0.002, 0); paper.rotation.x = -Math.PI / 2;
    const rays = new T.Group(); g.add(rays); let made = 0;
    const draw = () => { rays.clear(); const zs = st.slits === 1 ? [0] : [-0.08, 0, 0.08]; zs.forEach((z) => { const m = mesh(new T.PlaneGeometry(2.0, 0.012), new T.MeshBasicMaterial({ color: 0xffb300, transparent: true, opacity: 0.9, depthWrite: false }), rays, 1.3, 0.006, z, false); m.rotation.x = -Math.PI / 2; }); made = st.slits; };
    return {
      parts: [part('Lamp box', 'A 12 V lamp in a ventilated metal box: the vents let the heat out.', [box, vents], V3(-0.1, 0.38, 0.1)), part('Lens', 'Makes the light from the lamp nearly parallel.', [lensM], V3(0.3, 0.3, 0.1)), part('Slit plate', 'Changeable: one slit for one ray, three for a parallel set.', [plate, glow], V3(0.32, 0.3, -0.1)), part('Rays on paper', 'Trace each ray with two crosses far apart, then join them with a sharp pencil.', [paper], V3(1.6, 0.05, 0.2)), part('Power lead', 'To a 12 V supply, never the mains directly.', [cable], V3(-0.7, 0.05, 0.3))],
      controls: [{ t: 'buttons', items: [['One slit', () => { st.slits = 1; }], ['Three slits', () => { st.slits = 3; }, true]] }],
      update() { if (made !== st.slits) draw(); }, reading: () => String(st.slits), status: ok('Narrow beams along the paper: mark two crosses on each.')
    };
  } };

I.springbalance = { title: 'Spring balance', lab: 'Physics', small: '0–10 N, 0.2 N divisions',
  desc: 'A newtonmeter: a steel spring inside a tube, with a pointer over a scale. The extension is proportional to the load (Hooke’s law).',
  mistakes: ['Not zeroing it before hanging the load.', 'Reading with the balance tilted.', 'Overloading past 10 N so the spring stays stretched.'],
  cam: [[0.4, 1.4, 2.4], [0, 1.2, 0]], fit: [[0.05, 1.15, 0], 1.1], hud: 'FORCE · N',
  build(g) {
    const st = { n: 4, x: 0 }; const TOP = 2.0;
    stand(g, -0.3, 0, 2.3, TOP + 0.1, 0.48);
    const ringTop = mesh(new T.TorusGeometry(0.03, 0.006, 12, 32), M.chrome(), g, 0, TOP + 0.04, 0);
    const body = mesh(slab(0.12, 0.85, 0.05, 0.02, 0.005), M.satin(), g, 0, TOP - 0.43, 0);
    const sTex = canvasTex(256, 2048, (c, w, h) => { c.fillStyle = '#f6f3ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#121418'; c.font = font(70, 800); for (let i = 0; i <= 50; i++) { const y = 120 + (i / 50) * (h - 240); c.fillRect(20, y - 3, i % 5 === 0 ? 110 : 60, 6); if (i % 5 === 0) c.fillText(String(i / 5), 140, y + 24); } c.font = font(60, 900); c.fillText('N', 150, 80); });
    const scale = mesh(new T.PlaneGeometry(0.09, 0.78), new T.MeshStandardMaterial({ map: sTex, roughness: 0.6 }), g, 0, TOP - 0.43, 0.034);
    const pointer = mesh(new T.BoxGeometry(0.11, 0.008, 0.01), M.plastic(0xd02020, 0.3), g, 0, 0, 0.04);
    const hookG = new T.Group(); g.add(hookG);
    const shaft = mesh(cyl(0.006, 0.006, 0.12, 12), M.chrome(), hookG, 0, -0.06, 0);
    const hook = mesh(new T.TorusGeometry(0.03, 0.006, 12, 32, Math.PI * 1.4), M.chrome(), hookG, 0, -0.14, 0); hook.rotation.z = Math.PI * 0.8;
    const mass = new T.Group(); hookG.add(mass);
    const hanger = mesh(cyl(0.004, 0.004, 0.3, 8), M.satin(), mass, 0, -0.33, 0);
    const discs = []; for (let i = 0; i < 10; i++) discs.push(mesh(cyl(0.08, 0.08, 0.03, 48), M.castIron(0x6b4b2a), mass, 0, -0.47 + i * 0.032, 0));
    return {
      parts: [part('Scale', '0–10 N, 0.2 N per small division.', [scale, body], V3(0.12, TOP - 0.3, 0.03)), part('Pointer', 'Fixed to the bottom of the spring; read where it sits.', [pointer], V3(0.12, TOP - 0.55, 0.04)), part('Hook', 'Hang the load here. It moves down as the spring stretches.', [hook, shaft], V3(0.1, TOP - 1.05, 0)), part('Load', 'Slotted 100 g masses: each weighs about 1 N.', [...discs, hanger], V3(0.15, TOP - 1.5, 0.05)), part('Ring and stand', 'Hang it from a fixed support so it hangs vertically.', [ringTop], V3(0.08, TOP + 0.1, 0))],
      controls: [{ t: 'range', label: 'Load', min: 0, max: 10, step: 1, get: () => st.n, set: (v) => { st.n = v; }, unit: (v) => `${v} × 100 g` }],
      update(dt) { const goal = st.n * 9.81 / 10; st.x += reduce ? goal - st.x : (goal - st.x) * Math.min(1, dt * 6); const y0 = TOP - 0.43 + 0.39 - 0.06, travel = 0.78 - 0.12; const py = y0 - (st.x / 10) * travel * 1.0; pointer.position.y = py; hookG.position.y = TOP - 0.86 - (st.x / 10) * 0.66 * 0.3; discs.forEach((d, i) => { d.visible = i < st.n; }); hanger.visible = st.n > 0; },
      reading: () => (Math.round((st.n * 0.981) / 0.2) * 0.2).toFixed(1),
      status: () => st.n === 0 ? 'Zero the balance before hanging a load.' : `${st.n} × 100 g: about ${(st.n * 0.981).toFixed(2)} N, read to the nearest 0.2 N.`
    };
  } };

I.slottedmasses = { title: 'Slotted masses', lab: 'Physics', small: '100 g on a hanger',
  desc: 'Cast-iron 100 g discs with a slot, stacked on a hanger. The slots are turned in different directions so they cannot slide off.',
  mistakes: ['Forgetting to add the hanger’s own mass.', 'Lining all the slots up so the stack slides off.'],
  cam: [[0.4, 0.8, 1.8], [0, 0.35, 0]], fit: [[0, 0.35, 0], 0.7], hud: 'MASS · g',
  build(g) {
    const st = { n: 5 };
    const disc = new T.Shape(); disc.absarc(0, 0, 0.1, 0.25, Math.PI * 2 - 0.25, false); disc.lineTo(Math.cos(-0.25) * 0.02, Math.sin(-0.25) * 0.02 * 0); disc.closePath(); const hole = new T.Path(); hole.absarc(0, 0, 0.011, 0, Math.PI * 2, true); disc.holes.push(hole);
    const s2 = new T.Shape(); s2.moveTo(0.1 * Math.cos(0.18), 0.1 * Math.sin(0.18)); s2.absarc(0, 0, 0.1, 0.18, Math.PI * 2 - 0.18, false); s2.lineTo(0.012, -0.018); s2.absarc(0, 0, 0.012, -Math.PI / 2, -Math.PI * 1.5, true); s2.lineTo(0.1 * Math.cos(0.18), 0.1 * Math.sin(0.18));
    const discGeo = extrude(s2, 0.025, 0.003); discGeo.rotateX(Math.PI / 2);
    const base = mesh(cyl(0.1, 0.1, 0.02, 48), M.castIron(0x4a3420), g, 0, 0.01, 0);
    const rod = mesh(cyl(0.01, 0.01, 0.7, 16), M.chrome(), g, 0, 0.36, 0);
    const hook = mesh(new T.TorusGeometry(0.03, 0.007, 12, 32, Math.PI * 1.5), M.chrome(), g, 0, 0.74, 0); hook.rotation.z = Math.PI * 0.75;
    const discs = []; for (let i = 0; i < 10; i++) { const d = mesh(discGeo, M.castIron(0x5a3d22), g, 0, 0.035 + i * 0.03, 0); d.rotation.y = i * 2.1; discs.push(d); }
    const stamp = canvasTex(256, 256, (c) => { c.fillStyle = 'rgba(0,0,0,0)'; c.clearRect(0, 0, 256, 256); c.fillStyle = '#d9c39a'; c.font = font(70, 900); c.textAlign = 'center'; c.fillText('100g', 128, 150); });
    const top = mesh(new T.PlaneGeometry(0.1, 0.1), M.print(stamp), g, 0.04, 0, 0); top.rotation.x = -Math.PI / 2;
    return {
      parts: [part('Slotted masses', '100 g each, cast iron. Turn each slot a different way.', discs, V3(0.15, 0.25, 0.05)), part('Hanger', 'Base, rod and hook: the hanger is usually 100 g too.', [base, rod, hook], V3(0.08, 0.8, 0))],
      controls: [{ t: 'range', label: 'Masses on the hanger', min: 0, max: 10, step: 1, get: () => st.n, set: (v) => { st.n = v; }, unit: (v) => `${v}` }],
      update() { discs.forEach((d, i) => { d.visible = i < st.n; }); top.position.set(0.035, 0.035 + Math.max(0, st.n - 1) * 0.03 + 0.016, 0.03); top.visible = st.n > 0; },
      reading: () => String((st.n + 1) * 100),
      status: () => `${st.n} masses + 100 g hanger = ${(st.n + 1) * 100} g, weight ${((st.n + 1) * 0.981).toFixed(2)} N.`
    };
  } };

I.retortstand = { title: 'Retort stand', lab: 'Physics', small: 'Base, rod, boss, clamp',
  desc: 'The universal support: a heavy cast-iron base, a steel rod, and a boss head that holds a clamp at any height.',
  mistakes: ['Clamping glass too tightly so it cracks.', 'Putting the load out over the edge of the base so it tips.'],
  cam: [[0.6, 1.4, 3.2], [0, 1.1, 0]], hud: 'CLAMP HEIGHT · cm',
  build(g) {
    const st = { y: 1.6 };
    const [base, rod, b0, a0] = stand(g, 0.15, 0, 2.6, 1, 0.01); g.remove(b0); g.remove(a0);
    const clampG = new T.Group(); g.add(clampG);
    const boss = mesh(slab(0.1, 0.09, 0.1, 0.02, 0.005), M.castIron(0x2b2f37), clampG, 0, 0, 0);
    const s1 = mesh(cyl(0.022, 0.022, 0.05, 32), M.knurled(0x1d1f24, 0.5), clampG, 0, 0, 0.075); s1.rotation.x = Math.PI / 2;
    const s2 = mesh(cyl(0.022, 0.022, 0.05, 32), M.knurled(0x1d1f24, 0.5), clampG, 0.075, 0.03, 0); s2.rotation.z = Math.PI / 2;
    const arm = mesh(cyl(0.012, 0.012, 0.45, 24), M.chrome(), clampG, 0.27, 0, 0); arm.rotation.z = Math.PI / 2;
    const jaws = [-1, 1].map((s) => { const j = mesh(new T.TorusGeometry(0.05, 0.01, 12, 32, Math.PI * 0.9), M.chrome(), clampG, 0.53, 0, s * 0.012); j.rotation.set(Math.PI / 2, 0, s > 0 ? -0.2 : Math.PI + 0.2); return j; });
    const pads = jaws.map((j) => { const p = mesh(new T.TorusGeometry(0.044, 0.009, 10, 32, Math.PI * 0.9), M.rubber(0xb98a55), clampG, j.position.x, 0, j.position.z); p.rotation.copy(j.rotation); return p; });
    return {
      parts: [part('Base', 'Heavy cast iron: keep the load over it.', [base], V3(0.3, 0.06, 0.2)), part('Rod', 'Chrome-plated steel.', [rod], V3(-0.1, 2.2, 0)), part('Boss head', 'Two thumbscrews: one grips the rod, one grips the clamp.', [boss, s1, s2], V3(-0.05, 0, 0.1)), part('Clamp', 'Cork- or rubber-lined jaws, so glass is held gently.', [arm, ...jaws, ...pads], V3(0.55, 0.08, 0))],
      controls: [{ t: 'range', label: 'Clamp height', min: 0.4, max: 2.4, step: 0.01, get: () => st.y, set: (v) => { st.y = v; }, unit: (v) => `${Math.round(v * 10)} cm` }],
      update() { clampG.position.set(0, st.y, 0); this.parts[2].at.y = st.y + 0.1; this.parts[3].at.y = st.y + 0.1; },
      reading: () => String(Math.round(st.y * 10)), status: ok('Loosen the boss, slide it, then tighten before loading.')
    };
  } };

I.stopwatch = { title: 'Digital stopwatch', lab: 'Physics', small: 'Reads 0.01 s',
  desc: 'A digital stopwatch reading to 0.01 s. Your reaction time (about 0.2 s) is far bigger than that, which is why you time many oscillations.',
  mistakes: ['Recording 0.01 s precision when your reaction time is 0.2 s.', 'Not resetting between runs.'],
  cam: [[0.2, 0.6, 1.3], [0, 0.2, 0]], fit: [[0, 0.22, 0], 0.42], hud: 'TIME · s',
  build(g) {
    const st = { run: false, t: 0 };
    const shape = new T.Shape(); shape.absellipse(0, 0, 0.16, 0.2, 0, Math.PI * 2, false);
    const body = mesh(extrude(shape, 0.06, 0.02, 4), M.plastic(0x1c1d22, 0.4), g, 0, 0.2, 0);
    const scr = lcd(512, 220);
    const face = mesh(new T.PlaneGeometry(0.22, 0.095), new T.MeshStandardMaterial({ map: scr.tex, roughness: 0.35, emissive: 0x202818, emissiveIntensity: 0.2 }), g, 0, 0.23, 0.064);
    const bezel = mesh(extrude(rrect(0.25, 0.12, 0.02), 0.01, 0.004), M.plastic(0x0e0f12, 0.3), g, 0, 0.23, 0.05);
    const btns = [[-0.12, 0.37, 'start'], [0.12, 0.37, 'reset']].map(([x, y]) => mesh(cyl(0.025, 0.025, 0.04, 32), M.chrome(), g, x, y, 0));
    btns.forEach((b, i) => { b.rotation.z = i ? -0.6 : 0.6; });
    const ring = mesh(new T.TorusGeometry(0.03, 0.008, 12, 32), M.chrome(), g, 0, 0.43, 0); ring.rotation.y = Math.PI / 2;
    const fmt = () => { const s = st.t; const m = Math.floor(s / 60); return `${m}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
    return {
      parts: [part('Display', 'Minutes, seconds and hundredths.', [face, bezel], V3(0.13, 0.3, 0.06)), part('Start / stop', 'Press as the bob passes the fiducial mark.', [btns[0]], V3(-0.17, 0.45, 0)), part('Reset', 'Back to zero before the next run.', [btns[1]], V3(0.17, 0.45, 0)), part('Case', 'Moulded, with a lanyard ring.', [body, ring], V3(-0.18, 0.12, 0.04))],
      controls: [{ t: 'buttons', items: [['Start / stop', () => { st.run = !st.run; }, true], ['Reset', () => { st.run = false; st.t = 0; }]] }],
      update(dt) { if (st.run) st.t += dt; scr.set(fmt(), st.run ? 'RUN' : 'STOP'); },
      reading: () => st.t.toFixed(2), status: () => st.run ? 'Running…' : 'Stopped. Record to 0.1 s: your reaction time limits it.'
    };
  } };

I.cells = { title: 'Dry cells in a holder', lab: 'Physics', small: '2 × 1.5 V in series',
  desc: 'Two 1.5 V zinc-carbon cells in series in a battery holder: the e.m.f.s add to 3.0 V.',
  mistakes: ['Putting one cell in the wrong way round (they cancel).', 'Leaving a short circuit connected: the cells heat up and drain.'],
  cam: [[0.3, 0.9, 1.6], [0, 0.1, 0]], fit: [[0, 0.1, 0], 0.6], hud: 'E.M.F. · V',
  build(g) {
    const holder = mesh(slab(0.82, 0.1, 0.3, 0.02, 0.005), M.plastic(0x18191d, 0.55), g, 0, 0.05, 0);
    const cellTex = canvasTex(1024, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#1e4fd6'); gr.addColorStop(1, '#0d2a7a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#ffd21e'; c.fillRect(0, h * 0.6, w, h * 0.12); c.fillStyle = '#fff'; c.font = font(96, 900); c.fillText('1.5 V', 380, 120); c.font = font(48, 800); c.fillText('SIZE D   +', 560, 230); });
    const cells = [-0.19, 0.19].map((x) => { const cg = mesh(cyl(0.065, 0.065, 0.36, 64), new T.MeshPhysicalMaterial({ map: cellTex, roughness: 0.35, clearcoat: 0.6 }), g, x, 0.13, 0); cg.rotation.z = Math.PI / 2; return cg; });
    const nubs = [0.01, 0.39].map((x) => { const n = mesh(cyl(0.02, 0.02, 0.02, 24), M.chrome(), g, x - 0.19, 0.13, 0); n.rotation.z = Math.PI / 2; return n; });
    const leads = [[-0.42, 0xd62b2b], [0.42, 0x111214]].map(([x, c]) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V3(x, 0.1, 0), V3(x * 1.3, 0.06, 0.1), V3(x * 1.7, 0.02, 0.3)]), 24, 0.012, 8), M.plastic(c, 0.5), g));
    return {
      parts: [part('Cells', 'Each 1.5 V. Positive end has the metal nub.', cells, V3(-0.19, 0.25, 0)), part('Contacts', 'The nub of one presses on the base of the next: in series.', nubs, V3(0.2, 0.25, 0.05)), part('Holder and leads', 'Red is positive, black negative.', [holder, ...leads], V3(0.5, 0.08, 0.2))],
      controls: [], update() {}, reading: () => '3.0', status: ok('In series the e.m.f.s add: 1.5 V + 1.5 V = 3.0 V.')
    };
  } };

/* =================================================================== CHEMISTRY */

const graduations = (parent, r, yZero, perUnit, from, to, step, majorEvery, every, opts = {}) => band(parent, r, yZero + from * perUnit - 0.02, yZero + to * perUnit + 0.04, (c, w, h, Y) => { c.fillStyle = opts.color || '#f4f4f4'; c.font = font(opts.fs || 90, 800); for (let v = from; v <= to + 1e-9; v += step) { const y = Y(yZero + v * perUnit); const major = Math.abs(v / majorEvery - Math.round(v / majorEvery)) < 1e-6; c.fillRect(20, y - 5, major ? 200 : 110, 10); if (Math.abs(v / every - Math.round(v / every)) < 1e-6) c.fillText(String(Math.round(v)), 240, y + 32); } }, opts);

I.beaker = { title: 'Beaker', lab: 'Chemistry', small: '250 cm³, with spout',
  desc: 'A borosilicate beaker with a pouring spout and approximate white graduations. Good for holding and heating, not for measuring accurately (±5%).',
  mistakes: ['Using beaker marks for an accurate volume.', 'Heating it without a gauze, or empty.'],
  cam: [[0.4, 0.9, 2.2], [0, 0.4, 0]], hud: 'VOLUME · cm³',
  build(g) {
    const st = { v: 150 }; const OUT = [[0.0005, 0], [0.29, 0], [0.305, 0.015], [0.31, 0.04], [0.31, 0.78], [0.322, 0.8]];
    const glass = mesh(lathe(vessel(OUT, 0.007), 96), M.glass(), g, 0, 0, 0, false);
    const spout = mesh(new T.TorusGeometry(0.03, 0.006, 8, 24, Math.PI), M.glass(), g, 0.315, 0.8, 0, false); spout.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    const liq = mesh(lathe([[0.0005, 0.01], [0.1, 0.01], [0.0005, 0.02]]), M.liquid(0x1f6fe0, 0.6), g);
    const per = 0.55 / 250;
    const marks = graduations(g, 0.3125, 0.08, per, 50, 250, 25, 50, 50, { color: '#f7f7f7' });
    const print = mesh(new T.PlaneGeometry(0.16, 0.08), M.print(canvasTex(256, 128, (c) => { c.fillStyle = '#f7f7f7'; c.font = font(48, 900); c.fillText('250 ml', 20, 60); c.font = font(26, 800); c.fillText('approx. vol.', 20, 100); })), g, -0.12, 0.66, 0.29, false); print.rotation.y = -0.4;
    return {
      parts: [part('Beaker', 'Borosilicate glass: it can be heated without cracking.', [glass], V3(0.35, 0.6, 0.1)), part('Spout', 'Pour down a glass rod held against it to avoid drips.', [spout], V3(0.42, 0.85, 0)), part('Graduations', 'Only approximate (±5%). Use a cylinder, pipette or burette to measure.', [marks, print], V3(-0.2, 0.5, 0.3)), part('Liquid', 'Read the bottom of the meniscus.', [liq], V3(0, 0.2, 0.25))],
      controls: [{ t: 'range', label: 'Volume', min: 0, max: 250, step: 5, get: () => st.v, set: (v) => { st.v = v; }, unit: (v) => `${v} cm³` }],
      update() { if (this._v !== st.v) { setLiquid(liq, OUT, 0.007, 0.08 + st.v * per); this._v = st.v; } },
      reading: () => `≈${st.v}`, status: ok('Approximate only: ±5%.')
    };
  } };

I.pipette = { title: 'Pipette', lab: 'Chemistry', small: '25.0 cm³ bulb pipette',
  desc: 'A Class B 25.0 cm³ bulb pipette with a pipette filler. Draw liquid above the mark, then let it down until the bottom of the meniscus sits on the line.',
  mistakes: ['Mouth pipetting: always use a filler.', 'Blowing out the last drop (it is calibrated to leave it).', 'Reading the meniscus above or below eye level.'],
  cam: [[0.6, 1.6, 3.0], [0, 1.5, 0]], fit: [[0, 1.58, 0], 1.7], hud: 'LEVEL',
  build(g) {
    const st = { lvl: 0.7 }; const MARK = 2.25;
    const OUT = [[0.0005, 0.02], [0.004, 0.02], [0.012, 0.25], [0.013, 0.95], [0.06, 1.15], [0.075, 1.4], [0.06, 1.65], [0.013, 1.85], [0.013, 2.65], [0.016, 2.66]];
    const glass = mesh(lathe(vessel(OUT, 0.003), 64), M.glass(), g, 0, 0, 0, false);
    const liq = mesh(lathe([[0.0005, 0.03], [0.003, 0.03], [0.0005, 0.04]]), M.liquid(0x9cc2ff, 0.6), g);
    const ring = mesh(new T.TorusGeometry(0.0135, 0.0015, 6, 32), new T.MeshBasicMaterial({ color: 0xf2f2f2 }), g, 0, MARK, 0); ring.rotation.x = Math.PI / 2;
    const print = mesh(new T.PlaneGeometry(0.08, 0.12), M.print(canvasTex(128, 192, (c) => { c.fillStyle = '#f2f2f2'; c.font = font(44, 900); c.fillText('25', 20, 70); c.font = font(26, 800); c.fillText('ml  B', 20, 110); c.fillText('20°C', 20, 150); })), g, 0, 1.4, 0.077, false);
    const filler = mesh(lathe([[0.0005, 2.6], [0.03, 2.6], [0.05, 2.7], [0.09, 2.82], [0.1, 2.95], [0.085, 3.08], [0.04, 3.14], [0.0005, 3.15]], 48), M.rubber(0xc81e1e), g);
    const valve = mesh(cyl(0.025, 0.025, 0.05, 16), M.chrome(), g, 0.06, 2.72, 0); valve.rotation.z = Math.PI / 2;
    const beakerOut = [[0.0005, 0], [0.22, 0], [0.23, 0.02], [0.23, 0.5]];
    const beaker = mesh(lathe(vessel(beakerOut, 0.006), 64), M.glass(), g, 0, 0, 0, false);
    const bliq = mesh(lathe(liquidPts(beakerOut, 0.006, 0.28), 64), M.liquid(0x9cc2ff, 0.5), g);
    return {
      parts: [part('Graduation mark', 'One ring. The bottom of the meniscus must sit exactly on it.', [ring], V3(0.08, MARK, 0)), part('Bulb', 'Holds most of the 25.0 cm³.', [glass, print], V3(0.12, 1.4, 0.05)), part('Pipette filler', 'Squeeze to expel air, then use the valve to draw up and let down.', [filler, valve], V3(0.14, 2.9, 0)), part('Tip', 'Touch it on the flask wall at the end; do not blow out the last drop.', [glass], V3(0.06, 0.2, 0.05)), part('Beaker of solution', 'Pour some out to pipette from; never pipette from the stock bottle.', [beaker, bliq], V3(0.3, 0.3, 0.15))],
      controls: [{ t: 'range', label: 'Liquid level in the pipette', min: 0, max: 1, step: 0.005, get: () => st.lvl, set: (v) => { st.lvl = v; }, unit: (v) => `${Math.round(v * 100)}%` }],
      level: () => 0.3 + st.lvl * 2.25,
      update() { const y = this.level(); if (this._y !== y) { setLiquid(liq, OUT, 0.003, y); this._y = y; } },
      reading: () => { const d = (this.level ? 0 : 0); return Math.abs(0.3 + st.lvl * 2.25 - MARK) < 0.012 ? 'On the mark' : (0.3 + st.lvl * 2.25 > MARK ? 'Above' : 'Below'); },
      status: () => Math.abs(0.3 + st.lvl * 2.25 - MARK) < 0.012 ? 'Meniscus on the line: exactly 25.0 cm³. Run it into the flask.' : 'Draw it above the mark, then let it down slowly to the line.'
    };
  } };

I.cylinder = { title: 'Measuring cylinder', lab: 'Chemistry', small: '100 cm³, 1 cm³ divisions',
  desc: 'A 100 cm³ measuring cylinder with a hexagonal base so it cannot roll. Read the bottom of the meniscus at eye level, to the nearest 1 cm³.',
  mistakes: ['Reading the top of the meniscus.', 'Reading from above, which gives too high a value.', 'Using a 100 cm³ cylinder for 5 cm³.'],
  cam: [[0.5, 1.2, 2.6], [0, 0.9, 0]], hud: 'VOLUME · cm³',
  build(g) {
    const st = { v: 64 }; const OUT = [[0.0005, 0.06], [0.13, 0.06], [0.13, 1.8], [0.14, 1.82]]; const Z = 0.12, PER = 1.5 / 100;
    const base = mesh(cyl(0.3, 0.3, 0.06, 6), M.plastic(0x2f5bff, 0.35), g, 0, 0.03, 0);
    const glass = mesh(lathe(vessel(OUT, 0.006), 96), M.glass(), g, 0, 0, 0, false);
    const lip = mesh(new T.TorusGeometry(0.025, 0.006, 8, 24, Math.PI), M.glass(), g, 0.14, 1.82, 0, false); lip.rotation.set(Math.PI / 2, 0, Math.PI / 2);
    const marks = graduations(g, 0.1325, Z, PER, 10, 100, 1, 10, 10, { color: '#16245e', fs: 80 });
    const liq = mesh(lathe([[0.0005, 0.07], [0.1, 0.07], [0.0005, 0.08]]), M.liquid(0x3a86f0, 0.55), g);
    const menisc = mesh(lathe([[0.0005, -0.008], [0.08, -0.006], [0.118, 0.006], [0.0005, 0.006]], 48), M.liquid(0x6fa8ff, 0.6), g);
    return {
      parts: [part('Scale', '10 to 100 cm³ in 1 cm³ steps.', [marks], V3(0.18, 1.2, 0.1)), part('Meniscus', 'Curved surface: read its lowest point at eye level.', [liq, menisc], V3(0.2, Z + st.v * PER, 0.05)), part('Hexagonal base', 'Six flat sides so it cannot roll off the bench.', [base], V3(0.3, 0.05, 0.15)), part('Pouring lip', 'Pour slowly against a rod.', [lip, glass], V3(0.2, 1.85, 0))],
      controls: [{ t: 'range', label: 'Volume', min: 10, max: 100, step: 0.5, get: () => st.v, set: (v) => { st.v = v; }, unit: (v) => `${v.toFixed(1)} cm³` }],
      update() { const y = Z + st.v * PER; if (this._v !== st.v) { setLiquid(liq, OUT, 0.006, y - 0.006); this._v = st.v; } menisc.position.y = y; this.parts[1].at.y = y; },
      reading: () => String(Math.round(st.v)), status: () => `Bottom of the meniscus at ${Math.round(st.v)} cm³ (to the nearest 1 cm³).`
    };
  } };

const tubesInRack = (g) => {
  const wood = new T.MeshPhysicalMaterial({ color: 0xa9774a, roughness: 0.6, clearcoat: 0.2 });
  const topShape = rrect(1.2, 0.28, 0.02); for (let i = 0; i < 6; i++) { const h = new T.Path(); h.absarc(-0.5 + i * 0.2, 0, 0.055, 0, Math.PI * 2, true); topShape.holes.push(h); }
  const top = mesh(extrude(topShape, 0.03, 0.004), wood, g, 0, 0.42, 0); top.rotation.x = -Math.PI / 2;
  const shelf = mesh(slab(1.2, 0.03, 0.28, 0.02, 0.004), wood, g, 0, 0.12, 0);
  const ends = [-0.62, 0.62].map((x) => mesh(new T.BoxGeometry(0.03, 0.44, 0.28), wood, g, x, 0.22, 0));
  const TUBE = [[0.0005, 0.13], [0.03, 0.135], [0.045, 0.16], [0.048, 0.2], [0.048, 0.88], [0.054, 0.9]];
  const fills = [[0x1650c8, 0.4, 'CuSO₄'], [0x5f9dff, 0.55, 'Cu(OH)₂ ppt'], [0xf2f2f2, 0.35, 'AgCl ppt'], [0xc9773a, 0.3, 'Fe(OH)₃ ppt'], [0xe9f0ff, 0.45, 'water'], [0xffd21e, 0.25, 'PbI₂ ppt']];
  const tubes = [], liquids = [];
  fills.forEach(([c, lvl], i) => { const x = -0.5 + i * 0.2; tubes.push(mesh(lathe(vessel(TUBE, 0.004), 48), M.glass(), g, x, 0, 0, false)); const lq = mesh(lathe(liquidPts(TUBE, 0.004, 0.16 + lvl * 0.6), 48), M.liquid(c, c === 0x1650c8 ? 0.8 : 0.9), g, x, 0, 0); liquids.push(lq); });
  return { wood: [top, shelf, ...ends], tubes, liquids, fills };
};
I.testtubes = { title: 'Test tubes in a rack', lab: 'Chemistry', small: 'Precipitates and colours',
  desc: 'Hard-glass test tubes in a wooden rack, showing results of common tests: blue copper(II) sulfate, a pale blue precipitate, white silver chloride, rust-brown iron(III) hydroxide and yellow lead iodide.',
  mistakes: ['Filling a tube more than a third full for heating.', 'Pointing a heated tube at anyone.', 'Describing a precipitate without its colour.'],
  cam: [[0.3, 1.0, 2.4], [0, 0.45, 0]], hud: 'TUBES',
  build(g) {
    const r = tubesInRack(g);
    return {
      parts: [part('Test tubes', 'Hard glass: can be heated gently, tilted, a third full at most.', r.tubes, V3(-0.5, 0.95, 0.05)), part('Results', r.fills.map((f) => f[2]).join(' · '), r.liquids, V3(0.1, 0.3, 0.1)), part('Rack', 'Wooden, with a drying shelf.', r.wood, V3(0.62, 0.45, 0.15))],
      controls: [], update() {}, reading: () => '6', status: ok('Name the colour and the state: “a white precipitate”, “a blue solution”.')
    };
  } };

I.funnel = { title: 'Filter funnel', lab: 'Chemistry', small: 'With folded filter paper',
  desc: 'A 60° glass funnel with a folded filter paper cone, over a conical flask. The solid (residue) stays in the paper; the solution (filtrate) runs through.',
  mistakes: ['Letting the liquid rise above the paper.', 'Not wetting the paper so it sticks to the glass.', 'Tearing the paper with the rod.'],
  cam: [[0.4, 1.1, 2.4], [0, 0.6, 0]], hud: 'FILTRATE · cm³',
  build(g) {
    const st = { t: 0, f: 0 };
    const FL = [[0.0005, 0], [0.3, 0], [0.34, 0.03], [0.33, 0.06], [0.09, 0.52], [0.085, 0.7], [0.095, 0.72]];
    const flask = mesh(lathe(vessel(FL, 0.007), 96), M.glass(), g, 0, 0, 0, false);
    const filtrate = mesh(lathe(liquidPts(FL, 0.007, 0.04), 64), M.liquid(0x5f9dff, 0.6), g);
    const FU = [[0.006, 0.55], [0.011, 0.55], [0.012, 0.95], [0.25, 1.2], [0.27, 1.22]];
    const funnel = mesh(lathe(vessel(FU, 0.005), 96), M.glass(), g, 0, 0, 0, false);
    const paper = mesh(new T.ConeGeometry(0.22, 0.24, 48, 1, true), new T.MeshStandardMaterial({ color: 0xf6f3ea, roughness: 0.95, side: T.DoubleSide, emissive: 0x8a8780 }), g, 0, 1.1, 0); paper.rotation.x = Math.PI;
    const residue = mesh(new T.ConeGeometry(0.08, 0.08, 32), new T.MeshStandardMaterial({ color: 0x3e6fa8, roughness: 0.95 }), g, 0, 1.02, 0); residue.rotation.x = Math.PI;
    const drop = mesh(new T.SphereGeometry(0.008, 12, 8), M.liquid(0x9ec6ff, 0.8), g, 0, 0.5, 0);
    return {
      parts: [part('Filter funnel', '60° glass cone with a long stem.', [funnel], V3(0.3, 1.2, 0)), part('Filter paper', 'Folded in quarters and opened into a cone; wetted so it sticks.', [paper], V3(0.24, 1.08, 0.1)), part('Residue', 'The insoluble solid left in the paper.', [residue], V3(0.1, 1.0, 0.1)), part('Filtrate', 'The clear solution that passed through.', [filtrate, drop], V3(0.3, 0.1, 0.15)), part('Conical flask', 'Collects the filtrate.', [flask], V3(-0.35, 0.2, 0.1))],
      controls: [], update(dt) { st.t += dt; st.f = Math.min(0.3, st.f + dt * 0.004); if (!this._f || Math.abs(this._f - st.f) > 0.004) { setLiquid(filtrate, FL, 0.007, 0.03 + st.f); this._f = st.f; } drop.position.y = reduce ? 0.5 : 0.52 - ((st.t * 0.9) % 1) * 0.45; },
      reading: () => String(Math.round(st.f * 600)), status: ok('Residue stays in the paper; the filtrate drips through.')
    };
  } };

I.sepfunnel = { title: 'Separating funnel', lab: 'Chemistry', small: 'Two immiscible liquids',
  desc: 'A pear-shaped separating funnel on a ring clamp, holding two liquids that do not mix. Open the tap to run off the lower, denser layer.',
  mistakes: ['Leaving the stopper in while running it off (it will not drain).', 'Running too fast and losing the boundary.', 'Shaking without releasing the pressure.'],
  cam: [[0.6, 1.4, 3.0], [0, 1.1, 0]], hud: 'LOWER LAYER · cm³',
  build(g) {
    const st = { open: false, low: 0.32 }; const Y = 0.85;
    stand(g, -0.25, 0, 2.4, Y + 0.55, 0.28);
    const ring = mesh(new T.TorusGeometry(0.16, 0.012, 12, 48), M.chrome(), g, 0, Y + 0.55, 0); ring.rotation.x = Math.PI / 2;
    const OUT = [[0.0005, Y], [0.012, Y], [0.012, Y + 0.25], [0.05, Y + 0.34], [0.17, Y + 0.55], [0.2, Y + 0.72], [0.14, Y + 0.95], [0.04, Y + 1.05], [0.04, Y + 1.15], [0.046, Y + 1.16]];
    const glass = mesh(lathe(vessel(OUT, 0.005), 96), M.glass(), g, 0, 0, 0, false);
    const lower = mesh(lathe([[0.0005, Y + 0.3], [0.01, Y + 0.3], [0.0005, Y + 0.31]]), M.liquid(0x3f7fe0, 0.6), g);
    const upper = mesh(lathe([[0.0005, Y + 0.6], [0.01, Y + 0.6], [0.0005, Y + 0.61]]), M.liquid(0xf0b43c, 0.55), g);
    const tap = mesh(cyl(0.02, 0.02, 0.1, 24), M.plastic(0x1f53d6, 0.3), g, 0, Y + 0.18, 0); tap.rotation.z = Math.PI / 2;
    const stopper = mesh(lathe([[0.0005, 0], [0.035, 0], [0.04, 0.08], [0.06, 0.1], [0.06, 0.13], [0.0005, 0.14]], 32), M.glass(), g, 0, Y + 1.13, 0, false);
    const beakerOut = [[0.0005, 0], [0.2, 0], [0.21, 0.02], [0.21, 0.55]];
    const beaker = mesh(lathe(vessel(beakerOut, 0.006), 64), M.glass(), g, 0, 0, 0, false);
    const run = mesh(lathe(liquidPts(beakerOut, 0.006, 0.02), 64), M.liquid(0x3f7fe0, 0.6), g);
    const stream = mesh(cyl(0.004, 0.004, 0.3, 8), M.liquid(0x3f7fe0, 0.7), g, 0, Y - 0.15, 0);
    return {
      parts: [part('Separating funnel', 'Pear-shaped so the boundary narrows as it drains, making it easy to stop exactly.', [glass], V3(0.25, Y + 0.7, 0)), part('Upper layer', 'The less dense liquid (an organic solvent here).', [upper], V3(0.22, Y + 0.68, 0.1)), part('Lower layer', 'The denser aqueous layer; it runs out first.', [lower], V3(0.18, Y + 0.45, 0.1)), part('Tap', 'Run the lower layer off slowly; close it at the boundary.', [tap], V3(0.12, Y + 0.18, 0)), part('Stopper', 'Remove it before draining, or air cannot get in.', [stopper], V3(0.1, Y + 1.25, 0)), part('Ring clamp', 'Holds the funnel by its widest part.', [ring], V3(-0.2, Y + 0.6, 0.1))],
      controls: [{ t: 'buttons', items: [['Open / close tap', () => { st.open = !st.open; }, true], ['Refill', () => { st.low = 0.32; st.open = false; }]] }],
      update(dt) { if (st.open && st.low > 0) st.low = Math.max(0, st.low - dt * 0.03); tap.rotation.x = st.open ? Math.PI / 2 : 0; stream.visible = st.open && st.low > 0; const top = Y + 0.28 + st.low; if (this._l !== st.low) { setLiquid(lower, OUT, 0.005, top); const u = lathe(liquidPts(OUT, 0.005, top + 0.18).filter(([, y]) => y >= top).concat([]), 64); upper.geometry.dispose(); upper.geometry = lathe([[0.0005, top], [Math.max(0.0005, radiusAt(OUT, top) - 0.007), top], ...OUT.filter(([, y]) => y > top && y < top + 0.18).map(([r, y]) => [r - 0.007, y]), [radiusAt(OUT, top + 0.18) - 0.007, top + 0.18], [0.0005, top + 0.18]], 64); setLiquid(run, beakerOut, 0.006, 0.02 + (0.32 - st.low) * 0.6); this._l = st.low; } },
      reading: () => String(Math.round(st.low * 150)), status: () => st.low <= 0 ? 'Lower layer run off: close the tap at the boundary.' : st.open ? 'Draining the lower layer…' : 'Two layers: the denser one is at the bottom.'
    };
  } };

// A rod between two points, any material.
const rodBetween = (parent, a, b, r, mat, seg = 24, shadow = true) => { const d = new T.Vector3().subVectors(b, a); const m = mesh(cyl(r, r, d.length(), seg), mat, parent, 0, 0, 0, shadow); m.position.copy(a).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.clone().normalize()); return m; };
// Retort stand whose clamp reaches forward (+z) to hold something at (x, y, 0); the tube or neck axis is `axis`.
const standZ = (g, x, y, axis = V3(0, 1, 0), zRod = -0.5, h = 2.2) => { const base = mesh(slab(0.5, 0.05, 0.8, 0.05, 0.01), M.castIron(), g, x, 0.025, zRod + 0.25); const rod = mesh(cyl(0.018, 0.018, h, 40), M.chrome(), g, x, h / 2, zRod); const boss = mesh(slab(0.1, 0.09, 0.1, 0.02, 0.005), M.castIron(0x2b2f37), g, x, y - 0.045, zRod); const arm = rodBetween(g, V3(x, y, zRod), V3(x, y, -0.07), 0.012, M.chrome()); const jaw = mesh(new T.TorusGeometry(0.075, 0.012, 12, 40), M.chrome(), g, x, y, 0); jaw.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), axis.clone().normalize()); const pad = mesh(new T.TorusGeometry(0.066, 0.008, 10, 40), M.rubber(0xb98a55), g, x, y, 0); pad.quaternion.copy(jaw.quaternion); return [base, rod, boss, arm, jaw, pad]; };
// Liebig condenser from (x0, y0) sloping down at `slope` radians below horizontal, `len` long.
const condenserBuild = (g, x0, y0, len, slope = 0.3) => {
  const grp = new T.Group(); grp.position.set(x0, y0, 0); grp.rotation.z = -(Math.PI / 2 + slope); g.add(grp);
  const jacket = mesh(lathe(vessel([[0.03, 0], [0.085, 0.004], [0.09, 0.03], [0.09, len - 0.03], [0.085, len - 0.004], [0.03, len]], 0.005), 64), M.glass(), grp, 0, 0, 0, false);
  const inner = mesh(cyl(0.028, 0.028, len + 0.4, 32, true), M.glass(), grp, 0, len / 2, 0, false);
  const arms = [0.14, len - 0.14].map((y) => { const a = mesh(cyl(0.018, 0.018, 0.13, 16, true), M.glass(), grp, -0.15, y, 0, false); a.rotation.z = Math.PI / 2; return a; });
  const water = mesh(cyl(0.082, 0.082, len - 0.03, 32, true), M.liquid(0x7fb8ff, 0.22), grp, 0, len / 2, 0);
  const w = (lx, ly) => V3(x0 - lx * Math.sin(slope) + ly * Math.cos(slope), y0 - lx * Math.cos(slope) - ly * Math.sin(slope), 0);
  const hose = (tip, out) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3([tip, tip.clone().add(V3(0.02, 0.14, 0)), V3(tip.x + out * 0.15, tip.y + 0.05, -0.25), V3(tip.x + out * 0.3, 0.025, -0.7)]), 40, 0.024, 10), M.rubber(0xa8401f), g);
  const inTip = w(-0.22, len - 0.14), outTip = w(-0.22, 0.14);
  return { grp, jacket, inner, arms, water, w, end: w(0, len + 0.2), mid: w(0, len / 2), dir: V3(Math.cos(slope), -Math.sin(slope), 0), hoseIn: hose(inTip, 1), hoseOut: hose(outTip, -1), inTip, outTip };
};
I.condenser = { title: 'Liebig condenser', lab: 'Chemistry', small: 'Water jacket',
  desc: 'A glass inner tube inside a water jacket. Cold water enters at the bottom and leaves at the top, so the jacket stays full and vapour inside condenses.',
  mistakes: ['Connecting the water in at the top (the jacket never fills).', 'Clamping it too tightly.', 'Forgetting to turn the water on before heating.'],
  cam: [[0.4, 1.4, 3.0], [0, 1.0, 0]], hud: 'WATER',
  build(g) {
    const st = { on: true };
    const c = condenserBuild(g, -0.75, 1.4, 1.6, 0.3);
    const clamp = standZ(g, c.mid.x, c.mid.y, c.dir);
    return {
      parts: [part('Water jacket', 'The outer tube: cold water flows through it.', [c.jacket, c.water], V3(c.mid.x, c.mid.y + 0.2, 0.1)), part('Inner tube', 'The vapour passes through here and condenses on the cold wall.', [c.inner], V3(c.end.x, c.end.y + 0.08, 0)), part('Water in (bottom)', 'In at the lower end…', [c.hoseIn, c.arms[1]], V3(c.inTip.x + 0.05, c.inTip.y + 0.2, 0)), part('Water out (top)', '…out at the higher end, so the jacket is always full.', [c.hoseOut, c.arms[0]], V3(c.outTip.x - 0.05, c.outTip.y + 0.2, 0)), part('Stand and clamp', 'Hold it at the middle, gently.', clamp, V3(c.mid.x, 0.3, -0.4))],
      controls: [{ t: 'buttons', items: [['Water on / off', () => { st.on = !st.on; }, true]] }],
      update(dt, t) { c.water.visible = st.on; c.water.material.opacity = 0.2 + (reduce ? 0 : 0.05 * Math.sin(t * 3)); },
      reading: () => st.on ? 'On' : 'Off', status: () => st.on ? 'Cold water in at the bottom, out at the top.' : 'Water off: vapour will escape uncondensed.'
    };
  } };

I.distillation = { title: 'Distillation set', lab: 'Chemistry', small: 'Flask, thermometer, condenser',
  desc: 'Simple distillation: the liquid boils in a round-bottomed flask, the thermometer bulb sits at the side arm, vapour condenses in the Liebig condenser and the distillate collects in the receiver.',
  mistakes: ['Thermometer bulb dipped in the liquid instead of level with the side arm.', 'No anti-bumping granules.', 'Heating a closed system.'],
  cam: [[0.2, 1.5, 4.0], [0, 0.9, 0]], hud: 'TEMPERATURE · °C',
  build(g) {
    const st = { heat: false, temp: 25, vol: 0 }; const fx = -1.0;
    const b = burner(g, fx, 0); const tri = tripod(g, fx, 0, 0.62, true);
    const RB = [[0.0005, 0.64], [0.12, 0.66], [0.21, 0.76], [0.24, 0.9], [0.21, 1.04], [0.1, 1.13], [0.045, 1.16], [0.045, 1.4], [0.05, 1.41]];
    const flask = mesh(lathe(vessel(RB, 0.006), 96), M.glass(), g, fx, 0, 0, false);
    const liq = mesh(lathe(liquidPts(RB, 0.006, 0.84), 64), M.liquid(0x4f8fff, 0.55), g, fx, 0, 0);
    const head = mesh(cyl(0.045, 0.045, 0.26, 32, true), M.glass(), g, fx, 1.52, 0, false);
    const stopper = mesh(cyl(0.05, 0.042, 0.07, 32), M.rubber(0x2a2b30), g, fx, 1.68, 0);
    const SLOPE = 0.3, x0 = fx + 0.26, y0 = 1.55 - 0.26 * Math.tan(SLOPE);
    const arm = rodBetween(g, V3(fx + 0.03, 1.55, 0), V3(x0 + 0.06, y0 - 0.02, 0), 0.022, M.glass(), 24, false);
    const thermo = mesh(cyl(0.008, 0.008, 0.72, 16), M.glass(), g, fx, 1.86, 0, false);
    const bulb = mesh(new T.SphereGeometry(0.012, 16, 12), new T.MeshPhysicalMaterial({ color: 0xd62b2b, roughness: 0.2, clearcoat: 1 }), g, fx, 1.53, 0); bulb.scale.y = 2;
    const column = mesh(cyl(0.0035, 0.0035, 1, 8), new T.MeshPhysicalMaterial({ color: 0xd62b2b, roughness: 0.2, clearcoat: 1 }), g, fx, 1.6, 0.002);
    const c = condenserBuild(g, x0, y0, 1.4, SLOPE);
    const rx = c.end.x + 0.12;
    const adapter = mesh(new T.TubeGeometry(new T.CatmullRomCurve3([c.w(0, 1.5), c.end, V3(rx, c.end.y - 0.12, 0), V3(rx, 0.64, 0)]), 40, 0.022, 16), M.glass(), g, 0, 0, 0, false);
    const RF = [[0.0005, 0], [0.22, 0], [0.25, 0.03], [0.24, 0.06], [0.07, 0.42], [0.065, 0.55], [0.072, 0.56]];
    const receiver = mesh(lathe(vessel(RF, 0.006), 64), M.glass(), g, rx, 0, 0, false);
    const dist = mesh(lathe(liquidPts(RF, 0.006, 0.02), 64), M.liquid(0x9cc2ff, 0.6), g, rx, 0, 0);
    const clampA = standZ(g, fx, 1.3, V3(0, 1, 0)), clampB = standZ(g, c.mid.x, c.mid.y, c.dir);
    const bubbles = []; for (let i = 0; i < 14; i++) bubbles.push(mesh(new T.SphereGeometry(0.01 + Math.random() * 0.01, 10, 8), M.liquid(0xffffff, 0.5), g, fx + (Math.random() - 0.5) * 0.25, 0.7, (Math.random() - 0.5) * 0.25));
    return {
      parts: [part('Round-bottomed flask', 'Holds the boiling mixture, with anti-bumping granules.', [flask, liq], V3(fx - 0.3, 0.9, 0.1)), part('Thermometer', 'Bulb level with the side arm: it reads the vapour’s boiling point.', [thermo, bulb, column, stopper], V3(fx - 0.1, 2.1, 0)), part('Still head', 'Leads the vapour into the condenser.', [head, arm], V3(fx + 0.15, 1.7, 0.05)), part('Liebig condenser', 'Water cools the vapour back to liquid.', [c.jacket, c.inner, c.water, c.hoseIn, c.hoseOut], V3(c.mid.x, c.mid.y + 0.25, 0.1)), part('Receiver', 'Collects the distillate.', [receiver, dist, adapter], V3(rx + 0.28, 0.3, 0.1)), part('Heat', 'Bunsen, tripod and gauze. Heat gently.', [...b.meshes, ...tri], V3(fx + 0.3, 0.35, 0.2)), part('Clamps', 'One on the flask neck, one on the condenser.', [...clampA, ...clampB], V3(fx, 0.2, -0.45))],
      controls: [{ t: 'buttons', items: [['Heat on / off', () => { st.heat = !st.heat; }, true], ['Reset', () => { Object.assign(st, { heat: false, temp: 25, vol: 0 }); }]] }],
      update(dt, t) { b.flame.forEach((f) => { f.visible = st.heat; }); st.temp += ((st.heat ? 100 : 25) - st.temp) * Math.min(1, dt * (st.heat ? 0.25 : 0.1)); if (st.heat && st.temp > 98) st.vol = Math.min(0.3, st.vol + dt * 0.006); column.scale.y = 0.03 + (st.temp / 110) * 0.45; column.position.y = 1.55 + column.scale.y / 2; bubbles.forEach((bb, i) => { bb.visible = st.heat && st.temp > 90; bb.position.y = 0.7 + ((t * 0.5 + i * 0.07) % 0.15); }); if (this._v === undefined || Math.abs(this._v - st.vol) > 0.003) { setLiquid(dist, RF, 0.006, 0.02 + st.vol * 0.6); this._v = st.vol; } },
      reading: () => st.temp.toFixed(0), status: () => st.temp > 98 ? 'Boiling steadily at 100 °C: distillate is collecting.' : st.heat ? 'Heating…' : 'Add anti-bumping granules, then heat gently.'
    };
  } };

I.crucible = { title: 'Crucible and lid', lab: 'Chemistry', small: 'On a pipe-clay triangle',
  desc: 'A porcelain crucible and lid resting in a pipe-clay triangle on a tripod, heated strongly from below, as when burning magnesium or finding water of crystallisation.',
  mistakes: ['Lifting the lid too far so product escapes as smoke.', 'Weighing it while hot.', 'Not heating to constant mass.'],
  cam: [[0.6, 1.2, 2.4], [0, 0.6, 0]], hud: 'HEAT',
  build(g) {
    const st = { heat: false, glow: 0, lid: false };
    const b = burner(g, 0, 0); const tri = tripod(g, 0, 0, 0.62, false);
    const pipe = [0, 1, 2].map((i) => { const a = (i * 2 * Math.PI) / 3 + Math.PI / 2; const p = mesh(cyl(0.022, 0.022, 0.3, 16), M.ceramic(), g, Math.cos(a) * 0.1, 0.64, Math.sin(a) * 0.1); p.rotation.set(0, -a, Math.PI / 2); return p; });
    const OUT = [[0.0005, 0.6], [0.06, 0.6], [0.085, 0.63], [0.12, 0.78], [0.125, 0.8]];
    const mat = new T.MeshPhysicalMaterial({ color: 0xf3f2ee, roughness: 0.25, clearcoat: 0.8, emissive: 0xff5a14, emissiveIntensity: 0 });
    const cr = mesh(lathe(vessel(OUT, 0.008), 64), mat, g);
    const lidG = new T.Group(); lidG.position.set(0, 0.8, 0); g.add(lidG);
    const lid = mesh(lathe([[0.0005, 0.02], [0.13, 0], [0.135, 0.008], [0.06, 0.03], [0.02, 0.035], [0.02, 0.06], [0.0005, 0.065]], 64), mat, lidG);
    const tongs = new T.Group(); tongs.position.set(0.55, 0.012, 0.3); tongs.rotation.y = 0.5; g.add(tongs); [-1, 1].forEach((s) => mesh(new T.TubeGeometry(new T.CatmullRomCurve3([V3(-0.35, 0, 0), V3(0, 0, s * 0.03), V3(0.3, 0, s * 0.04), V3(0.38, 0, s * 0.012)]), 40, 0.008, 8), M.chrome(), tongs)); const tongMeshes = tongs.children;
    return {
      parts: [part('Crucible', 'Porcelain: withstands strong heat.', [cr], V3(0.2, 0.7, 0.1)), part('Lid', 'Lift slightly with tongs to let air in without losing product.', [lid], V3(0.18, 0.92, 0)), part('Pipe-clay triangle', 'Holds a small crucible over the tripod.', pipe, V3(-0.18, 0.66, 0.15)), part('Tongs', 'Always move a hot crucible with tongs.', tongMeshes, V3(0.7, 0.12, 0.45)), part('Tripod and burner', 'Roaring blue flame for strong heating.', [...tri, ...b.meshes], V3(-0.25, 0.3, 0.2))],
      controls: [{ t: 'buttons', items: [['Heat on / off', () => { st.heat = !st.heat; }, true], ['Lift lid', () => { st.lid = !st.lid; }]] }],
      update(dt) { b.flame.forEach((f) => { f.visible = st.heat; }); st.glow += ((st.heat ? 1 : 0) - st.glow) * Math.min(1, dt * 0.4); mat.emissiveIntensity = st.glow * 1.6; lidG.position.y = 0.8 + (st.lid ? 0.05 : 0); lidG.rotation.z = st.lid ? 0.25 : 0; },
      reading: () => st.heat ? 'Strong' : 'Off', status: () => st.glow > 0.6 ? 'Red hot. Heat to constant mass, cooling in a desiccator before each weighing.' : 'Heat strongly; lift the lid a little from time to time.'
    };
  } };

I.balance = { title: 'Analytical balance', lab: 'Chemistry', small: 'Reads 0.001 g',
  desc: 'An electronic balance reading to 0.001 g, inside a glass draught shield. Tare the empty weighing boat, add the solid, close the door and wait for the reading to settle.',
  mistakes: ['Reading with the door open: draughts make it drift.', 'Forgetting to tare the boat.', 'Weighing a warm object.'],
  cam: [[0.4, 1.1, 2.4], [0, 0.45, 0]], hud: 'MASS · g',
  build(g) {
    const st = { sample: 0, tare: 0, door: false, shown: 0 };
    const body = mesh(slab(0.8, 0.14, 0.9, 0.06, 0.02), M.plastic(0xe9eaec, 0.35), g, 0, 0.07, 0);
    const panel = mesh(slab(0.8, 0.1, 0.18, 0.04, 0.01), M.plastic(0x2a2d33, 0.4), g, 0, 0.12, 0.47);
    const scr = lcd(512, 160, '#b6ffb0', '#0d1a0d');
    const disp = mesh(new T.PlaneGeometry(0.34, 0.1), new T.MeshStandardMaterial({ map: scr.tex, emissive: 0xffffff, emissiveMap: scr.tex, emissiveIntensity: 0.7 }), g, -0.1, 0.18, 0.565); disp.rotation.x = -0.5;
    const keys = [0.18, 0.3].map((x) => { const k = mesh(cyl(0.03, 0.03, 0.02, 24), M.plastic(0x5f6570), g, x, 0.175, 0.53); return k; });
    const pan = mesh(cyl(0.16, 0.16, 0.01, 64), M.chrome(), g, 0, 0.16, -0.02);
    const boat = mesh(lathe([[0.0005, 0.17], [0.09, 0.17], [0.11, 0.2], [0.112, 0.205]], 4), M.plastic(0xf4f4f4, 0.5), g, 0, 0, -0.02); boat.rotation.y = Math.PI / 4;
    const powder = mesh(new T.ConeGeometry(0.06, 0.03, 32), new T.MeshStandardMaterial({ color: 0x3a7bd5, roughness: 1 }), g, 0, 0.19, -0.02);
    const glassP = M.glass();
    const shield = [mesh(new T.BoxGeometry(0.74, 0.6, 0.006), glassP, g, 0, 0.45, -0.42, false), mesh(new T.BoxGeometry(0.74, 0.006, 0.84), glassP, g, 0, 0.75, 0, false), mesh(new T.BoxGeometry(0.006, 0.6, 0.84), glassP, g, -0.37, 0.45, 0, false)];
    const door = mesh(new T.BoxGeometry(0.006, 0.6, 0.84), glassP, g, 0.37, 0.45, 0, false);
    const front = mesh(new T.BoxGeometry(0.74, 0.6, 0.006), glassP, g, 0, 0.45, 0.42, false);
    const frame = mesh(new T.BoxGeometry(0.76, 0.02, 0.86), M.plastic(0xd3d5d8), g, 0, 0.755, 0);
    return {
      parts: [part('Display', 'Grams to three decimal places. Wait for the stable sign.', [disp], V3(-0.1, 0.28, 0.6)), part('Tare key', 'Zeroes the reading with the boat on the pan.', [keys[0]], V3(0.2, 0.25, 0.58)), part('Weighing pan', 'Put the boat in the centre.', [pan], V3(0.18, 0.18, -0.02)), part('Weighing boat and sample', 'Add the solid with a spatula, a little at a time.', [boat, powder], V3(-0.12, 0.25, -0.02)), part('Draught shield', 'Glass walls stop air currents moving the reading. Close the door to read.', [...shield, door, front, frame], V3(0.4, 0.7, 0.2))],
      controls: [{ t: 'buttons', items: [['Tare', () => { st.tare = 2.134 + st.sample; }, true], ['Add sample', () => { st.sample = Math.min(5, st.sample + 0.4 + Math.random() * 0.2); }], ['Door', () => { st.door = !st.door; }]] }],
      update(dt, t) { const truth = 2.134 + st.sample - st.tare; const noise = st.door && !reduce ? Math.sin(t * 7) * 0.004 + Math.sin(t * 13) * 0.003 : 0; st.shown += (truth - st.shown) * Math.min(1, dt * 3); scr.set((st.shown + noise).toFixed(3) + ' g', st.door ? '' : 'STABLE'); door.position.x = 0.37; door.position.z = st.door ? -0.5 : 0; powder.visible = st.sample > 0; powder.scale.setScalar(0.5 + st.sample * 0.25); },
      reading: () => { const v = 2.134 + st.sample - st.tare; return v.toFixed(3); },
      status: () => st.door ? 'Door open: the reading drifts. Close it before you read.' : 'Stable reading. Record all three decimal places.'
    };
  } };

I.basin = { title: 'Evaporating basin', lab: 'Chemistry', small: 'Crystallising a salt',
  desc: 'A shallow porcelain basin of copper(II) sulfate solution on a gauze, heated gently. As water evaporates the solution saturates and blue crystals form.',
  mistakes: ['Heating to dryness so the crystals lose their water.', 'Boiling vigorously so it spits.'],
  cam: [[0.6, 1.3, 2.2], [0, 0.65, 0]], hud: 'SOLUTION · %',
  build(g) {
    const st = { heat: false, s: 1 };
    const b = burner(g, 0, 0); const tri = tripod(g, 0, 0, 0.62, true);
    const OUT = [[0.0005, 0.64], [0.12, 0.645], [0.25, 0.7], [0.31, 0.78], [0.32, 0.8]];
    const basin = mesh(lathe(vessel(OUT, 0.01), 96), M.ceramic(), g);
    const liq = mesh(lathe(liquidPts(OUT, 0.01, 0.75), 64), M.liquid(0x1f6bd6, 0.55), g);
    const crystals = []; for (let i = 0; i < 26; i++) { const c = mesh(new T.BoxGeometry(0.02, 0.012, 0.03), new T.MeshPhysicalMaterial({ color: 0x2f7bff, roughness: 0.1, transmission: 0, clearcoat: 1 }), g, (Math.random() - 0.5) * 0.3, 0.665, (Math.random() - 0.5) * 0.3); c.rotation.y = Math.random() * 3; crystals.push(c); }
    return {
      parts: [part('Evaporating basin', 'Porcelain, wide and shallow so water evaporates fast.', [basin], V3(0.35, 0.8, 0.1)), part('Solution', 'Copper(II) sulfate. It turns darker as it concentrates.', [liq], V3(-0.1, 0.8, 0.2)), part('Crystals', 'Form when the solution is saturated and cools.', crystals, V3(0.1, 0.72, 0.2)), part('Tripod and gauze', 'Spreads the heat so the basin does not crack.', tri, V3(-0.3, 0.55, 0.25))],
      controls: [{ t: 'buttons', items: [['Heat on / off', () => { st.heat = !st.heat; }, true], ['Refill', () => { st.s = 1; }]] }],
      update(dt) { b.flame.forEach((f) => { f.visible = st.heat; }); if (st.heat) st.s = Math.max(0.15, st.s - dt * 0.02); if (this._s !== st.s) { setLiquid(liq, OUT, 0.01, 0.655 + st.s * 0.1); liq.material.opacity = 0.55 + (1 - st.s) * 0.35; this._s = st.s; } crystals.forEach((c, i) => { c.visible = st.s < 0.6 && i < (0.6 - st.s) * 60; }); },
      reading: () => String(Math.round(st.s * 100)), status: () => st.s < 0.6 ? 'Saturated: crystals forming. Stop heating and let it cool.' : st.heat ? 'Evaporating the water…' : 'Heat gently to evaporate.'
    };
  } };

/* =================================================================== BIOLOGY */

I.slides = { title: 'Slide and coverslip', lab: 'Biology', small: 'Mounting a specimen',
  desc: 'A glass slide with a drop of water and a thin specimen. Lower the coverslip at 45° with a mounting needle so no air bubbles are trapped.',
  mistakes: ['Dropping the coverslip flat: it traps air bubbles.', 'Using too much stain or water.', 'A specimen too thick for light to pass through.'],
  cam: [[0.3, 0.7, 1.6], [0, 0.1, 0]], fit: [[0, 0.08, 0], 0.55], hud: 'COVERSLIP · °',
  build(g) {
    const st = { a: 45 };
    const slide = mesh(slab(0.76, 0.012, 0.26, 0.004, 0.0015), M.glass(), g, 0, 0.007, 0, false);
    const frost = mesh(new T.PlaneGeometry(0.16, 0.25), new T.MeshStandardMaterial({ color: 0xf3f3f0, roughness: 1, transparent: true, opacity: 0.9 }), g, -0.29, 0.0135, 0); frost.rotation.x = -Math.PI / 2;
    const drop = mesh(new T.SphereGeometry(0.06, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), M.liquid(0xd9c27a, 0.5), g, 0.05, 0.013, 0); drop.scale.y = 0.25;
    const peel = mesh(new T.CircleGeometry(0.045, 24), new T.MeshStandardMaterial({ color: 0xd8c06a, roughness: 0.7, transparent: true, opacity: 0.7, side: T.DoubleSide }), g, 0.05, 0.016, 0); peel.rotation.x = -Math.PI / 2;
    const csG = new T.Group(); csG.position.set(-0.05, 0.014, 0); g.add(csG);
    const cover = mesh(new T.BoxGeometry(0.2, 0.002, 0.2), M.glass(), csG, 0.1, 0, 0, false);
    const needleG = new T.Group(); g.add(needleG);
    const handle = mesh(cyl(0.012, 0.014, 0.25, 16), new T.MeshStandardMaterial({ color: 0x9a6a3a, roughness: 0.7 }), needleG, 0, 0.125, 0);
    const pin = mesh(cyl(0.003, 0.0005, 0.12, 8), M.chrome(), needleG, 0, -0.06, 0);
    return {
      parts: [part('Slide', 'Clean glass, frosted end for labelling.', [slide, frost], V3(-0.3, 0.06, 0.1)), part('Specimen', 'A thin peel in a drop of water or iodine.', [drop, peel], V3(0.12, 0.06, 0.1)), part('Coverslip', 'Very thin glass. Lower it from 45° to push the air out.', [cover], V3(0.12, 0.16, -0.05)), part('Mounting needle', 'Supports the coverslip as it is lowered.', [handle, pin], V3(0.25, 0.3, -0.1))],
      controls: [{ t: 'range', label: 'Coverslip angle', min: 0, max: 45, step: 1, get: () => st.a, set: (v) => { st.a = v; }, unit: (v) => `${v}°` }],
      update() { csG.rotation.z = (st.a * Math.PI) / 180; needleG.position.set(-0.05 + Math.cos((st.a * Math.PI) / 180) * 0.2, 0.014 + Math.sin((st.a * Math.PI) / 180) * 0.2 + 0.0, 0.0); needleG.rotation.z = 0.9; },
      reading: () => String(st.a), status: () => st.a === 0 ? 'Down, with no air bubbles: ready for the microscope.' : 'Lower it slowly with the needle.'
    };
  } };

I.petri = { title: 'Petri dish', lab: 'Biology', small: 'Nutrient agar with colonies',
  desc: 'A glass Petri dish of nutrient agar with bacterial colonies after incubation. The lid is taped and the plate incubated upside down at 25 °C.',
  mistakes: ['Opening an incubated plate.', 'Incubating at 37 °C in school.', 'Incubating it agar-side down, so condensation drips on the colonies.'],
  cam: [[0.3, 0.9, 1.4], [0, 0.05, 0]], fit: [[0, 0.06, 0], 0.55], hud: 'COLONIES',
  build(g) {
    const st = { open: false };
    const base = mesh(lathe(vessel([[0.0005, 0], [0.24, 0], [0.245, 0.005], [0.245, 0.06]], 0.004), 96), M.glass(), g, 0, 0, 0, false);
    const agar = mesh(cyl(0.236, 0.236, 0.035, 96), new T.MeshPhysicalMaterial({ color: 0xe8c96a, roughness: 0.15, transparent: true, opacity: 0.85, clearcoat: 1 }), g, 0, 0.022, 0);
    const cols = []; for (let i = 0; i < 34; i++) { const r = Math.sqrt(Math.random()) * 0.2, a = Math.random() * 7; const s = 0.006 + Math.random() * 0.018; const c = mesh(new T.SphereGeometry(s, 16, 8, 0, 7, 0, Math.PI / 2), new T.MeshPhysicalMaterial({ color: [0xf3efe2, 0xf2d6a2, 0xfbfaf4][i % 3], roughness: 0.3, clearcoat: 0.6 }), g, Math.cos(a) * r, 0.04, Math.sin(a) * r); c.scale.y = 0.5; cols.push(c); }
    const lidG = new T.Group(); g.add(lidG);
    const lid = mesh(lathe([[0.0005, 0.072], [0.255, 0.072], [0.258, 0.068], [0.258, 0.02], [0.252, 0.02], [0.252, 0.066], [0.0005, 0.066]], 96), M.glass(), lidG, 0, 0, 0, false);
    const tape = [0, 1].map((i) => mesh(new T.BoxGeometry(0.04, 0.06, 0.006), new T.MeshStandardMaterial({ color: 0xf4f0c8, roughness: 0.8, transparent: true, opacity: 0.85 }), lidG, i ? 0.258 : -0.258, 0.045, 0));
    tape.forEach((t, i) => { t.rotation.y = Math.PI / 2; t.position.z = 0; });
    return {
      parts: [part('Agar', 'Nutrient jelly the microbes feed on.', [agar], V3(-0.2, 0.06, 0.15)), part('Colonies', 'Each grew from a single cell: count them, never open the plate.', cols, V3(0.1, 0.07, 0.1)), part('Lid and tape', 'Taped (not sealed all round) so oxygen gets in and harmful anaerobes do not grow.', [lid, ...tape], V3(0.25, 0.12, 0)), part('Dish', 'Sterilised glass base.', [base], V3(-0.26, 0.03, -0.1))],
      controls: [{ t: 'buttons', items: [['Lift lid (in a demo only)', () => { st.open = !st.open; }]] }],
      update(dt) { const goal = st.open ? 0.28 : 0; lidG.position.y += reduce ? goal - lidG.position.y : (goal - lidG.position.y) * Math.min(1, dt * 5); lidG.position.x = lidG.position.y * 0.8; },
      reading: () => String(cols.length), status: ok('Count the colonies through the lid; keep it taped.')
    };
  } };

I.tray = { title: 'Dissecting tray', lab: 'Biology', small: 'Wax-filled, with pins',
  desc: 'An aluminium tray filled with black wax. The specimen (here a large leaf) is pinned out flat so it can be dissected and drawn.',
  mistakes: ['Pinning through parts you need to see.', 'Cutting towards your fingers.'],
  cam: [[0.3, 1.2, 1.8], [0, 0.05, 0]], fit: [[0, 0.06, 0], 0.75], hud: 'PINS',
  build(g) {
    const outer = rrect(1.2, 0.8, 0.06); const inner = rrect(1.12, 0.72, 0.04); outer.holes.push(inner);
    const rim = mesh(extrude(outer, 0.1, 0.006), M.satin(), g, 0, 0.05, 0); rim.rotation.x = -Math.PI / 2;
    const floor = mesh(slab(1.2, 0.01, 0.8, 0.06, 0.002), M.satin(), g, 0, 0.005, 0);
    const wax = mesh(slab(1.12, 0.05, 0.72, 0.04, 0.003), new T.MeshPhysicalMaterial({ color: 0x141518, roughness: 0.55, clearcoat: 0.3 }), g, 0, 0.035, 0);
    const leafTex = canvasTex(512, 512, (c, w, h) => { c.clearRect(0, 0, w, h); c.fillStyle = '#3d8a3a'; c.beginPath(); c.ellipse(w / 2, h / 2, w * 0.45, h * 0.28, 0, 0, 7); c.fill(); c.strokeStyle = '#9fd27a'; c.lineWidth = 6; c.beginPath(); c.moveTo(w * 0.06, h / 2); c.lineTo(w * 0.94, h / 2); c.stroke(); c.lineWidth = 3; for (let i = 1; i < 8; i++) { const x = w * (0.1 + i * 0.1); c.beginPath(); c.moveTo(x, h / 2); c.lineTo(x + 40, h * 0.28); c.moveTo(x, h / 2); c.lineTo(x + 40, h * 0.72); c.stroke(); } });
    const leaf = mesh(new T.PlaneGeometry(0.8, 0.8), new T.MeshStandardMaterial({ map: leafTex, transparent: true, alphaTest: 0.2, roughness: 0.6, side: T.DoubleSide }), g, 0, 0.068, 0); leaf.rotation.x = -Math.PI / 2;
    const pins = [[-0.34, 0], [0.34, 0], [0, 0.16], [0, -0.16], [-0.18, 0.12], [0.18, -0.12]].map(([x, z], i) => { const pg = new T.Group(); pg.position.set(x, 0.06, z); pg.rotation.set(0.25 * Math.sign(z || 1), 0, -0.25 * Math.sign(x || 1)); g.add(pg); mesh(cyl(0.003, 0.0008, 0.12, 8), M.chrome(), pg, 0, 0.02, 0); return mesh(new T.SphereGeometry(0.014, 16, 12), M.plastic([0xd62b2b, 0xf2c230, 0x2f5bff][i % 3], 0.3), pg, 0, 0.08, 0); });
    return {
      parts: [part('Tray', 'Aluminium, easy to clean and disinfect.', [rim, floor], V3(0.62, 0.12, 0.3)), part('Wax', 'Soft black wax holds pins and shows pale tissue clearly.', [wax], V3(-0.5, 0.08, 0.3)), part('Specimen', 'A large leaf pinned flat, midrib and veins visible.', [leaf], V3(0.15, 0.1, 0.05)), part('Pins', 'Angled away from the specimen so they do not get in the way.', pins, V3(-0.34, 0.2, 0))],
      controls: [], update() {}, reading: () => String(pins.length), status: ok('Pin it flat first, then cut and draw.')
    };
  } };

I.forceps = { title: 'Forceps', lab: 'Biology', small: 'Fine-point, stainless',
  desc: 'Fine-point stainless-steel forceps with serrated tips, for lifting a thin epidermis peel or moving a coverslip.',
  mistakes: ['Squeezing so hard that a thin peel tears.', 'Using them to lever things (the tips bend).'],
  cam: [[0.2, 1.1, 1.0], [0, 0.06, 0]], fit: [[0, 0.06, 0], 0.55], hud: 'GRIP · %',
  build(g) {
    const st = { s: 0.2 };
    const blade = () => { const s = new T.Shape(); s.moveTo(0, -0.012); s.lineTo(0.95, -0.004); s.lineTo(1.0, 0); s.lineTo(0.95, 0.003); s.lineTo(0, 0.012); s.closePath(); return extrude(s, 0.02, 0.002); };
    const grp = new T.Group(); grp.position.set(-0.5, 0.06, 0); g.add(grp);
    const a = mesh(blade(), M.satin(), grp); const b = mesh(blade(), M.satin(), grp);
    const grip = canvasTex(256, 64, (c, w, h) => { c.fillStyle = '#c9ced5'; c.fillRect(0, 0, w, h); c.fillStyle = '#8d939c'; for (let x = 0; x < w; x += 8) c.fillRect(x, 0, 3, h); });
    const pads = [a, b].map((bl) => mesh(new T.BoxGeometry(0.2, 0.026, 0.021), new T.MeshPhysicalMaterial({ map: grip, metalness: 0.9, roughness: 0.4 }), bl, 0.4, 0, 0));
    const joint = mesh(new T.BoxGeometry(0.05, 0.03, 0.06), M.satin(), grp, 0, 0, 0);
    return {
      parts: [part('Tips', 'Fine and serrated to grip thin tissue without slipping.', [a, b], V3(0.5, 0.12, 0)), part('Grip', 'Ridged so your fingers do not slide.', pads, V3(-0.1, 0.15, 0.05)), part('Spring joint', 'Opens the tips again when you let go.', [joint], V3(-0.55, 0.12, 0))],
      controls: [{ t: 'range', label: 'Squeeze', min: 0, max: 1, step: 0.01, get: () => st.s, set: (v) => { st.s = v; }, unit: (v) => `${Math.round(v * 100)}%` }],
      update() { const ang = (1 - st.s) * 0.06; a.rotation.y = ang; b.rotation.y = -ang; a.position.z = 0.012; b.position.z = -0.012; },
      reading: () => String(Math.round(st.s * 100)), status: ok('Grip gently: just enough to hold the peel.')
    };
  } };

I.scalpel = { title: 'Scalpel', lab: 'Biology', small: 'No. 3 handle, No. 10 blade',
  desc: 'A stainless-steel handle with a replaceable carbon-steel blade. Very sharp: cut away from yourself, on a tray.',
  mistakes: ['Cutting towards your hand.', 'Fitting or removing a blade with fingers instead of forceps.', 'Leaving it where someone can grab the blade.'],
  cam: [[0.2, 1.1, 1.0], [0, 0.04, 0]], fit: [[0, 0.04, 0], 0.6], hud: 'BLADE',
  build(g) {
    const h = new T.Shape(); h.moveTo(0, -0.025); h.lineTo(0.75, -0.03); h.quadraticCurveTo(0.8, 0, 0.75, 0.03); h.lineTo(0, 0.025); h.lineTo(-0.02, 0); h.closePath();
    const handle = mesh(extrude(h, 0.012, 0.003), M.satin(), g, -0.6, 0.03, 0); handle.rotation.x = -Math.PI / 2;
    const ridges = mesh(new T.BoxGeometry(0.3, 0.015, 0.05), new T.MeshPhysicalMaterial({ color: 0xc9ced5, metalness: 1, roughness: 0.35, normalMap: knurl }), g, -0.15, 0.03, 0);
    const bl = new T.Shape(); bl.moveTo(0, -0.02); bl.lineTo(0.22, -0.03); bl.quadraticCurveTo(0.38, -0.02, 0.44, 0.03); bl.lineTo(0.3, 0.025); bl.lineTo(0, 0.02); bl.closePath();
    const blade = mesh(extrude(bl, 0.004, 0.0008), new T.MeshPhysicalMaterial({ color: 0xbfc4cc, metalness: 1, roughness: 0.12, envMapIntensity: 2 }), g, 0.0, 0.03, 0); blade.rotation.x = -Math.PI / 2;
    return {
      parts: [part('Blade', 'No. 10, curved cutting edge. Fitted and removed with forceps.', [blade], V3(0.3, 0.08, 0)), part('Handle', 'Flat steel handle with a grip.', [handle, ridges], V3(-0.4, 0.08, 0.05))],
      controls: [], update() {}, reading: () => 'No. 10', status: ok('Cut away from yourself, on the tray, with the specimen pinned.')
    };
  } };

const jar = (g, x, fluid = 0xf2e0a0, specimen = null, name = '') => {
  const OUT = [[0.0005, 0], [0.16, 0], [0.17, 0.02], [0.17, 0.5], [0.15, 0.53], [0.15, 0.58]];
  const glass = mesh(lathe(vessel(OUT, 0.006), 64), M.glass(), g, x, 0, 0, false);
  const fl = mesh(lathe(liquidPts(OUT, 0.006, 0.46), 64), new T.MeshPhysicalMaterial({ color: fluid, transparent: true, opacity: 0.1, roughness: 0.08, envMapIntensity: 0.25, depthWrite: false }), g, x, 0, 0);
  const lid = mesh(cyl(0.165, 0.165, 0.08, 64), new T.MeshPhysicalMaterial({ color: 0x15161a, roughness: 0.4, normalMap: knurl, normalScale: new T.Vector2(0.3, 0.3) }), g, x, 0.6, 0);
  const lab = mesh(cyl(0.1715, 0.1715, 0.14, 48, true, -0.6, 1.2), new T.MeshStandardMaterial({ map: label(name, 'preserved, 70% ethanol', 512, 200), roughness: 0.8 }), g, x, 0.36, 0, false);
  const spec = specimen ? specimen(g, x) : [];
  return { glass, fl, lid, lab, spec };
};
// Preserved specimens, each built round x = 0 in its own group so it sits centred in a jar at x.
const worm = (g, x) => {
  const grp = new T.Group(); grp.position.x = x; g.add(grp); const N = 118, pts = [];
  for (let i = 0; i <= 90; i++) { const t = i / 90, a = t * Math.PI * 2 * 2.3, rr = 0.035 + 0.08 * t; pts.push(V3(Math.cos(a) * rr + Math.sin(t * 19) * 0.006, 0.045 + t * 0.11 + Math.sin(a * 0.5) * 0.015, Math.sin(a) * rr)); }
  const geo = tubeVar(curve(pts), 800, 16, (t) => 0.0155 * Math.pow(Math.min(1, t * 11, (1 - t) * 7), 0.5) * (1 + 0.07 * Math.cos(t * N * Math.PI * 2)) * (t > 0.19 && t < 0.27 ? 1.2 : 1));
  paint(geo, (c, X, Y, Z, u, v) => { c.setHex(u > 0.19 && u < 0.27 ? 0xb06a4a : 0xa07a6a); c.multiplyScalar((0.9 + 0.1 * Math.cos(u * N * Math.PI * 2)) * (0.82 + 0.18 * Math.cos(v * Math.PI * 2)) * (0.92 + 0.16 * fbm(X * 40, Y * 40, Z * 40))); });
  return [mesh(geo, flesh({ r: 0.3, cc: 0.85, sheen: 0.4, sheenColor: 0xffe0d0 }), grp)];
};
const scaleTex = canvasTex(512, 512, (c, w, h) => { c.fillStyle = '#808080'; c.fillRect(0, 0, w, h); c.lineWidth = 3; for (let row = 0; row < 18; row++) for (let col = 0; col < 20; col++) { const x = col * 26 + (row % 2) * 13, y = row * 30; const gr = c.createRadialGradient(x, y, 2, x, y, 18); gr.addColorStop(0, '#9a9a9a'); gr.addColorStop(1, '#5a5a5a'); c.fillStyle = gr; c.beginPath(); c.arc(x, y, 16, 0, Math.PI); c.fill(); c.strokeStyle = '#4a4a4a'; c.stroke(); } }, false);
scaleTex.wrapS = scaleTex.wrapT = T.RepeatWrapping; scaleTex.repeat.set(3, 2);
const raysTex = (horizontal) => { const t = canvasTex(64, 64, (c, w, h) => { c.fillStyle = '#c9cbbf'; c.fillRect(0, 0, w, h); c.fillStyle = '#6c6f62'; for (let i = 0; i < 64; i += 8) horizontal ? c.fillRect(0, i, w, 2) : c.fillRect(i, 0, 2, h); }); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(horizontal ? 4 : 90, horizontal ? 90 : 4); return t; };
const fish = (g, x) => {
  const grp = new T.Group(); grp.position.set(x, 0.26, 0); grp.rotation.set(0, 0.35, 0.06); g.add(grp);
  const prof = [[0.0005, -0.17], [0.011, -0.165], [0.013, -0.13], [0.03, -0.09], [0.05, -0.04], [0.058, 0.0], [0.055, 0.05], [0.046, 0.09], [0.03, 0.125], [0.013, 0.147], [0.0005, 0.155]];
  const geo = new T.LatheGeometry(prof.map(([r, y]) => V2(r, y)), 64); geo.rotateZ(-Math.PI / 2); geo.scale(1, 1, 0.42);
  organic(geo, { amp: 0.002, freq: 30, col: 0xffffff, mott: 0.1 });
  const belly = lin(0xdfe0d8), back = lin(0x4e5b56);
  paint(geo, (c, X, Y) => { const k = Math.min(1, Math.max(0, (Y + 0.02) / 0.06)); c.multiply(belly.clone().lerp(back, k * k)); if (Math.abs(Y - 0.005) < 0.004 && X < 0.08) c.multiplyScalar(0.75); });
  const body = mesh(geo, new T.MeshPhysicalMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.32, bumpMap: scaleTex, bumpScale: 0.0025, clearcoat: 0.9, clearcoatRoughness: 0.15, iridescence: 0.5, iridescenceIOR: 1.3 }), grp);
  const fin = (horiz) => new T.MeshPhysicalMaterial({ map: raysTex(horiz), transparent: true, opacity: 0.8, roughness: 0.45, side: T.DoubleSide, depthWrite: false });
  const shp = (pts) => { const s = new T.Shape(); s.moveTo(...pts[0]); for (const p of pts.slice(1)) s.lineTo(...p); s.closePath(); return new T.ShapeGeometry(s, 8); };
  const tail = mesh(shp([[0, 0.008], [-0.075, 0.06], [-0.06, 0.02], [-0.052, 0], [-0.06, -0.02], [-0.075, -0.06], [0, -0.008]]), fin(true), grp, -0.162, 0, 0);
  const dorsal = mesh(shp([[-0.07, 0], [-0.045, 0.04], [-0.01, 0.055], [0.03, 0.045], [0.05, 0]]), fin(false), grp, 0, 0.042, 0);
  const anal = mesh(shp([[-0.09, 0], [-0.07, -0.03], [-0.03, -0.03], [-0.02, 0]]), fin(false), grp, 0, -0.04, 0);
  const pecs = [-1, 1].map((s) => { const p = mesh(shp([[0, 0], [-0.05, 0.012], [-0.055, -0.006], [-0.01, -0.01]]), fin(true), grp, 0.075, -0.012, s * 0.022); p.rotation.set(s * 0.6, s * 0.4, -0.2); return p; });
  const eyes = [-1, 1].map((s) => { const e = mesh(new T.SphereGeometry(0.011, 24, 16), new T.MeshPhysicalMaterial({ color: 0x0b0c0d, roughness: 0.05, clearcoat: 1 }), grp, 0.11, 0.013, s * 0.017); const ir = mesh(new T.TorusGeometry(0.0105, 0.003, 10, 32), new T.MeshPhysicalMaterial({ color: 0xc9b06a, metalness: 0.8, roughness: 0.3 }), grp, 0.11, 0.013, s * 0.0195); return [e, ir]; }).flat();
  const gills = [-1, 1].map((s) => mesh(new T.TubeGeometry(curve([[0.088, 0.034, s * 0.017], [0.076, 0.0, s * 0.0225], [0.087, -0.03, s * 0.017]]), 20, 0.0022, 6), new T.MeshStandardMaterial({ color: 0x3a403c, roughness: 0.6 }), grp));
  return [body, tail, dorsal, anal, ...pecs, ...eyes, ...gills];
};
const frog = (g, x) => {
  const grp = new T.Group(); grp.position.set(x, 0.02, 0); grp.scale.setScalar(0.82); grp.rotation.y = -0.4; g.add(grp);
  const skinC = { col: 0x76713f, mott: 0.35, spots: 16, spotCol: 0x3b3a22 }, pale = lin(0xd8d0a6);
  const belly = (geo, y0) => paint(geo, (c, X, Y) => { if (Y < y0) c.lerp(pale, Math.min(1, (y0 - Y) * 40)); });
  const mat = flesh({ r: 0.38, cc: 0.85, sheen: 0.3, sheenColor: 0xe8f0c0 });
  const bg = new T.SphereGeometry(0.075, 64, 48); { const p = bg.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z < 0) p.setY(i, p.getY(i) + Math.max(0, -z - 0.03) * 0.6 * (p.getY(i) > 0 ? 1 : 0.2)); } bg.computeVertexNormals(); }
  organic(bg, { amp: 0.008, freq: 14, ...skinC, seed: 4 }); belly(bg, -0.015);
  const body = mesh(bg, mat, grp, 0, 0.2, 0); body.scale.set(1, 0.62, 1.3);
  const hg = new T.SphereGeometry(0.055, 48, 32); organic(hg, { amp: 0.005, freq: 16, ...skinC, seed: 9 }); belly(hg, -0.012);
  const head = mesh(hg, mat, grp, 0, 0.212, 0.1); head.scale.set(1.18, 0.58, 1.05);
  const eyes = [-1, 1].map((s) => { const e = mesh(new T.SphereGeometry(0.019, 32, 24), new T.MeshPhysicalMaterial({ color: 0xa8832c, roughness: 0.08, clearcoat: 1 }), grp, s * 0.034, 0.238, 0.105); const pu = mesh(new T.SphereGeometry(0.0105, 16, 12), new T.MeshPhysicalMaterial({ color: 0x050505, roughness: 0.05, clearcoat: 1 }), grp, s * 0.04, 0.242, 0.121); pu.scale.set(1.3, 0.55, 0.5); return [e, pu]; }).flat();
  const limb = (pts, r0, r1) => { const geo = tubeVar(curve(pts), 30, 14, (t) => (r0 + (r1 - r0) * t) * Math.pow(Math.min(1, (1 - t) * 12 + 0.25), 0.4)); organic(geo, { amp: 0.002, freq: 40, ...skinC, seed: pts[0][0] * 50 }); return mesh(geo, mat, grp); };
  const legs = [-1, 1].flatMap((s) => [limb([[s * 0.05, 0.19, -0.06], [s * 0.1, 0.19, -0.02], [s * 0.13, 0.18, 0.03]], 0.024, 0.016), limb([[s * 0.13, 0.18, 0.03], [s * 0.12, 0.17, -0.04], [s * 0.1, 0.165, -0.1]], 0.016, 0.01),
    ...[-0.5, -0.15, 0.2, 0.55].map((d) => limb([[s * 0.1, 0.165, -0.1], [s * (0.12 + d * 0.02), 0.16, -0.06 + d * 0.01], [s * (0.15 + d * 0.04), 0.158, -0.02 + d * 0.035]], 0.006, 0.0035)),
    limb([[s * 0.045, 0.19, 0.06], [s * 0.065, 0.16, 0.09], [s * 0.07, 0.13, 0.115]], 0.013, 0.009), ...[-0.4, 0, 0.4].map((d) => limb([[s * 0.07, 0.13, 0.115], [s * (0.075 + d * 0.015), 0.126, 0.135], [s * (0.08 + d * 0.03), 0.124, 0.15]], 0.004, 0.003))]);
  return [body, head, ...eyes, ...legs];
};

I.specimenjar = { title: 'Specimen jar', lab: 'Biology', small: 'Earthworm, preserved',
  desc: 'A glass jar with a screw lid holding a preserved earthworm in 70% ethanol. The label records the species, date and preservative.',
  mistakes: ['Opening it in a warm room (ethanol vapour).', 'Leaving the label off.'],
  cam: [[0.3, 0.8, 1.8], [0, 0.32, 0]], hud: 'SPECIMEN',
  build(g) { const j = jar(g, 0, 0xf2e0a0, worm, 'Lumbricus'); return { parts: [part('Jar', 'Thick glass so it does not break easily.', [j.glass], V3(0.2, 0.45, 0.1)), part('Screw lid', 'Keeps the preservative from evaporating.', [j.lid], V3(0.18, 0.66, 0)), part('Preservative', '70% ethanol stops decay.', [j.fl], V3(-0.2, 0.3, 0.1)), part('Earthworm', 'Segmented body, clitellum near the front.', j.spec, V3(0.06, 0.2, 0.12)), part('Label', 'Species, date, preservative.', [j.lab], V3(0, 0.42, 0.2))], controls: [], update() {}, reading: () => 'Earthworm', status: ok('Look at it through the glass; keep the lid on.') }; } };

I.animals = { title: 'Animal specimens', lab: 'Biology', small: 'Worm, fish, frog',
  desc: 'Three preserved specimens for comparing body plans: an earthworm (segmented), a fish (scales, fins) and a frog (smooth skin, four limbs).',
  mistakes: ['Drawing from memory instead of the specimen.', 'Leaving out the magnification on a drawing.'],
  cam: [[0.3, 0.9, 2.6], [0, 0.32, 0]], hud: 'JARS',
  build(g) { const a = jar(g, -0.45, 0xf2e0a0, worm, 'Earthworm'), b = jar(g, 0, 0xf2e8b0, fish, 'Tilapia'), c = jar(g, 0.45, 0xf0e4a8, frog, 'Frog'); return { parts: [part('Earthworm', 'Annelid: segmented, no legs.', a.spec, V3(-0.45, 0.3, 0.15)), part('Fish', 'Bony fish: scales, fins, gills.', b.spec, V3(0, 0.36, 0.12)), part('Frog', 'Amphibian: moist skin, four limbs.', c.spec, V3(0.45, 0.33, 0.15)), part('Jars', 'Preserved in 70% ethanol; labels record each species.', [a.glass, b.glass, c.glass, a.lid, b.lid, c.lid], V3(0, 0.68, 0))], controls: [], update() {}, reading: () => '3', status: ok('Compare: segments, scales, limbs.') }; } };

I.torso = { title: 'Human torso model', lab: 'Biology', small: 'Removable organs',
  desc: 'A life-size model of the human trunk, opened at the front, with removable organs: lungs, trachea, heart and great vessels, liver, stomach and intestines, in front of the ribs and spine. Take the organs out to see where each sits.',
  mistakes: ['Putting the heart in the middle (it sits a little to the left).', 'Forgetting the liver is on the right, under the diaphragm.', 'Mixing up left and right: the model’s left is on your right as you face it.'],
  cam: [[0.6, 1.25, 3.0], [0, 1.0, 0]], hud: 'ORGANS',
  build(g) {
    const st = { out: false, k: 0 };
    const PROF = [[0.0005, 0.3], [0.27, 0.3], [0.3, 0.36], [0.305, 0.48], [0.272, 0.66], [0.285, 0.85], [0.31, 1.05], [0.33, 1.25], [0.36, 1.4], [0.33, 1.5], [0.22, 1.57], [0.11, 1.61], [0.095, 1.66], [0.095, 1.78], [0.0005, 1.79]];
    const DZ = 0.62, P0 = Math.PI * 0.3, PL = Math.PI * 1.4;
    const shellGeo = organic(new T.LatheGeometry(PROF.map(([r, y]) => V2(r, y)), 120, P0, PL), { amp: 0.008, freq: 5, col: 0xd9a17c, mott: 0.12 });
    const shell = mesh(shellGeo, flesh({ r: 0.55, cc: 0.25, sheen: 0.5, sheenColor: 0xffd9c4 }), g); shell.scale.z = DZ;
    const wall = mesh(shellGeo, flesh({ r: 0.4, cc: 0.6, side: T.BackSide, color: 0xc0564a }), g); wall.scale.z = DZ;
    const edgeMat = new T.MeshPhysicalMaterial({ color: 0xd98a6e, roughness: 0.45, clearcoat: 0.5 });
    const edges = [P0, P0 + PL].map((phi) => mesh(new T.TubeGeometry(curve(PROF.slice(1, -1).map(([r, y]) => [r * Math.sin(phi), y, r * Math.cos(phi) * DZ])), 90, 0.013, 10), edgeMat, g));
    const post = mesh(cyl(0.05, 0.06, 0.3, 32), M.castIron(), g, 0, 0.15, -0.05); const base = mesh(slab(0.6, 0.05, 0.45, 0.04, 0.008), M.castIron(), g, 0, 0.025, -0.05);
    // Spine and ribs, behind the organs.
    const boneM = flesh({ r: 0.6, cc: 0.2 }), discM = new T.MeshPhysicalMaterial({ color: 0xbfc8d4, roughness: 0.35, clearcoat: 0.4 });
    const spine = []; for (let i = 0; i < 17; i++) { const y = 0.38 + i * 0.07; spine.push(mesh(organic(new T.CylinderGeometry(0.036, 0.04, 0.05, 24, 3), { amp: 0.005, freq: 30, col: 0xe6dcc2, mott: 0.18, seed: i }), boneM, g, 0, y, -0.15), mesh(cyl(0.033, 0.033, 0.02, 24), discM, g, 0, y + 0.035, -0.15)); }
    const ribs = []; for (let i = 0; i < 8; i++) { const y = 1.42 - i * 0.075, rr = (0.3 + 0.03 * Math.sin(i * 0.5)) * 0.92; const rg = new T.Group(); rg.scale.z = DZ; rg.position.y = y; g.add(rg); const rib = mesh(organic(new T.TorusGeometry(rr, 0.012, 10, 64, Math.PI * 1.3), { amp: 0.003, freq: 20, col: 0xe6dcc2, mott: 0.15, seed: i * 2 }), boneM, rg); rib.rotation.order = 'YXZ'; rib.rotation.set(-Math.PI / 2, -0.15 * Math.PI, 0); ribs.push(rib); }
    // Organs, each its own piece so it can come out.
    const org = new T.Group(); g.add(org); const items = [];
    const piece = (...ms) => { const pg = new T.Group(); org.add(pg); ms.forEach((m) => pg.add(m)); items.push(pg); return pg; };
    const pipe = (pts, r, col, taper = 0.15) => mesh(organic(tubeVar(curve(pts), 60, 16, (t) => r * (1 - taper * t)), { amp: 0.002, freq: 25, col, mott: 0.2 }), flesh({ r: 0.3, cc: 0.75 }));
    const lungGeo = (side) => { const geo = new T.SphereGeometry(0.13, 72, 54), p = geo.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i); if (x * side < 0) x *= 0.42; if (y < -0.09) y = -0.09 + (y + 0.09) * 0.35; p.setXYZ(i, x, y, p.getZ(i)); } geo.computeVertexNormals(); return organic(geo, { amp: 0.016, freq: 9, col: 0xc06474, mott: 0.4, spots: 24, spotCol: 0x5e2c3c, seed: side * 3 }); };
    const lungM = flesh({ r: 0.5, cc: 0.5, sheen: 0.2, sheenColor: 0xffc8d0 });
    const lungL = mesh(lungGeo(1), lungM, null, 0.15, 1.2, 0); lungL.scale.set(0.9, 1.5, 0.8);
    const lungR = mesh(lungGeo(-1), lungM, null, -0.16, 1.2, 0); lungR.scale.set(1.0, 1.5, 0.8);
    const cart = 0xe2cfc0;
    const trachea = mesh(organic(tubeVar(curve([[0, 1.63, 0.03], [0, 1.5, 0.02], [0, 1.38, 0.0]]), 60, 16, (t) => 0.02 * (1 + 0.12 * Math.max(0, Math.cos(t * Math.PI * 26)))), { amp: 0.001, freq: 40, col: cart, mott: 0.15 }), flesh({ r: 0.35, cc: 0.6 }));
    const bronchi = [-1, 1].map((s) => pipe([[0, 1.385, 0], [s * 0.05, 1.34, 0.0], [s * 0.1, 1.3, -0.01]], 0.014, cart, 0.3));
    const hg = new T.SphereGeometry(0.075, 64, 48); { const p = hg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < 0) { const k = 1 + (y / 0.075) * 0.62; p.setXYZ(i, p.getX(i) * k, y * 1.4, p.getZ(i) * k); } } hg.computeVertexNormals(); }
    organic(hg, { amp: 0.01, freq: 12, col: 0x9c2430, mott: 0.3, spots: 15, spotCol: 0xe0bd72, spotAt: 0.7, seed: 5 });
    const heart = mesh(hg, flesh({ r: 0.32, cc: 0.75 }), null, 0.04, 1.13, 0.08); heart.rotation.z = 0.5; heart.scale.set(1, 1.1, 0.9);
    const RED = 0xb3222c, BLUE = 0x3a4ea6;
    const aorta = pipe([[0.03, 1.17, 0.08], [0.02, 1.3, 0.07], [0.04, 1.38, 0.01], [0.08, 1.33, -0.07], [0.07, 1.15, -0.1], [0.05, 0.75, -0.11]], 0.024, RED);
    const branches = [[0.03, 0.03], [0.045, 0.0], [0.06, -0.03]].map(([bx, bz]) => pipe([[bx, 1.37, bz], [bx - 0.01, 1.45, bz], [bx - 0.02, 1.56, bz]], 0.009, RED, 0.2));
    const cava = pipe([[-0.03, 1.12, 0.07], [-0.06, 1.3, 0.03], [-0.06, 1.52, 0.0]], 0.021, BLUE, 0.05);
    const pulm = [pipe([[0.06, 1.16, 0.12], [0.06, 1.27, 0.09], [0.02, 1.31, 0.03]], 0.017, BLUE, 0.1), ...[-1, 1].map((s) => pipe([[0.02, 1.305, 0.03], [s * 0.07, 1.3, 0.01], [s * 0.12, 1.27, -0.0]], 0.011, BLUE, 0.3))];
    const lg = new T.SphereGeometry(0.16, 72, 54); { const p = lg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), t = 1 - (x / 0.16 + 1) / 2; p.setY(i, y * (0.3 + 0.5 * t) + (y < 0 ? 0.015 : 0)); } lg.computeVertexNormals(); }
    organic(lg, { amp: 0.006, freq: 6, col: 0x6c2219, mott: 0.18, seed: 2 });
    const liver = mesh(lg, flesh({ r: 0.22, cc: 0.95 }), null, -0.06, 0.91, 0.04); liver.scale.set(1.45, 1, 0.75);
    const gall = mesh(organic(new T.SphereGeometry(0.024, 32, 24), { amp: 0.003, freq: 20, col: 0x5b7a2a, mott: 0.2 }), flesh({ r: 0.22, cc: 0.95 }), null, -0.09, 0.84, 0.1); gall.scale.set(1, 1.5, 1);
    const stomach = mesh(organic(tubeVar(curve([[0.05, 1.0, 0.03], [0.15, 0.97, 0.06], [0.2, 0.87, 0.08], [0.15, 0.78, 0.09], [0.05, 0.765, 0.09], [-0.03, 0.8, 0.08]]), 90, 28, (t) => 0.018 + 0.065 * Math.sin(Math.PI * Math.min(1, Math.pow(t, 0.55))) * (1 - 0.55 * t)), { amp: 0.006, freq: 14, col: 0xc7765e, mott: 0.25, seed: 7 }), flesh({ r: 0.35, cc: 0.75 }));
    const sip = []; for (let k = 0; k < 7; k++) { const y = 0.67 - k * 0.04; for (let i = 0; i <= 8; i++) { const u = k % 2 ? 1 - i / 8 : i / 8; sip.push(V3(-0.16 + u * 0.32 + Math.sin(i * 1.7 + k) * 0.02, y + Math.sin(i * 2.3 + k * 1.3) * 0.012, 0.085 + Math.sin(i * 1.1 + k * 0.7) * 0.03)); } }
    const small = mesh(organic(tubeVar(curve(sip), 700, 12, (t) => 0.019 * (1 + 0.08 * Math.sin(t * 300))), { amp: 0.003, freq: 25, col: 0xcf8068, mott: 0.25, seed: 8 }), flesh({ r: 0.32, cc: 0.8 }));
    const large = mesh(organic(tubeVar(curve([[-0.19, 0.4, 0.07], [-0.22, 0.55, 0.065], [-0.22, 0.69, 0.07], [-0.12, 0.715, 0.11], [0.05, 0.705, 0.12], [0.2, 0.72, 0.08], [0.225, 0.6, 0.06], [0.2, 0.45, 0.065], [0.1, 0.36, 0.08], [0.0, 0.34, 0.06]]), 360, 18, (t) => 0.031 * (1 + 0.16 * Math.abs(Math.sin(t * Math.PI * 30))) * (t > 0.85 ? 0.8 : 1)), { amp: 0.004, freq: 18, col: 0xb4745a, mott: 0.25, seed: 11 }), flesh({ r: 0.35, cc: 0.7 }));
    const pLungs = piece(lungL, lungR), pAir = piece(trachea, ...bronchi), pHeart = piece(heart, aorta, ...branches, cava, ...pulm), pLiver = piece(liver, gall), pSto = piece(stomach), pSmall = piece(small), pLarge = piece(large);
    org.updateMatrixWorld(true); const bb = new T.Box3(), cc = new T.Vector3();
    items.forEach((it, i) => { bb.setFromObject(it).getCenter(cc); it.userData.out = V3(cc.x * 0.7, 0, 0.32 + i * 0.05); });
    const meshesOf = (p) => { const a = []; p.traverse((o) => { if (o.isMesh) a.push(o); }); return a; };
    return {
      parts: [part('Lungs', 'Spongy and pink; the left is smaller, with a notch for the heart.', meshesOf(pLungs), V3(-0.34, 1.42, 0.12)), part('Trachea', 'Windpipe, held open by C-shaped rings of cartilage. It branches into two bronchi.', meshesOf(pAir), V3(0.12, 1.62, 0.08)), part('Heart and great vessels', 'Tilted to the left. Red: aorta. Blue: vena cava and pulmonary artery.', meshesOf(pHeart), V3(0.2, 1.1, 0.2)), part('Liver', 'The largest organ, on the right under the diaphragm, with the green gall bladder beneath.', meshesOf(pLiver), V3(-0.34, 0.9, 0.16)), part('Stomach', 'J-shaped, on the left under the diaphragm.', meshesOf(pSto), V3(0.32, 0.88, 0.14)), part('Small intestine', 'About 6 m long, coiled in the middle of the abdomen.', meshesOf(pSmall), V3(0.02, 0.5, 0.24)), part('Large intestine', 'Frames the small intestine: up the right side, across, and down the left.', meshesOf(pLarge), V3(-0.3, 0.5, 0.14)), part('Ribs and spine', 'Protect the chest organs; the spine runs down the back.', [...spine, ...ribs], V3(0.36, 1.25, -0.08)), part('Torso shell', 'Skin and body wall, cut open at the front.', [shell, wall, ...edges, post, base], V3(0.4, 0.5, 0))],
      controls: [{ t: 'buttons', items: [['Take organs out / put back', () => { st.out = !st.out; }, true]] }],
      update(dt) { st.k += ((st.out ? 1 : 0) - st.k) * (reduce ? 1 : Math.min(1, dt * 4)); items.forEach((it) => { it.position.copy(it.userData.out).multiplyScalar(st.k); }); },
      reading: () => '7', status: ok('Find each organ, then put it back where it belongs.')
    };
  } };

I.flower = { title: 'Flower', lab: 'Biology', small: 'Insect-pollinated',
  desc: 'An insect-pollinated flower: green sepals, five large coloured petals with nectar guides, a ring of stamens (filament and anther) round the central carpel (stigma, style, ovary). Show the half-flower to see inside.',
  mistakes: ['Calling the whole stamen the anther.', 'Labelling the style as the stigma.', 'Drawing the ovary above the petals instead of at their base.'],
  cam: [[0.45, 1.8, 1.25], [0, 1.17, 0]], fit: [[0, 1.19, 0], 0.42], hud: 'VIEW',
  build(g) {
    const st = { half: false }; const Y = 1.15;
    const greenM = flesh({ r: 0.45, cc: 0.35, sheen: 0.4, sheenColor: 0xd8ffc0 });
    const stem = mesh(organic(tubeVar(curve([[0, 0.05, 0], [0.03, 0.42, 0.01], [-0.01, 0.8, 0], [0, Y - 0.04, 0]]), 80, 18, (t) => 0.024 - 0.007 * t), { amp: 0.0015, freq: 40, col: 0x4d8c38, mott: 0.2 }), greenM, g);
    const base = mesh(slab(0.5, 0.05, 0.5, 0.04, 0.008), M.castIron(), g, 0, 0.025, 0);
    const leafM = new T.MeshPhysicalMaterial({ map: leafTex('#5aa443', '#2f6b28'), roughness: 0.45, clearcoat: 0.35, side: T.DoubleSide, sheen: 0.3, sheenColor: new T.Color(0xcfffb0) });
    const leaves = [[0.5, 0.6], [0.72, 3.6]].map(([y, a]) => onPivot(g, petalGeo(0.085, 0.36, { cup: 0.28, bend: 0.14, ripple: 0.004, shape: (v) => Math.sin(Math.PI * Math.pow(v, 0.7)) }), leafM, 0.02, y, 0, a, 0.45));
    const rec = mesh(organic(new T.SphereGeometry(0.05, 40, 30), { amp: 0.004, freq: 20, col: 0x5c9a40, mott: 0.2 }), greenM, g, 0, Y, 0); rec.scale.y = 0.7;
    const sepalG = petalGeo(0.032, 0.17, { cup: 0.45, bend: -0.04, shape: (v) => Math.sin(Math.PI * Math.pow(v, 0.45)) * (1 - 0.65 * v) });
    const sepalM = new T.MeshPhysicalMaterial({ map: petalTex('#3f7f2f', '#5a9a40', '#6aac4a', 'rgba(30,70,20,.8)', 7), roughness: 0.5, sheen: 0.5, sheenColor: new T.Color(0xd0ffc0), side: T.DoubleSide });
    const sepals = [0, 1, 2, 3, 4].map((i) => onPivot(g, sepalG, sepalM, 0, Y + 0.005, 0, (i / 5) * Math.PI * 2 + 0.63, -0.3));
    const petalM = new T.MeshPhysicalMaterial({ map: petalTex('#ffe98a', '#ff7aa5', '#e0336a', 'rgba(140,10,60,.9)'), roughness: 0.62, sheen: 1, sheenColor: new T.Color(0xffc2d6), sheenRoughness: 0.35, side: T.DoubleSide });
    const petals = [0, 1, 2, 3, 4].map((i) => onPivot(g, petalGeo(0.15 + (i % 2) * 0.008, 0.31, { cup: 0.42, bend: 0.12, ripple: 0.006, shape: (v) => Math.pow(Math.sin(Math.PI * Math.pow(v, 0.62)), 0.8) }), petalM, 0, Y + 0.02, 0, (i / 5) * Math.PI * 2, 0.6 + (i % 3) * 0.05, (i % 2 ? 0.06 : -0.05)));
    const filM = flesh({ r: 0.4, cc: 0.4 }), antherM = flesh({ r: 0.8, cc: 0.1 });
    const stamens = []; for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + 0.2, c = curve([[Math.cos(a) * 0.02, Y + 0.02, Math.sin(a) * 0.02], [Math.cos(a) * 0.05, Y + 0.12, Math.sin(a) * 0.05], [Math.cos(a) * 0.085, Y + 0.21, Math.sin(a) * 0.085]]);
      const f = mesh(paint(tubeVar(c, 30, 8, () => 0.0042), (col) => col.setHex(0xf2e8cc)), filM, g); const an = mesh(organic(new T.SphereGeometry(0.012, 24, 16), { amp: 0.004, freq: 80, col: 0xf0b21c, mott: 0.4, spots: 120, spotCol: 0xfff07a, spotAt: 0.6 }), antherM, g); an.position.copy(c.getPointAt(1)); an.quaternion.setFromUnitVectors(V3(0, 1, 0), c.getTangentAt(1)); an.scale.set(1, 2.1, 1); f.userData.front = an.userData.front = Math.sin(a) > 0.02; stamens.push(f, an); }
    const ovary = mesh(organic(new T.SphereGeometry(0.036, 40, 30), { amp: 0.004, freq: 30, col: 0x8cc35c, mott: 0.2 }), greenM, g, 0, Y + 0.035, 0); ovary.scale.y = 1.25;
    const style = mesh(paint(tubeVar(curve([[0, Y + 0.07, 0], [0.004, Y + 0.16, 0], [0, Y + 0.25, 0]]), 30, 10, (t) => 0.0055 - 0.0015 * t), (c) => c.setHex(0xd4e6a0)), filM, g);
    const stigma = [0, 1, 2].map((i) => { const a = (i / 3) * Math.PI * 2; return mesh(organic(new T.SphereGeometry(0.011, 20, 14), { amp: 0.004, freq: 120, col: 0xe0cd4a, mott: 0.3 }), antherM, g, Math.cos(a) * 0.008, Y + 0.257, Math.sin(a) * 0.008); });
    return {
      parts: [part('Petals', 'Large and brightly coloured; the darker lines are nectar guides that lead insects in.', petals, V3(0.42, 1.27, 0.1)), part('Sepals', 'Green; they protected the flower in bud.', sepals, V3(-0.2, 1.04, 0.16)), part('Stamens', 'Male part: a filament holding up the anther, which makes pollen.', stamens, V3(0.16, 1.4, 0.08)), part('Stigma', 'Sticky top of the carpel that catches pollen.', stigma, V3(-0.04, 1.45, 0)), part('Style', 'Holds up the stigma; the pollen tube grows down it.', [style], V3(-0.12, 1.3, 0.05)), part('Ovary', 'Contains the ovules, which become seeds after fertilisation.', [ovary], V3(-0.15, 1.17, 0.1)), part('Receptacle and stalk', 'Where the flower parts are attached.', [rec, stem], V3(0.12, 0.8, 0)), part('Leaves', 'Net-veined: this is a dicot.', leaves, V3(-0.25, 0.65, 0.2))],
      controls: [{ t: 'buttons', items: [['Half flower / whole', () => { st.half = !st.half; }, true]] }],
      update() { for (const m of [...petals, ...sepals, ...stamens]) m.visible = !st.half || !m.userData.front; },
      reading: () => st.half ? 'Half' : 'Whole', status: ok('Stamens round the carpel: pollen must reach the stigma.')
    };
  } };

I.plant = { title: 'Plant specimen', lab: 'Biology', small: 'Dicot, with stem section',
  desc: 'A young dicotyledonous plant in a terracotta pot, beside a stained cross-section of its stem: the vascular bundles form a ring, with red-stained xylem towards the centre and phloem outside it.',
  mistakes: ['Drawing the vascular bundles scattered (that is a monocot).', 'Swapping xylem and phloem.'],
  cam: [[0.6, 1.2, 2.6], [0.3, 0.7, 0]], hud: 'SECTION',
  build(g) {
    const potOut = [[0.0005, 0], [0.15, 0], [0.16, 0.012], [0.198, 0.31], [0.226, 0.315], [0.228, 0.37]];
    const pot = mesh(organic(lathe(vessel(potOut, 0.014), 72), { amp: 0.0015, freq: 40, col: 0xb2603a, mott: 0.22 }), flesh({ r: 0.85, cc: 0 }), g);
    const soil = mesh(organic(new T.SphereGeometry(0.183, 64, 24, 0, Math.PI * 2, 0, Math.PI / 2), { amp: 0.03, freq: 30, col: 0x3a291b, mott: 0.5, spots: 60, spotCol: 0xe4ded0, spotAt: 0.8 }), flesh({ r: 0.95, cc: 0 }), g, 0, 0.33, 0); soil.scale.y = 0.12;
    const stemC = curve([[0, 0.33, 0], [0.02, 0.7, 0.01], [-0.015, 1.05, 0.0], [0.0, 1.38, 0.02]]);
    const stem = mesh(organic(tubeVar(stemC, 80, 16, (t) => 0.021 - 0.011 * t), { amp: 0.0015, freq: 40, col: 0x5a963c, mott: 0.25 }), flesh({ r: 0.45, cc: 0.35 }), g);
    const leafM = new T.MeshPhysicalMaterial({ map: leafTex('#5fae46', '#2c6a27'), roughness: 0.42, clearcoat: 0.4, side: T.DoubleSide, sheen: 0.3, sheenColor: new T.Color(0xcfffb0) });
    const leaves = [], petioles = [];
    [[0.22, 0.2, 0.25], [0.38, 2.4, 0.3], [0.54, 4.5, 0.32], [0.7, 0.9, 0.38], [0.84, 3.2, 0.48], [0.96, 5.2, 0.7], [0.99, 2.1, 0.8]].forEach(([t, a, tilt], i) => {
      const P = stemC.getPointAt(t), d = V3(-Math.sin(a), 0, -Math.cos(a)), sc = 1 - i * 0.09, tip = P.clone().addScaledVector(d, 0.07 * sc).add(V3(0, 0.03, 0));
      petioles.push(mesh(paint(tubeVar(curve([P, P.clone().addScaledVector(d, 0.035 * sc).add(V3(0, 0.025, 0)), tip]), 16, 8, (u) => 0.006 - 0.002 * u), (c) => c.setHex(0x6aa848)), flesh({ r: 0.45, cc: 0.3 }), g));
      leaves.push(onPivot(g, petalGeo(0.1 * sc, 0.34 * sc, { cup: 0.3, bend: 0.2, ripple: 0.005, shape: (v) => Math.sin(Math.PI * Math.pow(v, 0.68)) }), leafM, tip.x, tip.y, tip.z, a, tilt));
    });
    const secTex = canvasTex(1024, 1024, (c, w, h) => { const cx = w / 2, cy = h / 2; c.clearRect(0, 0, w, h); c.fillStyle = '#e7e2c8'; c.beginPath(); c.arc(cx, cy, 500, 0, 7); c.fill(); const cells = (r0, r1, n, sz, fill, line) => { for (let i = 0; i < n; i++) { const a = rnd() * Math.PI * 2, r = r0 + Math.sqrt(rnd()) * (r1 - r0); c.fillStyle = fill; c.strokeStyle = line; c.lineWidth = 1.5; c.beginPath(); c.arc(cx + Math.cos(a) * r, cy + Math.sin(a) * r, sz * (0.7 + rnd() * 0.6), 0, 7); c.fill(); c.stroke(); } }; cells(0, 200, 700, 13, 'rgba(240,236,214,.9)', 'rgba(120,130,90,.5)'); cells(330, 470, 1500, 8, 'rgba(214,226,180,.9)', 'rgba(90,120,70,.45)'); c.strokeStyle = '#3f6b2a'; c.lineWidth = 18; c.beginPath(); c.arc(cx, cy, 488, 0, 7); c.stroke(); for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2, bx = cx + Math.cos(a) * 270, by = cy + Math.sin(a) * 270; c.save(); c.translate(bx, by); c.rotate(a); c.fillStyle = 'rgba(70,110,170,.75)'; c.beginPath(); c.ellipse(26, 0, 34, 30, 0, 0, 7); c.fill(); c.fillStyle = '#c9b25a'; c.fillRect(-4, -30, 6, 60); for (let k = 0; k < 9; k++) { c.fillStyle = '#b8233a'; c.beginPath(); c.arc(-14 - (k % 3) * 16, -18 + Math.floor(k / 3) * 18, 7 + rnd() * 3, 0, 7); c.fill(); } c.fillStyle = 'rgba(60,140,90,.55)'; c.beginPath(); c.arc(64, 0, 20, 0, 7); c.fill(); c.restore(); } });
    const disc = mesh(cyl(0.26, 0.26, 0.02, 96), [M.plastic(0x2a2d33), new T.MeshPhysicalMaterial({ map: secTex, roughness: 0.25, clearcoat: 1 }), M.plastic(0x2a2d33)], g, 0.75, 0.6, 0); disc.rotation.x = Math.PI / 2;
    const discStand = mesh(cyl(0.012, 0.012, 0.32, 12), M.chrome(), g, 0.75, 0.17, -0.02); const discBase = mesh(slab(0.3, 0.03, 0.2, 0.03, 0.005), M.castIron(), g, 0.75, 0.015, -0.02);
    return {
      parts: [part('Stem', 'Holds the leaves up to the light; carries water up and sugars both ways.', [stem, ...petioles], V3(-0.12, 0.95, 0.05)), part('Leaves', 'Broad, with a network of veins: a dicot.', leaves, V3(0.3, 1.2, 0.2)), part('Stem section', 'Stained: xylem red towards the centre, phloem blue-green outside it, in a ring of bundles.', [disc, discStand, discBase], V3(0.75, 0.92, 0.05)), part('Pot and soil', 'Roots anchor the plant and take up water and mineral ions.', [pot, soil], V3(-0.3, 0.25, 0.1))],
      controls: [], update() {}, reading: () => 'Dicot', status: ok('Ring of bundles = dicot; scattered bundles = monocot.')
    };
  } };

I.dropper = { title: 'Dropper bottle', lab: 'Biology', small: 'Iodine solution',
  desc: 'An amber glass dropper bottle of iodine solution, used to test for starch (orange-brown to blue-black) and to stain cells.',
  mistakes: ['Putting the dropper down on the bench (contamination).', 'Using it in sunlight: iodine solution is light-sensitive (hence amber glass).'],
  cam: [[0.3, 0.8, 1.6], [0, 0.3, 0]], hud: 'DROPS',
  build(g) {
    const st = { n: 0, t: 0 };
    const OUT = [[0.0005, 0], [0.13, 0], [0.14, 0.02], [0.14, 0.32], [0.1, 0.4], [0.05, 0.42], [0.05, 0.47]];
    const amber = new T.MeshPhysicalMaterial({ color: 0xffffff, metalness: 0, roughness: 0.05, transmission: 1, thickness: 0.05, ior: 1.5, attenuationColor: new T.Color(0x9a4a10), attenuationDistance: 0.05, depthWrite: false });
    const bottle = mesh(lathe(vessel(OUT, 0.006), 64), amber, g, 0, 0, 0, false);
    const liq = mesh(lathe(liquidPts(OUT, 0.006, 0.25), 64), M.liquid(0x6a2a08, 0.6), g);
    const cap = mesh(cyl(0.06, 0.06, 0.06, 48), M.plastic(0x15161a, 0.4), g, 0, 0.5, 0);
    const teat = mesh(lathe([[0.0005, 0.53], [0.03, 0.53], [0.035, 0.6], [0.03, 0.66], [0.0005, 0.68]], 32), M.rubber(0x15161a), g);
    const pip = mesh(cyl(0.008, 0.004, 0.42, 16), M.glass(), g, 0, 0.3, 0, false);
    const lab = mesh(cyl(0.1415, 0.1415, 0.15, 48, true, -0.6, 1.2), new T.MeshStandardMaterial({ map: label('IODINE', 'in KI solution · irritant', 512, 200), roughness: 0.8 }), g, 0, 0.17, 0, false);
    const tile = mesh(slab(0.5, 0.02, 0.4, 0.02, 0.004), M.ceramic(), g, 0.5, 0.01, 0);
    const spot = mesh(new T.CircleGeometry(0.05, 24), new T.MeshStandardMaterial({ color: 0x1a1030, roughness: 0.3 }), g, 0.5, 0.022, 0); spot.rotation.x = -Math.PI / 2;
    return {
      parts: [part('Amber bottle', 'Brown glass keeps light out: iodine solution decomposes in light.', [bottle], V3(0.18, 0.3, 0.1)), part('Iodine solution', 'Orange-brown; turns blue-black with starch.', [liq], V3(-0.18, 0.15, 0.1)), part('Dropper', 'Glass pipette with a rubber teat, kept in the cap.', [pip, teat, cap], V3(0.08, 0.66, 0)), part('Spotting tile', 'One drop on a food sample: blue-black means starch.', [tile, spot], V3(0.6, 0.08, 0.15)), part('Label', 'Contents and hazard.', [lab], V3(0, 0.2, 0.2))],
      controls: [{ t: 'buttons', items: [['Add a drop', () => { st.n++; }, true]] }],
      update() { spot.visible = st.n > 0; spot.scale.setScalar(Math.min(1.4, 0.6 + st.n * 0.2)); },
      reading: () => String(st.n), status: () => st.n ? 'Blue-black: starch is present.' : 'Add a drop to the food on the tile.'
    };
  } };

I.waterbath = { title: 'Water bath', lab: 'Biology', small: 'Thermostatic, 20–100 °C',
  desc: 'A thermostatically controlled water bath for enzyme experiments and the Benedict’s test. Set the temperature and wait for it to settle before putting tubes in.',
  mistakes: ['Putting tubes in before the bath has reached temperature.', 'Letting it boil dry.', 'Not leaving tubes long enough to reach the bath temperature.'],
  cam: [[0.3, 2.0, 1.9], [0, 0.3, 0]], hud: 'TEMPERATURE · °C',
  build(g) {
    const st = { set: 40, t: 22 };
    const outer = rrect(1.2, 0.8, 0.06); outer.holes.push(rrect(1.06, 0.66, 0.04));
    const walls = mesh(extrude(outer, 0.5, 0.01), M.satin(), g, 0, 0.25, 0); walls.rotation.x = -Math.PI / 2;
    const floor = mesh(slab(1.2, 0.04, 0.8, 0.06, 0.006), M.satin(), g, 0, 0.02, 0);
    const water = mesh(slab(1.06, 0.36, 0.66, 0.04, 0), M.liquid(0x4f9dff, 0.45), g, 0, 0.22, 0);
    const panel = mesh(slab(1.2, 0.18, 0.12, 0.03, 0.008), M.plastic(0x2a2d33, 0.4), g, 0, 0.09, 0.46);
    const scr = lcd(512, 160, '#ff5a3c', '#1a0606');
    const disp = mesh(new T.PlaneGeometry(0.3, 0.09), new T.MeshStandardMaterial({ map: scr.tex, emissive: 0xffffff, emissiveMap: scr.tex, emissiveIntensity: 0.8 }), g, -0.2, 0.1, 0.522);
    const knob = mesh(cyl(0.05, 0.05, 0.05, 32), M.knurled(0x1a1b20, 0.5), g, 0.3, 0.1, 0.53); knob.rotation.x = Math.PI / 2;
    const rack = new T.Group(); rack.scale.setScalar(0.6); rack.position.set(0, 0.05, 0); g.add(rack); const rr = tubesInRack(rack);
    return {
      parts: [part('Display', 'Shows the actual water temperature.', [disp], V3(-0.2, 0.2, 0.55)), part('Set knob', 'Sets the temperature the thermostat holds.', [knob], V3(0.32, 0.2, 0.55)), part('Water', 'Heats the tubes evenly from all sides.', [water], V3(0.45, 0.45, 0.2)), part('Tubes in a rack', 'Leave them 5 minutes to reach the bath temperature.', [...rr.tubes, ...rr.wood], V3(-0.3, 0.6, 0)), part('Tank', 'Stainless steel; keep it topped up.', [walls, floor, panel], V3(0.6, 0.3, -0.3))],
      controls: [{ t: 'range', label: 'Set temperature', min: 20, max: 100, step: 1, get: () => st.set, set: (v) => { st.set = v; }, unit: (v) => `${v} °C` }],
      update(dt) { st.t += (st.set - st.t) * Math.min(1, dt * 0.25); scr.set(`${st.t.toFixed(1)}°C`, `SET ${st.set}`); knob.rotation.z = (st.set / 100) * 4; },
      reading: () => st.t.toFixed(1), status: () => Math.abs(st.t - st.set) < 0.5 ? 'At temperature: put the tubes in.' : 'Heating: wait for the display to reach the set value.'
    };
  } };

I.thermometer = { title: 'Thermometer', lab: 'Biology', small: '−10 to 110 °C, 1 °C divisions',
  desc: 'A red-alcohol glass thermometer reading −10 to 110 °C in 1 °C steps. Read it at eye level, with the bulb fully in the liquid, to the nearest 0.5 °C.',
  mistakes: ['Lifting the bulb out of the liquid to read it.', 'Reading before the column stops moving.', 'Reading from above or below the column.'],
  cam: [[0.3, 1.0, 2.6], [0, 1.0, 0]], fit: [[0, 1.0, 0], 1.1], hud: 'TEMPERATURE · °C',
  build(g) {
    const st = { set: 37, t: 20 }; const Y0 = 0.42, PER = 0.012;
    const rodShape = mesh(lathe([[0.0005, 0.14], [0.018, 0.15], [0.02, 0.22], [0.012, 0.26], [0.022, 0.3], [0.022, 2.05], [0.012, 2.08], [0.0005, 2.09]], 48), M.glass(0xeef8f4), g, 0, 0, 0, false);
    const strip = mesh(new T.PlaneGeometry(0.03, 1.7), new T.MeshStandardMaterial({ color: 0xf4f4f1, roughness: 0.7 }), g, 0, 1.2, -0.012);
    const bulb = mesh(new T.SphereGeometry(0.016, 24, 16), new T.MeshPhysicalMaterial({ color: 0xd62b2b, roughness: 0.2, clearcoat: 1 }), g, 0, 0.2, 0); bulb.scale.y = 2.2;
    const col = mesh(cyl(0.004, 0.004, 1, 12), new T.MeshPhysicalMaterial({ color: 0xd62b2b, roughness: 0.2, clearcoat: 1 }), g, 0, 0, 0.002);
    const sc = mesh(new T.PlaneGeometry(0.12, 1.6), M.print(canvasTex(256, 4096, (c, w, h) => { c.fillStyle = '#121418'; c.font = font(64, 800); for (let v = -10; v <= 110; v++) { const y = h - ((v + 10) / 120) * (h - 120) - 60; c.fillRect(0, y - 3, v % 10 === 0 ? 110 : v % 5 === 0 ? 80 : 50, 6); if (v % 10 === 0) c.fillText(String(v), 130, y + 22); } })), g, 0.07, Y0 + 60 * PER, 0.001, false);
    sc.position.y = Y0 + (50 * PER); sc.scale.y = (120 * PER) / 1.6 * (4096 / (4096 - 120));
    const OUT = [[0.0005, 0], [0.21, 0], [0.22, 0.02], [0.22, 0.6], [0.232, 0.62]];
    const beaker = mesh(lathe(vessel(OUT, 0.006), 64), M.glass(), g, 0, 0, 0, false);
    const water = mesh(lathe(liquidPts(OUT, 0.006, 0.42), 64), M.liquid(0x6fa8ff, 0.45), g);
    return {
      parts: [part('Bulb', 'Holds the red alcohol; keep it fully in the liquid.', [bulb], V3(0.08, 0.2, 0.05)), part('Column', 'Rises as the alcohol expands. Read the top at eye level.', [col], V3(0.06, Y0 + 40 * PER, 0.02)), part('Scale', '−10 to 110 °C, 1 °C per division: read to 0.5 °C.', [sc, strip], V3(0.14, 1.3, 0)), part('Glass stem', 'Thick glass with a narrow bore, lens-shaped front to magnify the column.', [rodShape], V3(-0.06, 1.8, 0)), part('Water', 'The liquid being measured.', [beaker, water], V3(0.3, 0.3, 0.1))],
      controls: [{ t: 'range', label: 'Water temperature', min: 0, max: 100, step: 1, get: () => st.set, set: (v) => { st.set = v; }, unit: (v) => `${v} °C` }],
      update(dt) { st.t += (st.set - st.t) * Math.min(1, dt * 0.8); const top = Y0 + (st.t + 10) * PER; col.scale.y = top - 0.24; col.position.y = (top + 0.24) / 2; water.material.color.setHex(st.t > 60 ? 0xff9a6a : 0x6fa8ff); },
      reading: () => (Math.round(st.t * 2) / 2).toFixed(1), status: () => Math.abs(st.t - st.set) > 0.5 ? 'Column still moving: wait.' : `Steady at ${(Math.round(st.t * 2) / 2).toFixed(1)} °C.`
    };
  } };
};
