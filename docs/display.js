// 遊戲畫面：流程、鏡頭、分割畫面、分數。大螢幕（party.html）和手機單人版（index.html）共用。規則在 game.js，場景在 world.js，會動的東西在 show.js
import * as THREE from 'three'
import { makeWorld, V, C, G, U, part, merge, propMat } from './world.js'
import { loadCast, Body, CAST } from './body.js'
import { loadBeasts, BEAST, fur } from './beast.js'
import { KIT, loadKit, loadSkin } from './kit.js'
import { Lens } from './lens.js'
import { loadPhoto, use, warm, LAYERS } from './photo.js'
import { waterMaps } from './land.js'
import { Gags } from './gags.js'
import { RiderView, Items, Happening, Drops, Aim, Kicks, Prey, Hug, shape } from './show.js'
import * as game from './game.js'
import { frame, spotAt, add, sub, mix, unit, cross, clamp, smooth, sectionAt, surpriseLook, mergeAt, curlAt, onWall, WORLDS, HUB } from './tracks.js'
import { wake, play, flow } from './sound.js'
import { makeSelect } from './select.js'
const { sin, cos, abs, min, max, exp, PI, random, floor, ceil, round } = Math, $ = id => document.getElementById(id), { POSES, STARTS, POINTS, COLORS, SUPPLY, EVENTS, SPEED, SHOUT, ARMS, TOP } = game
const SOLO = document.body.dataset.mode === 'solo', WEAK = !!document.body.dataset.weak, MAX = 4, STEP = 1 / 60, KEY = 'keyboard', BOTS = ['小浪', '阿滑', '波波', '泡泡', '噗通', '啪啦']
const el = (tag, cls, parent, text) => { const e = document.createElement(tag); e.className = cls; if (text !== undefined) e.textContent = text; parent?.append(e); return e }
const face = look => { const i = max(0, CAST.findIndex(c => c.id === look)), e = document.createElement('span'); e.className = 'face'; e.style.backgroundPosition = `${i % 5 * 25}% ${(i / 5 | 0) * 50}%`; return e }

// ───────── 繪圖：場景畫完後交給 lens.js 處理 ─────────
const renderer = new THREE.WebGLRenderer({ canvas: document.querySelector('canvas'), antialias: false, powerPreference: 'high-performance' }); renderer.autoClear = false; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.info.autoReset = false; renderer.debug.checkShaderErrors = location.hostname === 'localhost' // 檢查要等顯示卡回報，手機上很慢，只在開發時開
const lens = new Lens(renderer)
const CLASSIC = new URLSearchParams(location.search).has('classic') // 網址加 ?classic 玩舊版三關；平常是亂鬥水道一場定勝負

// ───────── 狀態 ─────────
const players = new Map(), held = {}
let dressed, baked, kit, made = 0, stageShow, phase = 'load', clock = 0, W, world, views = [], riderViews = [], items, gear, shows = [], drops, kicks, order = [], people = [], stages = [], stage = 0, last = [], cast, podium, best = 1, endAt = Infinity
const show = (...ids) => [SOLO ? 'map' : 'lobby', 'score', 'final', 'intro', 'map'].forEach(k => $(k).hidden = !ids.includes(k)) // 單人版的選角畫面由 pad.js 管
const go = p => { phase = p; clock = 0 }

function receive(m) {
  const known = players.get(m.id), open = ['load', 'lobby', 'final'].includes(phase)
  if (!known && (players.size >= MAX || !open)) return
  const used = new Set([...players.values()].filter(p => p.id !== m.id).map(p => p.look)), free = l => !used.has(l) && CAST.some(c => c.id === l)
  const look = open ? [m.look, known?.look, ...CAST.map(c => c.id)].find(l => l && free(l)) : known.look
  players.set(m.id, { ...m, look, start: STARTS[m.start] ? m.start : 'stand', pose: m.pose === 'auto' || POSES[m.pose] ? m.pose : 'sit', seen: performance.now() })
}
const allReady = () => players.size && [...players.values()].every(p => p.ready)
function unready() { for (const p of players.values()) p.ready = false }

