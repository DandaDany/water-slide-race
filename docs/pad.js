// 手把：傾斜、甩動、換道按鈕、震動、事件通知。分開的手機手把（phone.html）和手機單人版（index.html）共用
import { POSES, STARTS, COLORS, EVENTS, AMMO } from './game.js'
import { CAST } from './cast.js'
const SOLO = document.body.dataset.mode === 'solo', $ = id => document.getElementById(id), { min, max, abs, sign, hypot, PI, asin, sin, cos } = Math
const store = (k, v) => { try { return v === undefined ? sessionStorage.getItem(k) : sessionStorage.setItem(k, v) } catch { return null } }
const id = store('id') || Array.from(crypto.getRandomValues(new Uint8Array(12)), b => b.toString(16).padStart(2, '0')).join('')
store('id', id)
const input = { id, name: '', look: store('look') || CAST[Math.random() * CAST.length | 0].id, steer: 0, aim: 0, jump: 0, hop: 0, dir: 1, shake: 0, shoot: 0, target: '', pose: 'sit', start: 'steady', ready: false }
let motion = false, roll = 0, zero = 0, flip = 1, events = -1, phase = '', me = null, alerted = '', kicked = 0, kept = '', lastJump = 0, lastShake = 0, tick = 0
if (!SOLO) $('name').value = store('name') || ''

// ───────── 震動：Android 直接震；iPhone 沒有網頁震動，用系統開關的輕震、閃光和聲音代替 ─────────
const BUZZ = { hit: [120, 40, 180], bump: [70], sea: [60, 50, 60, 50, 400], edge: [90, 60, 90], land: [40], perfect: [30, 30, 30, 30, 140], boost: [25, 25, 40, 25, 60, 25, 90], food: [25], item: [30, 40, 30], free: [40, 40, 40], stuck: [60, 60, 60, 60, 60, 60, 60], block: [40, 30, 120], aimed: [180, 60, 180], warn: [200, 80, 200, 80, 200], no: [20, 40, 20], win: [80, 60, 80, 60, 80, 60, 400],
  octopus: [60, 40, 110, 40, 180, 40, 260], aliens: [20, 30, 20, 30, 20, 30, 20, 30, 20, 30, 20, 30, 200], wave: [40, 20, 60, 20, 90, 20, 130, 20, 200], jet: [35, 15, 35, 15, 35, 15, 35, 15, 35, 15, 35, 15, 250], tick: [18], now: [90] }
const FLASH = { hit: '#ff3b3b', bump: '#ff9a3b', sea: '#2f7bff', perfect: '#ffe14a', warn: '#ffffff', aimed: '#ff3bd0', boost: '#4dfff0', stuck: '#ffb020', win: '#ffe14a', octopus: '#ff5fa8', aliens: '#7dff6a', wave: '#4fc8ff', jet: '#ff8a3b', now: '#25d366' }
const canBuzz = !!navigator.vibrate; let A
function buzz(name) {
  const p = BUZZ[name]; if (!p) return
  if (canBuzz) navigator.vibrate(p); else { let t = 0; p.forEach((ms, i) => { if (!(i % 2)) { setTimeout(() => $('haptic').click(), t); beep(ms, t, name) } t += ms }) }
  if (FLASH[name]) $('flash').animate([{ background: FLASH[name], opacity: canBuzz ? .35 : .7 }, { background: FLASH[name], opacity: 0 }], { duration: canBuzz ? 260 : 420 })
}
function beep(ms, wait, name) { if (A?.state !== 'running') return; const t = A.currentTime + wait / 1000, o = A.createOscillator(), g = A.createGain(); o.type = 'triangle'; o.frequency.value = { hit: 110, bump: 140, sea: 90, stuck: 180, warn: 880, aimed: 740, perfect: 1200, now: 1050, tick: 660 }[name] || 420; g.gain.setValueAtTime(.28, t); g.gain.exponentialRampToValueAtTime(.001, t + max(.05, ms / 1000)); o.connect(g).connect(A.destination); o.start(t); o.stop(t + max(.06, ms / 1000)) }

