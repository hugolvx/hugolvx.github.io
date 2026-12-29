// Teammate Web: 406 of the game's players and every pair of them who shared a club season, laid out with the site's own forces.
// Depth is time: the further back a player stands, the longer ago he was born. Teammates overlap, so the lines run through the years.
(() => {
  const J = window.Journey, { clamp, span, ease, spring, reduced } = J, el = document.getElementById("web");
  const INK = "#2f2d2b", BG = "#eee8dc", ACC = "#df8670", GREY = "#b3ab9e", GOLD = "#e3c77f";
  el.innerHTML = `<div class="tw-bg"></div><canvas class="tw-gl" aria-hidden="true"></canvas><canvas class="tw-cv" aria-hidden="true"></canvas>
    <div class="tw-area" tabindex="0" role="group" aria-label="A web of footballers linked by the clubs they shared. Left and right arrows move between famous players."></div>
    <div class="tw-head"><h2 id="tw-title">Teammate <span>web</span></h2><p>Every footballer in Unmarked, linked by the clubs they shared.<br><i class="fine">Click one, then point at</i><i class="touch">Tap one, then</i> another to find the chain between them.</p><a class="tw-play" href="https://unmarked.hugolv.tech/web/">Explore the web</a></div>
    <div class="tw-tip" aria-hidden="true"></div><div class="sr" aria-live="polite"></div>`;
  const $ = s => el.querySelector(s), bg = $(".tw-bg"), glc = $(".tw-gl"), cv = $(".tw-cv"), ctx = cv.getContext("2d"), head = $(".tw-head"), tip = $(".tw-tip"), area = $(".tw-area"), say = $(".sr[aria-live]");
  const step = J.stage(el, "web");
  let W = 0, H = 0, Q = 1, U = 1, tall = false, D = null, nodes = [], adj = [], gl = null, asked = false;
  const camX = spring(34, 11), camY = spring(34, 11);

  /* ---------- the data ---------- */
  async function load() {
    asked = true;
    try { D = await (await fetch("worlds/web.json")).json(); } catch { asked = false; return; }
    adj = D.players.map(() => new Map());
    for (let k = 0; k < D.links.length; k += 4) { const [a, b, c, y] = D.links.slice(k, k + 4); adj[a].set(b, [c, y]); adj[b].set(a, [c, y]); }
    nodes = D.players.map(([name, nat, born, club, col, r, x, y], i) => ({ i, name, nat, born, club, c: col < 0 ? GREY : D.pal[col], r, X: x / 660, Y: (y - 40) / 600, Z: clamp((1987 - born) / 20, -1.05, 1.3), a: 1, ox: 0, oy: 0, x: 0, y: 0, s: 1, ph: i * 2.399, drop: ((i * 137) % 100) / 100 }));
    startGL(); place();
  }
  const season = y => `${y}/${String((y + 1) % 100).padStart(2, "0")}`;
  const index = name => nodes.findIndex(n => n.name === name);
  function chain(a, b) {                               // the shortest chain of teammates, famous names first
    const from = new Map([[a, -1]]), q = [a];
    while (q.length) { const x = q.shift(); if (x === b) break; for (const j of [...adj[x].keys()].sort((p, r) => p - r)) if (!from.has(j)) { from.set(j, x); q.push(j); } }
    if (!from.has(b)) return null; const out = []; for (let x = b; x !== -1; x = from.get(x)) out.unshift(x); return out;
  }

  /* ---------- faint edges on the GPU: six thousand of them, as fine as the original's ---------- */
  function startGL() {
    gl = glc.getContext("webgl", { alpha: true, premultipliedAlpha: true, antialias: true }); if (!gl) return;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, "attribute vec3 p;uniform vec2 s;varying float a;void main(){a=p.z;gl_Position=vec4(p.x/s.x*2.-1.,1.-p.y/s.y*2.,0.,1.);}"));
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, "precision mediump float;varying float a;uniform float k;void main(){float v=a*k;gl_FragColor=vec4(.184*v,.176*v,.169*v,v);}"));
    gl.linkProgram(p); gl.useProgram(p); gl.s = gl.getUniformLocation(p, "s"); gl.k = gl.getUniformLocation(p, "k");
    gl.pos = new Float32Array(nodes.length * 3); gl.vb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gl.vb); gl.bufferData(gl.ARRAY_BUFFER, gl.pos.byteLength, gl.DYNAMIC_DRAW);
    const idx = new Uint16Array(D.links.length / 2); for (let k = 0, j = 0; k < D.links.length; k += 4) { idx[j++] = D.links[k]; idx[j++] = D.links[k + 1]; } gl.n = idx.length;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(p, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    glc.addEventListener("webglcontextlost", e => { e.preventDefault(); gl = null; });
  }
  function edges(k) {
    if (!gl) { if (k <= 0) return; ctx.globalAlpha = Math.min(0.06, k); ctx.strokeStyle = INK; ctx.lineWidth = 0.7; ctx.beginPath(); for (let i = 0; i < D.links.length; i += 4) { const a = nodes[D.links[i]], b = nodes[D.links[i + 1]]; ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); } ctx.stroke(); ctx.globalAlpha = 1; return; }
    gl.viewport(0, 0, glc.width, glc.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); if (k <= 0) return;
    for (const n of nodes) { gl.pos[n.i * 3] = n.x; gl.pos[n.i * 3 + 1] = n.y; gl.pos[n.i * 3 + 2] = clamp(n.s * 1.15 - 0.15, 0.25, 1.9); }
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, gl.pos); gl.uniform2f(gl.s, W, H); gl.uniform1f(gl.k, k); gl.drawElements(gl.LINES, gl.n, gl.UNSIGNED_SHORT, 0);
  }

  function size() { W = J.w; H = J.h; tall = W / H < 0.82; U = clamp(Math.min(W / 1440, H / 860), 0.72, 1.7); Q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2600000 / (W * H))); for (const c of [glc, cv]) { c.width = Math.round(W * Q); c.height = Math.round(H * Q); } place(); }
  function place() { if (!W || !nodes.length) return; let k = 0; for (const n of nodes) { const cols = Math.floor(W / 24), rows = Math.floor(H * 0.5 / 24); n.gx = 24 * (1 + Math.floor(((n.i * 0.618) % 1) * (cols - 1))); n.gy = Math.round(H * 0.5 / 24) * 24 + 24 * (1 + Math.floor(((n.i * 0.7549) % 1) * (rows - 1))); k++; } }

  /* ---------- who is being looked at ---------- */
  const TOUR = ["Zinedine Zidane", "Lionel Messi", "David Beckham", "Zlatan Ibrahimović", "Thierry Henry", "Cristiano Ronaldo", "Andrea Pirlo", "Ronaldinho"];
  let hover = -1, pin = -1, route = null, since = 0, tour = 0, held = -1e9, seen = 0, first = true, title = null;
  function focus(i, now, speak) {
    if (i === hover) return; hover = i; since = now; route = pin >= 0 && i >= 0 && i !== pin ? chain(pin, i) : null; card();
    if (speak && i >= 0) say.textContent = `${nodes[i].name}, ${adj[i].size} teammates in this web.`;
  }
  function card() {
    const i = hover >= 0 ? hover : pin, n = nodes[i]; if (!n || first) { tip.classList.remove("show"); return; }
    tip.innerHTML = route && route.length > 1 ? `<b>${route.length - 1} link${route.length > 2 ? "s" : ""} apart</b><ol>${route.map((x, k) => `<li>${nodes[x].name}${k < route.length - 1 ? `<small>${D.clubs[adj[x].get(route[k + 1])[0]]} · ${season(adj[x].get(route[k + 1])[1])}</small>` : ""}</li>`).join("")}</ol>`
      : `<b>${n.name}</b><span>${n.club >= 0 ? D.clubs[n.club] + " · " : ""}${n.nat} · born ${n.born}</span><br>${adj[i].size} teammates in this web`;
    tip.w = tip.offsetWidth; tip.h = tip.offsetHeight; tip.classList.add("show");
  }
  function nearest(x, y, reach) { let best = -1, bd = reach; for (const n of nodes) { const d = Math.hypot(n.x - x, n.y - y) - n.r * n.s * U; if (d < bd) { bd = d; best = n.i; } } return best; }
  area.addEventListener("click", e => { const now = performance.now(), i = nearest(e.clientX, e.clientY, 34 * U); first = false; if (i < 0 || i === pin) { pin = -1; route = null; hover = -1; card(); return; } if (J.pointer.type === "touch" && pin >= 0) { focus(i, now); held = now + 4000; return; } pin = i; hover = -1; route = null; focus(i, now, true); card(); held = J.pointer.type === "touch" ? now + 6000 : -1e9; });
  area.addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); first = false; tour = (tour + d + TOUR.length) % TOUR.length; focus(index(TOUR[tour]), performance.now(), true); held = performance.now() + 6e4; });
  area.addEventListener("blur", () => held = -1e9);
  function decide(now, st) {
    if (st.arrive < 1 || st.leave > 0) { if (st.leave > 0 && hover !== -1) { hover = pin = -1; route = null; tip.classList.remove("show"); } seen = J.pointer.moves; first = true; return; }
    if (first) { first = false; since = now; }
    const p = J.pointer; if (now < held) return;
    if (p.type === "mouse" && now - p.last < 5000 && p.moves > seen + 2) { const over = document.elementFromPoint(p.x, p.y) === area; focus(over ? nearest(p.x, p.y, 40 * U) : -1, now); return; }
    if (pin >= 0) return;
    if (hover < 0 || now - since > 3600) { if (hover >= 0 || now - since > 900) { tour = (tour + 1) % TOUR.length; focus(index(TOUR[tour]), now); } }
  }

  /* ---------- drawing ---------- */
  function frame(dt, now) {
    if (!asked && J.s > 1.6) load();
    const st = step(); if (!st.on || !nodes.length) return;
    const t = now / 1000, aim = J.aim(t, 0.7), arr = reduced ? 1 : ease.inOut(st.arrive), out = st.leave;
    camX.to = aim.u; camY.to = aim.v; camX.step(dt); camY.step(dt); decide(now, st);
    if (reduced) el.style.opacity = st.arrive * (1 - out);
    bg.style.opacity = reduced ? 1 : ease.smooth(span(st.arrive, 0.36, 0.66)) * (1 - span(out, 0.0, 0.3));
    head.style.opacity = span(st.arrive, 0.78, 1) * (1 - span(out, 0, 0.18)); head.style.transform = `translate3d(${(-camX.x * 16 * U).toFixed(1)}px,${(-camY.x * 9 * U + (1 - ease.out(span(st.arrive, 0.75, 1))) * 60).toFixed(1)}px,0)`;

    // the camera starts among the players of the route you just made, deep in the past, and pulls back to today
    const A = nodes[index("Paolo Maldini")], B = nodes[index("Gianluigi Buffon")], L = J.route ? J.route() : -1, M = nodes[index(["Andrea Pirlo", "Hernán Crespo", "Patrick Vieira", "Edgar Davids", "Filippo Inzaghi", "Gianluca Zambrotta", "Márcio Amoroso", "Jesper Blomqvist", "Diego Fuser", "Pierluigi Orlandini"][L < 0 ? 0 : L])];
    const near = reduced ? 0 : 1 - ease.inOut(span(st.arrive, 0.34, 1)), fx = (A.X + B.X) / 2 * near, fy = (A.Y + B.Y) / 2 * near, dist = 3.1 - near * 1.75 - st.hold * 0.42, yaw = camX.x * 0.42 + Math.sin(t * 0.11) * 0.05, pitch = -camY.x * 0.26;
    const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), foc = dist0 * (tall ? Math.min(W * 0.78, H * 0.42) : Math.min(W * 0.40, H * 0.60)), ox = W * (0.5 - (tall ? 0 : 0.03) * (1 - near)), oyy = H * (0.5 - (tall ? 0.16 : 0.06) * (1 - near));
    const F = hover >= 0 ? adj[hover] : null, R = route ? new Set(route) : null, gather = F && !reduced ? ease.out(clamp((now - since) / 700)) : 0, H0 = hover >= 0 ? nodes[hover] : null;
    for (const n of nodes) {
      const x = (n.X - fx) * (tall ? 0.92 : 1.18) + Math.cos(t * 0.35 + n.ph) * 0.006, y = n.Y - fy + Math.sin(t * 0.29 + n.ph * 1.3) * 0.006, z = n.Z * 0.72;
      const x1 = x * cy + z * sy, z1 = z * cy - x * sy, y1 = y * cp - z1 * sp, z2 = z1 * cp + y * sp, d = Math.max(0.35, dist + z2);
      n.s = dist0 / d; n.px = ox + x1 * foc / d; n.py = oyy + y1 * foc / d;
      const mate = F && F.has(n.i) && !R; n.ox += ((mate ? (H0.px - n.px) * 0.13 * gather : 0) - n.ox) * Math.min(1, dt * 7); n.oy += ((mate ? (H0.py - n.py) * 0.13 * gather : 0) - n.oy) * Math.min(1, dt * 7);      // teammates lean in
      n.x = n.px + n.ox; n.y = n.py + n.oy;
      const lit = R ? R.has(n.i) : !F || mate || n.i === hover || n.i === pin; n.a += ((lit ? 1 : 0.15) - n.a) * Math.min(1, dt * 9);
      if (out > 0 && !reduced) {                       // letting go: every dot drops onto a crossing of Periodic's grid
        const k = clamp((out - 0.06 - n.drop * 0.34) / 0.42), e = k < 1 ? k * k * (2.6 - 1.6 * k) + Math.sin(k * Math.PI) * -0.05 : 1, g = J.gold && n.i < 2 ? J.gold(n.i) : null, tx = g ? g.x : n.gx, ty = g ? g.y : n.gy;
        n.x += (tx - n.x) * ease.inOut(k); n.y += (ty - n.y) * e; n.k = k; n.gold = g; n.a = 1;
      } else n.k = 0;
    }
    ctx.setTransform(Q, 0, 0, Q, 0, 0); ctx.clearRect(0, 0, W, H);
    edges((F || R ? 0.020 : 0.044) * span(st.arrive, 0.2, 0.8) * (1 - span(out, 0.02, 0.3)));
    const grow = ease.out(clamp((now - since) / 480)), rScale = U * 1.18 * (0.4 + 0.6 * arr);
    ctx.lineCap = "round"; ctx.lineJoin = "round";
    if (F && !R) { ctx.globalAlpha = 0.8; ctx.strokeStyle = ACC; ctx.lineWidth = 1.5 * U; ctx.beginPath(); for (const j of F.keys()) { const b = nodes[j]; ctx.moveTo(H0.x, H0.y); ctx.lineTo(H0.x + (b.x - H0.x) * grow, H0.y + (b.y - H0.y) * grow); } ctx.stroke(); }
    if (R) thread(route, grow, 4.5 * U, 1);
    if (st.arrive < 1 && st.arrive > 0.25) { const k = span(st.arrive, 0.25, 0.5) * (1 - span(st.arrive, 0.86, 1)); if (k > 0) thread([A.i, M.i, B.i], 1, (4 + 3 * near) * U, k); }
    // dots, far ones first, one path for each colour and strength
    const order = sorted(); ctx.globalAlpha = 1; let batch = null;
    const show = span(st.arrive, 0.12, 0.6), flush = () => { if (batch) { ctx.globalAlpha = batch.a; ctx.fillStyle = batch.c; ctx.fill(); batch = null; } };
    for (const n of order) {
      const cast = st.arrive < 0.6 && (n === A || n === B || n === M), haze = clamp(0.45 + (n.s - 0.55) * 0.95, 0.38, 1), fade = n.gold ? 1 : 1 - span(out, 0.72, 0.98);
      const a = Math.round((cast ? 1 : show) * (n.a < 0.99 ? n.a : haze) * fade * 10) / 10; if (a <= 0 || n.x < -30 || n.x > W + 30 || n.y < -30 || n.y > H + 30) continue;
      const c = n.gold && n.k > 0.5 ? GOLD : n.k > 0.6 ? "#141414" : n.c; if (!batch || batch.a !== a || batch.c !== c) { flush(); batch = { a, c }; ctx.beginPath(); }
      let r = n.r * n.s * rScale; if (n.k > 0) r += ((n.gold ? n.gold.r : 2.2) - r) * n.k; n.rr = r; ctx.moveTo(n.x + r, n.y); ctx.arc(n.x, n.y, r, 0, 6.283);
    }
    flush(); ctx.globalAlpha = 1; ctx.strokeStyle = INK; ctx.lineWidth = 2 * U;
    for (const i of new Set([hover, pin, ...(route || [])])) if (i >= 0) { const n = nodes[i]; ctx.beginPath(); ctx.arc(n.x, n.y, n.rr + 0.5, 0, 6.283); ctx.stroke(); }
    if (st.arrive > 0.8 && out < 0.12) { ctx.globalAlpha = span(st.arrive, 0.8, 1) * (1 - out / 0.12); labels(F, R); }
    if (tip.classList.contains("show")) { const n = nodes[hover >= 0 ? hover : pin]; if (n) { const flipX = n.x + tip.w + 30 > W, flipY = n.y + tip.h + 26 > (tall ? headTop : H * 0.98); const tx = Math.max(8, flipX ? n.x - tip.w - 16 : n.x + 16); let ty = flipY ? n.y - tip.h - 16 : n.y + 16; if (tx + tip.w > headLeft - 8 && ty + tip.h > headTop - 12) ty = headTop - tip.h - 16;      // never over the title
      tip.style.transform = `translate3d(${tx.toFixed(1)}px,${Math.max(8, ty).toFixed(1)}px,0)`; } }
  }
  let headTop = 1e4, headLeft = 1e4; const dist0 = 3.1; let sortAt = 0, order = null;
  function sorted() { if (!order || J.time > sortAt) { order = [...nodes].sort((a, b) => a.s - b.s); sortAt = J.time + 0.4; } return order; }
  function thread(ids, k, w, a) {
    const pts = ids.map(i => nodes[i]); let len = 0; const seg = pts.slice(1).map((p, i) => { const l = Math.hypot(p.x - pts[i].x, p.y - pts[i].y); len += l; return l; }); let left = len * k;
    ctx.globalAlpha = a; ctx.strokeStyle = ACC; ctx.lineWidth = w; ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y);
    for (let i = 0; i < seg.length && left > 0; i++) { const u = Math.min(1, left / seg[i]); ctx.lineTo(pts[i].x + (pts[i + 1].x - pts[i].x) * u, pts[i].y + (pts[i + 1].y - pts[i].y) * u); left -= seg[i]; }
    ctx.stroke(); ctx.globalAlpha = 1;
  }
  // names as the original sets them: the most important first, and none that would cover another
  const widths = new Map(); const width = (font, t) => { const k = font + t; let w = widths.get(k); if (w === undefined) { ctx.font = font; widths.set(k, w = ctx.measureText(t).width); } return w; };
  function labels(F, R) {
    const boxes = [], base = ctx.globalAlpha, fits = b => b[0] > 4 && b[2] < W - 4 && b[1] > 4 && b[3] < H - 4 && !boxes.some(o => b[0] < o[2] && b[2] > o[0] && b[1] < o[3] && b[3] > o[1]);
    const hb = head.getBoundingClientRect(); headTop = hb.top; headLeft = hb.left; boxes.push([hb.left - 8, hb.top - 4, hb.right + 8, hb.bottom]); if (tip.classList.contains("show") && tip.w) { const m = tip.getBoundingClientRect(); boxes.push([m.left - 4, m.top - 4, m.right + 8, m.bottom + 8]); }
    ctx.textAlign = "center"; ctx.lineJoin = "round";
    if (!F && !R) {
      const g = new Map(); for (const n of nodes) { if (n.c === GREY) continue; let s = g.get(n.club); if (!s) g.set(n.club, s = { x: 0, y: 0, n: 0, c: n.c }); s.x += n.x; s.y += n.y; s.n++; }
      const px = Math.round((tall ? 17 : 23) * U), font = `400 ${px}px "Archivo Black"`;
      for (const [c, s] of [...g].sort((p, q) => q[1].n - p[1].n)) { if (s.n < 6) continue; const x = s.x / s.n, y = s.y / s.n, w = width(font, D.clubs[c]) / 2 + 4, b = [x - w, y - px, x + w, y + 6]; if (!fits(b)) continue; boxes.push(b); ctx.font = font; ctx.lineWidth = 7 * U; ctx.strokeStyle = BG; ctx.strokeText(D.clubs[c], x, y); ctx.fillStyle = s.c; ctx.fillText(D.clubs[c], x, y); }
    }
    let list = R ? route : F ? [hover, ...F.keys()] : nodes.slice(0, tall ? 40 : 90).map(n => n.i); let left = F || R ? 26 : tall ? 9 : 24;
    const end = i => i === hover || i === pin; list = [...list].sort((a, b) => end(b) - end(a) || a - b);
    for (const i of list) { const n = nodes[i], sel = i === hover || i === pin || R, px = Math.round((sel ? 18 : 12.5 + clamp(n.s - 0.8, 0, 0.7) * 5) * U), font = `${sel ? 700 : 600} ${px}px Archivo`, w = width(font, n.name) / 2 + 3, up = n.y - n.rr - 5 * U, box = y => [n.x - w, y - px, n.x + w, y + 3]; let y = up, b = box(y); if (!fits(b) && sel) { y = n.y + n.rr + px; b = box(y); } if (left <= 0 || (!fits(b) && (!end(i) || (b[0] < hb.right && b[2] > hb.left && b[1] < hb.bottom && b[3] > hb.top)))) continue; left--; boxes.push(b); ctx.font = font; ctx.globalAlpha = base * (sel || F ? 1 : clamp(0.35 + n.s * 0.6, 0.4, 1)); ctx.lineWidth = 4 * U; ctx.strokeStyle = BG; ctx.strokeText(n.name, n.x, y); ctx.fillStyle = INK; ctx.fillText(n.name, n.x, y); }
    ctx.globalAlpha = 1;
  }
  J.add({ size, frame });
})();