const crew = () => game.racers([...players.values()].filter(p => p.name).length) // 幾個人比賽，也就是幾條水道
/** 換關：清掉舊場景，建新的 */
function load(id, seed) {
  for (const v of riderViews) v.dispose(); for (const s of shows) s.dispose(); items?.dispose(); gear?.dispose(); gear = null; kicks?.dispose(); world?.dispose(); riderViews = []; shows = []
  W = game.makeStage(id, seed, deck.splice(0, 2), crew(), stage); cine = null; const cuts = W.events.filter(e => e.a).flatMap(e => W.T.lanes.map((_, k) => ({ k, a: e.a, b: e.b, e }))) // 事件會落在哪條水道要等真人到了才知道，每條都先切好
  world = makeWorld(W.T, renderer, cuts); drops = new Drops(world.scene, SOLO ? 2200 : 4200); items = new Items(W, world.scene); items.splash = (F, k) => drops.splash(F.p, [0, 3, 0], k); kicks = new Kicks(W, world.scene); if (W.gags) gear = new Gags(W, world.scene, cast, drops)
  stageShow = e => { const h = new Happening(world, W, e, drops, cast), i = cuts.findIndex(c => c.e === e && c.k === e.k); h.k = e.k; if (i >= 0) h.onBreak = () => { play('boom'); for (const m of world.broken[i]) { m.userData.gone = true; m.visible = false } }; return h }; shows = W.events.map(stageShow)
  // 太陽的影子：跟著玩家的清晰影子；三、四人分割時只留整座山的那張
  { const s = world.sun.shadow, w = SOLO ? 13 : 24; s.mapSize.setScalar(WEAK ? 768 : SOLO ? 1280 : 2048); s.bias = -.0004; s.normalBias = .04; Object.assign(s.camera, { left: -w, right: w, top: w, bottom: -w, near: 1, far: 420 }); s.camera.updateProjectionMatrix(); renderer.shadowMap.enabled = world.sun.castShadow = true }
  U.wake.value.forEach(w => w.set(-9, 0, 0, 0)); { const g = world.L.grade, m = lens.m; m.last.uniforms.dark.value.set(...g.dark); m.last.uniforms.light.value.set(...g.light); m.last.uniforms.vivid.value = g.vivid; m.eye.uniforms.key.value = g.key; m.ray.uniforms.power.value = world.look === 'ocean' ? .5 : .3; lens.fresh = true }
  // 選手、水豚、瞄準圈的著色器也先編譯好，留著不丟，開跑時才不會卡住
  if (!kit) { kit = new THREE.Group(); new RiderView(cast, kit, { look: CAST[0].id }, drops, items); new Aim(kit); new Prey(kit); new Hug(kit) }
  dress()
}
const nap = ms => new Promise(f => setTimeout(f, ms))
/** 著色器在背後編譯，好了才開始畫。手機編譯一支要一兩秒，直接畫會整個畫面卡死 */
async function heat(scene, cam) {
  const list = new Map(); for (const s of [scene, lens.kit]) s.traverse(o => o.material && list.set([o.material.uuid, o.type, !!o.isInstancedMesh, !!o.instanceColor, o.receiveShadow].join(), [o, s]))
  let a = performance.now(); for (const [o, s] of list.values()) { const was = renderer.getRenderTarget(); renderer.setRenderTarget(lens.scene); renderer.compile(o, cam, s); renderer.setRenderTarget(was); if (performance.now() - a > 24) { await nap(0); a = performance.now() } } // 一次送太多也會卡，分批送
  for (const all = renderer.info.programs; ; await nap(50)) { const n = all.filter(p => p.isReady()).length; if (phase === 'load') made = max(made, 60 + 40 * n / all.length); if (n === all.length) return }
}
function dress(again) { const here = world; dressed = null; here.scene.add(kit); const bake = heat(here.scene, tour).then(() => { if (world === here) baked = here; kit.removeFromParent() }); Promise.all([use(here.look, renderer, again), bake]).then(() => { if (world === here) here.light(); dressed = here }).catch(() => setTimeout(() => world === here && dress(true), 3000)) } // 網路斷了就隔三秒再試
// 手機切去別的 App，系統可能把顯示卡清空：回來時把畫出來的貼圖重畫一次
renderer.domElement.addEventListener('webglcontextrestored', () => { lens.fresh = true; if (world) waterMaps(renderer, true), dress(true) })
function startRace() {
  clips = new Map(); takes = []
  const real = [...players.entries()].filter(([, p]) => p.name), used = new Set(real.map(([, p]) => p.look)), spare = CAST.map(c => c.id).filter(c => !used.has(c)).sort(() => random() - .5), names = [...BOTS].sort(() => random() - .5)
  people = Array.from({ length: crew() }, (_, i) => real[i] ? { id: real[i][0], name: real[i][1].name, look: real[i][1].look, points: 0, stats: {} } : { id: 'bot' + i, name: names[i], look: spare[i], bot: true, skill: .3 + random() * .5, points: 0, stats: {} })
  stage = 0; startStage()
}
function startStage() {
  let seed = 1 + floor(random() * 90000); if (stages[stage] === 'surprise') while (stages.includes(surpriseLook(seed))) seed++ // 驚喜關換一個前兩關沒出現的場景
  if (stage || W?.used || (W.T.seats?.length ?? W.T.n) !== people.length) load(stages[stage], seed); W.used = true; unready(); $('views').replaceChildren(); $('map').replaceChildren()
  const line = [...people].sort((a, b) => a.points - b.points || random() - .5), S = Object.keys(STARTS)
  W.riders = line.map((p, i) => game.makeRider(p.id, p.name, p.bot ? S[floor(random() * S.length)] : players.get(p.id)?.start, i, { look: p.look, bot: p.bot, skill: p.skill, ...game.seat(W, i) }))
  riderViews = W.riders.map(r => new RiderView(cast, world.scene, r, drops, items)); order = W.riders; items.people(cast, CAST.map(c => c.id).filter(c => c !== 'grandpa' && !people.some(p => p.look === c)).sort(() => random() - .5), SOLO ? 3 : 4); slowed = null
  const humans = W.riders.filter(r => !r.bot); views = humans.map(r => ({ r, rv: riderViews.find(v => v.r === r), cam: new THREE.PerspectiveCamera(70, 1, .15, 5200), off: null, up: V(0, 1, 0), look: null, shake: 0, wet: 0, seen: 0, toast: 0, aim: new Aim(world.scene), prey: new Prey(world.scene), hug: new Hug(world.scene) }))
  const T = W.T, x2 = stages[stage] === 'surprise'; $('introTop').textContent = `${stages.length > 1 ? `${stage + 1}／${stages.length}` : '寬水道大亂鬥'}${x2 ? '　分數加倍' : ''}`; $('introName').textContent = T.name
  if (views[0] && baked === world) { // 趁現在先畫一次起點，倒數才不會因為編譯材質而頓住
    for (const v of riderViews) v.update(W, 0, 0); chase(views[0], 0); world.range(0, 250); items.range(0); const h = views[0].hug; h.g.visible = true; lens.begin(0); renderer.render(world.scene, views[0].cam); h.hide(); renderer.setRenderTarget(null); views[0].off = views[0].look = null // 抱水豚的畫面也先畫一次
  }
  go('intro'); endAt = Infinity; show('intro'); if (WORLDS[stages[stage + 1]] && stages[stage + 1] !== 'surprise') warm(WORLDS[stages[stage + 1]].look || stages[stage + 1])
}
function finishStage() {
  for (let n = 0; n < 4800 && !humans().length && W.riders.some(r => !r.time); n++) game.tick(W, inputOf, STEP) // 真人到了就結束；電腦選手在背後跑完，成績才算得出來
  const mul = stages[stage] === 'surprise' ? 2 : 1; order = game.ranking(W.riders)
  order.forEach((r, i) => { const p = people.find(q => q.id === r.id); r.gain = POINTS[i] * mul; p.points += r.gain; for (const [k, v] of Object.entries(r.stats)) if (k !== 'lanes') p.stats[k] = k === 'top' ? max(p.stats[k] || 0, v) : (p.stats[k] || 0) + v })
  $('scoreTitle').textContent = stages.length > 1 ? `${order[0].name} 贏了第 ${stage + 1} 關！` : `${order[0].name} 第一名！`
  $('scoreRows').replaceChildren(...order.map((r, i) => { const li = el('li', ''), p = people.find(q => q.id === r.id); li.append(`${i + 1}`, face(r.look), el('b', '', null, r.name), el('span', '', null, r.time ? (r.time / SPEED).toFixed(2) + ' 秒' : '未完賽'), el('em', '', null, `+${r.gain}`), el('em', '', null, `共 ${p.points}`)); return li }))
  const L = W.T.lanes, mean = L.reduce((a, l) => a + l.flow, 0) / L.length; $('lanes').replaceChildren(...L.map((l, k) => { const d = el('div', ''); d.style.background = COLORS[k][1]; const pct = round((l.flow / mean - 1) * 100); d.append(`${round(l.length)} m`, el('small', '', null, `流速 ${pct >= 0 ? '+' : ''}${pct}%`), el('small', '', null, l.slip > .66 ? '很滑' : l.slip > .33 ? '有點滑' : '好控制')); return d }))
  $('lanes').hidden = $('lanes').previousElementSibling.hidden = !!W.gags // 亂鬥水道大家滑同一條，沒有長短可比，改列傳送門把誰送去哪
  const fooled = W.riders.filter(r => r.stats.fooled); $('lies').textContent = fooled.length ? `被假通知騙到：${fooled.map(r => r.name).join('、')}` : (W.log || []).map(l => `${W.riders.find(r => r.id === l.id).name}→${game.WARPS[l.to].name}`).join('　')
  for (const v of views) v.aim.show(false); unready(); go('score'); show('score'); play('win'); $('views').replaceChildren()
}
function finale() {
  const top = [...people].sort((a, b) => b.points - a.points); order = top; $('finalTitle').textContent = `總冠軍：${top[0].name}`
  $('finalRows').replaceChildren(...top.map((p, i) => { const li = el('li', ''); li.append(`${i + 1}`, face(p.look), el('b', '', null, p.name), el('em', '', null, `${p.points} 分`)); return li }))
  replay(top); $('awards').replaceChildren(...game.awards(people).slice(0, 5).map(a => { const li = el('li', ''), p = people.find(q => q.id === a.id); li.append(face(p.look), el('b', '', null, `${a.name}・${p.name}`), el('span', '', null, `${a.why}（${a.value}）`)); return li }))
  // 頒獎台
  const S = new THREE.Scene(), L = world.L; S.environment = world.scene.environment; { const sky = world.dome.clone(); sky.position.set(0, 0, 0); S.add(sky) } const sun = new THREE.DirectionalLight(L.sun[0], 4.6), m = propMat(), box = []; sun.position.set(-7, 9, 8); sun.castShadow = true; sun.shadow.mapSize.setScalar(1536); sun.shadow.normalBias = .03; Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 8, bottom: -6, far: 40 }); S.add(sun); U.sunDir.value.copy(sun.position).normalize(); lens.fresh = true
  top.slice(0, 3).forEach((p, i) => { const x = [0, -2.1, 2.1][i], h = [1.7, 1.1, .7][i]; box.push(part(G.tube(1, .95, h, 48), '#e4ded2', 0, { p: [x, h / 2, 0] }), part(G.ring(.98, .07, 10, 60), ['#e8b64a', '#c9d1d8', '#b8794a'][i], 4, { p: [x, h, 0], r: [PI / 2, 0, 0] })) }); for (let i = -30; i < 31; i++) box.push(part(G.box(.6, .22, 13), ['#8f7355', '#9c8062', '#85694c'][(i + 30) % 3], 3, { p: [i * .63, -.11, -1] })); { const deck = new THREE.Mesh(merge(box), m); deck.castShadow = deck.receiveShadow = true; S.add(deck) }
  podium = { S, bodies: top.map((p, i) => { const b = new Body(cast, p.look); b.root.position.set(...(i < 3 ? [[0, 1.7, 0], [-2.1, 1.1, 0], [2.1, .7, 0]][i] : [(i - 4) * 1.9, 0, -2.6])); b.root.rotation.y = PI; S.add(b.root); b.phase = random() * 6; return b }), cam: new THREE.PerspectiveCamera(36, 1, .3, 5200), drops: new Drops(S, 900) }; { const p = podium; heat(S, p.cam).then(() => p.ok = true) }
  for (const v of riderViews) v.dispose(); riderViews = []; unready(); go('final'); show('final'); play('win'); prepare()
}
/** 大廳時先把下一場的第一關建好，開始時才不會等 */
function prepare() { deck = ['octopus', ...Object.keys(EVENTS).filter(k => k !== 'octopus').sort(() => random() - .5)]; stages = CLASSIC ? game.plan(random, last) : ['chaos']; last = stages.slice(0, 2) }

