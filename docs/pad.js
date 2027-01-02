// 手把：傾斜、翻手機的手勢、攻擊鍵、選角、震動、事件通知。比賽中只有攻擊是按鍵。分開的手機手把（phone.html）和手機單人版（index.html）共用
import { COLORS, EVENTS, SHOUT, SUPPLY, ARMS } from './game.js'
import { makeTilt } from './tilt.js'
import { CAST } from './cast.js'
import { wake, thump } from './sound.js'
const SOLO = document.body.dataset.mode === 'solo', $ = id => document.getElementById(id), { min, max, abs, sign, PI } = Math
const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v) } catch { return null } }
const id = store('id') || Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('')
store('id', id)
const input = { id, name: '', look: store('look') || CAST[Math.random() * CAST.length | 0].id, steer: 0, jump: 0, hop: 0, dir: 1, shake: 0, attack: 0, pose: 'auto', dash: false, start: 'stand', ready: false }
let asked = -1e9, said = '', until2 = 0, near = null, motion = false, load = 0, roll = 0, zero = 0, flip = 1, events = -1, phase = '', me = null, alerted = '', kicked = 0, lastShake = 0, tick = 0, force = store('force') || '中'
if (!SOLO) $('name').value = store('name') || ''

// ───────── 震動：Android 直接震；iPhone 沒有網頁震動，用系統開關的輕震（iOS 26.5 起也被擋掉）、喇叭重低音和閃光代替 ─────────
const BUZZ = { hit: [120, 40, 180], bump: [130, 30, 70], rush: [20, 20, 30, 20, 45, 20, 70, 20, 110], sea: [60, 50, 60, 50, 400], launch: [500, 60, 60, 40, 60, 40, 300], ko: [400, 80, 120], rage: [30, 30, 60, 30, 120], kick: [160], punch: [110, 30, 60], swing: [18], warp: [30, 30, 50, 30, 80, 30, 120], road: [14], flat: [260], squash: [90, 40, 90], pump: [22], splash: [60, 40, 300], big: [60, 40, 90, 40, 140, 40, 220], capy: [700], pal: [40, 60, 40], grab: [60, 60, 60, 60, 60, 60, 60], boing: [30, 20, 60, 20, 120], uncle: [200, 60, 200], heavy: [350], five: [150, 40, 60], swap: [40, 40, 40, 40, 40], foe: [30], joke: [60, 60, 60], edge: [90, 60, 90], land: [40], perfect: [30, 30, 30, 30, 140], boost: [25, 25, 40, 25, 60, 25, 90], food: [25], flip: [90], tuna: [140, 30, 60], oar: [60, 20, 120], ball: [50, 30, 90], toss: [45], lock: [25, 40, 25], arm: [30, 30, 30, 30, 90], dash: [20, 20, 40], spin: [25], trick: [30, 30, 30, 30, 140], dodge: [40, 40, 40], item: [30, 40, 30], free: [40, 40, 40], stuck: [60, 60, 60, 60, 60, 60, 60], block: [40, 30, 120], aimed: [180, 60, 180], warn: [200, 80, 200, 80, 200], no: [20, 40, 20], win: [80, 60, 80, 60, 80, 60, 400],
  octopus: [60, 40, 110, 40, 180, 40, 260], aliens: [20, 30, 20, 30, 20, 30, 20, 30, 20, 30, 20, 30, 200], wave: [40, 20, 60, 20, 90, 20, 130, 20, 200], jet: [35, 15, 35, 15, 35, 15, 35, 15, 35, 15, 35, 15, 250], tick: [18], now: [90] }
