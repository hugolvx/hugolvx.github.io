// The way down: a line drops from the London pin, goes under the landscape, and arrives at a station whose dot opens onto the first world.
(() => {
  const J = window.Journey, { clamp, span, ease } = J;
  const cv = document.getElementById("under"), ctx = cv.getContext("2d");
  const main = document.querySelector("main"), shade = document.querySelector(".shade"), root = document.documentElement;
  const pin = document.querySelector(".loc svg");
  const INK = "#2f2d2b", TOP = "#07040b", BLUE = [84, 104, 168], WARM = [255, 220, 166];
  const SINK = 1.62, NEAR = 1.25;                    // how far the camera sinks, and how fast the near ground moves (as in flat.js)
  const DEEP = 0.5 - 1 + SINK * NEAR;                // the station's depth in screen heights: centred on screen when the camera stops
  let W = 0, H = 0, Q = 1, U = 1, flat = null, blank = true, cue = -1, cueNext = 0;
  const hash = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
  const mix = (a, b, k) => a + (b - a) * k;

  // a soft warm light, the same colour as the landscape's fireflies
  const glow = document.createElement("canvas"); glow.width = glow.height = 256;
  { const g = glow.getContext("2d"), r = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    r.addColorStop(0, "rgba(255,226,170,1)"); r.addColorStop(0.12, "rgba(255,205,130,.55)"); r.addColorStop(0.4, "rgba(255,170,90,.14)"); r.addColorStop(1, "rgba(255,160,80,0)");
    g.fillStyle = r; g.fillRect(0, 0, 256, 256); }

  let soil = [], stones = [], roots = [];
  function size() {
    W = J.w; H = J.h; Q = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2200000 / (W * H))); U = clamp(Math.min(W / 1440, H / 900) * 1.15, 0.72, 1.5);
    cv.width = Math.round(W * Q); cv.height = Math.round(H * Q); blank = true;
    // flat bands of earth, like the hills above them, warming towards Unmarked's ink
    soil = [[0.20, "#0e0a11"], [0.52, "#171218"], [0.88, "#211c1f"], [1.24, INK]].map(([d, c], k) => ({ d: d * H, c, k }));
    const n = Math.round(clamp(W / 26, 16, 60));
    stones = Array.from({ length: n }, (_, i) => {
      const y = 0.16 + hash(i + 7) * 1.45, r = (7 + hash(i * 3.1) ** 3 * 46) * U, sides = 6 + Math.floor(hash(i * 5.7) * 3), a0 = hash(i * 2.3) * 6.28;
      return { x: hash(i * 1.7 + 0.4) * W, y: y * H, r, pts: Array.from({ length: sides }, (_, j) => { const a = a0 + j / sides * 6.283, q = r * (0.78 + hash(i * 11 + j) * 0.3); return [Math.cos(a) * q * 1.25, Math.sin(a) * q * 0.82]; }) };
    }).filter(s => Math.abs(s.x - lineX(s.y)) > s.r * 1.3 + 26 * U && Math.hypot(s.x - W / 2, s.y - DEEP * H) > 130 * U);
    roots = Array.from({ length: Math.round(W / 22) }, (_, i) => ({ x: (i + hash(i * 9.1)) * 22, len: H * (0.03 + hash(i * 4.4) ** 2 * 0.24), sway: (hash(i * 6.6) - 0.5) * 60, kids: hash(i * 8.2) > 0.45 }));
  }

  // the line's course in the ground: straight down, across, down, back, down. x for a depth below the surface
  let pinX = 0;
  function bends() {
    const a = pinX, b = clamp(W * 0.5 + Math.min(W * 0.17, H * 0.26), 0, W - 40), d1 = b - a, y1 = 0.24 * H, y2 = 0.94 * H, c = W / 2;
    return [[-9e3, a], [y1, a], [y1 + Math.abs(d1), b], [y2, b], [y2 + Math.abs(b - c), c], [9e3, c]];
  }
  let course = [[-9e3, 0], [9e3, 0]];
  function raw(y) { for (let i = 1; i < course.length; i++) if (y <= course[i][0]) { const [y0, x0] = course[i - 1], [y1, x1] = course[i]; return x0 + (x1 - x0) * (y - y0) / (y1 - y0); } return course.at(-1)[1]; }
  function lineX(y) { let v = 0; const r = 30 * U; for (let i = -3; i <= 3; i++) v += raw(y + i * r / 3); return v / 7; }      // averaging rounds the corners

  function ground(top) {                             // everything under the surface. top: where the surface is on screen
    if (top > H) return;
    ctx.fillStyle = TOP; ctx.fillRect(0, Math.max(0, top + 2), W, H);
    for (const b of soil) {
      const y = top + b.d; if (y > H + 40) break;
      ctx.fillStyle = b.c; ctx.beginPath(); ctx.moveTo(0, H + 2);
      for (let x = 0; x <= W + 12; x += 12) ctx.lineTo(x, y + Math.sin(x * 0.0042 + b.k * 2.1) * 20 * U + Math.sin(x * 0.013 + b.k * 5) * 6 * U);
      ctx.lineTo(W + 12, H + 2); ctx.fill();
    }
  }
  function buried(top, lx, ly, lit) {                // roots and stones only show where the light passes
    const reach = Math.max(260, H * 0.42), near = (x, y) => clamp(1 - Math.hypot(x - lx, y - ly) / reach) ** 1.5 * lit;
    ctx.lineCap = "round";
    if (top > -H * 0.3) for (const r of roots) {
      const a = near(r.x, top + r.len * 0.6); if (a < 0.02) continue;
      ctx.strokeStyle = `rgba(214,164,128,${(a * 0.5).toFixed(3)})`; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(r.x, top); ctx.quadraticCurveTo(r.x + r.sway * 0.1, top + r.len * 0.6, r.x + r.sway, top + r.len);
      if (r.kids) { ctx.moveTo(r.x + r.sway * 0.14, top + r.len * 0.42); ctx.quadraticCurveTo(r.x - r.sway * 0.2, top + r.len * 0.55, r.x - r.sway * 0.5, top + r.len * 0.72); }
      ctx.stroke();
    }
    for (const s of stones) {
      const y = top + s.y; if (y < -s.r * 2 || y > H + s.r * 2) continue;
      const a = near(s.x, y); if (a < 0.015) continue;
      const dx = lx - s.x, dy = ly - y, m = Math.hypot(dx, dy) || 1;
      ctx.beginPath(); s.pts.forEach(([px, py], i) => i ? ctx.lineTo(s.x + px, y + py) : ctx.moveTo(s.x + px, y + py)); ctx.closePath();
      ctx.fillStyle = `rgba(120,98,104,${(a * 0.5).toFixed(3)})`; ctx.fill();
      ctx.beginPath();                               // the faces turned towards the light
      const cx = s.x + dx / m * s.r * 0.28, cy = y + dy / m * s.r * 0.2;
      s.pts.forEach((p, i) => { const q = s.pts[(i + 1) % s.pts.length], f = ((p[0] + q[0]) * dx + (p[1] + q[1]) * dy) / m; if (f < s.r * 0.35) return; ctx.moveTo(s.x + p[0], y + p[1]); ctx.lineTo(s.x + q[0], y + q[1]); ctx.lineTo(cx, cy); ctx.closePath(); });
      ctx.fillStyle = `rgba(255,205,150,${(a * 0.42).toFixed(3)})`; ctx.fill();
    }
  }
  function line(from, to, top, thin) {               // a glowing thread at the pin, a rail in ink by the time it is underground
    const step = 7, full = Math.max(top + H * 0.10, from + H * 0.5);
    const at = y => { const k = clamp((y - from) / (full - from)); return ease.smooth(k); };
    for (const pass of [0, 1]) {
      let y = from, x = lineX(y - top);
      while (y < to) {
        if (y >= full || y > H + 20) {                 // full width from here on, so the rest is one stroke
          ctx.beginPath(); y = Math.max(y, -60); ctx.moveTo(lineX(y - top), y); while (y < Math.min(to, H + 60)) { y = Math.min(to, y + step); ctx.lineTo(lineX(y - top), y); }
          ctx.lineJoin = "round"; ctx.lineWidth = (13 * U + (pass ? 0 : 7 * U)) * thin; ctx.strokeStyle = pass ? `rgb(${BLUE.join()})` : "#1c181b"; ctx.stroke(); break;
        }
        const y2 = Math.min(to, y + step), x2 = lineX(y2 - top), k = at(y), w = mix(1.6, 13 * U, k) * thin;
        if (y2 > -20 && y < H + 20) {
          ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2);
          if (pass) { ctx.lineWidth = w; ctx.strokeStyle = `rgb(${WARM.map((c, i) => Math.round(mix(c, BLUE[i], clamp(k * 1.7)))).join()})`; }
          else { ctx.lineWidth = w + 7 * U * k; ctx.strokeStyle = `rgba(28,24,27,${k.toFixed(2)})`; }
          ctx.stroke();
        }
        y = y2; x = x2;
      }
    }
  }
  const light = (x, y, r, a) => { if (a <= 0) return; ctx.globalCompositeOperation = "lighter"; ctx.globalAlpha = a; ctx.drawImage(glow, x - r, y - r, r * 2, r * 2); ctx.globalAlpha = 1; ctx.globalCompositeOperation = "source-over"; };

  // now and then a firefly lets go of the pin and falls out of sight: the only hint that there is anything below
  function hint(now, box) {
    if (!J.entered || J.reduced) return false;
    if (cue < 0) { if (!cueNext) cueNext = now + 5000; if (now > cueNext) cue = now; return false; }
    const e = (now - cue) / 1000, x = box.left + box.width / 2, y0 = box.bottom, y = y0 + 40 * e + 210 * e * e;
    if (y > H + 40) { cue = -1; cueNext = now + 11000; return false; }
    const tail = Math.min(y - y0, 30 + 150 * e), g = ctx.createLinearGradient(0, y - tail, 0, y);
    g.addColorStop(0, "rgba(255,214,150,0)"); g.addColorStop(1, "rgba(255,224,170,.75)");
    ctx.strokeStyle = g; ctx.lineWidth = 1.6; ctx.lineCap = "round"; ctx.beginPath(); ctx.moveTo(x, y - tail); ctx.lineTo(x, y); ctx.stroke();
    light(x, y, 22, 0.9);
    return true;
  }

  function clear() { if (!blank) { ctx.clearRect(0, 0, W, H); blank = true; } }
  function frame(dt, now) {
    const s = J.s, a = clamp(s / J.AT.sink), lift = SINK * (a + 0.22 * a * (1 - a)), q = span(s, J.AT.open, J.AT.inside);
    if (J.reduced) {                                 // no travelling: the first world fades in over the still landscape
      const k = ease.smooth(span(s, 0.5, 1.3)); main.style.opacity = 1 - ease.smooth(span(s, 0.1, 0.7)); J.cover = k; if (s < J.AT.end) J.setWorld(k > 0.5 ? "unmarked" : "home"); return;
    }
    // the landscape sleeps once the ground has covered it
    if (flat) { flat.lift = Math.min(lift, 1.2); if (lift > 1.15) flat.stop(); else if (J.entered && !flat.running) flat.start(); }
    const up = lift * H * 0.86;
    main.style.transform = up ? `translate3d(0,${-up.toFixed(1)}px,0)` : "none"; main.style.opacity = lift > 1.1 ? 0 : 1; main.style.pointerEvents = lift > 0.6 ? "none" : "";
    shade.style.opacity = 1 - clamp(lift * 1.2);
    if (s < J.AT.end) J.setWorld(q > 0.62 ? "unmarked" : "home");
    if (q >= 1) { clear(); cv.style.visibility = "hidden"; J.cover = 1; return; }
    ctx.setTransform(Q, 0, 0, Q, 0, 0);
    const box = pin.getBoundingClientRect(); if (!lift || !pinX) { pinX = box.left + box.width / 2; course = bends(); }
    if (s < 0.004) { J.cover = 0; clear(); if (hint(now, box)) blank = false; cv.style.visibility = blank ? "hidden" : ""; return; }      // nothing to draw on the opening screen
    cv.style.visibility = ""; ctx.clearRect(0, 0, W, H); blank = false;
    cue = -1; cueNext = now + 9000;

    const top = H - NEAR * lift * H, sy = top + DEEP * H, sx = W / 2, covered = top < -4;
    const from = box.bottom, lead = mix(from, H * 0.66, ease.out(clamp(s / 0.3))), head = Math.min(lead, sy), hx = lineX(head - top);
    ground(top);
    const lit = ease.smooth(span(H - top, 0, H * 0.3)) * (1 - span(q, 0, 0.35));
    if (lit > 0) { light(hx, head, H * 0.62, 0.34 * lit); buried(top, hx, head, lit); }
    line(from, head, top, 1);
    const near = clamp(1 - (sy - lead) / (H * 0.5));
    const flick = 0.92 + 0.08 * Math.sin(now / 70);
    if (q < 0.4) light(hx, head, (34 + 16 * lit) * U * flick, 1 - span(sy - head, 24 * U, 0));

    // the station: a dot of paper, the size and outline of the game's, with the logo's dashed ring turning round it
    if (sy < H + 160) {
      const big = Math.hypot(W, H) / 2 + 30, pop = ease.out(clamp(near * 1.2)), r0 = 17 * U * (1 + 0.25 * near), r = r0 + (big - r0) * q ** 2.7;
      const spin = now / 1500 + q * 2.4;
      if (r < big) {
        ctx.save(); ctx.translate(sx, sy); ctx.rotate(spin);
        const R = r * 1.0 + (17 + 60 * q) * U * pop, arc = 6.2832 * R / 24;
        ctx.setLineDash([arc * 0.55, arc * 0.45]); ctx.lineWidth = (4.5 + 16 * q) * U; ctx.strokeStyle = "#e6c067"; ctx.globalAlpha = pop; ctx.beginPath(); ctx.arc(0, 0, R, 0, 6.2832); ctx.stroke();
        ctx.restore();
      }
      if (covered) { ctx.globalCompositeOperation = "destination-out"; ctx.fillStyle = "#000"; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.2832); ctx.fill(); ctx.globalCompositeOperation = "source-over"; }
      else { ctx.fillStyle = "#eee8dc"; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.2832); ctx.fill(); }
      ctx.lineWidth = (4 + 12 * q) * U; ctx.strokeStyle = "#1a1719"; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.2832); ctx.stroke();
      J.door = { x: sx, y: sy, r };
    }
    J.cover = covered && sy < H + 60 ? 0.5 : 0;      // 0.5: the world behind is needed, but only the door shows it
  }
  window.Descent = { bind(f) { flat = f; } };
  J.add({ size, frame });
})();
