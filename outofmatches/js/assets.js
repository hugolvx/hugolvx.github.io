// Fetches everything a scene needs. Phones get the half-size pictures (names ending in -s).
import * as T from './vendor/three.js'
import { fetchModel, tex } from './model.js'
import { Man } from './man.js'
import { props } from './props.js'
let D = 'assets/3d/'; export const from = folder => { D = folder + 'assets/3d/' }          // for a page that borrows a scene from another folder
const json = u => fetch(D + u).then(r => { if (!r.ok) throw Error(u); return r.json() })
export async function shared(small, tick) {
  const s = small ? '-s' : '', w = p => p.then(v => (tick(), v)), [E, I, e, i, ec, en, ic, inn, snowN, scales] = await Promise.all([w(fetchModel(D + `manE${s}.txt`)), w(fetchModel(D + `manI${s}.txt`)), json('manE.json'), json('manI.json'), w(tex(D + `manE-c${s}.webp`)), w(tex(D + `manE-n${s}.webp`, { srgb: 0 })), w(tex(D + `manI-c${s}.webp`)), w(tex(D + `manI-n${s}.webp`, { srgb: 0 })), w(tex(D + 'snow-n.webp', { srgb: 0, repeat: 1 })), json('scales.json')])
  const M = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: .6, ...o }), flat = { white: M('#f1e8d8', { roughness: .32, emissive: '#6d7f98', emissiveIntensity: .05 }), black: M('#0d0807', { roughness: .16 }), glint: new T.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), brass: M('#c39443', { roughness: .38, metalness: .35 }), peak: M('#15110f', { roughness: .38 }), mouth: M('#2a0d0c'), tongue: M('#b8544c'), ice: M('#dbe8f2', { roughness: .4 }) }
  const skin = (map, n) => new T.MeshStandardMaterial({ map, normalMap: n, normalScale: new T.Vector2(1.25, 1.25), roughness: .84 }), dens = small ? .55 : 1
  return { men: { E: new Man('E', E, e, { ...flat, cloth: skin(ec, en) }, dens), I: new Man('I', I, i, { ...flat, cloth: skin(ic, inn) }, dens) }, snowN, scales }
}
export async function homeSet(A, small, tick) {
  const s = small ? '-s' : '', w = p => p.then(v => (tick(), v)), [home, homeInfo, homeC, homeN, homeL, groundL, homeBg] = await Promise.all([w(fetchModel(D + 'home.txt')), json('home.json'), w(tex(D + `home-c${s}.webp`)), w(tex(D + 'home-n.webp', { srgb: 0 })), w(tex(D + 'home-l.webp')), w(tex(D + 'ground-l.webp')), w(tex(D + `home-bg${s}.webp`))])
  return Object.assign(A, { home, homeInfo, homeC, homeN, homeL, groundL, homeBg })
}
export async function arcticSet(A, small, kind, tick) {
  const s = small ? '-s' : '', w = p => p.then(v => (tick(), v)), D2 = {}; A.hut = k => D2[k] ||= Promise.all([w(fetchModel(D + `hut${k}.txt`)), json(`hut${k}.json`), w(tex(D + `hut${k}${s}.webp`, { aniso: 8 }))]).then(([model, info, map]) => ({ model, info, map, scale: A.scales['hut' + k] }))
  const [outBg, frost] = await Promise.all([w(tex(D + `out-bg${s}.webp`)), w(tex(D + 'frost.webp', { srgb: 0, repeat: 1 })), A.hut(kind), ...['Anton', '"Caveat Brush"'].map(f => document.fonts.load(`40px ${f}`))]); return Object.assign(A, { outBg, frost })
}
const once = {}, set = (n, small, big = 1) => once[n] ||= Promise.all([fetchModel(D + n + '.txt'), tex(D + `${n}-c${small ? '-s' : ''}.webp`, { aniso: 8 }), n === 'map' ? null : tex(D + n + '-n.webp', { srgb: 0 }), n === 'wall' ? null : tex(D + n + '-l.webp')]).then(([m, c, nn, l]) => ({ [n]: m, [n + 'C']: c, [n + 'N']: nn, [n + 'L']: l })).catch(e => { delete once[n]; throw e })
/** builds one of the pages by name */
export async function make(n, A, eng, small, aspect) {
  if (n === 'home') { const [m] = await Promise.all([import('./home.js'), homeSet(A, small, () => { })]); return new m.Home(A, eng) }
  if (n === 'arctic') { const [m] = await Promise.all([import('./arctic.js'), arcticSet(A, small, aspect < 1 ? 'P' : 'L', () => { })]), s = A.C.stories.find(q => q.id === 'arctic'); return new m.Arctic(A, eng, { title: s.window, length: s.length }) }
  const P = props().then(p => { A.P = p })
  if (n === 'stories') { const [m, s] = await Promise.all([import('./stories.js'), set('table', small), Promise.all(['A', 'B', 'C'].map(k => tex(D + `label${k}.webp`, { aniso: 8 }))).then(t => { A.labels = { A: t[0], B: t[1], C: t[2] } }), P]); Object.assign(A, s); return new m.Stories(A, eng) }
  if (n === 'sources') { const [m, s] = await Promise.all([import('./sources.js'), set('wall', small), P]); Object.assign(A, s); return new m.Sources(A, eng) }
  if (n === 'map') { const [m, s, r] = await Promise.all([import('./map.js'), set('map', small), json('map.json'), P]); Object.assign(A, s, { route: r }); return new m.Chapters(A, eng) }
  const [m, s, bg] = await Promise.all([import('./about.js'), set('camp', small), tex(D + `home-bg${small ? '-s' : ''}.webp`), P]); Object.assign(A, s, { homeBg2: bg }); return new m.About(A, eng)
}