const FLASH = { hit: '#ff3b3b', ko: '#ff3b3b', launch: '#ffffff', kick: '#ffe14a', flip: '#ffe14a', tuna: '#ffe14a', oar: '#ffe14a', ball: '#ff6fb0', arm: '#ff3b30', food: '#25d366', trick: '#ffe14a', punch: '#ffe14a', rage: '#ff6a2a', capy: '#2f7bff', big: '#7dff6a', bump: '#ff9a3b', rush: '#ffc21a', sea: '#2f7bff', warp: '#a06bff', perfect: '#ffe14a', warn: '#ffffff', aimed: '#ff3bd0', boost: '#4dfff0', stuck: '#ffb020', win: '#ffe14a', octopus: '#ff5fa8', aliens: '#7dff6a', wave: '#4fc8ff', jet: '#ff8a3b', now: '#25d366' }
const canBuzz = !!navigator.vibrate; let until = 0, power = 0
function buzz(name) {
  const p = BUZZ[name]; if (!p) return
  if (FLASH[name]) $('flash').animate([{ background: FLASH[name], opacity: canBuzz ? .25 : .4 }, { background: FLASH[name], opacity: 0 }], { duration: 260 })
  const now = performance.now(), w = max(...p.filter((_, i) => !(i % 2))); if (now < until && w < power) return // 新的震動會把舊的蓋掉：重的還沒震完，輕的就跳過
  until = now + p.reduce((a, b) => a + b); power = w
  if (canBuzz) return navigator.vibrate(p)
  let t = 0; p.forEach((ms, i) => { if (!(i % 2)) for (let d = 0; d < ms; d += 50) setTimeout(() => $('haptic').click(), t + d); t += ms }); if (w >= 60) thump(p)
}
// ───────── 教學字：每一種只教幾秒，學會就不再跳出來 ─────────
const seen = (() => { try { return JSON.parse(localStorage.getItem('seen')) || {} } catch { return {} } })(); let clock = 0, gap = 0
const lesson = (key, sec) => (seen[key] = (seen[key] || 0) + gap) < sec

// ───────── 畫面 ─────────
const show = name => { ['join', 'lobby', 'race'].forEach(k => $(k)?.classList.toggle('on', k === name)); figure() }
const put = (e, s) => { if (e.textContent !== s) e.textContent = s }
const face = look => { const i = max(0, CAST.findIndex(c => c.id === look)), e = document.createElement('span'); e.className = 'face'; e.style.backgroundPosition = `${i % 5 * 25}% ${(i / 5 | 0) * 50}%`; return e }
function button(box, key, value, ...inside) { const b = document.createElement('button'); b.append(...inside); b.dataset.key = value; b.addEventListener('click', () => { input[key] = value; if (key === 'look') { store('look', value); asked = performance.now() } buzz('tick'); paint() }); box.append(b) }
for (const c of CAST) { button($('looks'), 'look', c.id, face(c.id)); $('looks').lastChild.setAttribute('aria-label', c.name); $('looks').lastChild.title = c.name }
const lookNow = () => performance.now() - asked > 500 && ['load', 'lobby'].includes(phase) && me?.look || input.look // 剛按的先照自己的，連按才不會漏；別人先選走的話，大螢幕會換一個給你
const turnLook = d => { const i = CAST.findIndex(c => c.id === lookNow()); $('looks').children[(i + d + CAST.length) % CAST.length].click() }
$('prevLook').onclick = () => turnLook(-1); $('nextLook').onclick = () => turnLook(1)
// 全身展示：只有選角畫面看得到的時候才開 3D，開跑就關掉
let model, shown = null
function figure() {
  const look = $('lobby').classList.contains('on') && !$('stage').hidden ? lookNow() : null; if (look === shown) return; shown = look
  if (!look) { model?.then(m => shown || m.stop()).catch(() => {}); return } $('figure').setAttribute('aria-label', CAST.find(c => c.id === look).name + '的全身模樣')
  model ??= import('./select.js').then(s => s.makeSelect($('figure'))); model.then(m => shown === look && m.show([look])).catch(() => { model = null; $('figure').dataset.fail = 1 })
}
function paint() {
  const look = lookNow(); put($('who').querySelector('b'), CAST.find(c => c.id === look)?.name || ''); figure()
  for (const b of $('looks').children) b.setAttribute('aria-pressed', b.dataset.key === look)
  put($('force'), `翻轉力道：${force}`); $('ready').setAttribute('aria-pressed', input.ready); const wait = phase === 'load' ? `準備中 ${load | 0}%` : ''; $('ready').style.setProperty('--load', wait ? load + '%' : '100%')
  put($('ready'), SOLO ? wait ? input.ready ? `${wait}，好了就開始` : `開始玩（${wait}）` : input.ready ? '開始…' : '開始玩' : input.ready ? '等其他人…（再按取消）' : phase === 'final' ? '再來一場' : '準備好了')
}

