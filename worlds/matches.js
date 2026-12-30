// Out of Matches: the project's own 3D home page, borrowed whole. You hold the match; click a board and it burns, then takes you there.
(() => {
  const J = window.Journey, { clamp, span, ease, reduced } = J, el = document.getElementById("matches"), step = J.stage(el, "matches"), BASE = "outofmatches/";
  const BOARDS = [["stories", "Stories"], ["sources", "Sources"], ["about", "About us"]];
  el.innerHTML = `<canvas aria-hidden="true"></canvas><h2 class="sr" id="om-title">Out of Matches</h2>
    <div class="om-hit">${BOARDS.map(([k, label]) => `<a data-k="${k}" href="/${BASE}#${k}" draggable="false">Out of Matches: ${label}</a>`).join("")}</div>
    <div class="om-foot"><p>True survival stories, told in 3D.</p><a class="om-go" href="/${BASE}">Come in</a><button class="om-up" type="button">Back to the top</button></div>`;
  const $ = s => el.querySelector(s), cv = $("canvas"), hit = $(".om-hit"), links = [...hit.children], foot = $(".om-foot");
  let W = 0, H = 0, state = "", eng = null, home = null, base = null, target = null, lit = false, going = 0, finger = null, focus = null, was = false;
  const M = { x: 0, y: 0.25, sign: null };

  // Unpacking a 3D scene is heavy, so each step waits for a quiet moment, and what has to go to the graphics card goes a little at a time.
  const beat = () => J.s > 13.4 ? null : new Promise(requestAnimationFrame);      // already here, by a link or a dot: nothing to keep smooth, so no waiting
  async function calm() { let still = 0, last = J.raw; while (J.s < 11.7 && still < 14) { await beat(); still = Math.abs(J.raw - J.s) < 0.003 && Math.abs(J.raw - last) < 0.0006 ? still + 1 : 0; last = J.raw; } }
  // Downloading costs the page nothing, so the files are fetched well ahead, one after another, and only unpacked later.
  let sent = false, turn = 1, dim = 1, bright = 1, seen = 0; const yaw = {};
  // the strike is heard only if the visitor already has the music playing, and sits under it
  let struck = 0, sound = null;
  function strike(now) {
    const song = document.getElementById("audio"); if (!song || song.paused || song.muted || !song.volume || document.body.classList.contains("fx-off") || now - struck < 8000) return;
    struck = now; sound ||= new Audio("worlds/match-strike.mp3"); sound.volume = Math.min(1, song.volume * 0.6); sound.currentTime = 0; sound.play().catch(() => {});
  }
  async function fetchAhead() {
    sent = true; if (navigator.connection?.saveData) return; const s = Math.min(W, H) < 620 ? "-s" : "";
    for (const f of [`manE${s}.txt`, `manI${s}.txt`, "home.txt", `manE-c${s}.webp`, `manE-n${s}.webp`, `manI-c${s}.webp`, `manI-n${s}.webp`, `home-c${s}.webp`, "home-n.webp", "home-l.webp", "ground-l.webp", `home-bg${s}.webp`, "snow-n.webp"]) { if (state) return; try { await (await fetch(BASE + "assets/3d/" + f, { priority: "low" })).arrayBuffer(); } catch { return; } }
  }
  // One picture to the graphics card: unpacked away from the page, then large ones in strips, so no single frame carries all of it.
  async function send(t) {
    const im = t.image, gl = eng.r.getContext(), S = 256; if (!(im instanceof HTMLImageElement)) { eng.r.initTexture(t); return; }
    let file; try { file = await (await fetch(im.currentSrc || im.src)).blob(); } catch { eng.r.initTexture(t); return; }
    const raw = { premultiplyAlpha: "none", colorSpaceConversion: "none" }, w = im.naturalWidth, h = im.naturalHeight;
    try {
      if (w * h < 3e6 || t.colorSpace !== "srgb") { t.image = await createImageBitmap(file, raw); t.needsUpdate = true; eng.r.initTexture(t); return; }
      const strips = await Promise.all(Array.from({ length: Math.ceil(h / S) }, (_, k) => createImageBitmap(file, 0, k * S, w, Math.min(S, h - k * S), raw)));
      t.isDataTexture = true; t.image = { data: null, width: w, height: h }; t.needsUpdate = true; t.source.dataReady = false; eng.r.initTexture(t); t.source.dataReady = true;      // room for it, empty
      const own = eng.r.properties.get(t).__webglTexture;
      for (let k = 0; k <= strips.length; k++) {
        gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, own); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
        if (k < strips.length) { gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, k * S, gl.RGBA, gl.UNSIGNED_BYTE, strips[k]); strips[k].close(); } else gl.generateMipmap(gl.TEXTURE_2D);
        eng.r.resetState(); await beat();
      }
    } catch { t.isDataTexture = false; t.image = im; t.needsUpdate = true; eng.r.initTexture(t); }
  }
  async function warm(scene, cam) {
    const seen = new Set, pics = [], parts = []; scene.traverse(o => { if ((o.isMesh || o.isPoints) && o.visible) parts.push(o); for (const m of [o.material].flat()) if (m && !seen.has(m)) { seen.add(m); for (const v of [...Object.values(m), ...Object.values(m.uniforms || {}).map(u => u?.value)]) if (v?.isTexture && !pics.includes(v)) pics.push(v); } });
    for (const t of pics) { await send(t); await beat(); }
    await Promise.race([eng.r.compileAsync(scene, cam).catch(() => {}), new Promise(r => setTimeout(r, 4000))]); await beat();
    for (const o of parts) o.visible = false;
    try { let load = 0; for (const o of parts) { o.visible = true; load += (o.geometry.index || o.geometry.attributes.position).count; if (load > 60000) { load = 0; eng.r.render(scene, cam); await beat(); } } } finally { for (const o of parts) o.visible = true; }
  }
  async function load() {
    state = "loading";
    try {
      await calm();
      const at = f => new URL(BASE + "js/" + f, document.baseURI).href, small = Math.min(W, H) < 620, [E, A] = await Promise.all([import(at("engine.js")), import(at("assets.js"))]);
      A.from(BASE); await calm(); eng = new E.Engine(cv, small); const kit = await A.shared(small, () => {}); await calm(); home = await A.make("home", kit, eng, small);
      cv.addEventListener("webglcontextlost", e => { e.preventDefault(); fail("the graphics were taken away"); });
      home.enter(); home.match.want = 0; fit(); home.tick(0.016, M, true);
      await calm(); await warm(home.scene, home.cam);
      eng.r.render(home.scene, home.cam); for (const m of ["E", "I"]) yaw[m] = home.pose[m].yaw; bright = eng.r.toneMappingExposure; state = "ready"; el.classList.add("ready");
    } catch (e) { fail(e.message); }
  }
  // without 3D there is still the picture, and the way in
  function fail(why) { console.warn("Out of Matches scene:", why); state = "failed"; el.classList.remove("ready"); }
  function fit() { eng.size(W, H); home.size(W, H); for (const v of [home.base, home.target]) v.x += home.tall ? 0.09 : 0.06; base = home.base.clone(); target = home.target.clone(); }      // a little to the left, clear of the dots
  function size() { W = J.w; H = J.h; if (W && home && state !== "failed") fit(); }

  /* ---------- pointing: the match is where you are ---------- */
  const to = (x, y) => { M.x = clamp(x / W * 2 - 1, -1, 1); M.y = clamp(1 - y / H * 2, -1, 1); };
  const touch = e => { if (e.pointerType !== "mouse") { finger = performance.now(); to(e.clientX, e.clientY - 40); } };      // held a little above the fingertip, so you can see it
  el.addEventListener("pointerdown", touch, { passive: true }); el.addEventListener("pointermove", touch, { passive: true });
  addEventListener("pointermove", e => { if (J.world === "matches") document.body.classList.toggle("om-ember", !!e.target.closest?.("a, button, input, .music") && !hit.contains(e.target)); }, { passive: true });
  hit.addEventListener("click", e => {
    if (!home || state !== "ready") return; const a = e.target.closest("a");
    if (!a) { const h = home.hit(e.clientX / W * 2 - 1, 1 - e.clientY / H * 2); if (h === "E") home.men.E.react("jump"); else if (h === "I") home.men.I.react("laugh"); else if (h?.userData) h.userData.j = 1; else home.match.flare(); return; }
    if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); if (going) return;
    M.sign = a.dataset.k; going = setTimeout(() => { going = 0; location.href = a.href; }, reduced ? 0 : home.press(a.dataset.k));
  });
  for (const a of links) { a.addEventListener("focus", () => { if (a.matches(":focus-visible")) focus = a; }); a.addEventListener("blur", () => { if (focus === a) focus = null; }); }
  addEventListener("pageshow", e => { if (e.persisted && home) { going = 0; home.enter(); lit = true; } });      // back again: new boards
  $(".om-up").addEventListener("click", () => J.go(0));

  function frame(dt, now) {
    if (J.s > 5.8 && !sent && !state) fetchAhead(); if (J.s > 8 && !state && W) load(); if (J.s > 10.2) el.classList.add("near");
    const st = step(); if (!st.on) { if (was && home) { home.match.want = 0; home.match.on = 0; lit = false; document.body.classList.remove("om-ember", "om-spark"); } was = false; return; } was = true;
    const q = reduced ? 1 : st.arrive, inn = ease.out(span(q, 0.84, 1));
    el.style.opacity = 1; el.style.setProperty("--in", reduced ? span(st.arrive, 0.45, 0.95).toFixed(3) : 1); el.style.setProperty("--still", ease.smooth(span(st.arrive, 0.5, 0.9)).toFixed(3));                                   // Hunch's crowd is in front of it, and uncovers it
    document.body.classList.toggle("om-spark", !reduced && q > 0.27 && !lit && (q < 0.99 || state !== "ready"));
    foot.style.opacity = reduced ? span(st.arrive, 0.6, 1) : inn; foot.style.translate = `0 ${((1 - inn) * 30).toFixed(1)}px`;
    // with no cursor to follow, Hunch lights its last seat where the match is going to be
    { const p = J.pointer, a = J.aim(now / 1000, 0.42), held = finger && now - finger < 5000, u = held ? M.x : a.u - 0.12, v = held ? M.y : 0.2 - a.v * 0.5; J.ember = p.type === "mouse" && p.moves ? null : { x: (u + 1) / 2 * W, y: (1 - v) / 2 * H, lit }; }
    if (state !== "ready") return;
    // behind the crowd's heads, you come down out of the snowy sky to the two men
    const up = (1 - ease.smooth(span(q, 0.06, 0.94))) * 2.1; home.base.copy(base); home.target.copy(target); home.base.z += up; home.target.z += up * 1.35;
    if (q > 0.73 && !lit) { lit = true; home.match.on = 0; home.match.at = null; home.match.want = 1; if (!reduced) { home.match.flare(); strike(now); } } else if (q < 0.67 && lit && !going) { lit = false; home.match.out(); }
    const p = J.pointer, aim = J.aim(now / 1000, 0.42);
    if (focus) { const r = home.rect(focus.dataset.k); to((r[0] + r[2]) / 2, (r[1] + r[3]) / 2); M.sign = focus.dataset.k; }
    else if (finger && now - finger < 5000) M.sign = going ? M.sign : null;
    else if (p.type === "mouse" && p.moves) { to(p.x, p.y); if (!going) { const a = document.body.classList.contains("om-ember") ? null : links.find(a => a.matches(":hover")); M.sign = a ? a.dataset.k : null; } }
    else { M.x = reduced ? 0.1 : aim.u - 0.12; M.y = 0.2 - (reduced ? 0 : aim.v * 0.5); if (!going) M.sign = null; }
    if (!lit) M.sign = null;
    // cold, dark and alone, their backs to you, until the match catches: then the night lifts a little and two faces turn to it
    const k = lit ? 0 : 1; turn = reduced ? 0 : turn + (k - turn) * (1 - Math.exp(-dt * (lit ? 3.4 : 2))); dim = reduced ? 0 : dim + (k - dim) * (1 - Math.exp(-dt * (lit ? 5 : 3)));
    for (const m of ["E", "I"]) home.pose[m].yaw = yaw[m] + turn * (m === "E" ? 165 : -165);
    eng.r.toneMappingExposure = bright * (1 - 0.6 * dim); home.match.light.shadow.autoUpdate = lit || home.match.on > 0.01;      // no light, no shadows to draw
    home.tick(dt, M, reduced); home.match.g.visible = lit || home.match.on > 0.02; eng.r.render(home.scene, home.cam); if (++seen > 60) eng.pace(dt * 1000);
    for (const a of links) { const r = home.rect(a.dataset.k), h = r[3] - r[1], pad = Math.max(0, (p.type === "touch" ? 44 : 30) - h) / 2; a.style.transform = `translate(${r[0].toFixed(1)}px,${(r[1] - pad).toFixed(1)}px)`; a.style.width = (r[2] - r[0]).toFixed(1) + "px"; a.style.height = (h + pad * 2).toFixed(1) + "px"; }
  }
  J.add({ size, frame });
})();