// ───────── 版面與 HUD ─────────
const layout = i => { const n = views.length; return n < 2 ? [0, 0, 1, 1] : n === 2 ? [i / 2, 0, .5, 1] : [i % 2 / 2, (i >> 1) / 2, .5, .5] }
function buildHud() {
  $('map').style.cssText = views.length > 2 ? 'top:calc(50% - 4px);bottom:auto' : views.length > 1 ? 'top:2.4vh;bottom:auto' : ''
  $('views').className = 'views' + views.length; $('views').replaceChildren(); $('map').replaceChildren(); views.forEach((v, i) => { const box = el('div', 'view', $('views')), [x, y, w, h] = layout(i); Object.assign(box.style, { left: x * 100 + '%', top: y * 100 + '%', width: w * 100 + '%', height: h * 100 + '%' }); const who = el('div', 'who'); who.append(face(v.r.look), v.r.name); v.hud = { rank: el('div', 'rank', box), kmh: null, toast: el('div', 'toast', box), bar: null }; { const a = v.hud.arm = el('div', 'arm', box); a.icon = el('i', 'ico', a); a.balls = el('em', '', a); a.pips = el('span', '', a); for (let n = 1; n <= TOP; n++) el('b', '', a.pips) } box.append(who); v.hud.kmh = el('div', 'kmh', box); v.hud.bar = el('i', '', el('div', 'stam', box)) })
  for (const r of W.riders) { r.dot = face(r.look); $('map').append(r.dot) }
}
function hud(v) {
  const r = v.r, h = v.hud, t = W.t, rank = order.indexOf(r) + 1 || 1, put = (e, s) => { if (e.textContent !== s) e.textContent = s }; if (h.last !== rank) { h.last = rank; h.rank.replaceChildren(`${rank}`, el('small', '', null, ` /${W.riders.length}`)) }
  put(h.kmh, `${round(r.v * 3.6 * SPEED)}`); h.kmh.classList.toggle('hot', r.v >= game.FLY); h.bar.style.width = (r.launch ? r.power * 100 : r.stam) + '%'; h.bar.parentNode.classList.toggle('power', !!r.launch && phase === 'countdown'); h.bar.parentNode.classList.toggle('full', !!r.launch && r.power > .85); h.bar.parentNode.classList.toggle('dash', r.dash)
  { const a = h.arm, key = `${r.arm}/${r.balls}/${r.xp}`; if (a.key !== key) { const up = r.arm > (a.was || 1), down = r.arm < (a.was || 1); a.key = key; a.was = r.arm; a.icon.className = 'ico ' + ARMS[r.arm].id; put(a.balls, '●'.repeat(r.balls)); a.style.setProperty('--x', r.xp * 360 + 'deg'); [...a.pips.children].forEach((b, i) => b.classList.toggle('on', i < r.arm)); if (up || down) { a.classList.remove('up', 'down'); void a.offsetWidth; a.classList.add(up ? 'up' : 'down') } } }
  if (r.events !== v.seen) { v.seen = r.events; if (SHOUT[r.buzz]) { put(h.toast, SHOUT[r.buzz]); v.toast = t + .8 } if (r.buzz === 'hit' || r.buzz === 'boom') v.shake = 1; if (r.buzz === 'bump') { v.shake = .3 + .7 * r.shove.hard; if (views.length < 2) stop = .05 + .05 * r.shove.hard } if (['rush', 'boost', 'perfect', 'rage', 'trick', 'jet'].includes(r.buzz)) v.punch = 1; if (r.buzz === 'pump') v.shake = .15 + r.power * .35; if (r.buzz !== 'warn') play(r.buzz, r.buzz === 'bump' ? r.shove.hard : r.power) }
  if (r.k < HUB && !r.time) for (const u of world.gates[r.k]) if (v.at < u && r.u >= u && r.u - v.at < 9) play('whoosh', clamp((r.v - 20) / 25, 0, 1)); v.at = r.u // 穿過拱門：咻一聲
  if (r.note && r.note !== v.note) { v.note = r.note; put(h.toast, r.note.text); v.toast = t + 1.3; v.shake = .6 } // 飛出場、傳送門去哪、被沖走
  if (r.time) { put(h.toast, `第 ${rank} 名！${(r.time / SPEED).toFixed(2)} 秒`); v.toast = 1e9 } h.toast.style.opacity = v.toast > t ? 1 : 0;
}