// ───────── 操作 ─────────
// 慢慢傾斜＝在水道裡閃躲；大力往左右翻一下＝換水道；往上翻一下＝跳。怎麼分辨寫在 tilt.js
const FORCE = { 輕: .7, 中: 1, 重: 1.4 }, stuck = () => phase === 'race' && !!me?.stuck, read = makeTilt(); let before = 0
const before321 = () => phase === 'intro' || phase === 'countdown'
function shake() { const now = performance.now(); if (now - lastShake < 110) return; lastShake = now; input.shake++; if (phase !== 'countdown') buzz('tick') }
function act(move) {
  if (['load', 'lobby', 'final'].includes(phase)) return
  if (phase === 'countdown') return shake()
  for (const e of document.querySelectorAll(`#teach .${move === 'up' ? 'up' : 'side'}`)) { e.classList.add('ok'); setTimeout(() => e.classList.remove('ok'), 700) } // 開跑前先試翻，讀到就亮
  if (phase === 'score' && SOLO && move === 'up') input.ready = true
  if (stuck()) shake(); else if (move === 'up') { input.jump++; buzz('tick') } else { input.dir = move === 'left' ? -1 : 1; input.hop++; buzz('land') }
}
function onMotion(e) {
  const all = e.accelerationIncludingGravity; if (!all || all.x === null) return
  if (!motion) { motion = true; help() }
  const now = performance.now(), g = read({ acc: e.acceleration, all, rate: e.rotationRate, turn: (screen.orientation?.angle ?? window.orientation ?? 0) * PI / 180, dt: min(.05, max(.004, (now - before) / 1000)) }, zero, FORCE[force]); before = now; roll = g.roll
  // 起跑前：手機直拿是站，平放是躺。中間留一段不變，才不會一直跳來跳去
  if (before321()) { if (g.pitch < 28) input.start = 'lie'; else if (g.pitch > 38) input.start = 'stand' } if (phase === 'countdown' && (g.swing || g.push > 7)) shake()
  if (phase === 'race') input.dash = g.pitch < 28 || input.dash && g.pitch < 38 // 比賽中放平就是衝刺。甩手機不再是攻擊，攻擊只有按鍵
  if (g.move) act(flip < 0 ? { left: 'right', right: 'left', up: 'up' }[g.move] : g.move); else if (stuck() && g.push > 9) shake()
  // 3 度內不動；之後小角度細、大角度快，23 度到底
  if (dragging) return // 手指正在拖的時候聽手指的
  const q = (roll - zero) * flip, m = min(1, max(0, abs(q) - 3) / 20); input.steer = sign(q) * m ** 1.25
}
const words = () => motion ? ['慢慢傾斜', '大力左右翻', '往上翻', '搖手機', '手機直拿', '手機平放', '手機放平'] : ['慢慢拖', '快速左右滑', '往上滑', '快速亂滑', '往上滑', '往下滑', '往下拖住']
function help() { const [tilt, side, up, wag, stand, lie, flat] = words(); put($('how'), `起跑前${stand}＝站著跳，${lie}＝助跑跳；倒數時${wag}集氣。比賽中按「攻擊」鍵＝揮擊，旁邊沒人也能揮；${tilt}＝左右移動，${side}＝往旁邊閃一步（分流時換水道），${up}＝跳，${flat}＝衝刺（燒體力）。飛在空中時${up}＝特技。前面的人被紅圈鎖定時按攻擊＝丟水球。被抱住就${wag}。`); for (const [k, v] of [['tilt', tilt], ['side', side], ['up', up]]) put(document.querySelector(`#teach .${k} b`), v); for (const [k, v] of [['stand', stand], ['lie', lie], ['wag', wag]]) put(document.querySelector(`#grip .${k} b`), v) }
for (const [k, v] of Object.entries(SUPPLY)) { const d = document.createElement('div'), i = document.createElement('i'), b = document.createElement('b'); i.className = `ico ${k === 'arm' ? 'flip' : k}`; d.style.setProperty('--c', v.color); b.textContent = v.name; d.append(i, b, v.tip); $('goods').append(d) }
// 沒有動作感測時用手指：慢慢拖是轉彎，快速滑是翻。手指只是放著不算，才不會握手機時誤觸
let dragging = false, from = null
$('pad').addEventListener('pointerdown', e => { if (from) return; from = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() }; $('pad').setPointerCapture(e.pointerId) })
$('pad').addEventListener('pointermove', e => { if (from?.id !== e.pointerId) return; const x = e.clientX - from.x; if (phase === 'countdown') { from.far = (from.far || 0) + Math.hypot(e.movementX, e.movementY); if (from.far > 90) { from.far = 0; shake() } return } const y = e.clientY - from.y; if (phase === 'race' && performance.now() - from.t > 200) input.dash = y > 45 || input.dash && y > 20; if (abs(x) > 14) dragging = true; if (dragging) input.steer = max(-1, min(1, sign(x) * max(0, abs(x) - 8) / 70)) })
for (const n of ['pointerup', 'pointercancel']) $('pad').addEventListener(n, e => { if (from?.id !== e.pointerId) return; const x = e.clientX - from.x, y = e.clientY - from.y, quick = n === 'pointerup' && performance.now() - from.t < 260; if (dragging) input.steer = 0; input.dash = false; from = null; dragging = false; if (!quick) return; if (before321() && abs(y) > 40 && abs(y) > abs(x)) { input.start = y > 0 ? 'lie' : 'stand'; return } if (-y > 40 && -y > abs(x)) act('up'); else if (abs(x) > 45 && abs(x) > abs(y)) act(x < 0 ? 'left' : 'right') })
// 攻擊鍵：手指碰到的那一刻送一次，按著不放不會連發。只認自己這根手指，另一隻手可以同時拖曳轉向
const fist = $('attack'); let finger = null
const live = () => phase === 'race' && !!me && !me.time && !document.hidden
function punch() { if (live()) { input.attack++; fist.animate?.([{ transform: 'scale(.9)' }, { transform: 'scale(1)' }], { duration: 160 }) } }
const letGo = e => { if (e && e.pointerId !== finger) return; finger = null; fist.classList.remove('down') }
fist.addEventListener('pointerdown', e => { e.preventDefault(); if (finger !== null || e.button > 0) return; finger = e.pointerId; fist.classList.add('down'); try { fist.setPointerCapture(e.pointerId) } catch {} punch() })
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) fist.addEventListener(n, letGo)
fist.addEventListener('contextmenu', e => e.preventDefault())
/** 換階段或切到別的 App：手指狀態全部歸零，回來才不會卡著轉向或誤揮 */
function loose() { letGo(); from = null; dragging = false; input.steer = 0; input.dash = false }
document.addEventListener('visibilitychange', () => document.hidden && loose())
$('ready').onclick = async () => { if (SOLO) await unlock(); input.ready = !input.ready; buzz('tick'); paint() }
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { input.ready = true }
$('flip').onclick = () => { flip = -flip; $('flip').setAttribute('aria-pressed', flip < 0) }
$('test').onclick = () => { until = 0; buzz('launch') }; $('mute').hidden = canBuzz || !matchMedia('(pointer:coarse)').matches
$('force').onclick = () => { const k = Object.keys(FORCE); force = k[(k.indexOf(force) + 1) % 3]; store('force', force); paint() }

