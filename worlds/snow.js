// Snowflake: real recorded crystals in a dark field. Scrolling is time, so the middle one freezes cell by cell as you go.
(() => {
  const J = window.Journey, { clamp, span, ease, spring, reduced } = J, el = document.getElementById("snow"), step = J.stage(el, "snow");
  el.innerHTML = `<canvas class="sn-sky" aria-hidden="true"></canvas><canvas class="sn-ice" aria-hidden="true"></canvas><canvas class="sn-air" aria-hidden="true"></canvas><div class="sn-near" aria-hidden="true"></div>
    <div class="sn-hit"></div><h2 class="sr" id="sn-title">Snowflake</h2>
    <div class="sn-foot"><p>Snow crystals, simulated one frozen cell at a time.</p><a class="sn-go" href="/snowflake/#grow"><span>Grow your own</span><svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true"><path d="M5 16h22m-9-9 9 9-9 9" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg></a></div>
    <output class="sn-age" aria-hidden="true"><b>Age</b><i><u></u></i><span>0%</span></output>`;
  const $ = s => el.querySelector(s), sky = $(".sn-sky"), ice = $(".sn-ice"), air = $(".sn-air"), g = air.getContext("2d"), nearBox = $(".sn-near"), foot = $(".sn-foot"), ageBox = $(".sn-age"), ageBar = $(".sn-age u"), ageNum = $(".sn-age span"), hit = $(".sn-hit");
  const camX = spring(26, 9.5), camY = spring(26, 9.5), sunX = spring(20, 8), sunY = spring(20, 8);
  let W = 0, H = 0, tall = false, R = 1, SR = 1, world = null, engine = null, state = "", scene = null, dirty = true, U = 1;
  const HERO = 24, GROUPS = [6, 7, 8, 2, 5], IDS = [24, 25, 26, 8, 9, 10, 11, 20, 21, 22, 23];
  // where the first crystals hang: [recording, x, y, z, size, spin, tilt, bank]. z towards you
  const WIDE = { "0,0,0": [HERO, 0.0, 0.02, 0, 0.76, 0.35, 0.1, -0.07],
    "-1,0,0": [25, -0.60, 0.20, -0.05, 0.36, -0.12, 0.44, -0.42], "1,0,0": [26, 0.62, 0.14, 0.04, 0.34, 0.21, -0.55, 0.22], "0,1,0": null, "0,-1,0": null,
    "1,1,0": [10, 0.27, 0.50, -0.12, 0.27, 0.39, 0.71, -0.03], "1,-1,0": [20, 0.60, -0.37, 0.10, 0.33, -0.17, 0.35, 0.41], "-1,-1,0": [9, -0.63, -0.36, 0.12, 0.36, -0.36, -0.52, 0.22], "-1,1,0": [22, -0.36, 0.50, -0.2, 0.25, -0.27, 0.5, 0.14],
    "0,0,1": null, "0,1,1": null, "0,-1,1": null, "-1,0,1": null, "1,0,1": null, "0,0,-1": null, "0,1,-1": [21, 0.16, 0.66, -0.46, 0.22, 0.2, 0.5, 0.3], "0,-1,-1": [23, -0.22, -0.66, -0.4, 0.22, 0.26, 0.2, 0.39] };
  const TALL = { ...WIDE, "0,0,0": [HERO, 0, 0.13, 0, 0.90, 0.35, 0.1, -0.07], "-1,0,0": null, "1,0,0": null, "1,1,0": [26, 0.34, 0.78, -0.05, 0.42, 0.39, 0.6, -0.03], "-1,1,0": [25, -0.36, 0.66, -0.2, 0.34, -0.27, 0.5, 0.14], "1,-1,0": [20, 0.40, -0.44, 0.05, 0.36, -0.17, 0.35, 0.41], "-1,-1,0": [9, -0.40, -0.52, 0.1, 0.40, -0.36, -0.52, 0.22], "0,1,0": null, "0,-1,0": null };
  const layout = { choices: IDS, opening: { ...WIDE } };

  async function load() {
    state = "loading";
    try {
      const records = [], presets = [], breathe = () => new Promise(r => setTimeout(r, 30));
      for (const n of GROUPS) { const got = await Ice.loadGroup(n); for (let i = 0; i < got.length; i++) { const r = got[i], id = n < 6 ? n * 4 + i : 18 + n; await breathe(); records[id] = r; presets[id] = Ice.decode(r.log); r.log = ""; } }      // one at a time, so the page keeps moving meanwhile
      world = Ice.winterSpace(records, presets, layout); engine = Ice.glacierGPU(ice); if (!engine) throw Error("no webgl2");
      ice.addEventListener("webglcontextlost", e => { e.preventDefault(); engine = null; state = "failed"; });
      state = "ready"; size(); 
    } catch (e) { console.warn("Snowflake scene:", e.message); state = "failed"; el.classList.add("plain"); }
  }
  function size() {
    W = J.w; H = J.h; if (!W) return; tall = W / H < 0.82; U = clamp(Math.min(W / 1440, H / 860), 0.6, 1.8);
    Object.assign(layout.opening, tall ? TALL : WIDE);
    SR = Math.min(devicePixelRatio || 1, 1.5, Math.sqrt(3e6 / (W * H * 1.17))); const sw = W * 1.08, sh = H * 1.08; sky.width = Math.round(sw * SR); sky.height = Math.round(sh * SR); Object.assign(sky.style, { width: sw + "px", height: sh + "px", left: -W * 0.04 + "px", top: -H * 0.04 + "px" });
    { const c = sky.getContext("2d"); c.setTransform(SR, 0, 0, SR, 0, 0); Ice.midnight(c, sw, sh);     // the title belongs to the sky, so the ice in front can bend it
      let px = tall ? W * 0.212 : Math.min(W * 0.205, H * 0.42); c.font = `${px}px Georgia, "Times New Roman", serif`; c.textAlign = "center"; if ("letterSpacing" in c) c.letterSpacing = -px * 0.035 + "px";
      const y = sh * (tall ? 0.695 : 0.56) , gr = c.createLinearGradient(0, y - px * 0.8, 0, y + px * 0.1); gr.addColorStop(0, "#e8f4ff"); gr.addColorStop(1, "#8fbbe4"); c.fillStyle = gr; c.shadowColor = "rgba(90,170,255,.45)"; c.shadowBlur = 40 * U * SR; c.fillText("Snowflake", sw / 2 - px * 0.017, y); c.shadowBlur = 0; }
    R = Math.min(devicePixelRatio || 1, 2, Math.sqrt(1900000 / (W * H))); air.width = W; air.height = H;
    if (engine) { engine.resize(Math.round(W * R), Math.round(H * R)); engine.backdrop(sky); close(); }
    dirty = true;
  }
  // two crystals right in front of the lens, far out of focus: drawn once by the same renderer, then only drifted
  let blurs = [];
  function close() {
    nearBox.textContent = ""; blurs = [];
    for (const [id, x, y, s, spin] of tall ? [[25, 0.02, 0.95, 0.9, 40], [26, 1.0, 0.06, 0.62, -30]] : [[25, 0.015, 0.93, 0.86, 40], [9, 0.985, 0.06, 0.7, -30]]) {
      const w = ice.width, h = ice.height, m = world.model(id), short = Math.min(w, h), focal = 1.56 * short, c = document.createElement("canvas"); c.width = c.height = 300;
      engine.draw({ W: w, H: h, focal, clock: 1, sun: [-0.4, 0.7, 0.55], lay: [0, 0, 1, 0], list: [{ rotation: [0.94, 0.12, 0.3, -0.2, 0.93, 0.28, -0.25, -0.33, 0.91], stream: m.thin, count: m.thin.length / 4, opacity: 1, spacing: 0.92 / (2 * m.radius), phase: 0, center: [0, 0, -1.56] }] });
      const k = c.getContext("2d"); k.drawImage(ice, (w - short) / 2, (h - short) / 2, short, short, 0, 0, 300, 300); nearBox.appendChild(c); blurs.push({ c, x, y, s: s * Math.min(W, H) * (tall ? 1.1 : 1), spin });
    }
  }

  // pointing at a crystal sets it turning. Clicking melts it back to its seed and lets it freeze again
  const ages = new Map(), spins = new Map(); let hot = null;
  const at = (x, y) => scene && [...scene.list].reverse().find(a => Math.hypot(a.x / R - x, a.y / R - y) < a.radius / R * 0.82 && a.opacity > 0.25);
  hit.addEventListener("click", e => { const a = at(e.clientX, e.clientY); if (a) ages.set(a.key.join(), J.time); });

  function flakes(st, now) {                           // motes at every depth, and glints on the facets, as on the crystal page
    g.clearRect(0, 0, W, H); if (!scene) return; const { axes, at: eye0, clock, focal, list } = scene, scale = 1 / R; g.globalCompositeOperation = "lighter";
    const eye = eye0.map((n, i) => n + axes[2][i] * 1.56), rel = x => x - 6 * Math.floor(x / 6 + 0.5), veil = span(st.arrive, 0.5, 0.95); g.fillStyle = "#c1e5ff";
    for (let i = 1; i < (tall ? 900 : 1500); i++) {
      const x = rel(i * 0.75487766 * 6 - eye[0] + 0.024 * clock), y = rel(i * 0.5698403 * 6 - eye[1] - clock * (0.03 + 0.006 * (i % 7))), z = rel(i * 0.4385793 * 6 - eye[2]), d = -axes[2][0] * x - axes[2][1] * y - axes[2][2] * z; if (d < 0.3 || d > 2.85) continue;
      const X = W / 2 + (axes[0][0] * x + axes[0][2] * z) * focal * scale / d, Y = H / 2 - (axes[1][0] * x + axes[1][1] * y + axes[1][2] * z) * focal * scale / d; if (X < 0 || X > W || Y < 0 || Y > H) continue;
      g.globalAlpha = Math.min(1, (d - 0.3) * 2, (2.85 - d) * 1.8) * (0.17 + 0.08 * (i % 6)) * veil; const r = (0.56 + i % 6 * 0.26) / d; if (r < 1.1) g.fillRect(X - r, Y - r, r * 2, r * 2); else { g.beginPath(); g.arc(X, Y, r, 0, 6.283); g.fill(); }
    }
    for (const a of list) { if (a.opacity < 0.33 || a.radius * scale < 50 || a.count < 32) continue; const u = a.rotation, b = a.stream;
      for (let j = 0; j < (a.radius * scale > 160 ? 4 : 1); j++) { const i = 4 * Math.floor((0.28 + j * 0.194) * b.length / 4); if (i >= a.count * 4) continue; const k = a.spacing, x = b[i] * k, y = b[i + 1] * k, z = b[i + 2] * k, D = a.depth - (x * u[2] + y * u[5] + z * u[8]);
        const X = (scene.W / 2 + (a.center[0] + x * u[0] + y * u[3] + z * u[6]) * focal / D) * scale, Y = (scene.H / 2 - (a.center[1] + x * u[1] + y * u[4] + z * u[7]) * focal / D) * scale, p = (0.5 + 0.5 * Math.sin(clock * 0.92 + j * 2.2 + a.phase + camX.x * 3)) ** 13, r = 18 + 9 * p; g.globalAlpha = (0.06 + 0.8 * p) * a.opacity * veil;
        const w = g.createRadialGradient(X, Y, 0, X, Y, r); w.addColorStop(0, "#fff"); w.addColorStop(0.21, "#6bcbff8e"); w.addColorStop(1, "#135cde00"); g.fillStyle = w; g.fillRect(X - r, Y - r, r * 2, r * 2); } }
    g.globalAlpha = 1; g.globalCompositeOperation = "source-over";
  }
  // Periodic's square grid leans over until it is the crystal's own six-sided lattice, and its last gold dot becomes the seed
  function lattice(st) {
    const q = st.arrive, a = span(q, 0.28, 0.5) * (1 - span(q, 0.72, 0.98)); if (a <= 0) return; const m = ease.inOut(span(q, 0.42, 0.72)), s = 24 + 10 * m, cx = W / 2, cy = seed.y, L = Math.hypot(W, H), n = Math.ceil(L / s);
    const fam = (ang, k, gap) => { g.globalAlpha = a * k; const c = Math.cos(ang), d = Math.sin(ang); g.beginPath(); for (let i = -n; i <= n; i++) { const x = cx - d * i * gap, y = cy + c * i * gap; g.moveTo(x - c * L, y - d * L); g.lineTo(x + c * L, y + d * L); } g.stroke(); };
    g.lineWidth = 1; const r = Math.max(60, L * 0.55), h = g.createRadialGradient(cx, cy, 0, cx, cy, r); h.addColorStop(0, `rgba(190,225,255,${0.12 + 0.34 * m})`); h.addColorStop(1, `rgba(200,220,255,${0.10 * (1 - m * 0.7)})`); g.strokeStyle = h;
    fam(0, 1, s * (1 - 0.134 * m)); fam(Math.PI / 2 + m * Math.PI / 6, 1, s * (1 - 0.134 * m)); fam(Math.PI / 2 - m * Math.PI / 6, m, s * (1 - 0.134 * m)); g.globalAlpha = 1;
  }
  const seed = { x: 0, y: 0 };
  function dot(st) {
    const q = st.arrive, p = J.gold ? J.gold(1) : null; if (!p || q >= 0.8 || q <= 0) return; const k = ease.inOut(span(q, 0.05, 0.46)), c = span(q, 0.44, 0.62), r = (p.r + (6 * U - p.r) * k) * (1 - 0.55 * c), x = p.x + (seed.x - p.x) * k, y = p.y + (seed.y - p.y) * k + Math.sin(k * Math.PI) * H * 0.10;
    g.globalAlpha = 1 - span(q, 0.7, 0.8); g.fillStyle = `rgb(${227 + 28 * c},${199 + 50 * c},${127 + 128 * c})`; if (c > 0) { g.shadowColor = "#8fd0ff"; g.shadowBlur = 30 * c; } g.beginPath(); for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.35; if (c > 0.5) g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); } if (c <= 0.5) g.arc(x, y, r, 0, 6.283); g.fill(); g.shadowBlur = 0; g.globalAlpha = 1;
  }

  let clock = 0, lastPct = -1;
  function frame(dt, now) {
    if (!state && J.s > 4.2) load();
    const st = step(); if (!st.on) return;
    const t = now / 1000, aim = J.aim(t, 0.8), q = reduced ? 1 : st.arrive, out = st.leave; clock += reduced ? 0 : dt;
    if (reduced) el.style.opacity = st.arrive * (1 - out);
    camX.to = reduced ? 0 : aim.u; camY.to = reduced ? 0 : aim.v; sunX.to = aim.u; sunY.to = aim.v; for (const s of [camX, camY, sunX, sunY]) s.step(dt);
    const tx = -camX.x * W * 0.018, ty = -camY.x * H * 0.016, veil = ease.smooth(span(q, 0.52, 0.86)); sky.style.opacity = veil; sky.style.transform = `translate3d(${tx.toFixed(1)}px,${ty.toFixed(1)}px,0)`;
    seed.x = W / 2; seed.y = H * (tall ? 0.43 : 0.465);
    const grow = reduced ? 1 : clamp(0.004 + ease.smooth(span(q, 0.62, 1)) * 0.36 + st.hold * 0.9), hoverA = aim.real && J.world === "snow" ? at(J.pointer.x, J.pointer.y) : null;
    if (engine && world && q > 0.4) {
      const c = world.state; c.yaw = camX.x * 0.30; c.tilt = -camY.x * 0.20; c.clock = clock; const orbit = 0.16; c.at[0] = camX.x * orbit; c.at[1] = -camY.x * orbit * 0.6 + (st.hold - 0.3) * 0.05; c.at[2] = -st.hold * 0.10 - out * 0.5;
      const age = (cell, key) => { const m = ages.get(key); let a = cell.special ? grow : clamp(0.25 + st.hold * 0.5 + cell.rate * 3.2); if (m !== undefined) { const e = J.time - m; if (e > 5.5) ages.delete(key); else a *= ease.smooth(clamp(e < 0.5 ? 1 - e * 2 : (e - 0.5) / 5)); } return a; };
      scene = world.compose(ice.width, ice.height, age); for (const a of scene.list) { if (!a.cell.special) a.opacity *= span(q, 0.62, 0.95); a.opacity *= 1 - span(out, 0.35, 0.8); const s = spins.get(a.cell) || 0, v = s + ((hoverA && hoverA.cell === a.cell ? 1.15 : 0) - s) * Math.min(1, dt * 2.2); spins.set(a.cell, v); a.cell.extra = (a.cell.extra || 0) + v * dt * 0.8; }
      scene.sun = [-0.51 + sunX.x * 0.75, 0.63 - sunY.x * 0.55, 0.53]; scene.lay = [(W * 0.04 - tx) * SR / sky.width, (H * 0.04 + ty) * SR / sky.height, SR / R, 46 * SR * U]; engine.draw(scene);
    }
    ice.style.opacity = q > 0.4 ? 1 : 0; flakes(st, now); if (!reduced) { lattice(st); dot(st); }
    for (const b of blurs) { const k = 1.7; b.c.style.width = b.c.style.height = b.s + "px"; b.c.style.transform = `translate3d(${(b.x * W - b.s / 2 - camX.x * 130 * U * k).toFixed(1)}px,${(b.y * H - b.s / 2 - camY.x * 80 * U * k - (st.hold - 0.3) * H * 0.35).toFixed(1)}px,0) rotate(${(b.spin + clock * 1.6).toFixed(2)}deg)`; }
    nearBox.style.opacity = span(q, 0.8, 1) * 0.62 * (1 - span(out, 0.1, 0.4)); foot.style.opacity = ageBox.style.opacity = span(q, 0.86, 1) * (1 - span(out, 0, 0.2));
    const pct = Math.round(grow * 100); if (pct !== lastPct) { lastPct = pct; ageNum.textContent = pct + "%"; ageBar.style.width = pct + "%"; }
    J.hush = out;
  }
  J.add({ size, frame });
})();
