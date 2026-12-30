// Hunch: the crowd is the slider, as it is in the game. Move through it to guess, click, and it tells you.
(() => {
  const J = window.Journey, { clamp, span, ease, spring, reduced } = J, el = document.getElementById("hunch"), step = J.stage(el, "hunch");
  // the game's dark theme
  const BG = [31, 29, 26], COL = { empty: [60, 62, 73], you: [148, 164, 216], coral: [235, 160, 140], gold: [230, 192, 103], gap: [78, 82, 104] }, SNOW = "232,244,255";
  const TRUE = 80;                                     // the example in the game's own guide: 80% know that Australia's capital is Canberra
  const TIERS = [[1, "Clairvoyant"], [3, "Mind reader"], [5, "Bullseye"]];
  el.innerHTML = `<div class="hu-light"></div>
    <div class="hu-top"><h2 id="hu-title"><span class="mark" aria-hidden="true"><i></i><i></i><i></i></span>Hunch</h2><div class="hu-pct" aria-hidden="true"><b>50</b><span>%</span><em></em></div></div>
    <div class="hu-ask"><p class="q">What is the capital of Australia?</p><p class="sub">It’s Canberra. Now guess <b>what percentage of players knew that</b>.</p></div>
    <div class="hu-do"><a class="hu-go" href="https://hunch.hugolv.tech/">Play today’s Hunch</a><button class="hu-up" type="button">Back to the top</button></div>
    <canvas aria-hidden="true"></canvas><div class="hu-area" tabindex="0" role="slider" aria-label="What percentage of players knew that Canberra is the capital of Australia? Arrow keys to guess, Enter to find out." aria-valuemin="0" aria-valuemax="100" aria-valuenow="50"></div><div class="sr" aria-live="polite"></div>`;
  const $ = s => el.querySelector(s), cv = $("canvas"), ctx = cv.getContext("2d"), top = $(".hu-top"), ask = $(".hu-ask"), act = $(".hu-do"), pct = $(".hu-pct"), num = $(".hu-pct b"), badge = $(".hu-pct em"), area = $(".hu-area"), light = $(".hu-light"), say = $(".sr[aria-live]"), sub = $(".sub");
  const camX = spring(36, 11), camY = spring(36, 11), guess = spring(150, 19, 50);
  let W = 0, H = 0, Q = 1, U = 1, tall = false, folk = [], order = null;
  const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

  /* one figure, as the game draws it: a round head over rounded shoulders, and two arms when they got it right */
  const SH = 6, S = 120, sprites = {};
  function paint(name, arms, level) {
    const c = document.createElement("canvas"); c.width = S * 1.4; c.height = S * 1.62; const g = c.getContext("2d"), k = S / 30, m = 0.16 + 0.84 * level / (SH - 1), col = `rgb(${COL[name].map((v, i) => Math.round(BG[i] + (v - BG[i]) * m)).join()})`;
    g.scale(k, k); g.translate(6, 5);
    { const bg = `rgb(${BG.join()})`; g.strokeStyle = g.fillStyle = bg; g.lineJoin = g.lineCap = "round"; if (arms) { g.lineWidth = 10; g.beginPath(); g.moveTo(5.6, 39.5); g.lineTo(-0.3, 14.5); g.moveTo(24.4, 39.5); g.lineTo(30.3, 14.5); g.stroke(); } g.lineWidth = 5.4; g.beginPath(); g.arc(15, 9, 9, 0, 6.283); g.stroke(); g.fill(); g.beginPath(); g.moveTo(0, 46); g.lineTo(0, 39.1); g.arc(15, 39.1, 15, Math.PI, 0); g.lineTo(30, 46); g.closePath(); g.stroke(); g.fill(); }
    g.fillStyle = g.strokeStyle = col;
    if (arms) { g.lineWidth = 5; g.lineCap = "round"; g.beginPath(); g.moveTo(5.6, 39.5); g.lineTo(-0.3, 15.9); g.moveTo(24.4, 39.5); g.lineTo(30.3, 15.9); g.stroke(); for (const x of [-0.3, 30.3]) { g.beginPath(); g.arc(x, 13.5, 3.8, 0, 6.283); g.fill(); } }
    g.beginPath(); g.arc(15, 9, 9, 0, 6.283); g.fill(); g.save(); g.translate(0, 0); g.beginPath(); g.moveTo(0, 43); g.lineTo(0, 39.1); g.arc(15, 39.1, 15, Math.PI, 0); g.lineTo(30, 43); g.closePath(); g.fill(); g.restore(); return c;
  }
  // the same figures with the lights off, against the night of the next world
  const dark = arms => sprites["dark" + arms] || (sprites["dark" + arms] = (() => { const c = document.createElement("canvas"); c.width = S * 1.4; c.height = S * 1.62; const g = c.getContext("2d"), k = S / 30; g.scale(k, k); g.translate(6, 5); for (const [w, col] of [[5.4, "#030a18"], [0, "#0b1b36"]]) { g.fillStyle = g.strokeStyle = col; g.lineJoin = "round"; g.lineWidth = w; g.beginPath(); g.arc(15, 9, 9, 0, 6.283); if (w) g.stroke(); g.fill(); g.beginPath(); g.moveTo(0, w ? 46 : 43); g.lineTo(0, 39.1); g.arc(15, 39.1, 15, Math.PI, 0); g.lineTo(30, w ? 46 : 43); g.closePath(); if (w) g.stroke(); g.fill(); } return c; })());
  const sprite = (name, arms, level) => { const k = name + (arms ? "+" : "") + level; return sprites[k] || (sprites[k] = paint(name, arms, level)); };

  function size() {
    W = J.w; H = J.h; if (!W) return; tall = W / H < 0.82; U = tall ? clamp(Math.min(W / 390, H / 800), 0.8, 1.9) : clamp(Math.min(W / 1440, H / 880), 0.4, 1.9); el.style.setProperty("--u", U + "px");
    Q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2400000 / (W * H))); cv.width = Math.round(W * Q); cv.height = Math.round(H * Q);
    // a stand of seats rising away from you: every row back is smaller, dimmer and further up
    folk = []; const rows = tall ? 9 : 8, w0 = (tall ? 17 : 22) * U, w1 = (tall ? 66 : 108) * U; let id = 0, feet = H * (tall ? 0.535 : 0.515);
    for (let r = 0; r < rows; r++) { const f = r / (rows - 1), w = w0 * (w1 / w0) ** f, gap = w * 1.2, n = Math.ceil((W * 1.16) / gap) + 1, off = -W * 0.08 + (r % 2) * gap / 2; feet += w * 43 / 30 * (tall ? 0.93 : 0.94);
      for (let i = 0; i < n; i++) { id++; const X = off + i * gap; folk.push({ id, r, f, w, X, Y: feet, frac: clamp((X / W - 0.05) / 0.9 + (hash(id * 1.3) - 0.5) * 0.05, -0.2, 1.2), up: 0, v: 0, name: "empty", arms: false, next: 0, land: 0.10 + hash(id * 2.7) * 0.36 + (1 - f) * 0.10, ph: hash(id * 5.1) * 6.28, tilt: 0 }); } }
  }

  /* ---------- the game ---------- */
  let mode = "guess", t0 = 0, mine = 50, shown = -1, waveAt = -1, waved = false, held = -1e9, called = false;
  function ready(st) { return st.arrive >= 1 && st.leave <= 0; }
  function reveal(now) {
    if (mode !== "guess") return; mode = "count"; t0 = now; mine = Math.round(guess.x); called = false; pct.classList.add("roll");
  }
  function result(now) {
    called = true; const off = Math.abs(mine - TRUE), tier = TIERS.find(t => off <= t[0]); badge.textContent = tier ? tier[1] : `${off} off`; pct.classList.add("done"); pct.classList.toggle("won", !!tier); sub.innerHTML = tier ? `You said ${mine}%. <b>It was ${TRUE}%.</b>` : `You said ${mine}%. <b>It was ${TRUE}%.</b> Try again.`;
    say.textContent = `You said ${mine} percent. It was ${TRUE} percent. ${tier ? tier[1] : off + " off"}.`; for (const p of folk) if (p.name === "coral" || tier) p.v += (tier ? 5.5 : 2.4) * (0.7 + hash(p.id) * 0.6); if (tier) { waveAt = now + 250; confetti(tier[0] === 1 ? 80 : tier[0] === 3 ? 48 : 26); }
  }
  function again() { mode = "guess"; pct.classList.remove("roll", "done", "won"); sub.innerHTML = "It’s Canberra. Now guess <b>what percentage of players knew that</b>."; }
  function confetti(n) { if (reduced) return; const cols = ["#e6c067", "#94a4d8", "#eba08c", "#8d6f93"]; for (let i = 0; i < n; i++) { const c = document.createElement("i"); c.className = "hu-cf"; c.style.cssText = `left:${Math.random() * 100}%;background:${cols[i % 4]};--x:${(Math.random() - 0.5) * 160}px;--r:${(Math.random() * 3 - 1.5).toFixed(2)}turn;animation-duration:${(1.3 + Math.random() * 1.2).toFixed(2)}s;animation-delay:${(Math.random() * 0.35).toFixed(2)}s`; el.appendChild(c); setTimeout(() => c.remove(), 3000); } }
  area.addEventListener("click", e => { const now = performance.now(); if (mode === "guess") { if (J.pointer.type === "touch") { guess.to = clamp((e.clientX / W - 0.05) / 0.9) * 100; guess.set(guess.to); } reveal(now); } else if (called) again(); });
  area.addEventListener("keydown", e => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key], now = performance.now(); if (d) { e.preventDefault(); if (mode !== "guess") again(); held = now + 6e4; guess.to = clamp(Math.round(guess.to) + d * (e.shiftKey ? 10 : 1), 0, 100); } else if (e.key === "Enter" || e.key === " ") { e.preventDefault(); mode === "guess" ? reveal(now) : again(); } });
  area.addEventListener("blur", () => held = -1e9);
  $(".hu-up").addEventListener("click", () => J.go(0));

  function frame(dt, now) {
    const st = step(); if (!st.on || !folk.length) return;
    const t = now / 1000, aim = J.aim(t, 0.8), q = reduced ? 1 : st.arrive, p = J.pointer, own = st.leave > 0 && p.type === "mouse" && p.moves > 0, spot = st.leave > 0 && !own ? J.ember : null, mx = own ? p.x : spot ? spot.x : (aim.u + 1) / 2 * W, my = own ? p.y : spot ? spot.y : (aim.v + 1) / 2 * H;      // the last light is always under your cursor
    if (reduced) el.style.opacity = st.arrive; camX.to = reduced ? 0 : aim.u; camY.to = reduced ? 0 : aim.v; camX.step(dt); camY.step(dt);
    // leaving: the lights go out from the furthest seats inwards, until yours is the only one. It becomes the match (worlds/matches.js)
    const L = reduced ? 0 : st.leave, going = L > 0; el.style.zIndex = st.leave > 0 ? 7 : ""; el.style.pointerEvents = st.leave > 0.12 ? "none" : "";
    if (reduced && st.leave) el.style.opacity = 1 - span(st.leave, 0, 0.4);
    light.style.opacity = ease.smooth(span(q, 0.15, 0.6)) * (1 - ease.smooth(span(L, 0.10, 0.46))); light.style.setProperty("--mx", mx.toFixed(0) + "px"); light.style.setProperty("--my", my.toFixed(0) + "px");
    const inn = (a, b) => ease.out(span(q, a, b)); top.style.opacity = span(q, 0.62, 0.8) * (1 - span(L, 0.27, 0.40)); top.style.transform = `translate3d(${(-camX.x * 14 * U).toFixed(1)}px,${(-camY.x * 8 * U + (1 - inn(0.62, 0.9)) * 70).toFixed(1)}px,0)`;
    ask.style.opacity = act.style.opacity = span(q, 0.8, 1) * (1 - span(L, 0.02, 0.14)); ask.style.transform = act.style.transform = `translate3d(${(-camX.x * 8 * U).toFixed(1)}px,${(-camY.x * 5 * U + (1 - inn(0.78, 1)) * 40).toFixed(1)}px,0)`;

    // the guess follows the pointer across the crowd; left alone, it wanders
    if (mode === "guess" && now > held && !going) guess.to = reduced && !aim.real ? 63 : aim.real || p.type !== "touch" ? clamp((mx / W - 0.05) / 0.9) * 100 : clamp(((p.x || W / 2) / W - 0.05) / 0.9) * 100;
    if (!aim.real && mode === "guess" && now > held && !reduced && !going) guess.to = 58 + Math.sin(t * 0.5) * 32;
    reduced ? guess.set(guess.to) : guess.step(dt);
    let count = TRUE; if (mode === "count") { count = reduced ? TRUE : Math.min(TRUE, (now - t0) / 1250 * TRUE); if (count >= TRUE && !called && now - t0 > (reduced ? 0 : 1500)) result(now); if (called && now - t0 > 6800) again(); }
    const n = Math.max(going ? 1 : 0, Math.round((mode === "guess" ? clamp(guess.x, 0, 100) : count) * (1 - ease.smooth(span(L, 0.03, 0.30))))); if (n !== shown) { shown = n; num.textContent = n; pct.classList.toggle("full", n > 99); area.setAttribute("aria-valuenow", n); }
    if (ready(st) && !waved) { waved = true; waveAt = now + 300; } if (st.hold > 0.93 && mode === "guess" && now - waveAt > 5200) waveAt = now;
    const wave = waveAt > 0 && !reduced && !going ? (now - waveAt) / 1700 * 1.3 - 0.15 : -9;       // where a Mexican wave has got to, 0 to 1 across

    ctx.setTransform(Q, 0, 0, Q, 0, 0); ctx.clearRect(0, 0, W, H);
    const reach = Math.max(W, H) * 0.34, g = guess.x / 100, settle = q >= 1;
    const far = Math.hypot(Math.max(mx, W - mx), Math.max(my, H - my)), sink = ease.inOut(span(L, 0.36, 0.80)), ember = span(L, 0.26, 0.40) * (1 - span(L, 0.70, 0.80)) * (0.93 + 0.07 * Math.sin(now / 61) * Math.sin(now / 97));
    if (going) {                                       // the ground they sit on, so no sky shows between the seats
      const b = folk[0], y0 = b.Y - b.w * 0.95 + sink * H * 0.62, a = ease.smooth(span(L, 0.12, 0.46)), gr = ctx.createLinearGradient(0, y0, 0, y0 + b.w * 1.1); gr.addColorStop(0, "rgba(3,10,24,0)"); gr.addColorStop(1, `rgba(3,10,24,${a.toFixed(3)})`); ctx.fillStyle = gr; ctx.fillRect(0, y0, W, H);
    }
    for (const f of folk) {
      // rows slide past each other: the near ones furthest
      const x = f.X - camX.x * (6 + f.f * f.f * 95) * U * (tall ? 0.5 : 1), y = f.Y - camY.x * (2 + f.f * 34) * U + (1 - st.hold) * f.f * 26 * U + sink * H * (0.62 + f.f * 0.14); if (y - f.w * 1.8 > H) continue; if (x < -f.w * 1.5 || x > W + f.w * 0.5) continue;
      const cx = x + f.w / 2, h = f.w * 43 / 30, headY = y - h + f.w * 0.3, dx = cx - mx, dy = headY - my, d = Math.hypot(dx, dy), k = clamp((q - f.land) / 0.30);
      if (k < 1) {                                     // still a flake: soft and white, swaying down to its seat
        if (q <= 0.02) continue; const e = k * k * (3 - 2 * k), fy = headY - (1 - e) * H * (0.75 + f.f * 0.5), sx = cx + Math.sin(e * 7 + f.ph) * (1 - e) * 46 * U, r = (1.6 + f.f * 5) * U + (f.w * 0.3 - (1.6 + f.f * 5) * U) * e; if (fy < -20) continue;
        const a = span(q, 0, 0.12) * (0.25 + 0.6 * f.f + 0.2 * e); ctx.fillStyle = `rgba(${SNOW},${clamp(a, 0, 0.95).toFixed(2)})`; ctx.beginPath(); ctx.arc(sx, fy, r, 0, 6.283); ctx.fill(); continue;
      }
      // what this one is doing
      let name = "empty", arms = false;
      if (mode === "guess") name = f.frac < g ? "you" : "empty"; else { if (f.frac * 100 < count) { name = "coral"; arms = true; } else if (f.frac * 100 < mine) name = "gap"; if (called && pct.classList.contains("won") && Math.abs(mine - TRUE) <= 1) { name = "gold"; arms = true; } }
      const w = f.frac - wave, riding = w > -0.10 && w < 0.03; if (riding) { arms = true; if (mode === "guess") name = name === "you" ? "you" : "coral"; }
      if (settle && (name !== f.name || arms !== f.arms)) { if (!reduced) f.v += name === "empty" ? 1.4 : 3.2; f.name = name; f.arms = arms; } else if (!settle) { f.name = "empty"; f.arms = false; }
      if (riding) f.v += dt * 26; if (!reduced && settle && hash(f.id + Math.floor(t * 1.3)) > 0.996) f.v += 1.1;      // someone is always fidgeting
      f.v += (-90 * f.up - 9 * f.v) * dt; f.up = Math.max(-0.05, f.up + f.v * dt);
      const near = aim.real ? clamp(1 - d / (170 * U)) : 0, lean = clamp(-dx / (W * 0.5), -1, 1) * 0.07 + (near ? Math.sign(dx) * near * 0.16 : 0); f.tilt += ((reduced ? 0 : lean) - f.tilt) * Math.min(1, dt * 7);
      const grown = span(q, f.land + 0.30, f.land + 0.42), lit = 0.30 + 0.24 * f.f + 0.72 * Math.exp(-((d / reach) ** 2)) + (f.name === "coral" || f.name === "gold" ? 0.28 : 0) + (tall ? 0.12 : 0), level = clamp(Math.round(lit * (SH - 1)), 1, SH - 1);
      const s = f.w / 30, lift = f.up * h * 0.55 + near * near * h * 0.16, im = sprite(f.name, f.arms, level), sq = 1 + f.up * 0.10;
      ctx.save(); ctx.translate(cx, y); if (f.tilt) ctx.rotate(f.tilt); if (grown < 1) { ctx.globalAlpha = 1; ctx.beginPath(); ctx.rect(-f.w, -h - 6, f.w * 2, h * (0.44 + 0.02) + (h * 0.56) * grown + 6); ctx.clip(); ctx.translate(0, (1 - grown) * h * 0.12); }
      ctx.translate(0, -lift); ctx.scale(s / sq ** 0.5, s * sq);
      if (!going) ctx.drawImage(im, -21, -48, 42, 48.6);
      else {
        const off = 0.03 + 0.31 * (1 - clamp(d / far)) + hash(f.id * 7.7) * 0.05, left = 1 - span(L, off, off + 0.055), warm = ember * 0.72 * Math.exp(-((d / (Math.min(W, H) * 0.30)) ** 2));
        ctx.drawImage(dark(false), -21, -48, 42, 48.6); if (left > 0) { ctx.globalAlpha = left; ctx.drawImage(im, -21, -48, 42, 48.6); }
        if (warm > 0.02) { ctx.globalAlpha = warm; ctx.drawImage(sprite("gold", false, 4), -21, -48, 42, 48.6); }
      }
      ctx.restore();
    }
    if (going && spot && !spot.lit) {                  // no cursor, as on a phone: the last light is drawn, and warms up just the same
      const a = span(L, 0.16, 0.26), w = span(L, 0.26, 0.38), c = [148 + 107 * w, 164 + 46 * w, 216 - 94 * w].map(Math.round).join(), R = (22 + 26 * w) * U, gl = ctx.createRadialGradient(mx, my, 0, mx, my, R);
      gl.addColorStop(0, `rgba(${c},${(0.62 * a).toFixed(2)})`); gl.addColorStop(0.35, `rgba(${c},${(0.2 * a).toFixed(2)})`); gl.addColorStop(1, `rgba(${c},0)`); ctx.fillStyle = gl; ctx.fillRect(mx - R, my - R, R * 2, R * 2); ctx.fillStyle = `rgba(${c},${a.toFixed(2)})`; ctx.beginPath(); ctx.arc(mx, my, 7 * U, 0, 6.283); ctx.fill();
    }
  }
  J.add({ size, frame });
})();
