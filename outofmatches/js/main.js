// Ties everything together: which scene is showing, the pointer, the papers and the loading.
import { paper } from './papers.js'
const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), $ = s => document.querySelector(s), root = document.documentElement, stage = $('#stage'), hand = $('#hand'), hint = $('#hint'), wait = $('#wait'), desk = $('#desk'), sheet = $('#paper')
const calm = matchMedia('(prefers-reduced-motion: reduce)'), sleep = ms => new Promise(r => setTimeout(r, ms))
const M = { x: 0, y: .25, sign: null, wipe: false, moved: false, busy: false }          // where you are pointing, -1 to 1
let eng, mod, A, C, now = null, name = '', going = null, touch = matchMedia('(hover: none)').matches, inside = false, down = null, travelled = 0, handAt = null, handBig = 1, focusSign = null, back = null
let ahead; const small = Math.min(innerWidth, innerHeight) < 620, scenes = {}
const PAGES = ['home', 'arctic', 'stories', 'sources', 'map', 'about'], OLD = { 'arctic-chapters': 'map', 'arctic-sources': 'sources', 'arctic-about': 'about' }
let kept = null          // where you are, for the rare place that won't let a page change its own address
const route = () => { const h = (kept ?? location.hash).slice(1), a = (OLD[h] || h).split('-'); return PAGES.includes(a[0]) ? { scene: a[0], paper: a[1] || '' } : { scene: 'home', paper: '' } }
function to(h) { kept = null; if (location.hash === h) return; try { location.hash = h } catch { } if (location.hash !== h) { kept = h; follow() } }
const within = (p, ms) => Promise.race([p, sleep(ms)])          // some graphics drivers never say they have finished getting ready
const TITLES = { home: 'Out of Matches', arctic: '2 Men Survived 27 Months Alone in the Arctic | Out of Matches', stories: 'Stories | Out of Matches', sources: 'Sources | Out of Matches', map: 'Chapters: 27 Months in the Arctic | Out of Matches', about: 'About us | Out of Matches' }
const WAITS = { home: 'striking a match...', arctic: 'walking to the hut...', stories: 'opening the matchboxes...', sources: 'finding the papers...', map: 'unrolling the map...', about: 'gathering firewood...' }

// ---------- the papers ----------
function read(p) {
  const q = p && C && paper(p, C); if (!q) { if (!desk.hidden) { desk.hidden = true; root.classList.remove('reading'); (back?.isConnected ? back : document.body).focus?.({ preventScroll: true }); if (!back?.matches?.(':focus-visible')) back?.blur?.(); back = null } return }
  back ||= document.activeElement; sheet.className = q[1] || ''; sheet.innerHTML = '<i class="pin"></i>' + q[0]; desk.hidden = false; $('#scroll').scrollTop = 0; root.classList.add('reading'); sheet.focus({ preventScroll: true }); M.sign = null
}
const close = () => { if (desk.hidden) return; const h = '#' + route().scene; if (!opened || kept !== null) return to(h); history.back(); setTimeout(() => { if (!desk.hidden) to(h) }, 500) }
let opened = false, leaving = 0, dragged = false
desk.addEventListener('click', e => { if (e.target.id === 'scroll' || e.target.closest('.board')) close() })
addEventListener('keydown', e => {
  if (desk.hidden) return; if (e.key === 'Escape') return close()
  if (e.key === 'Tab') { const f = [...desk.querySelectorAll('a,button')], i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus() } }
})