// ───────── 鏡頭 ─────────
function chase(v, dt) {
  if (v.r.land && v.r.land !== v.land) { v.land = v.r.land; const k = (v.r.slam || 5) / 10; v.shake = max(v.shake, min(1.2, k * .7)); v.wet = min(1, max(v.wet, k)); if (k > .45) play('splash') } // 落水：鏡頭震一下、濺上水珠
  const r = v.r, S = v.rv.S || game.spot(W, r), T = W.T, P = S.p, tall = v.cam.aspect < 1 ? 1.12 : .96, leg = r.carry?.kind === 'leg' && game.legOf(W, r.carry.e), free = r.hop || r.carry || r.sea || r.u < 9, c = r.hop || r.carry || r.sea || r.time ? 0 : curlAt(T, r.k, r.u), tube = c > .11, hug = !!r.capy && !r.time && !r.sea, surf = r.surf > W.t ? 1 : 0, grown = v.rv.size - 1, rapid = smooth((r.v - 24) / 20); let eye, look, up
  if (leg) { const q = (r.u - r.carry.e.a) / game.LEG, A = game.legSpot(leg, q - .1), B = game.legSpot(leg, q + .2), m = max(0, 1 - q / .1), n = max(0, (q - .8) / .2); eye = add(add(A.p, A.f, -6 * m * tall), A.n, 3.9 * tall); look = add(add(B.p, B.f, 10 * n), B.n, .4); up = unit(mix(A.n, [0, 1, 0], .5)) }
  else if (free) { const ufo = r.carry?.kind === 'ufo'; eye = add(add(P, S.f, (ufo ? -10 : -6.9) * tall), S.n, ufo ? 1.6 : 3.4); look = add(add(P, S.f, 9), S.n, ufo ? 3.4 : .6); up = S.n } else { const ua = max(0, r.u - (4.9 - .9 * rapid + surf * 3) * tall * (1 + grown * .6)), ub = r.u + 9, hub = r.k === HUB, A = onWall(frame(T, r.k, ua), r.x * (hub ? 1 : .8), 0, hub ? curlAt(T, HUB, ua) : 0), B = onWall(frame(T, r.k, ub), r.x * (hub ? .94 : .7), 0, hub ? curlAt(T, HUB, ub) : 0); eye = add(A.p, A.n, (2.55 - .5 * rapid + surf * 2.5 + grown * 2) * tall + r.y * .5); look = add(B.p, B.n, -.55 + r.y * .2 + grown); up = unit(mix(A.n, B.n, .35)) }
  // 大迴圈裡前方彎得很急：視線最多偏離選手約 17 度，選手才不會跑出畫面
  if (!r.time) { const me = unit(sub(add(P, S.n, .9), eye)), to = unit(sub(look, eye)), a = Math.acos(clamp(me[0] * to[0] + me[1] * to[1] + me[2] * to[2], -1, 1)); if (a > .3) look = add(eye, unit(mix(me, to, .3 / a)), 12) }
  // 直立的手機畫面很窄：左右最多偏一點點，人才不會跑到邊邊
  if (tall > 1 && !r.time) { const me = unit(sub(add(P, S.n, .9), eye)), to = unit(sub(look, eye)), side = unit(cross(to, up)), dx = me[0] * side[0] + me[1] * side[1] + me[2] * side[2]; if (abs(dx) > .1) look = add(eye, add(to, side, dx - .1 * Math.sign(dx)), 12) }
  if (r.time) { const Q = T.pool, a = .35 + r.after * .12, goal = game.poolAt(T, r.slot); eye = add(add(add(goal, Q.fwd, cos(a) * 7), Q.right, sin(a) * 7), [0, 1, 0], 2.1); look = add(P, [0, 1, 0], .5 + 1.2 * (1 - S.q)); up = [0, 1, 0]; if (!v.done) v.off = v.look = null } v.done = !!r.time // 終點：鏡頭在池子對面，看人飛過來
  const wait = r.launch?.at === null; if (wait) { const lie = r.start === 'lie' ? 1 : 0, a = .42 + 2.1 * (1 - smooth((phase === 'countdown' ? clock : 0) / 1.9)), M = game.padAt(T, r.k, (v.lie = (v.lie ?? lie) + (lie - (v.lie ?? lie)) * min(1, dt * 7)) * .7 + .4, 1.25 - v.lie * .8, r.x); eye = add(add(add(M.p, S.f, -cos(a) * 4.5), S.r, sin(a) * 4.15), [0, 1, 0], .5 + .9 * cos(a * .7) ** 2 + v.lie * (.9 + .5 * max(0, a - 1.2))); look = M.p; up = [0, 1, 0] } // 起點：從正面繞到背後
  // 平常都從背後看。進隧道、騎水上摩托車、抱水豚時，鏡頭裝到頭上變第一人稱
  const jet = r.gear?.type === 'jet' && !leg && !r.sea && !r.time && !r.carry, own = jet || tube || hug, low = own && !jet; v.rv.own = own; v.rv.tall = tall > 1; if (v.own !== own) { v.own = own; v.off = v.look = null }
  v.part = hug ? 1.33 : low ? 1 : -9 // 鏡頭退到身後一點，才看得到腳和前面的風景。坐著只畫腿，站著或騎車只畫車和板子，不會被自己的背擋住
  if (hug) { eye = add(add(P, S.f, -.12), S.n, .98); look = add(add(P, S.f, 9), S.n, .7); up = S.n }
  else if (tube) { // 隧道：人在牆上轉到哪，地平線就跟著轉到哪
    const u = r.u + 13, B = frame(T, r.k, u), cb = curlAt(T, r.k, u), W1 = onWall(B, cb ? r.x * c / cb : 0, .8, cb), mid = add(B.p, B.n, cb ? 1 / cb * .8 : 1.2); eye = add(add(P, S.f, -1.15), S.n, Math.min(1.42, .62 / c + .1)); look = mix(W1.p, mid, .5); up = S.n
  } else if (own) { eye = add(add(P, S.f, low ? -1.05 : -.95), S.n, low ? 1.5 : 1.95); look = add(add(P, S.f, 9), S.n, -.3); if (!free) { const B = frame(T, r.k, r.u + 11); look = mix(look, add(add(B.p, B.r, r.x * .7), B.n, .5), .45) } up = S.n }
  const off = sub(eye, P), to = sub(look, P); v.off ??= off; v.look ??= to; const k = 1 - exp(-dt * (hug || wait || r.time ? 60 : own ? 24 : free ? 7 : 15)); v.off = mix(v.off, off, k); v.look = mix(v.look, to, k); v.up.lerp(V(...up), 1 - exp(-dt * 13)).normalize(); v.shake *= exp(-dt * 6); v.wet *= exp(-dt * 2); if (v.wet < .05) v.wet = 0
  const q = add(P, v.off), fast = clamp((r.v - 24) / 22, 0, 1), t = W.t, buzz = r.air || r.carry || r.time ? 0 : fast * fast * .018, j = v.shake * .24 + buzz; v.punch = (v.punch || 0) * exp(-dt * 2.2); v.cam.position.set(q[0] + sin(t * 71) * j, q[1] + sin(t * 83 + 1) * j, q[2] + sin(t * 67 + 2) * j); v.cam.up.copy(v.up); v.cam.lookAt(...add(P, v.look)); v.cam.rotateZ(hug ? 0 : -(r.steer || 0) * (own ? .1 : .045)); const fov = hug ? (tall > 1 ? 66 : 50) : tube ? (tall > 1 ? 86 : 78) + fast * 8 : own ? (tall > 1 ? 76 : 68) + min(8, max(0, r.v - 10) * .25) : 62 + 27 * clamp((r.v - 14) / 30, 0, 1) + v.punch * 9; v.cam.fov += ((r.time || wait ? 58 : fov) - v.cam.fov) * min(1, dt * 7)
  v.hug.pose(v.cam, r, W.t); if (hug) v.cam.fov = fov
  if (hug) return [0, 0, 0, max(v.wet, .55 - (W.t - r.capy.t) * .4)]
  return [r.time ? 0 : fast * (own ? .035 : .06) + v.punch * .05, r.time ? 0 : clamp((r.v - 30) / 24 + v.punch * .4, 0, .8), r.stun > t ? 1 : 0, v.wet]
}
/** 打中人的慢動作：鏡頭繞到兩個人前面，打飛的話跟著飛出去的人 */
function brawl(v) {
  const { s, t } = slowed, T = W.T, of = id => riderViews.find(q => q.r.id === id), a = of(s.by), b = of(s.to), A = a.S, B = b.S, k = smooth(t / SLOMO()), c = curlAt(T, (s.kind === 'ball' ? b : a).r.k, (s.kind === 'ball' ? b : a).r.u), up = [0, 1, 0]; let eye, look, n = A.n
  const spot = (r, S, far, x, y) => { if (r.hop || r.sea || r.carry) return add(add(add(S.p, S.f, far), S.r, x), S.n, y); while (far > 3 && curlAt(T, r.k, r.u + far) > .08) far -= .5; const F = frame(T, r.k, r.u + far), w = r.k === HUB ? r.x + x : clamp(r.x + x, -1.7, 1.7); return add(onWall(F, w, 0, 0).p, F.n, y + .15 + (r.y || 0) * .5) } // 鏡頭放在水道裡，沿著彎道往前量，才不會卡進牆裡
  const mid = mix(A.p, B.p, .55), at = s.kind === 'ball' ? b.r : a.r, d = Math.hypot(...sub(A.p, B.p)), post = W.items.find(i => i.side && abs(i.k - at.k) < 1 && i.u > at.u - 4 && i.u < at.u + 26), turn = (s.turn ??= post ? -post.side : random() < .5 ? -1 : 1) // 每次從不同邊看，避開路邊的人
  if (c > .11) { const u = at.u + 4.5 + min(4, d * .6), F = frame(T, at.k, u), cc = curlAt(T, at.k, u); eye = add(F.p, F.n, cc ? 1 / cc : 2); look = add(s.kind === 'ball' ? B.p : mid, n, .3); n = F.n } // 隧道裡只能站在管子中間看
  else if (s.kind === 'octopus') { const from = s.eye ??= (() => { const d = sub(A.p, B.p), g = unit([d[0], 0, d[2]]); return add(add(B.p, Math.hypot(d[0], d[2]) < 4 ? B.f : g, 11), up, 4.5) })(); eye = from; look = add(B.p, up, .5); n = up } // 章魚抓錯人：站在原地看他飛出去
  else if (s.kind === 'ball') { eye = spot(b.r, B, 4.4 - k, turn * (2.1 - k * .6), 1.5); look = add(B.p, up, .5); n = s.fly ? up : B.n } // 水球：看被丟中的人
  else if (s.fly) { eye = spot(a.r, A, 6 + k * 4, turn * 1.3, 1.5 + k * .8); look = mix(add(A.p, A.n, 1), B.p, smooth(t / .45) * .9); n = up }
  else { eye = spot(a.r, A, 4 + max(0, b.r.u - a.r.u) + d * .2 - k, turn * (1.9 - k * .5), 1.6 - k * .25); look = add(mid, n, .4) }
  v.cam.position.set(...eye); v.cam.up.set(...n); v.cam.lookAt(...look); v.cam.rotateZ(turn * .06 * (1 - k)); v.cam.fov = (v.cam.aspect < 1 ? 66 : 50) * (s.fly ? 1 - .42 * smooth((t - .25) / 1.2) : 1); v.off = v.look = null; v.rv.own = v.own = false; v.hug.hide(); const pop = exp(-t * 7); return [pop * .22, pop, 0, 0]
}
/** 事件特寫：鏡頭離開選手，框住整個事件 */
function watch(cam, r, h) {
  const { e } = cine, T = W.T, q = smooth(cine.t / CINE), up = [0, 1, 0], out = h.right.map(v => v * h.side), F = frame(T, e.k, e.u); let eye, look, fov = 62
  if (e.type === 'octopus') { eye = add(add(frame(T, HUB, e.u - 40 + q * 9).p, up, 15 - q * 4), out, -5); look = add(mix(h.home, frame(T, e.k, e.u + 1).p, .35 + q * .4), up, 6 - q * 4) }
  if (e.type === 'pirates') { const ship = add(h.home, out, 7); eye = add(add(frame(T, e.k, e.u - 47 + q * 9).p, up, 14), out, 9); look = add(mix(ship, F.p, .25 + .35 * q), up, 5 - q * 3) } // 船和水道要同時在畫面裡
  if (e.type === 'aliens') { eye = add(add(frame(T, e.k, e.u - 24 + q * 5).p, up, 3.5), out, -5); look = add(F.p, up, 10 - q * 2) }
  if (e.type === 'wave') { const A = frame(T, e.k, r.u + 17 - q * 3); eye = add(add(A.p, A.n, 2.3), A.r, 1.5); look = add(frame(T, e.k, r.u - 7).p, up, 4) }
  if (e.type === 'jet') { eye = add(add(frame(T, e.k, e.u - 19 + q * 4).p, up, 3), out, -4); look = add(F.p, up, 19 - q * 15) }
  cam.position.set(...eye); cam.up.set(0, 1, 0); cam.lookAt(...look); cam.fov = cam.aspect < 1 ? fov + 8 : fov - 12; return [0, 0, 0, 0]
}
const tour = new THREE.PerspectiveCamera(58, 1, .3, 5200)
function flyover(q, lobby) { const T = W.T, u = lobby ? 60 + q * 13 % (T.end - 260) : 330 - q * 78, a = add(add(frame(T, HUB, max(4, u)).p, [0, 1, 0], lobby ? 19 : 25), world_side(u), lobby ? 27 : 21), b = frame(T, HUB, max(20, u + (lobby ? 34 : 40))).p; tour.position.set(...a); tour.up.set(0, 1, 0); tour.lookAt(...b); return max(4, u) }
const world_side = u => { const f = frame(W.T, HUB, max(4, u)).f; return unit(cross([f[0], 0, f[2]], [0, 1, 0])) }