/** 一定要在點擊當下做：開聲音、要動作感測權限、全螢幕 */
let open = false
async function unlock() {
  if (open) return; open = true
  try { wake() } catch {}
  const ask = window.DeviceMotionEvent?.requestPermission?.() // iPhone 只在點擊的同一刻肯問，要排第一個
  if (SOLO && matchMedia('(pointer:coarse)').matches) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.(screen.orientation.type)).catch(() => {}) // 鎖住方向，傾斜才不會把畫面轉掉；iPhone 不支援
  try { await ask } catch {} // 拒絕就用觸控
  addEventListener('devicemotion', onMotion); navigator.wakeLock?.request('screen').catch(() => {})
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && open) navigator.wakeLock?.request('screen').catch(() => {}) })

// ───────── 大螢幕回來的狀態 ─────────
function update(s) {
  const p = s.phase, early = phase === 'load'; me = s.me; load = s.load || 0; const t = performance.now(); gap = min(.1, (t - clock) / 1000); clock = t
  if (p !== phase) {
    phase = p; loose(); $('race').classList.toggle('live', p === 'race'); try { localStorage.setItem('seen', JSON.stringify(seen)) } catch {} if (!early) input.ready = false // 準備中就先按了開始，好了要直接開跑
    if (p === 'intro') { events = -1; alerted = '' }
    if (p === 'countdown' && motion && abs(roll) < 25) zero = roll // 開跑前自動把目前角度當正中間
    if (p === 'race') { buzz('now'); put($('msg'), '') } $('teach').hidden = s.stage > 0 || p !== 'intro' || seen.start > 8; $('grip').hidden = !before321() || !$('teach').hidden || seen.start > 16; if (p === 'score' || p === 'final') buzz('win'); paint()
  }
  const racing = me?.place && ['intro', 'countdown', 'race'].includes(p); show(racing ? 'race' : SOLO && !['load', 'lobby'].includes(p) ? '' : 'lobby'); if (p === 'load' || me && p === 'lobby') paint()
  put($('title'), me?.place && (p === 'score' || p === 'final') ? `${p === 'final' ? '比賽結束' : `這關第 ${me.place} 名`}，共 ${me.points} 分` : '選角色')
  put($('wait'), p === 'offline' ? '大螢幕還沒打開。' : !me ? '這場已經開始或人滿了，請等下一場。' : p === 'score' ? '大家都按準備好，就直接下一關。' : '')
  $('stage').hidden = $('looks').hidden = p === 'score'; figure(); if (!racing) return
  if (before321()) { lesson('start', 0); for (const k of ['stand', 'lie']) $('grip').querySelector('.' + k).classList.toggle('on', me.start === k); $('grip').style.setProperty('--p', me.power + '%'); $('grip').classList.toggle('full', me.power > 85) }
  put($('place'), `第 ${me.place} 名`); put($('speed'), me.time ? `${me.time.toFixed(2)} 秒` : `${me.kmh} km/h`); $('stam').style.width = me.stam + '%'
  const c = COLORS[me.k]; put($('lane'), c ? c[0] + '色水道' : ''); document.body.style.setProperty('--lane', c ? c[1] : '#49b8d8')
  if (events < 0) events = me.events; if (me.events !== events) { events = me.events; if (me.buzz !== 'warn') { said = SHOUT[me.buzz] || ''; until2 = t + 900; buzz(me.buzz) } }
  if (p !== 'race') { put($('msg'), p === 'intro' ? `第 ${s.stage + 1} 關` : ''); return }
  put($('msg'), t < until2 && said || me.next || ''); fist.disabled = !!me.time; fist.classList.toggle('wait', me.cool > 0); fist.classList.toggle('hot', !!(me.foe || me.lock)) // 打得到人時發亮，只是提示
  { const i = fist.querySelector('.ico'), c = 'ico ' + (ARMS[me.arm]?.id || 'fist'); if (i.className !== c) i.className = c }
  // 事件預告只在手機上出現
  const a = me.alert, key = a ? a.type + a.k : ''; $('alert').hidden = !a
  if (a) { const e = EVENTS[a.type], [name, color] = COLORS[a.k], n = Math.ceil(a.sec); $('alert').style.setProperty('--c', color); put($('alert').querySelector('.icon'), e.icon); put($('alert').querySelector('b'), lesson(a.type, 7) ? `${name}色：${e.tip}` : ''); put($('alert').querySelector('em'), `${n}`); if (key !== alerted) { buzz('warn'); tick = n } else if (n < tick) { tick = n; if (n < 4) buzz('tick') } } alerted = key
  if (me.kmh > 100 && !me.air && t > until + 90) buzz('road') // 破百之後水道一直在抖
  if (me.foe !== near) { near = me.foe; if (near) buzz('foe') } // 打得到人了：輕震一下
  // 被抱住一定要提示，其他的教會就不再出現
  const [, , up, wag, , , flat] = words(), k = me.kick, hit = me.foe || me.lock, fly = me.air && !hit, entry = k !== null && k !== undefined && !me.stuck && !hit && !fly, now = entry && abs(k) < .25, C = $('cue'); C.classList.toggle('now', now || fly || !!hit); C.classList.toggle('shake', !!me.stuck)
  const text = me.time ? '' : me.stuck ? `${wag}！` : hit ? lesson('hit', 4) ? me.lock ? '按攻擊丟水球！' : '👊 按攻擊！' : '' : fly ? lesson('fly', 4) ? `${up}做特技` : '' : now ? lesson('up', 3) ? `${up}！` : '' : !entry && me.stam > 60 && !me.dash && me.kmh > 40 && lesson('dash', 5) ? `${flat}：衝刺` : ''; put($('cueText'), text); C.hidden = !text
  if (entry) { const q = Math.ceil(k / .4); if (q !== kicked) { kicked = q; buzz(q < 1 ? 'now' : 'tick') } } else kicked = 0
}
/** link 把操作送出去，拿回自己的狀態 */
export function start(link) {
  const loop = async () => {
    let wait = SOLO ? 14 : 33
    try { const s = link(input); update(SOLO ? s : await s) }
    catch (e) { if (e instanceof TypeError || e.name === 'TimeoutError' || e.name === 'AbortError') { put($('wait'), '連線中斷，重新連線中…'); put($('msg'), '連線中斷，重新連線中…') } if (SOLO || !(e instanceof TypeError)) console.error(e); wait = 500 }
    setTimeout(loop, wait)
  }
  help(); paint()
  if (SOLO) { show('lobby'); loop(); keyboard(); return }
  $('hint').textContent = isSecureContext ? '下一步手機可能會問能不能使用動作感測，請按允許。' : '這個網址只能用觸控，想用體感請掃大螢幕的 QR Code。'
  $('enter').onclick = async () => { input.name = $('name').value; store('name', input.name); await unlock(); paint(); show('lobby'); loop() }
}
/** 用電腦打開單人版時的按鍵 */
function keyboard() {
  const held = {}, grip = { ArrowUp: 'stand', w: 'stand', ArrowDown: 'lie', s: 'lie' }, turn = () => { input.steer = (held.ArrowRight ? 1 : 0) - (held.ArrowLeft ? 1 : 0); input.dash = phase === 'race' && !!held.ArrowDown }, move = { ArrowUp: 'up', ' ': 'up', w: 'up', a: 'left', d: 'right' }
  addEventListener('keydown', e => { const k = e.key.length === 1 ? e.key.toLowerCase() : e.key; if (e.repeat) return; held[k] = true; if (['load', 'lobby'].includes(phase) && k.startsWith('Arrow')) { if (k === 'ArrowLeft') turnLook(-1); if (k === 'ArrowRight') turnLook(1); return e.preventDefault() } if (k === 'j' || k === 's' && phase === 'race') return punch(); if (k.startsWith('Arrow') || k === ' ') e.preventDefault(); turn(); if (k === ' ' && ['load', 'lobby'].includes(phase)) $('ready').click(); else if (k === ' ' && ['score', 'final'].includes(phase)) input.ready = true; else if (before321() && grip[k]) input.start = grip[k]; else if (move[k]) act(move[k]) })
  addEventListener('keyup', e => { held[e.key] = false; turn() }); addEventListener('blur', () => { for (const k in held) held[k] = false; turn() })
}