// ---------- moving between scenes ----------
async function load(n) {
  return scenes[n] ||= (async () => { A ||= mod.shared(small, () => { }); const a = await A; a.C = C; return mod.make(n, a, eng, small, innerWidth / innerHeight) })().catch(e => { delete scenes[n]; throw e })
}
/** the real links that lie on top of the things in the picture */
function lay(n, s) {
  if (links[n]) return; const nav = document.createElement('nav'); nav.id = n; nav.setAttribute('aria-label', TITLES[n].split(' | ')[0]); links[n] = s.links.map(l => { const a = document.createElement(l.run ? 'button' : 'a'); a.dataset.sign = l.k; a.textContent = l.text; if (l.run) { a.type = 'button'; a.addEventListener('click', () => l.run()) } else if (l.out) { a.href = l.out; a.target = '_blank'; a.rel = 'noopener' } else a.href = l.href; nav.append(a); wire(a); return a }); hint.before(nav)
}
async function go(n) {
  if (going === n || (!going && name === n)) return; going = n; M.sign = null; hint.classList.remove('on')
  const first = !now; if (!first) { try { now.leave() } catch (e) { console.warn(e) } if (!calm.matches) await sleep(now.match && !now.burn ? 300 : 60); root.classList.add('night'); await sleep(calm.matches ? 0 : 320) }
  const slow = setTimeout(() => { wait.textContent = WAITS[n]; wait.classList.add('on') }, first ? 500 : 700)
  try {
    const s = await load(n).catch(e => { console.warn('Trying once more:', e); return load(n) }); if (going !== n) return clearTimeout(slow); lay(n, s)
    await s.size(innerWidth, innerHeight); M.moved = false; travelled = 0; if (!inside || touch) [M.x, M.y] = s.start || [0, .25]; for (const m of Object.values(s.men)) m.root.visible = true; s.enter(calm.matches); s.tick(.016, M, calm.matches); await within(eng.r.compileAsync?.(s.scene, s.cam).catch(() => { }), 5000); if (going !== n) return clearTimeout(slow)
    now = s; name = n; going = null; frame(performance.now(), true); clearTimeout(slow); wait.classList.remove('on'); root.classList.remove(...PAGES, 'night', 'match', 'finger'); root.classList.add(n, 'live', s.pointer || (n === 'home' ? 'match' : 'finger'))
    document.title = TITLES[n]; startHint()
    // fetch the pages you can reach from here while you look around
    clearTimeout(ahead); ahead = setTimeout(async () => { for (const q of { home: ['stories', 'sources', 'about'], stories: ['arctic'], arctic: ['map'] }[n] || []) { if (name !== n || going) return; await load(q).catch(() => { }) } }, 2600)
  } catch (err) { clearTimeout(slow); flat(err) }
}
function flat(why) { console.warn('Showing the still picture instead:', why); const n = route().scene; now = null; going = null; name = ''; root.className = 'js flat ' + (n === 'home' || n === 'arctic' ? n : n === 'map' ? 'arctic' : 'home'); wait.classList.remove('on') }
async function follow() { const r = route(); if (root.classList.contains('flat')) { const plain = r.scene === 'home' || r.scene === 'arctic'; root.className = 'js flat ' + (plain ? r.scene : r.scene === 'map' ? 'arctic' : 'home'); read(r.paper || (plain ? '' : r.scene === 'map' ? 'chapters' : r.scene)) } else { if (r.scene !== name) { read(''); await go(r.scene) } if (route().paper === r.paper) read(r.paper) } }
addEventListener('hashchange', () => { kept = null; follow() })
document.addEventListener('click', e => {
  const a = e.target.closest('a'); if (!a || !desk.hidden && !desk.contains(a)) return; if (dragged) { e.preventDefault(); return } const h = a.getAttribute('href'); opened = /^#\w+-/.test(h) && desk.hidden
  if (e.metaKey || e.ctrlKey || e.shiftKey) return; if (leaving) return e.preventDefault()
  if (now && !going && a.dataset.sign && h !== '#' + name && now.press) { const ms = calm.matches ? 0 : now.press(a.dataset.sign, touch); if (ms < 0) return e.preventDefault(); if (ms > 0 && a.target !== '_blank') { e.preventDefault(); leaving = 1; setTimeout(() => { leaving = 0; to(h) }, ms); return } }
  if (/^#/.test(h) && a.target !== '_blank') { e.preventDefault(); to(h) }
})

// ---------- pointing ----------
const links = { home: [...document.querySelectorAll('#home a')], arctic: [...document.querySelectorAll('#arctic a')] }
function point(e) {
  if (e.pointerType === 'mouse' && matchMedia('(hover: none)').matches) return
  touch = e.pointerType === 'touch'; inside = true; if (e.target === hand) return; const lift = touch && now?.match && now.pointer !== 'finger' ? 46 : 0, x = e.clientX / innerWidth * 2 - 1, y = 1 - (e.clientY - lift) / innerHeight * 2; travelled += Math.hypot(x - M.x, y - M.y); M.x = x; M.y = y; handAt = [e.clientX, e.clientY]; focusSign = null
  if (travelled > .05) M.moved = true; const a = e.target.closest?.('nav [data-sign]'); M.sign = a && desk.hidden && !(drag?.on && now?.scroll) ? a.dataset.sign : null
  // dragging a page along: the wall of sources, or swiping through the chapters on a phone
  if (drag && now?.scroll && desk.hidden) { const dy = (e.clientY - drag.y) / innerHeight; if (!drag.on && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 9) { drag.on = true; dragged = true } if (drag.on) { now.scroll(dy, false, 0); const dt = Math.max(8, e.timeStamp - drag.t); drag.v = drag.v * .6 + dy / dt * 1000 * .4; drag.t = e.timeStamp } drag.y = e.clientY }
}
let drag = null
addEventListener('pointermove', point, { passive: true })
addEventListener('pointerdown', e => { dragged = false; drag = null; point(e); if (desk.hidden) drag = { x0: e.clientX, y0: e.clientY, y: e.clientY, t: e.timeStamp, v: 0 }; down = [e.clientX, e.clientY]; M.wipe = true; M.busy = true; handBig = .88 })
addEventListener('pointerup', e => { if (drag?.on && now?.scroll) now.scroll(e.timeStamp - drag.t > 90 ? 0 : drag.v, true, (e.clientX - drag.x0) / innerWidth); drag = null; if (e.target.closest?.('nav [data-sign]')) touch && setTimeout(() => { if (touch) M.sign = null }, 500); M.busy = false; handBig = 1; if (touch) M.wipe = false })
addEventListener('pointercancel', () => { drag = null; M.busy = false; handBig = 1; if (touch) { M.wipe = false; M.sign = null } })
addEventListener('wheel', e => { if (now?.scroll && desk.hidden) now.scroll(-clamp(e.deltaY * (e.deltaMode ? 30 : 1), -160, 160) / innerHeight * .9) }, { passive: true })
addEventListener('keydown', e => { if (!desk.hidden || !now?.scroll) return; const d = { ArrowDown: .25, ArrowUp: -.25, PageDown: .8, PageUp: -.8, End: 99, Home: -99 }[e.key]; if (d) now.scroll(-d); if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') now.scroll(0, true, e.key === 'ArrowRight' ? -1 : 1) })
document.addEventListener('pointerleave', () => { if (!touch) { inside = false; M.sign = null } })
stage.addEventListener('click', e => {
  if (!now || (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9)) return; const nx = e.clientX / innerWidth * 2 - 1, ny = 1 - e.clientY / innerHeight * 2, h = now.hit(nx, ny)
  if (h === 'E') now.men.E.react('jump'); else if (h === 'I') now.men.I.react('laugh'); else if (h?.userData) h.userData.j = 1; else if (now.match && !h) now.match.flare()
})
function wire(a) { a.addEventListener('focus', () => { if (a.matches(':focus-visible')) { focusSign = a; M.sign = a.dataset.sign; now?.show?.(M.sign) } }); a.addEventListener('blur', () => { if (focusSign === a) { focusSign = null; M.sign = null } }); a.draggable = false }
for (const a of [...links.home, ...links.arctic]) wire(a)
$('#rub').addEventListener('click', () => { if (name === 'arctic') { now.clear(); now.intro = 0; M.moved = false } })
addEventListener('contextmenu', e => { if (e.target === stage) e.preventDefault() })

// ---------- the handwritten hint on the home page ----------
let hintOn = 0, drift = 0, hintAt = 0; const seen = { get: k => { try { return sessionStorage.getItem(k) } catch { } }, set: k => { try { sessionStorage.setItem(k, 1) } catch { } } }
const HINTS = { home: () => touch ? 'drag the match around,\nthen tap a board to burn it' : 'you’re holding the match,\nclick a board to burn it', sources: () => touch ? 'swipe up,\ntap a paper' : 'scroll down for more,\nclick a paper to open it' }
function startHint() { drift = name === 'home' && !seen.get('lit') ? 1 : 0; hintOn = 0; if (!now.match || !(HINTS[name] ? !seen.get('lit' + name) : now.tip !== undefined)) return; hintOn = 1; travelled = 0; const n = name; hint.textContent = now.tip ?? HINTS[n](); setTimeout(() => { if (hintOn && name === n) hint.classList.add('on') }, 900) }
function placeHint() {
  if (!hintOn) return; const over = now.tip !== undefined ? !now.tip : travelled > (touch ? 1.6 : 2.6) || M.sign; if (over || !desk.hidden || !HINTS[name] && now.tip === undefined) { hintOn = 0; hint.classList.remove('on'); seen.set('lit'); seen.set('lit' + name); return }
  if (now.tip && hint.textContent !== now.tip) hint.textContent = now.tip; const w = hint.offsetWidth, h = hint.offsetHeight; let x, y
  if (now.tipAt) { const q = now.tipAt; x = (q[0] + q[2]) / 2 - w / 2; y = q[1] - h - (small ? 14 : 34) } else if (now.hintAt) { x = now.hintAt[0] * innerWidth - w / 2; y = now.hintAt[1] * innerHeight - h / 2 } else { const p = now.match.g.position.clone().project(now.cam), px = (p.x + 1) / 2 * innerWidth, py = (1 - p.y) / 2 * innerHeight, up = innerHeight * (small ? .10 : .17), side = py - up - h < 10; x = side && !small ? px + (px < innerWidth / 2 ? 44 : -w - 44) : px - w / 2; y = side ? (small ? py + 90 : Math.max(12, py - h / 2)) : py - up - h }
  hint.style.transform = `translate(${Math.round(Math.max(12, Math.min(innerWidth - w - 12, x)))}px,${Math.round(y)}px)`
}

// ---------- every frame ----------
let last = 0
function frame(t, once) {
  const ms = t - last; last = t; const s = now; if (!s || document.hidden || (going && !once)) return; const dt = Math.min(.05, Math.max(.001, ms / 1000)), still = calm.matches
  const fr = focusSign && s.match && s.pointer !== 'finger' && s.rect(M.sign); if (fr) { const r = fr; M.x += ((r[0] + r[2]) / innerWidth - 1 - M.x) * .2; M.y += (1 - (r[1] + r[3]) / innerHeight - M.y) * .2 }
  else if (drift && name === 'home' && !M.moved && !still && !inside) { const q = t / 1000; M.x = .42 * Math.sin(q * .62); M.y = .26 + .10 * Math.sin(q * 1.1 + 1) }
  if (!once) eng.pace(ms); if (!touch) M.wipe = desk.hidden && inside
  s.tick(dt, M, still); eng.r.render(s.scene, s.cam)
  for (const a of links[name]) { const r = s.rect(a.dataset.sign); if (a.hidden !== !r) a.hidden = !r; if (!r) continue; const W = r[2] - r[0], H = r[3] - r[1], pad = Math.max(0, (touch ? 44 : 30) - H) / 2; a.style.transform = `translate(${r[0].toFixed(1)}px,${(r[1] - pad).toFixed(1)}px)`; a.style.width = W.toFixed(1) + 'px'; a.style.height = (H + pad * 2).toFixed(1) + 'px' }
  point2(s); placeHint()
}
function point2(s) {
  // some pages are pointed at with a finger, the dark ones with the match. It never changes on one page (papers laid over a page are always read with the finger)
  const finger = root.classList.contains('finger'); let at = null, k = handBig; if (s.ghost && desk.hidden) at = [(s.ghost[0] + 1) / 2 * innerWidth, (1 - s.ghost[1]) / 2 * innerHeight]
  else if (focusSign && desk.hidden && finger) { const r = s.rect(focusSign.dataset.sign); if (r) at = [r[0] + (r[2] - r[0]) * .8, r[1] + (r[3] - r[1]) * .72] }
  else if (inside && handAt && !touch && (finger || !desk.hidden)) at = handAt
  else if (touch && finger && M.busy && handAt && desk.hidden && !M.sign) at = handAt
  hand.classList.toggle('on', !!at); if (at) hand.style.transform = `translate(${(at[0] - 100 * .294).toFixed(1)}px,${(at[1] - 100 * .137).toFixed(1)}px) scale(${k})`
}
function loop(t) { requestAnimationFrame(loop); if (now && root.classList.contains('live')) frame(t); else last = t }
let rs; addEventListener('resize', () => { if (!eng) return; eng.size(innerWidth, innerHeight); now?.size(innerWidth, innerHeight); clearTimeout(rs); rs = setTimeout(() => { eng.size(innerWidth, innerHeight); now?.size(innerWidth, innerHeight) }, 250) })
stage.addEventListener('webglcontextlost', e => { e.preventDefault(); flat('the graphics were taken away') })

// ---------- start ----------
;(async () => {
  try { C = await (await fetch('content.json')).json(); const y = C.stories.find(q => q.id === 'arctic').youtubeUrl; if (y) { const w = $('[data-sign=watch]'); w.href = y; w.target = '_blank'; w.rel = 'noopener' } } catch (e) { console.warn(e) }
  try {
    const [e, a] = await Promise.all([import('./engine.js'), import('./assets.js')]); mod = a; eng = new e.Engine(stage, small); eng.size(innerWidth, innerHeight)
  } catch (e) { flat(e); return follow() }
  requestAnimationFrame(loop); follow()
})()