// ───────── 出糗重播 ─────────
// 每個人只留最糗的一段：把畫面縮小，連拍 12 格拼成一張圖，頒獎時循環播
const SHAME = { fly: [9, .17], capy: [8, .34], flat: [7, .13], ko: [6, .13], heavy: [5, .18], mate: [4, .18], big: [3, .18], sea: [3, .18], kid: [2, .18], hit: [1, .13] }, SHOT = [216, 162, 12]; let clips = new Map(), takes = [], reel = []
const shame = r => r.time || r.launch ? null : r.sea?.v ? 'fly' : r.capy ? 'capy' : r.flat > W.t ? 'flat' : r.ko ? 'ko' : r.heavy > W.t ? 'heavy' : r.stuck?.type === 'mate' ? 'mate' : r.big > W.t ? 'big' : r.sea ? 'sea' : r.stuck?.type === 'kid' ? 'kid' : r.stun > W.t ? 'hit' : null
function film(dt) {
  const [a, b, n] = SHOT, from = renderer.domElement
  views.forEach((v, i) => { for (const r of new Set([v.r, slowed?.v.includes(v) ? W.riders.find(q => q.id === slowed.s.to) : v.r])) { const k = shame(r); if (r.filmed === k) continue; r.filmed = k; if (!k || takes.some(q => q.id === r.id) || clips.get(r.id)?.score >= SHAME[k][0]) continue; const c = el('canvas', ''); c.width = a * 4; c.height = b * n / 4; takes.push({ id: r.id, i, score: SHAME[k][0], every: SHAME[k][1], n: 0, wait: .05, c, g: c.getContext('2d') }) } })
  takes = takes.filter(q => {
    if ((q.wait -= dt) > 0) return true; q.wait = q.every; const [x, y, w, h] = layout(q.i), W0 = w * from.width, H0 = h * from.height, cw = min(W0, H0 * a / b), ch = cw * b / a
    q.g.drawImage(from, x * from.width + (W0 - cw) / 2, y * from.height + (H0 - ch) * .55, cw, ch, q.n % 4 * a, (q.n >> 2) * b, a, b); if (++q.n < n) return true; clips.set(q.id, q); return false
  })
}
function replay(top) {
  for (const q of takes) if (q.n > 5) clips.set(q.id, q); takes = []; reel = []
  $('shame').replaceChildren(...top.filter(p => clips.has(p.id)).sort((p, q) => clips.get(q.id).score - clips.get(p.id).score).slice(0, 4).map(p => { const c = el('canvas', ''), d = el('div', ''); c.width = SHOT[0]; c.height = SHOT[1]; c.setAttribute('aria-label', `${p.name}的出糗重播`); reel.push([c.getContext('2d'), clips.get(p.id)]); d.append(c, face(p.look)); return d })); $('shame').hidden = !reel.length
}
function roll() { reel.forEach(([g, q], i) => { const [a, b] = SHOT, m = q.n * 2 - 2, at = floor(clock * 9 + i * 5) % m, k = at < q.n ? at : m - at; g.drawImage(q.c, k % 4 * a, (k >> 2) * b, a, b, 0, 0, a, b) }) } // 播到底再倒著播回來

