// Unmarked: the game laid out in space. Two ends, ten players who really link them, and one line that runs through whoever you are nearest.
(() => {
  const J = window.Journey, { clamp, span, ease, spring, reduced } = J;
  const el = document.getElementById("unmarked");
  const INK = "#2f2d2b", PALE = "#cdc5b6", LINE = ["#5468a8", "#df8670"], FXC = ["#5468a8", "#df8670", "#e6c067", "#9fb58a", "#9a7aa8", "#f8f4ec"];
  const TIERS = ["Crowded", "Marked", "Loose", "Free", "Unmarked"];
  // Paolo Maldini to Gianluigi Buffon, par 2. Seasons are from the game's data and tiers from its crowd model
  // (api/src/estimate.ts). The pair is on no daily, reserve or Unlimited list, so nothing here spoils a puzzle.
  const ENDS = [["Paolo Maldini", "ITA", 1968], ["Gianluigi Buffon", "ITA", 1978]];
  const MIDS = [
    ["Andrea Pirlo", "ITA", 1979, 1, "AC Milan 2001/02", "Juventus 2011/12"],
    ["Hernán Crespo", "ARG", 1975, 1, "AC Milan 2004/05", "Parma 1996/97"],
    ["Patrick Vieira", "FRA", 1976, 1, "AC Milan 1995/96", "Juventus 2005/06"],
    ["Edgar Davids", "NED", 1973, 2, "AC Milan 1996/97", "Juventus 2001/02"],
    ["Filippo Inzaghi", "ITA", 1973, 2, "AC Milan 2001/02", "Parma 1995/96"],
    ["Gianluca Zambrotta", "ITA", 1977, 2, "AC Milan 2008/09", "Juventus 2001/02"],
    ["Márcio Amoroso", "BRA", 1974, 2, "AC Milan 2005/06", "Parma 1999/00"],
    ["Jesper Blomqvist", "SWE", 1974, 3, "AC Milan 1996/97", "Parma 1997/98"],
    ["Diego Fuser", "ITA", 1968, 3, "AC Milan 1989/90", "Parma 1998/99"],
    ["Pierluigi Orlandini", "ITA", 1972, 4, "AC Milan 1999/00", "Parma 1997/98"],
  ];
  const GHOST = 9, TOUR = [0, 3, 1, 7, 2, 5, 4, 8, 6, 9];

  // where everyone stands: x and y of the dot as shares of the screen, z (-1 near, 1 far), size, and whether the card sits left of its dot
  const WIDE = {
    ends: [[0.195, 0.145, -0.30, 1.42], [0.708, 0.85, -0.5, 1.58]],
    mids: [[0.505, 0.095, -0.05, 1.2], [0.715, 0.185, -0.12, 1.22], [0.437, 0.76, -0.2, 1.28], [0.825, 0.065, 0.3, 0.96], [0.625, 0.70, 0.2, 0.98], [0.812, 0.70, 0.3, 0.92],
      [0.395, 0.965, -0.6, 1.62], [0.845, 0.335, 0.8, 0.76], [0.285, 0.30, 0.7, 0.78], [0.515, 0.478, 0.9, 0.9]],
    rise: [0, -0.215], copy: [0.047, 0.735], word: [0.047, 0.60], fs: 0.1655,
  };
  // on a phone everyone is a station on the map, and only the player the line reaches opens into a card
  const TALL = {
    ends: [[0.34, 0.135, -0.3, 1.0], [0.255, 0.705, -0.45, 1.1]],
    mids: [[0.945, 0.135, 0, 0.9], [0.735, 0.066, 0.2, 0.9], [0.60, 0.605, 0, 0.9], [0.56, 0.058, 0.4, 0.92], [0.80, 0.585, 0.2, 0.92], [0.115, 0.605, 0.05, 0.94],
      [0.925, 0.632, -0.3, 0.96], [0.905, 0.060, 0.7, 0.90], [0.42, 0.622, 0.6, 0.92], [0.345, 0.402, 0.9, 0.92]],
    slots: [[0.522, 0.243], [0.522, 0.502]], copy: [0.065, 0.785], word: [0.055, 0.29], fs: 0.325,
  };
  const OVER = "mre";                                  // the line passes over these letters and under the rest
  const LZ = { U: 0.0, n: 0.05, m: -0.05, a: 0.06, r: -0.07, k: 0.08, e: -0.05, d: 0.03 };

  const esc = s => s.replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));
  const card = ([n, nat, yr, t], cls, extra, i) => `<div class="um-n ${cls}" ${t !== undefined ? `style="--t:var(--t${t})"` : ""}><div class="um-dot"></div><button class="um-pc" tabindex="-1" ${i >= 0 ? `data-i="${i}"` : ""}><span class="sh"></span><span class="fc"><span class="mg"><i>${n.split(" ").map(w => w[0]).join("")}</i></span><span><b>${esc(n)}</b><small><em>${nat}</em>b. ${yr}${extra}</small></span></span>${t !== undefined ? `<span class="um-tier">${TIERS[t]}</span>` : ""}</button></div>`;
  const logo = (cls, p) => `<svg class="${cls}" viewBox="0 0 96 100" aria-hidden="true">${p}</svg>`, U_PATH = "M24 34V62A24 24 0 0 0 72 62V51";
  el.innerHTML = `
    <h2 class="sr" id="um-title">Unmarked</h2>
    <svg class="um-pitch" viewBox="0 0 620 400" aria-hidden="true"><g fill="none" stroke="${INK}" stroke-width="1.6"><path d="M20 20H600V380H20ZM310 20V380M20 95H110V305H20M20 150H52V250H20M600 95H510V305H600M600 150H568V250H600M110 160A45 45 0 0 1 110 240M510 160A45 45 0 0 0 510 240M32 20A12 12 0 0 1 20 32M588 20A12 12 0 0 0 600 32M32 380A12 12 0 0 0 20 368M588 380A12 12 0 0 1 600 368"/><circle cx="310" cy="200" r="55"/><circle cx="310" cy="200" r="2.4" fill="${INK}"/></g></svg>
    <canvas class="um-back" aria-hidden="true"></canvas>
    <div class="um-squad" role="group" tabindex="0" aria-label="Ten players who link Paolo Maldini to Gianluigi Buffon. Left and right arrows choose one.">
      ${card(ENDS[0], "start", " · start", -1)}${card(ENDS[1], "goal", " · target", -1)}${MIDS.map((m, i) => card(m, "t" + m[3], "", i)).join("")}
    </div>
    <div class="um-word" aria-hidden="true">
      <div class="um-l um-u">${logo("sh", `<path d="${U_PATH}" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round"/><circle cx="24" cy="34" r="18.5" fill="${INK}"/><circle cx="72" cy="15" r="14" fill="${INK}"/>`)}${logo("fc", `<path d="${U_PATH}" fill="none" stroke="${INK}" stroke-width="25" stroke-linecap="round"/><path class="bar" d="${U_PATH}" fill="none" stroke="#5468a8" stroke-width="12" stroke-linecap="round"/><circle cx="24" cy="34" r="15.25" fill="#df8670" stroke="${INK}" stroke-width="6.5"/><circle class="ring" cx="72" cy="15" r="19" fill="none" stroke="${INK}" stroke-width="3.4" stroke-dasharray="11.78 8.17"/><circle cx="72" cy="15" r="10.75" fill="#e6c067" stroke="${INK}" stroke-width="6.5"/>`)}</div>
      ${[..."nmarked"].map(c => `<div class="um-l"><span class="sh">${c}</span><span class="fc">${c}</span></div>`).join("")}
    </div>
    <canvas class="um-front" aria-hidden="true"></canvas>
    <div class="um-chip" style="--c:${LINE[0]}"><span></span></div><div class="um-chip" style="--c:${LINE[1]}"><span></span></div>
    <div class="um-copy"><p>Link two footballers through their <b>club teammates</b>.<br>Then find the route <b>nobody else took</b>.</p><a class="um-go" href="https://unmarked.hugolv.tech/">Play today’s Unmarked</a></div>
    <div class="sr" aria-live="polite" id="um-say"></div>`;
  const $ = s => el.querySelector(s), $$ = s => [...el.querySelectorAll(s)];
  const back = $(".um-back"), front = $(".um-front"), bx = back.getContext("2d"), fx = front.getContext("2d"), pitch = $(".um-pitch"), copy = $(".um-copy"), chips = $$(".um-chip"), squad = $(".um-squad"), say = $("#um-say");

  const people = $$(".um-n").map((n, k) => ({ el: n, pc: n.querySelector(".um-pc"), fc: n.querySelector(".fc"), sh: n.querySelector(".sh"), i: k - 2, up: spring(190, 15), out: spring(110, 11), slide: 0, X: 0, Y: 0, z: 0, x: 0, y: 0, s: 1, w: 0, h: 0 }));
  const start = people[0], goal = people[1], mids = people.slice(2);
  const letters = $$(".um-l").map((n, k) => ({ el: n, fc: n.querySelector(".fc"), sh: n.querySelector(".sh"), c: "Unmarked"[k], up: spring(170, 13), X: 0, Y: 0, z: LZ["Unmarked"[k]], x: 0, y: 0, w: 0, h: 0, fall: 0 }));
  letters.forEach((l, k) => l.fc.style.setProperty("--d", k * 0.04 + "s"));
  const camX = spring(38, 11), camY = spring(38, 11);

  // the hidden man makes his run into space above the letters. On a phone whoever is picked steps into the gap beside "Un" or "ed"
  const run = m => { if (tall && m.i >= 0) { const q = L.slots[m.Y < H * 0.35 ? 0 : 1]; return [Math.min(q[0] * W, W - m.w - 1.7 * 16 * U * m.size - 26 * U) - m.X, q[1] * H - m.Y]; } return m.i === GHOST ? [0, L.rise[1] * H] : [0, 0]; };
  let W = 0, H = 0, Q = 1, U = 1, L = WIDE, tall = false, fs = 0, ready = false, on = false, build = 0, zoom = 1, drift = 0, leaving = 0;
  const F = 1000; let REACH = 150;                          // focal length, and how far the camera slides at the edge of the screen

  const depth = z => F + z * 620 + (z < 0 ? 0 : z * 260);
  function place(o, lag = 0) {                         // a point in the scene to a point on screen
    const d = depth(o.z), far = (1 - zoom) * (2600 + lag) + leaving * leaving * 5200, k = d / (d + far), slide = F / d - 0.72;
    const cx = W / 2, cy = H / 2;
    o.x = cx + (o.X + (o.slide || 0) - cx) * k - camX.x * REACH * U * slide * k;
    o.y = cy + (o.Y + (o.lift || 0) - cy) * k - (camY.x * REACH * 0.55 * U + drift) * slide * k;
    o.s = k;
  }

  const ruler = document.createElement("canvas").getContext("2d");
  function size() {
    W = J.w; H = J.h; if (!W) return;
    tall = W / H < 0.82; REACH = tall ? 34 : 150; L = tall ? TALL : WIDE; Q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2600000 / (W * H)));      // enough to stay crisp without drowning a laptop
    U = tall ? clamp(Math.min(W / 390, H / 800), 0.8, 1.9) : clamp(Math.min(W / 1440, H / 860), 0.6, 1.9);
    el.classList.toggle("tall", tall);
    for (const c of [back, front]) { c.width = Math.round(W * Q); c.height = Math.round(H * Q); }
    el.style.fontSize = 16 * U + "px";
    // the wordmark, set letter by letter. On a phone it stacks: Un / mark / ed
    fs = tall ? Math.min(W * L.fs, H * 0.17) : Math.min(W * L.fs, H * 0.335);
    ruler.font = `400 ${fs}px "Archivo Black"`;
    const cap = fs * 0.70, uH = cap * 1.5, uW = uH * 0.755, rows = tall ? ["Un", "mark", "ed"] : ["Unmarked"], left = tall ? W * L.word[0] : (W - (uW + ruler.measureText("nmarked").width * 0.985)) / 2;
    let k = 0;
    rows.forEach((row, r) => {
      let x = left; const base = H * L.word[1] + r * fs * 0.86;
      for (const c of row) {
        const l = letters[k++]; l.h = cap;
        if (c === "U") { l.w = uW; l.X = x; l.Y = base - uH * 0.985; for (const s of l.el.querySelectorAll("svg")) { s.style.width = uH * 0.96 + "px"; s.style.height = uH + "px"; } l.fc.style.marginLeft = l.sh.style.marginLeft = -uH * 0.115 + "px"; l.box = [0, 0, uW, uH]; l.unit = uH / 100; }
        else { l.w = ruler.measureText(c).width; l.X = x; l.Y = base - fs * 0.86; l.el.style.fontSize = fs + "px"; l.box = [-fs * 0.01, c === "k" || c === "d" ? 0.12 * fs : 0.28 * fs, l.w + fs * 0.02, 0.90 * fs]; }
        x += c === "U" ? uW + fs * 0.012 : l.w * 0.985;
      }
    });
    [...L.ends, ...L.mids].forEach(([x, y, z, s], n) => {
      const p = people[n]; p.X = x * W; p.Y = y * H; p.z = z; p.size = s; p.el.style.fontSize = 16 * U * s + "px";
      p.el.style.zIndex = z > 0.4 ? 2 + Math.round((1 - z) * 8) : 40 + Math.round((1 - z) * 10);
      
      p.el.classList.add("open"); p.w = p.pc.offsetWidth; p.h = p.pc.offsetHeight; p.el.classList.remove("open");
      if (p === goal && !tall) p.X = Math.min(p.X, W - p.w - (27 * s + 60) * U);      // room for the camera to sway without cutting the target off
    });
    mids[GHOST].el.style.zIndex = 2;
    copy.style.fontSize = 16 * U * (tall ? 0.8 : 1) + "px"; copy.X = L.copy[0] * W; copy.Y = L.copy[1] * H; copy.z = -0.2;
    const ph = tall ? H * 1.16 : Math.max(H * 1.3, W * 0.80);
    pitch.style.width = ph * (tall ? 1.55 : 1.55) + "px"; pitch.style.height = ph + "px"; pitch.w = ph * 1.55; pitch.h = ph;
    // the front canvas only ever covers the wordmark
    { const top = Math.min(...letters.map(l => l.Y + l.box[1])) - H * 0.14, end = Math.max(...letters.map(l => l.Y + l.box[3])) + H * 0.14; frontY = Math.max(0, Math.floor(top)); frontH = Math.min(H, Math.ceil(end)) - frontY; front.style.top = frontY + "px"; front.style.height = frontH + "px"; front.height = Math.round(frontH * Q); }
    ready = true; if (live >= 0) settle();
  }

  /* ---------- the line ---------- */
  // metro geometry: straight, one 45 degree run, straight, with rounded corners. f: how the straight part is shared between the ends
  function rail(a, b, f, r) {
    const dx = b.x - a.x, dy = b.y - a.y, ax = Math.abs(dx), ay = Math.abs(dy), sx = Math.sign(dx) || 1, sy = Math.sign(dy) || 1, d = Math.min(ax, ay), pts = [[a.x, a.y]];
    if (ax > ay) { const s = (ax - d) * f; pts.push([a.x + sx * s, a.y], [a.x + sx * (s + d), b.y]); }
    else { const s = (ay - d) * f; pts.push([a.x, a.y + sy * s], [b.x, a.y + sy * (s + d)]); }
    pts.push([b.x, b.y]);
    const out = [pts[0]];
    for (let i = 1; i < pts.length - 1; i++) {
      const [px, py] = pts[i - 1], [x, y] = pts[i], [nx, ny] = pts[i + 1], l1 = Math.hypot(x - px, y - py), l2 = Math.hypot(nx - x, ny - y), q = Math.min(r, l1 / 2, l2 / 2);
      if (q < 1) { out.push([x, y]); continue; }
      const p0 = [x + (px - x) * q / l1, y + (py - y) * q / l1], p2 = [x + (nx - x) * q / l2, y + (ny - y) * q / l2];
      for (let t = 0; t <= 6; t++) { const u = t / 6, v = 1 - u; out.push([v * v * p0[0] + 2 * u * v * x + u * u * p2[0], v * v * p0[1] + 2 * u * v * y + u * u * p2[1]]); }
    }
    out.push(pts.at(-1));
    let len = 0; const at = [0]; for (let i = 1; i < out.length; i++) at.push(len += Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1]));
    return { p: out, at, len };
  }
  function along(r, t) { const d = clamp(t) * r.len; let i = 1; while (i < r.at.length - 1 && r.at[i] < d) i++; const k = (d - r.at[i - 1]) / (r.at[i] - r.at[i - 1] || 1), a = r.p[i - 1], b = r.p[i]; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
  function trace(c, r, t0, t1) { const a = along(r, t0), b = along(r, t1), lo = t0 * r.len, hi = t1 * r.len; c.beginPath(); c.moveTo(a[0], a[1]); for (let i = 1; i < r.p.length - 1; i++) if (r.at[i] > lo && r.at[i] < hi) c.lineTo(r.p[i][0], r.p[i][1]); c.lineTo(b[0], b[1]); }
  function ink(c, r, t0, t1, w, col) { if (t1 - t0 < 0.002) return; c.lineCap = c.lineJoin = "round"; trace(c, r, t0, t1); c.lineWidth = w; c.strokeStyle = INK; c.stroke(); c.lineWidth = w * 0.56; c.strokeStyle = col; c.stroke(); }
  const bias = i => 0.18 + ((i * 7) % 10) / 14;        // spreads the pale routes out instead of stacking them

  let frontOn = true, frontY = 0, frontH = 0, live = -1, t0 = 0, old = [], chipAt = [0.5, 0.5], lastPick = -1e9, stage = 0, found = false;
  function settle() {                                  // stamp the seasons where the line is clearest: off the letters, off the cards
    const m = mids[live], o = p => { if (p !== m) return { x: p.x || p.X, y: p.y || p.Y }; const r = run(m); return r[0] || r[1] ? { x: p.X + r[0], y: p.Y + r[1] } : { x: p.x || p.X, y: p.y || p.Y }; };
    const boxes = people.map(p => { const q = o(p), em = 16 * U * p.size, w = 1.7 * em + p.w; return tall && p.i >= 0 && p.i !== live ? [q.x - 1.3 * em, q.y - 1.3 * em, q.x + 1.3 * em, q.y + 1.3 * em] : [q.x - em, q.y - p.h * 0.75, q.x + w, q.y + p.h * 0.65]; });
    letters.forEach(l => boxes.push([l.X, l.Y + l.box[1], l.X + l.w, l.Y + l.box[3], 0.45]));
    boxes.push([copy.X, copy.Y, copy.X + copy.offsetWidth, copy.Y + copy.offsetHeight]);
    let taken = null;
    [[o(start), o(m), bias(live)], [o(m), o(goal), 1 - bias(live)]].forEach(([a, b, f], n) => {
      const r = rail(a, b, f, 40 * U); let best = 0.5, score = -1e9; chips[n].firstChild.textContent = MIDS[live][4 + n].replace(/ (\d{4})/, " · $1");
      const w = chips[n].firstChild.offsetWidth / 2 + 8 * U, h = chips[n].firstChild.offsetHeight / 2 + 6 * U;
      for (let t = 0.12; t <= 0.88; t += 0.02) {
        const [x, y] = along(r, t); let s = -Math.abs(t - 0.5) * 0.6; if (x - w < 6 || x + w > W - 6 || y - h < 6 || y + h > H - 6) s -= 5;
        for (const q of taken ? [...boxes, taken] : boxes) { const ox = Math.min(x + w, q[2]) - Math.max(x - w, q[0]), oy = Math.min(y + h, q[3]) - Math.max(y - h, q[1]); if (ox > 0 && oy > 0) s -= (ox * oy) / (4 * w * h) * 3 * (q[4] || 1); }
        if (s > score) { score = s; best = t; }
      }
      chipAt[n] = best; const [x, y] = along(r, best); taken = [x - w, y - h, x + w, y + h];
    });
  }
  function pick(i, now, speak) {
    if (i === live) return;
    if (live >= 0) { mids[live].el.classList.remove("on", "ping"); old.push({ i: live, t0: now, a: leg(0, now), b: leg(1, now) }); if (old.length > 3) old.shift(); }
    live = i; t0 = now; lastPick = now; stage = 0; found = false; el.classList.remove("found");
    goal.el.classList.remove("on", "ping"); chips.forEach(c => c.classList.remove("on"));
    mids.forEach((m, k) => m.out.to = k === i ? 1 : 0);
    settle();
    if (speak) say.textContent = `${MIDS[i][0]}, ${TIERS[MIDS[i][3]]}. ${MIDS[i][4]} with Maldini, ${MIDS[i][5]} with Buffon.`;
  }
  const leg = (n, now) => reduced ? 1 : ease.inOut(clamp((now - t0 - (n ? 470 : 0)) / (n ? 460 : 420)));
  function beats(now) {                                // the chain completing, in the game's order: rail, stamp, pop, rail, stamp, target
    const e = reduced ? 1e4 : now - t0;
    if (stage < 1 && e > 240) { stage = 1; chips[0].classList.add("on"); }
    if (stage < 2 && e > 400) { stage = 2; mids[live].el.classList.add("on", "ping"); mids[live].up.v += 5; }
    if (stage < 3 && e > 740) { stage = 3; chips[1].classList.add("on"); }
    if (stage < 4 && e > 900) {
      stage = 4; goal.el.classList.add("on", "ping"); goal.up.v += 4;
      if (live === GHOST) { found = true; el.classList.add("found"); letters.forEach((l, k) => setTimeout(() => { l.up.v += 9; }, k * 45)); const m = mids[GHOST]; burst(m.x + m.w / 2, m.y, 34, 190); if (chosen && J.ach) J.ach("unmarked"); }
      else if (MIDS[live][3] === 3 && chosen) burst(mids[live].x, mids[live].y, 9, 60);
    }
  }
  function burst(x, y, n, reach) {
    if (reduced) return;
    for (let i = 0; i < n; i++) {
      const c = document.createElement("i"), a = Math.random() * 6.283, v = (0.35 + Math.random() * 0.65) * reach * U; c.className = "um-cf" + (Math.random() < 0.35 ? " o" : "");
      c.style.cssText = `left:${x - 5}px;top:${y - 5}px;background:${FXC[i % 6]};--dx:${Math.cos(a) * v}px;--dy:${Math.sin(a) * v - reach * 0.4 * U}px;--r:${(Math.random() - 0.5) * 720}deg;--t:${0.8 + Math.random() * 0.7}s`;
      el.appendChild(c); setTimeout(() => c.remove(), 1600);
    }
  }

  /* ---------- who gets the ball ---------- */
  let faded = false, seen = 0, chosen = false, held = -1e9, tourAt = 0, tour = -1;
  J.route = () => live;                               // the Teammate Web picks up whichever route was showing
  function decide(now) {
    if (leaving > 0.02 && live >= 0) return;
    if (build < 0.86) return;
    const p = J.pointer, mouse = p.type === "mouse" && now - p.last < 4500 && p.moves > seen + 2;
    if (now - held < 6000) return;
    if (mouse) {
      if (now - lastPick < 430) return;
      let best = -1, bd = 1e9; const cur = live >= 0 ? dist(mids[live], p) : 1e9;
      mids.forEach((m, i) => { const d = dist(m, p) * (i === GHOST && live !== GHOST ? 1.2 : 1); if (d < bd) { bd = d; best = i; } });
      if (best !== live && bd < cur * 0.82 && bd < 300 * U) { chosen = true; pick(best, now); }
      else if (live < 0) pick(TOUR[0], now);
      return;
    }
    // nobody steering: on touch, scrolling walks through the routes from the obvious name to the one hardly anyone finds. Otherwise it tours
    if (p.type === "touch" && !reduced) { const k = clamp(Math.floor(span(J.s, J.AT.inside, J.AT.end - 0.12) * 10), 0, 9); if (k !== tour && now - lastPick > 520) { tour = k; chosen = true; pick(TOUR[k], now); } if (live < 0) pick(TOUR[0], now); return; }
    if (live < 0 || (!reduced && now - lastPick > 3300)) { chosen = false; tourAt = live < 0 ? 0 : (TOUR.indexOf(live) + 1) % 10; pick(TOUR[tourAt], now); }
  }
  function dist(m, p) {                                // from the cursor to the edge of a player's card
    const w = m.w + 1.7 * 16 * U * m.size, l = m.x - 12 * U, r = m.x + w, dx = Math.max(l - p.x, 0, p.x - r), dy = Math.max(Math.abs(p.y - m.y) - m.h / 2, 0); return Math.hypot(dx, dy) + Math.hypot(p.x - (l + r) / 2, p.y - m.y) * 0.25;
  }
  squad.addEventListener("click", e => { const b = e.target.closest("[data-i]"); if (!b) return; const now = performance.now(); chosen = true; pick(+b.dataset.i, now, true); held = now; });
  squad.addEventListener("keydown", e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return; e.preventDefault(); const now = performance.now();
    chosen = true; held = now + 6e4; pick(TOUR[(TOUR.indexOf(live) + d + 10) % 10], now, true);
  });
  squad.addEventListener("blur", () => held = -1e9);
  el.addEventListener("focusin", e => { if (e.target.matches(":focus-visible") && (Math.abs(J.raw - J.AT.rest) > 0.9 || J.raw < J.AT.inside)) J.go(J.AT.rest); });
  // a clicked letter is knocked off the page and drifts back, as in the name on the first screen
  $(".um-word").addEventListener("pointerdown", e => {
    const l = letters.find(l => l.el.contains(e.target)); if (!l || l.fall || reduced) return; l.fall = 1; const dx = (Math.random() - 0.5) * 240, r = (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 30);
    letters.forEach((o, k) => { if (o !== l) setTimeout(() => { o.up.v += 5; }, Math.abs(k - letters.indexOf(l)) * 50); });
    burst(e.clientX, e.clientY, 10, 70);
    const fall = l.el.animate([{ translate: "0 0", rotate: "0deg" }, { translate: `0 ${-fs * 0.12}px`, rotate: `${-r * 0.2}deg`, offset: 0.16 }, { translate: `${dx}px ${H}px`, rotate: `${r}deg` }], { duration: 900, easing: "cubic-bezier(.5,0,.75,.4)", fill: "forwards" });
    setTimeout(() => { fall.cancel(); l.el.animate([{ translate: `0 ${-H * 0.8}px` }, { translate: "0 0" }], { duration: 620, easing: "cubic-bezier(.3,1.3,.5,1)" }).onfinish = () => { l.up.v -= 8; }; l.fall = 0; }, 2600);
  });
  // dragging a finger sideways slides the camera
  let grab = null; el.addEventListener("pointerdown", e => { if (e.pointerType === "touch") grab = { x: e.clientX, c: camX.to }; });
  el.addEventListener("pointermove", e => { if (grab) camX.to = clamp(grab.c - (e.clientX - grab.x) / W * 3, -1.3, 1.3); });
  for (const n of ["pointerup", "pointercancel"]) addEventListener(n, () => grab = null);

  /* ---------- drawing ---------- */
  function frame(dt, now) {
    const gone = reduced ? span(J.s, J.AT.end, J.AT.web[1]) : ease.smooth(span(J.s, J.AT.end, J.AT.web[1] - 0.25)), show = J.cover > 0 && gone < 1, p = J.pointer;
    leaving = gone;
    if (show !== on) { on = show; el.classList.toggle("on", on); if (on) seen = p.moves; else { el.style.opacity = ""; live = -1; tour = -1; old = []; el.classList.remove("found"); people.forEach(p => p.el.classList.remove("on", "ping")); chips.forEach(c => c.classList.remove("on")); } }
    if (!on || !ready) return;
    if (reduced) el.style.opacity = J.cover * (1 - leaving);
    else if (leaving > 0 || faded) { faded = leaving > 0; el.classList.toggle("dots", leaving > 0.3); el.style.setProperty("--gone", (1 - span(leaving, 0.12, 0.5)).toFixed(3)); back.style.opacity = 1 - span(leaving, 0.45, 0.95); }
    el.classList.toggle("live", J.world === "unmarked");
    const s = J.s; if (build < 0.8) seen = p.moves;
    const moving = !reduced && (zoom < 0.999 || leaving > 0); if (moving !== el.classList.contains("fly")) el.classList.toggle("fly", moving);
    build = reduced ? 1 : span(s, J.AT.open + 0.08, J.AT.rest); zoom = reduced ? 1 : ease.out(build);
    drift = reduced ? 0 : (span(s, J.AT.inside, J.AT.end) - 0.12) * H * (tall ? 0.10 : 0.20);      // scrolling on carries the camera down past the planes
    const t = now / 1000, idle = !(p.type === "mouse" && now - p.last < 5000);
    if (!reduced && !grab) { if (!idle) { camX.to = clamp(p.u, -1, 1); camY.to = clamp(p.v, -1, 1); } else { camX.to = Math.sin(t * 0.42) * (tall ? 0.9 : 0.5); camY.to = Math.sin(t * 0.31 + 1) * 0.35; } }
    camX.step(dt); camY.step(dt);
    decide(now);

    // the light is opposite the camera, so every hard shadow leans the same way and grows with height off the page
    const lx = 1 + camX.x * -0.55, ly = 1 + camY.x * -0.3;
    const po = { X: W / 2, Y: H / 2, z: 1.25 }; place(po); pitch.style.transform = `translate3d(${(po.x - pitch.w / 2 * po.s).toFixed(1)}px,${(po.y - pitch.h / 2 * po.s).toFixed(1)}px,0) scale(${po.s.toFixed(4)})${tall ? ` translate(${pitch.w / 2}px,${pitch.h / 2}px) rotate(90deg) translate(${-pitch.w / 2}px,${-pitch.h / 2}px)` : ""}`;

    for (const m of people) {
      const mine = m.i === live, d = p.type === "mouse" && !idle ? clamp(1 - Math.hypot(p.x - (m.x + m.w * 0.6), p.y - m.y) / (230 * U)) : 0;
      m.up.to = d * 0.7 + (mine ? 0.9 : 0); m.up.step(dt); m.out.step(dt);
      const r = run(m); m.slide = r[0] * m.out.x; m.lift = r[1] * m.out.x + (reduced ? 0 : Math.sin(t * 0.8 + m.i * 1.9) * 2.2 * U);
      place(m, (m.i % 4) * 500 + (1 + m.z) * 500);
      const e = (2.6 + (0.6 - m.z) * 2.2 + m.up.x * 5) * U * m.size, k = m.s * (1 + m.up.x * 0.03);
      m.el.style.transform = `translate3d(${m.x.toFixed(2)}px,${m.y.toFixed(2)}px,0) scale(${k.toFixed(4)})`;
      m.fc.style.transform = `translate3d(${(-e * 0.42 * lx).toFixed(2)}px,${(-e * 0.42 * ly).toFixed(2)}px,0)`;
      m.sh.style.transform = `translate3d(${(e * 0.58 * lx).toFixed(2)}px,${(e * 0.58 * ly).toFixed(2)}px,0)`;
    }
    if (live === GHOST) mids[GHOST].el.style.zIndex = mids[GHOST].out.x > 0.75 ? 44 : 2; else if (mids[GHOST].out.x < 0.6) mids[GHOST].el.style.zIndex = 2;

    letters.forEach((l, k) => {
      const mx = l.x + l.w / 2, my = l.y + (l.box[1] + l.box[3]) / 2, d = p.type === "mouse" && !idle ? clamp(1 - Math.hypot(p.x - mx, (p.y - my) * 1.1) / (fs * 0.95)) : 0;
      l.up.to = d ** 1.4; l.up.step(dt); l.lift = 0;
      place(l, ((k * 5) % 8) * 260);
      const e = (0.030 + l.up.x * 0.05) * fs;
      l.el.style.transform = `translate3d(${l.x.toFixed(2)}px,${l.y.toFixed(2)}px,0) scale(${l.s.toFixed(4)})`; 
      l.fc.style.transform = `translate3d(${(-e * 0.7 * lx).toFixed(2)}px,${(-e * 0.9 * ly).toFixed(2)}px,0) rotate(${(l.up.x * (k % 2 ? 1.6 : -1.6)).toFixed(2)}deg)`;
      l.sh.style.transform = `translate3d(${(e * 0.75 * lx).toFixed(2)}px,${(e * 0.75 * ly).toFixed(2)}px,0)`;
    });
    { const k = 1 / (1 + (1 - zoom) * 2.6 + leaving * leaving * 5); copy.x = W / 2 + (copy.X - W / 2) * k - camX.x * (tall ? 4 : 12) * U; copy.y = H / 2 + (copy.Y - H / 2) * k - camY.x * (tall ? 2 : 7) * U - drift * 0.25; copy.s = k; }   // near still, so it is easy to read and to press
    copy.style.transform = `translate3d(${copy.x.toFixed(1)}px,${copy.y.toFixed(1)}px,0) scale(${copy.s.toFixed(4)})`;

    // rails
    const busy = live >= 0 && OVER.length > 0; if (busy !== frontOn) { frontOn = busy; front.style.display = busy ? "" : "none"; }
    bx.setTransform(Q, 0, 0, Q, 0, 0); bx.clearRect(0, 0, W, H); if (busy) { fx.setTransform(Q, 0, 0, Q, 0, -frontY * Q); fx.clearRect(0, frontY, W, frontH); }
    const arrive = ease.inOut(span(build, 0.35, 1)), rr = 40 * U * zoom * (1 - leaving * 0.8), w = (tall ? 15 : 21) * U * (1 - leaving * 0.72);
    bx.lineCap = bx.lineJoin = "round"; bx.lineWidth = (tall ? 3.6 : 6) * U * zoom; bx.strokeStyle = PALE;
    if (arrive > 0) mids.forEach((m, i) => { if (i === GHOST && live !== GHOST && !found) return; if (i === live) return; const a = rail(start, m, bias(i), rr), b = rail(m, goal, 1 - bias(i), rr); trace(bx, a, 0, arrive); bx.stroke(); trace(bx, b, 0, arrive); bx.stroke(); });
    // the line that brought you here comes in at the top and becomes the U
    { const u = letters[0], n = u.unit * u.s, x = u.x - uShift(u) + 24 * n, y = u.y + 34 * n, yy = Math.max(-40, y - H * 2); bx.lineCap = "butt"; bx.globalAlpha = 1 - span(leaving, 0.12, 0.5); for (const [lw, col] of [[25, INK], [12, el.classList.contains("found") ? "#7b5ea6" : "#5468a8"]]) { bx.lineWidth = lw * n; bx.strokeStyle = col; bx.beginPath(); bx.moveTo(x, yy); bx.lineTo(x, y); bx.stroke(); } bx.globalAlpha = 1; }
    if (live >= 0) {
      const m = mids[live], a = rail(start, m, bias(live), rr), b = rail(m, goal, 1 - bias(live), rr);
      const draw = c => {
        for (const o of old) { const k = 1 - ease.inOut(clamp((now - o.t0) / 260)); if (k <= 0) continue; const q = mids[o.i]; ink(c, rail(start, q, bias(o.i), rr), 0, o.a * k, w, LINE[0]); ink(c, rail(q, goal, 1 - bias(o.i), rr), 0, o.b * k, w, LINE[1]); }
        ink(c, b, 0, leg(1, now), w, LINE[1]); ink(c, a, 0, leg(0, now), w, LINE[0]);
      };
      draw(bx);
      fx.save(); fx.beginPath(); for (const l of letters) if (OVER.includes(l.c) && !l.fall) fx.rect(l.x + l.box[0], l.y + l.box[1], l.box[2] - l.box[0], l.box[3] - l.box[1]); fx.clip(); draw(fx); fx.restore();
      old = old.filter(o => now - o.t0 < 300);
      [a, b].forEach((r, n) => { const [x, y] = along(r, chipAt[n]); chips[n].style.transform = `translate3d(${x.toFixed(1)}px,${y.toFixed(1)}px,0)`; });
      beats(now);
    }
  }
  const uShift = u => u.unit * 100 * 0.115 * u.s;

  J.add({ size, frame });
  if (document.fonts) Promise.all(['400 40px "Archivo Black"', "800 16px Archivo", "600 16px Archivo"].map(f => document.fonts.load(f, "Unmarked"))).then(() => { if (W) size(); }).catch(() => {});
})();