// ───────── 畫面 ─────────
const show = name => ['join', 'lobby', 'race'].forEach(k => $(k)?.classList.toggle('on', k === name))
const put = (e, s) => { if (e.textContent !== s) e.textContent = s }
const face = look => { const i = max(0, CAST.findIndex(c => c.id === look)), e = document.createElement('span'); e.className = 'face'; e.style.backgroundPosition = `${i % 5 * 25}% ${(i / 5 | 0) * 100}%`; return e }
function button(box, key, value, ...inside) { const b = document.createElement('button'); b.append(...inside); b.dataset.key = value; b.addEventListener(box.id === 'poses' ? 'pointerdown' : 'click', () => { input[key] = value; if (key === 'look') store('look', value); buzz('tick'); paint() }); box.append(b) }
for (const c of CAST) button($('looks'), 'look', c.id, face(c.id), c.name)
for (const [k, v] of Object.entries(STARTS)) button($('starts'), 'start', k, v.name, Object.assign(document.createElement('small'), { textContent: v.info }))
for (const [k, v] of Object.entries(POSES)) { button($('poses'), 'pose', k, v.name); $('info').append(`${v.name}：${v.info}`, document.createElement('br')) }
function paint() {
  const look = phase === 'lobby' && me?.look || input.look
  for (const [box, v] of [['looks', look], ['starts', input.start], ['poses', input.pose]]) for (const b of $(box).children) b.setAttribute('aria-pressed', b.dataset.key === v)
  $('ready').setAttribute('aria-pressed', input.ready); if (!SOLO) put($('ready'), input.ready ? '等其他人…（再按取消）' : phase === 'final' ? '再來一場' : '準備好了')
}

// ───────── 操作 ─────────
// 三件事完全分開：傾斜只在水道內閃躲、上甩或大按鈕是直直跳、換水道一定要按住按鈕再放開
const stuck = () => phase === 'race' && !!me?.stuck, flying = () => phase === 'race'
function jump() { const now = performance.now(); if (now - lastJump < 380) return; lastJump = now; input.jump++; buzz('tick') }
function shake() { const now = performance.now(); if (now - lastShake < 110) return; lastShake = now; input.shake++; buzz('tick') }
const g0 = { x: 0, y: 0, z: 0 }
function onMotion(e) {
  const g = e.accelerationIncludingGravity; if (!g || g.x === null) return
  if (!motion) { motion = true; if (!SOLO) $('pad').hidden = true; put($('pad'), ''); help() }
  const a = e.acceleration, size = hypot(g.x, g.y, g.z), has = a && a.x !== null, push = has ? hypot(a.x, a.y, a.z) : abs(size - 9.8)
  if (push < 6) for (const k of 'xyz') g0[k] += (g[k] - g0[k]) * .25
  const still = hypot(g0.x, g0.y, g0.z) || 1
  if (flying()) {
    if (stuck()) { if (push > 9) shake() }
    // 只認「往上」的甩動。左右急轉是橫向的，不會被當成跳；瞄準換道時也不算
    else if (!input.aim) { const up = has ? (a.x * g0.x + a.y * g0.y + a.z * g0.z) / still : size - 9.8; if (up > 11 && (!has || up > push * .72)) jump() }
  }
  if (push > 6) return
  // iOS 與 Android 的重力正負相反；看螢幕時「上」一定朝螢幕上緣或正面，用這點判斷，不靠機型
  const turn = (screen.orientation?.angle ?? window.orientation ?? 0) * PI / 180, up = g0.z + g0.x * sin(turn) + g0.y * cos(turn), s = abs(up) > 4 ? sign(up) : onMotion.s || 1; onMotion.s = s
  roll += (asin(max(-1, min(1, -s * (g0.x * cos(turn) - g0.y * sin(turn)) / still))) * 180 / PI - roll) * .4
  // 4 度內不動；之後小角度細、大角度快，30 度到底
  if (touching) return // 手指正在拖的時候聽手指的
  const q = (roll - zero) * flip, m = min(1, max(0, abs(q) - 4) / 26); input.steer = sign(q) * m ** 1.35
}
function help() { put($('how'), `${motion ? '左右傾斜' : '手指左右滑'}：在水道裡閃躲，不會換道。${motion ? '往上甩手機或按' : '按'}大按鈕：直直往上跳。左右「換道」：按住瞄準，綠色才放開；想取消就把手指滑開。被抱住時${motion ? '搖手機' : '連按大按鈕'}。`) }
$('jump').addEventListener('pointerdown', () => stuck() ? shake() : jump())
for (const [k, dir] of [['hopL', -1], ['hopR', 1]]) {
  const b = $(k); let since = 0
  const end = go => { if (!since) return; const held = performance.now() - since; since = 0; input.aim = 0; b.className = 'hop'; if (go && held >= 180) { input.dir = dir; input.hop++; buzz('land') } else if (go) { put($('msg'), '要按住瞄準，再放開'); put(b.lastChild, '要按久一點再放開'); shown = '' } }
  b.addEventListener('pointerdown', e => { try { b.setPointerCapture(e.pointerId) } catch {} since = performance.now(); input.aim = dir; buzz('tick'); colour() })
  b.addEventListener('pointermove', e => { const r = b.getBoundingClientRect(); if (e.clientX < r.left - 24 || e.clientX > r.right + 24 || e.clientY < r.top - 24 || e.clientY > r.bottom + 24) end(false) })
  b.addEventListener('pointerup', () => end(true)); b.addEventListener('pointercancel', () => end(false))
}
let shown = ''
function colour() {
  const b = input.aim && $(input.aim < 0 ? 'hopL' : 'hopR'), a = input.aim && me?.aim?.[input.aim < 0 ? 0 : 1] || ''; if (!b) { if (shown) { shown = ''; for (const k of ['hopL', 'hopR']) put($(k).lastChild, '按住瞄準，放開跳') } return }
  b.className = `hop aim ${a}`; const s = input.aim + a; if (s !== shown) { shown = s; put(b.lastChild, { ok: '放開！跳得到', edge: '勉強，會掛在邊緣', sea: '太遠，會掉下去', lie: '躺著不能換道' }[a] || '現在不能換道'); if (a === 'ok') buzz('item') }
}
// 單人版整個畫面都能拖，以手指落點為中心；手把版只有一條，中間就是正中
let touching = false, grab = 0; const pad = e => { if (!touching) return; const b = $('pad').getBoundingClientRect(), q = SOLO ? (e.clientX - grab) / 70 : ((e.clientX - b.left) / b.width - .5) * 2.4; input.steer = max(-1, min(1, sign(q) * max(0, abs(q) - .08))) }
$('pad').addEventListener('pointerdown', e => { touching = true; grab = e.clientX; if (SOLO) put($('pad'), ''); $('pad').setPointerCapture(e.pointerId); pad(e) }); $('pad').addEventListener('pointermove', pad); for (const n of ['pointerup', 'pointercancel']) $('pad').addEventListener(n, () => { touching = false; input.steer = 0 })
$('ready').onclick = async () => { if (SOLO) await unlock(); input.ready = !input.ready; buzz('tick'); paint() }
for (const b of document.querySelectorAll('[data-go]')) b.onclick = () => { input.ready = true }
$('flip').onclick = () => { flip = -flip; $('flip').setAttribute('aria-pressed', flip < 0) }
$('test').onclick = () => buzz('jet')
$('keep').onclick = () => { kept = me?.ammo || ''; $('attack').hidden = true }