// ───────── 主迴圈 ─────────
let prev = performance.now(), bank = 0, slow = .016, good = 0, scale = 1, cine = null, deck = [], late = 0, cap = .0215, lite = WEAK, odd = 0, hot = 0 // lite：解析度降到底還是慢，就少畫遠景
/** 手機的解析度分幾階（相對於每點兩倍）。step 現在用第幾階、roof 試過會卡所以不再升上去的那一階 */
const STEPS = [1, .9, .8, .7, .61, .53]; let step = WEAK ? 3 : 0, roof = 0, rest = 1, trial = 0
const CINE = 2.3, QUALITY = SOLO ? 1 : .72; let pace = 1, stop = 0, slowed = null // slowed：正在演的慢動作 { s: 誰打誰, t: 演了多久, v: 用哪個畫面看 }
const SLOMO = () => views.length > 1 ? .7 : slowed?.s.fly ? 1.6 : 1
const humans = () => W.riders.filter(r => !r.bot && !r.time)
const inputOf = r => { if (r.bot) return game.brain(W, r, r.skill); const p = players.get(r.id); return p || { steer: 0, jump: r.n?.jump || 0, hop: r.n?.hop || 0, shake: r.n?.shake || 0, attack: r.n?.attack || 0, dir: 1, pose: 'sit' } }
const gripOf = r => r.bot ? { start: r.start, shake: floor(clock * (2 + 4 * r.skill)) } : inputOf(r)
function advance(dt) {
  if (phase !== 'race') { cine = null; slowed = null; document.body.classList.remove('slow'); pace = phase === 'score' ? SPEED : 1 } $('cine').hidden = !cine; document.body.classList.toggle('cut', !!cine)
  clock += dt; if (phase === 'intro' && clock > 4.2 && (dressed === world || baked === world && clock > 45)) { go('countdown'); buildHud(); show('map') }
  if (phase === 'intro' || phase === 'countdown') game.hold(W, gripOf, dt, phase === 'countdown') // 倒數前就能換站或躺，但搖的不算
  document.body.classList.toggle('ready', phase === 'countdown')
  if (phase === 'countdown') { const n = ceil(3 - clock); if (n !== phase_n && n > 0) { phase_n = n; play('count'); $('count').textContent = n } if (clock >= 3) { go('race'); play('go'); phase_n = 0; $('count').textContent = '衝！'; setTimeout(() => $('count').textContent = '', 700) } }
  if (phase === 'race') {
    if (!ran && W.t > 4) { ran = true; document.body.dataset.ran = 1; try { localStorage.removeItem('opening') } catch {} } // 順利開跑了，下次不用省記憶體
    // 只有一個畫面時，事件一開演就放慢時間，鏡頭轉過去看
    const e = views.length === 1 && !views[0].r.time && W.events.find(q => q.fired && !q.seen); if (e) { e.seen = true; cine = { e, t: 0 }; play('boom'); $('cine').children[0].textContent = EVENTS[e.type].icon; $('cine').children[1].textContent = EVENTS[e.type].name }
    if (cine && (cine.t += dt) > CINE) cine = null
    if (W.slow && W.slow !== slowed?.was) { const s = W.slow, v = views.filter(v => !v.r.time && !v.r.capy && [s.by, s.to].includes(v.r.id)); slowed = { was: s, s, t: 0, v: cine ? [] : v }; if (v.length) play(s.fly ? 'launch' : 'ko') }
    if (slowed && (slowed.t += dt) > SLOMO()) slowed.v = []; document.body.classList.toggle('slow', !!slowed?.v.length)
    stop -= dt; pace = stop > 0 && !cine ? .08 : cine ? .45 : slowed?.v.length ? (views.length > 1 ? .4 : slowed.t < .12 ? .5 : .24) : SPEED
    for (bank += dt * pace; bank >= STEP; bank -= STEP) game.tick(W, inputOf, STEP); order = game.ranking(W.riders); const human = W.riders.filter(r => !r.bot); if (endAt === Infinity && human.some(r => r.time)) endAt = W.t + 25; if (human.every(r => r.time)) endAt = min(endAt, W.t + game.DIVE + .9); if (W.t > endAt || W.t > 170) finishStage()
  }
  if (phase === 'score') { game.tick(W, inputOf, min(dt, .03) * SPEED); $('next').textContent = `${stage + 1 < stages.length ? '下一關' : '頒獎'} ${max(0, ceil(15 - clock))}`; if (clock > 15 || clock > 2 && allReady()) { if (++stage < stages.length) startStage(); else finale() } }
  if (phase === 'lobby' && allReady()) startRace(); if (phase === 'final' && clock > 2 && allReady()) { podium = null; stage = 0; load(stages[0], 1 + floor(random() * 90000)); startRace() }
}
let phase_n = 0, ran = false
function draw(dt) {
  const w = innerWidth, h = innerHeight, sharp = min(devicePixelRatio, SOLO ? 2 : 1.5), pw = round(w * sharp), ph = round(h * sharp), cv = renderer.domElement; if (cv.width !== pw || cv.height !== ph) { renderer.setPixelRatio(1); renderer.setSize(pw, ph, false) } lens.size(pw, ph, scale * QUALITY)
  const wide = (near, far, a = .004, b = .004) => [near, far, a, b], about = (cam, p, a = .009) => { const d = Math.hypot(...sub(cam.position.toArray(), p)); return [d * .55, d * 1.5 + 2, a, a * 1.2] } // 景深：近焦、遠焦、近處與遠處最大的模糊（佔畫面高度）
  const t = W.t, racing = ['countdown', 'race'].includes(phase), jobs = []; U.t.value = t0 += dt
  if (podium) { roll(); podium.bodies.forEach((b, i) => { b.root.position.y = (i < 3 ? [1.7, 1.1, .7][i] : 0) + abs(sin(clock * 4.4 + b.phase)) * (i ? .16 : .34); b.update(i > 3 ? 'sad' : 'cheer', dt) }); if (random() < dt * 22) podium.drops.burst([(random() - .5) * 9, 6.5, (random() - .5) * 4], [0, 0, 0], 6, 2.5, ['#d8566f', '#e0b03c', '#4a9fc4', '#6fae72'][floor(random() * 4)], .1, 2.4); podium.drops.step(dt); const up = w < h; podium.cam.fov = up ? 52 : 36; podium.cam.position.set((up ? 0 : 3.4) + sin(clock * .3) * .8, 2.6, 12.6); podium.cam.lookAt(up ? 0 : 3.5, up ? -2.2 : 1.5, 0); jobs.push([podium.S, podium.cam, [0, 0, 1, 1], [0, 0, 0], null, wide(9.5, 16, .008, .01)]); podium.drops.m.uniforms.h.value = ph * scale * QUALITY; lens.folk([]) }
  else {
    for (const v of riderViews) v.update(W, dt, t); W.riders.forEach((r, i) => { const S = riderViews[i]?.S; U.wake.value[i]?.set(r.hop || r.sea || r.carry || r.air && r.y > .3 ? -9 : r.k, r.u, r.x, clamp(r.v / 26, 0, 1.3)) }); items.update(t0, dt, racing || phase === 'score' ? humans() : []); kicks.update(t0, dt); gear?.update(t0, dt); shows.forEach((s, i) => { if (s.k !== s.e.k) { shows[i] = stageShow(s.e); s.dispose() } shows[i].close = cine?.e === s.e; shows[i].update(dt, t) }); if (racing) kicks.spray(drops, order[0]?.u || 0); drops.step(dt); if (racing || phase === 'score') shots(t)
    if (racing) views.forEach((v, i) => { let fx = slowed?.v.includes(v) ? brawl(v) : chase(v, dt); if (cine) { v.hug.hide(); fx = watch(v.cam, v.r, shows.find(s => s.e === cine.e)) } hud(v); jobs.push([world.scene, v.cam, layout(i), fx, v, v.r.launch ? about(v.cam, v.rv.S.p, .006) : cine ? about(v.cam, frame(W.T, cine.e.k, cine.e.u).p, .006) : slowed?.v.includes(v) ? about(v.cam, v.rv.S.p) : v.r.capy ? wide(.2, 5, 0, .012) : wide(v.own ? .5 : 2.6, 130, .003, .0035)]) }); else { const u = phase === 'score' && views[0] ? (chase(views[0], dt), jobs.push([world.scene, views[0].cam, [0, 0, 1, 1], [0, 0, 0], { r: views[0].r }, about(views[0].cam, riderViews.find(q => q.r === views[0].r).S.p, .007)]), 0) : flyover(phase === 'intro' ? clock : t0, phase !== 'intro'); if (!jobs.length) jobs.push([world.scene, tour, [0, 0, 1, 1], [.02, 0, 0], { r: { u } }, wide(9, 150, .006, .005)]) }
    if (racing && views.length === 3) { const r = order.find(q => !q.sea && q.k < HUB && !curlAt(W.T, q.k, q.u)) || order[0], S = game.spot(W, r); tour.position.set(...add(add(add(S.p, S.f, 7), world_side(r.u), 6), [0, 1, 0], 4)); tour.up.set(0, 1, 0); tour.lookAt(...S.p); jobs.push([world.scene, tour, [.5, .5, .5, .5], [0, 0, 0], { r }, about(tour, S.p, .006)]) }
    for (const r of W.riders) if (r.dot) r.dot.style.left = min(100, r.u / W.T.length * 100) + '%'; lens.folk(riderViews.filter(q => q.S).map(q => ({ p: q.S.p, n: q.S.n, size: q.size }))); if (racing) flow(max(...views.map(v => v.r.time ? 0 : v.r.v))); else flow(0)
  }
  renderer.info.reset(); lens.begin(dt)
  jobs.forEach(([scene, cam, [x, y, a, b], fx, v, focus], i) => {
    lens.view(i, cam, [x, y, a, b], fx, focus)
    if (v) { world.tick(cam.position, t0, !i); world.range(cine && v.cam && !cine.e.type.startsWith('w') ? cine.e.u - 40 : v.r.u, lite ? 130 : SOLO ? 250 : jobs.length > 2 ? 270 : 400); items.range(v.r.u, v.r.capy ? 3 : v.own ? .7 : -14, !!v.cam); for (const q of riderViews) { q.detail(cam, SOLO || jobs.length > 2 ? 130 : 260, q === v.rv || slowed?.v.includes(v) && [slowed.s.by, slowed.s.to].includes(q.r.id) ? 0 : v.own ? .9 : 3.2); q.body.part(q === v.rv && v.own ? v.part : 9) } kicks.range(v.r.u, v.r.k); gear?.range(v.r.u); drops.m.uniforms.h.value = b * ph * scale * QUALITY; if (v.cam) { v.was ??= cam.position.clone(); drops.m.uniforms.cv.value.copy(cam.position).sub(v.was).divideScalar(max(dt, .004)).clampLength(0, 60); v.was.copy(cam.position) } for (const q of views) { q.aim?.show(false); if (q.prey) q.prey.g.visible = false; if (q.hug && q !== v) q.hug.was = q.hug.g.visible, q.hug.hide() } if (v.prey && !cine && !slowed?.v.includes(v)) v.prey.set(W, v.r, t0, cam); if (v.hug?.was) v.hug.g.visible = true, v.hug.was = false; if (v.aim) { const p = players.get(v.r.id); v.aim.set(W, v.r, p?.aim || 0, t0) } if (world.sun.castShadow) { const c = v.rv ? v.rv.S.p : cam.position.toArray(); world.sun.target.position.set(...c); world.sun.position.set(...add(c, unit(world.L.sun[2]), 260)); const s = world.sun.shadow; s.autoUpdate = SOLO || !lite && (jobs.length < 3 || !i); if (!SOLO && lite && !i && (odd ^= 1)) s.needsUpdate = true } }
    if (v) { const c = v.r.k !== undefined && v.cam && !cine ? curlAt(W.T, v.r.k, v.r.u) : 0; v.dim = (v.dim ?? 1) + ((c > .11 ? .3 : 1) - (v.dim ?? 1)) * min(1, dt * 5); world.scene.environmentIntensity = v.dim } // 隧道裡照不到天光
    renderer.render(scene, cam); if (v) for (const [it, o] of items.list) o.visible = it.gone <= t
  })
  lens.end(jobs.length); if (racing) film(dt / pace)
}
let t0 = 0, thrown = new Map()
function shots(t) { // 飛在空中的東西：丟出去的水球、被甩掉的小孩
  for (const s of W.shots) {
    let m = thrown.get(s); const of = id => W.riders.find(q => q.id === id), b = of(s.to), ball = s.type === 'ball'
    if (s.done || t > s.t + s.for) { if (m) { m.removeFromParent(); thrown.delete(s); const S = game.spot(W, b); drops.burst(add(S.p, [0, 1, 0]), add(S.f.map(q => q * b.v * .6), [0, 2, 0]), 60, 8, ball ? '#ff6fb0' : '#7fdcff', .16, .9); if (ball) { drops.splash(add(S.p, S.n, .8), S.f.map(q => q * b.v * .6), s.hit ? 1.5 : .6); if (views.some(v => v.r === b || v.r.id === s.from)) play('splat') } } continue }
    if (!m) { m = shape(s.type); m.scale.setScalar(ball ? 2.1 : 1.7); world.scene.add(m); thrown.set(s, m); s.at = add(game.spot(W, of(s.from)).p, [0, 1.3, 0]) }
    const q = clamp((t - s.t) / s.for, 0, 1), p = add(mix(s.at, add(game.spot(W, b).p, [0, .7, 0]), q), [0, 1, 0], (ball ? 5 : 12) * 4 * q * (1 - q) * .5); m.position.set(...p); m.rotation.set(t * 7, t * 5, 0); if (ball) drops.burst(p, [0, 0, 0], 2, .8, '#ffd0e6', .07, .5)
  }
}
function loop(now) {
  requestAnimationFrame(loop); const raw = (now - prev) / 1000, dt = min(.1, raw); prev = now; keys(); if (window.paused) return; advance(dt); if (podium ? podium.ok : world && baked === world) draw(dt * pace)
  if (raw < .2) SOLO ? adapt(raw) : soften(raw)
}
/** 手機：連續慢半秒就降一階，降到底還慢才少畫遠景；順了十幾秒才試著升一階，升了又慢就再也不試，畫面才不會忽清忽糊 */
function adapt(raw) {
  slow += (raw - slow) * .09; trial -= raw; if ((rest -= raw) > 0) return; hot = slow > cap ? hot + raw : 0; good = slow < cap * .86 ? good + raw : 0
  if (hot > .45) { hot = good = 0; rest = .5; if (trial > 0) roof = step + 1; if (step < STEPS.length - 1) step++; else if (!lite) lite = true; else if (slow > .031 && slow < .0365 && cap < .03) { cap = .045; step = 1; lite = false } } // 剛好 30 格是省電模式鎖住的，不是跑不動，畫質要還回來
  else if (good > 12 && step > roof) { step--; good = 0; rest = .5; trial = 5 }
  scale = STEPS[step]
}
/** 開場先量這支手機畫一格要多久，直接用跑得順的解析度開始，不用邊玩邊降 */
function tune() {
  const g = renderer.getContext(), p = new Uint8Array(4), time = s => { scale = s; let best = 1e9; for (let k = 0; k < 3; k++) { const a = performance.now(); for (let i = 0; i < 8; i++) draw(0); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p); if (k) best = min(best, (performance.now() - a) / 8) } return best } // 一次連畫八格再等結果，單格量會多出十毫秒的等待
  const lo = time(.53), hi = time(1), k = max(.01, (hi - lo) / (1 - .28)), fit = Math.sqrt(max(0, (11 - lo) / k + .28)); step = STEPS.findIndex(s => s <= fit); if (step < 0) step = STEPS.length - 1; scale = STEPS[step]; return [lo, hi, step]
}
/** 大螢幕：慢慢降解析度，同時依序關掉水面反射、景深、接觸陰影，關了就不再開，免得一閃一閃 */
function soften(raw) {
  slow = slow * .95 + raw * .05
  if (slow > cap && scale > .55) { scale = max(.55, scale - .02); good = 0; const f = lens.fxOn; if (scale < .88) f.ssr = false; if (scale < .76) f.dof = false; if (scale < .64) f.ao = false } else if (slow > cap && ++late > 90) { late = 0; if (!lite) lite = true; else if (slow > .031 && slow < .036) { cap = .042; scale = 1; lite = false } } // 降到底還是剛好 30 格：是省電模式鎖住的
  else if (slow < .0178 && scale < 1 && ++good > 150) { scale = min(1, scale + .05); good = 60 }
}

// ───────── 輸入與回報 ─────────
function keys() { const me = players.get(KEY); if (me) { me.steer = (held.ArrowRight ? 1 : 0) - (held.ArrowLeft ? 1 : 0); me.aim = held.d ? 1 : held.a ? -1 : 0; me.dash = !!held.ArrowDown; me.seen = performance.now() } }
addEventListener('pointerdown', wake); if (SOLO) addEventListener('keydown', wake); else addEventListener('keydown', e => {
  wake(); const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.repeat) return; held[k] = true; const me = players.get(KEY), S = Object.keys(STARTS); if (k === ' ') { e.preventDefault(); if (!me) receive({ id: KEY, name: '鍵盤', look: 'hai', steer: 0, jump: 0, hop: 0, shake: 0, attack: 0, dir: 1, aim: 0, pose: 'auto', start: 'stand', ready: false }); else me.ready = !me.ready } if (!me) return
  if ((k === 'j' || k === 's') && phase === 'race') me.attack++ // 攻擊：按一下揮一次，按住不會連發
  if (k === 'ArrowUp') me.jump++; if (k === 'x') me.shake++; if (k === 'q') me.start = S[(S.indexOf(me.start) + 1) % S.length]; if (k === 'c') me.look = CAST.map((_, i) => CAST[(CAST.findIndex(c => c.id === me.look) + 1 + i) % CAST.length].id).find(l => ![...players.values()].some(p => p.look === l));
})
addEventListener('keyup', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; held[k] = false; const me = players.get(KEY); if (me && (k === 'a' || k === 'd')) { me.dir = k === 'a' ? -1 : 1; me.hop++ } })
if (!SOLO) { new EventSource('/events').onmessage = e => receive(JSON.parse(e.data)); fetch('/urls').then(r => r.json()).then(u => { $('touch').textContent = u.touchUrl }) }
/** 單人版：操作和畫面在同一支手機，直接呼叫，不經過網路 */
export function link(input) { receive({ ...input, name: '你' }); return { phase, stage, load: made, me: snapshot()[input.id] } }
/** 前面快到的機關，手把上先講一聲 */
const nextGag = r => { const g = !r.time && W.gags?.find(g => game.gagLane(g) === r.k && g.u > r.u && g.u < r.u + 55); return g ? game.GAGS[g.type].name + '：' + game.GAGS[g.type].tip : '' }
/** 大螢幕的選角畫面：已加入的人全身並排站著 */
let stand4, standing = ''
function lineup(list) {
  const key = list?.map(p => p.look + p.ready + p.name).join() ?? null; if (key === standing) return; standing = key; $('cast').hidden = !list?.length
  if (!list?.length) { stand4?.stop(); return } stand4 ??= makeSelect($('castView')); stand4.show(list.map(p => p.look)); $('castNames').replaceChildren(...list.map(p => { const d = el('div', p.ready ? 'ok' : ''); d.append(el('b', '', null, p.name), CAST.find(c => c.id === p.look).name); return d }))
}
/** 每位玩家手機上要顯示的狀態 */
function snapshot() {
  const now = performance.now(), out = {}; if (!SOLO) for (const [id, p] of players) if (id !== KEY && now - p.seen > 5000 && ['lobby', 'final', 'score'].includes(phase)) players.delete(id)
  if (phase === 'lobby' && !SOLO) $('people').replaceChildren(...([...players.values()].map(p => { const li = el('li', ''); li.append(face(p.look), el('b', '', null, p.name), el('span', '', null, `${CAST.find(c => c.id === p.look)?.name}`), el('em', '', null, p.ready ? '準備好了' : '選擇中')); return li })), ...(players.size ? [] : [el('li', '', null, '還沒有人加入')]))
  if (!SOLO) lineup(phase === 'lobby' ? [...players.values()] : null)
  for (const [id, p] of players) {
    const r = W?.riders.find(q => q.id === id), i = people.length ? game.ranking(W.riders).indexOf(r) : -1, me = out[id] = { look: p.look }; if (!r || !people.some(q => q.id === id)) continue; const t = W.t
    const S = sectionAt(W.T, r.u), F = S?.kicks && r.kicked !== S.from && !r.sea ? (S.kicks[r.k] - r.u) * frame(W.T, r.k, r.u).ds / max(5, r.v) : 99
    Object.assign(me, { place: i + 1, n: W.riders.length, kmh: round(r.v * 3.6 * SPEED), stam: round(r.stam), ring: r.ring, gear: r.gear?.type, stuck: r.stuck && { type: r.stuck.type, left: +r.stuck.left.toFixed(1) }, alert: r.alert && { type: r.alert.type, k: r.alert.k, sec: +max(0, (r.alert.u - r.u) / max(8, r.v) / SPEED).toFixed(1) }, k: r.k, power: round(r.power * 100), start: r.start, buzz: r.buzz, events: r.events, time: r.time / SPEED, foe: r.foe, lock: !!r.lock, air: r.left > .62 && !r.trick, cool: +max(0, (r.cool - t) / SPEED).toFixed(2), swings: r.swings, can: game.canSwing(W, r), next: nextGag(r), dash: r.dash, arm: r.arm, balls: r.balls, kick: F < 1.5 && F > -.22 ? +(F / SPEED).toFixed(2) : null, points: people.find(q => q.id === id).points })
  }
  return out
}
if (!SOLO) setInterval(() => fetch('/state', { method: 'POST', body: JSON.stringify({ phase, stage, load: made, players: snapshot() }) }).catch(() => {}), 66)