/** 一定要在點擊當下做：開聲音、要動作感測權限、全螢幕 */
let open = false
async function unlock() {
  if (open) return; open = true
  if (!SOLO) try { A = new AudioContext(); A.resume() } catch {} // 單人版已經有遊戲音效
  const ask = window.DeviceMotionEvent?.requestPermission?.() // iPhone 只在點擊的同一刻肯問，要排第一個
  if (SOLO && matchMedia('(pointer:coarse)').matches) document.documentElement.requestFullscreen?.({ navigationUI: 'hide' }).then(() => screen.orientation?.lock?.(screen.orientation.type)).catch(() => {}) // 鎖住方向，傾斜才不會把畫面轉掉；iPhone 不支援
  try { await ask } catch {} // 拒絕就用觸控
  addEventListener('devicemotion', onMotion); navigator.wakeLock?.request('screen').catch(() => {})
}
document.addEventListener('visibilitychange', () => { if (!document.hidden && open) navigator.wakeLock?.request('screen').catch(() => {}) })

// ───────── 大螢幕回來的狀態 ─────────
const ICON = { octopus: '🐙', pirates: '🏴‍☠️', aliens: '🛸', wave: '🌊', jet: '🚤' }
function update(s) {
  const p = s.phase; me = s.me
  if (p !== phase) {
    phase = p; input.ready = false
    if (p === 'intro') { input.pose = 'sit'; events = -1; kept = alerted = '' }
    if (p === 'countdown' && motion && abs(roll) < 25) zero = roll // 開跑前自動把目前角度當正中間
    if (p === 'race') { buzz('now'); if (SOLO) setTimeout(() => put($('pad'), ''), 4000) } if (p === 'score' || p === 'final') buzz('win'); paint()
  }
  const racing = me?.place && ['intro', 'countdown', 'race'].includes(p); show(racing ? 'race' : SOLO && p !== 'lobby' ? '' : 'lobby'); if (me && p === 'lobby') paint()
  put($('title'), me?.place && (p === 'score' || p === 'final') ? `${p === 'final' ? '比賽結束' : `這關第 ${me.place} 名`}，共 ${me.points} 分` : '選角色')
  put($('wait'), p === 'offline' ? '大螢幕還沒打開。' : !me ? '這場已經開始或人滿了，請等下一場。' : p === 'score' ? '可以換起始姿勢。大家都按準備好，就直接下一關。' : '')
  $('looks').hidden = p === 'score'; if (!racing) return
  put($('place'), `第 ${me.place} 名`); put($('speed'), me.time ? `${me.time.toFixed(2)} 秒` : `${me.kmh} km/h`); $('stam').style.width = me.stam + '%'
  const c = COLORS[me.k]; put($('lane'), me.bowl ? '漩渦碗' : c ? c[0] + '色水道' : ''); document.body.style.setProperty('--lane', c ? c[1] : '#49b8d8'); colour()
  if (events < 0) events = me.events; if (me.events !== events) { events = me.events; if (me.buzz !== 'warn') { put($('msg'), me.event); buzz(me.buzz) } }
  if (p !== 'race') { put($('msg'), p === 'intro' ? `第 ${s.stage + 1} 關` : motion ? '拿好手機，現在的角度就是正中間' : '手指在畫面上左右拖，就能轉彎'); return }
  // 事件預告只在手機上出現
  const a = me.alert, key = a ? a.type + a.k : ''; $('alert').hidden = !a
  if (a) { const e = EVENTS[a.type], [name, color] = COLORS[a.k], n = Math.ceil(a.sec); $('alert').style.setProperty('--c', color); put($('alert').querySelector('.icon'), ICON[a.type]); put($('alert').querySelector('b'), e.name); put($('alert').querySelector('.tip'), e.tip(name)); put($('alert').querySelector('em'), `${n}`); if (key !== alerted) { buzz('warn'); tick = n } else if (n < tick) { tick = n; if (n < 4) buzz('tick') } } alerted = key
  // 大按鈕：平常是跳，被抱住是甩開，特技入口前提示完美起跳
  const J = $('jump'), can = POSES[input.pose].jump, k = me.kick, near = k !== null && k !== undefined && can && !me.stuck; J.classList.toggle('shake', !!me.stuck); J.classList.toggle('off', !can && !me.stuck); J.classList.toggle('now', near && abs(k) < .2)
  put($('jumpText'), me.stuck ? (motion ? '快搖手機甩掉！' : '連按甩掉！') : !can ? '躺平不能跳' : near ? (abs(k) < .2 ? '現在跳！' : '準備跳…') : '跳！'); $('ring').style.opacity = near && k > 0 ? 1 : 0; if (near) { $('ring').style.transform = `scale(${1 + max(0, k) * 1.6})`; const q = Math.ceil(k / .4); if (q !== kicked) { kicked = q; buzz(q < 1 ? 'now' : 'tick') } } else kicked = 0
  // 攻擊道具
  const list = me.targets, open = !!list?.length && kept !== me.ammo; if (!me.ammo) kept = ''; $('attack').hidden = !open
  if (open) { put($('attackText'), `拿到${AMMO[me.ammo]}！要丟誰？`); const want = list.slice(0, 5).map(t => t[0]).join(); if ($('targets').dataset.key !== want) { $('targets').dataset.key = want; $('targets').replaceChildren(...list.slice(0, 5).map(([id, name, look]) => { const b = document.createElement('button'); b.append(face(look), name); b.onclick = () => { input.target = id; input.shoot++; buzz('item'); $('attack').hidden = true; kept = me.ammo }; return b })) } }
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
  const held = {}, key = e => e.key.length === 1 ? e.key.toLowerCase() : e.key, tap = (b, n) => b.dispatchEvent(new PointerEvent(n, { pointerId: 1 })), turn = () => { input.steer = (held.ArrowRight ? 1 : 0) - (held.ArrowLeft ? 1 : 0) }, side = { a: $('hopL'), d: $('hopR') }
  addEventListener('keydown', e => { const k = key(e); if (e.repeat) return; held[k] = true; if (k.startsWith('Arrow') || k === ' ') e.preventDefault(); if (k === 'ArrowLeft' || k === 'ArrowRight') turn(); if (k === ' ') { if (phase === 'race') stuck() ? shake() : jump(); else if (phase === 'lobby') $('ready').click(); else input.ready = true } if (k === 'ArrowUp') stuck() ? shake() : jump(); if (side[k]) tap(side[k], 'pointerdown'); const p = Object.keys(POSES)['123'.indexOf(k)]; if (p) { input.pose = p; paint() } if (k === 'z') $('targets').firstChild?.click() })
  addEventListener('keyup', e => { const k = key(e); held[k] = false; if (k === 'ArrowLeft' || k === 'ArrowRight') turn(); if (side[k]) tap(side[k], 'pointerup') })
}