// 測試用：不靠畫面更新，直接往前跑
window.dev = { finale, lens, get dressed() { return dressed }, get made() { return made }, get clips() { return clips }, shape, fur, BEAST, KIT, U, get world() { return world }, get cast() { return cast }, set deck(v) { deck = v }, get W() { return W }, get cine() { return cine }, get phase() { return phase }, set stage(v) { stage = v }, go, get shows() { return shows }, get views() { return views }, get order() { return order }, get people() { return people }, get lite() { return lite }, set lite(v) { lite = v }, tune, get step() { return step }, get scale() { return scale }, set scale(v) { scale = v }, players, receive, load, THREE, renderer, run(sec, step = 1 / 60) { for (let q = sec; q > 0; q -= step) { advance(step); for (const v of riderViews) v.update(W, step, W.t) } }, draw, start: () => startRace(), plan: a => { stages = a }, bench(n = 30) { const g = renderer.getContext(), p = new Uint8Array(4), a = performance.now(); for (let i = 0; i < n; i++) { advance(STEP); draw(STEP); g.readPixels(0, 0, 1, 1, g.RGBA, g.UNSIGNED_BYTE, p) } return [(performance.now() - a) / n, renderer.info.render.triangles, renderer.info.render.calls] } }

// 選角畫面先出來，下載、建場景、編譯都在背後做，進度顯示在開始按鈕上
async function boot() {
  const get = (p, n) => p.then(v => (made += n, v)); show('lobby');[cast] = await Promise.all([get(loadCast(), 25), get(loadBeasts(), 8), get(loadPhoto(), 12), get(loadKit('items'), 4), get(loadKit('beach'), 4), get(loadKit('events'), 4), get(loadKit('scene'), 1), ...Object.keys(LAYERS).map(n => loadKit(n)), get(loadSkin(), 1)]); await nap(20); prepare(); load(stages[0], 1 + floor(random() * 90000)); made = 60
  for (const a = performance.now(); baked !== world || dressed !== world && performance.now() - a < 45000;) await nap(60)
  if (SOLO) tune(); made = 100; go('lobby'); requestAnimationFrame(now => { prev = now; loop(now) })
}
boot()
