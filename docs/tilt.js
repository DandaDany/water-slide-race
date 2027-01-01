// 讀動作感測器，不碰畫面，node test.js 可以直接測。慢慢傾斜給角度，快速一翻給手勢
const { abs, sin, cos, asin, atan2, hypot, sign, max, min, exp, PI } = Math, DEG = 180 / PI, num = v => typeof v === 'number' && !Number.isNaN(v)
const SIDE = 20, UP = 15, HOLD = .12, SWING = .95 // SWING：甩手機的力道，約每秒 9.5 公尺的加速度撐 0.1 秒。翻多快才算：最近 0.12 秒大約要轉過這麼多度。平常閃躲約每秒 100 度，累積不到

/** 回傳 read(樣本)。樣本：acc 去掉重力的加速度、all 含重力的加速度、rate 角速度、turn 螢幕轉了幾度（弧度）、dt 秒 */
export function makeTilt() {
  let g, s = 1, side = 0, lift = 0, gx = 0, gy = 0, rest = 0, busy = false, wait = 0, calm = 0, roll = 0, lean, was
  return ({ acc, all, rate, turn = 0, dt }, zero = 0, hard = 1) => {
    const has = num(acc?.x), raw = has ? [all.x - acc.x, all.y - acc.y, all.z - acc.z] : [all.x, all.y, all.z], push = has ? hypot(acc.x, acc.y, acc.z) : abs(hypot(...raw) - 9.8)
    g = g ? g.map((v, i) => v + (raw[i] - v) * (has ? 1 : push < 6 ? .25 : 0)) : raw // 沒有線性加速度的手機，只好慢慢平均
    const c = cos(turn), d = sin(turn), X = g[0] * c - g[1] * d, Y = g[0] * d + g[1] * c, Z = g[2], n = hypot(X, Y, Z) || 1
    // iOS 與 Android 的重力正負相反；看螢幕時「上」一定朝螢幕上緣或正面，用這點判斷，不靠機型
    if (abs(Y + Z) > 4) s = sign(Y + Z)
    const now = [asin(max(-1, min(1, -s * X / n))) * DEG, atan2(s * Y, s * Z) * DEG]; let R, U
    // Chrome 和 Safari 的 alpha、beta、gamma 都依序是繞 x、y、z 軸（查過兩邊原始碼，和部分文件寫的不同）
    if (num(rate?.alpha)) { const y = rate.alpha * d + rate.beta * c, q = y - rate.gamma; U = rate.alpha * c - rate.beta * d; R = sign(q) * min(abs(q), hypot(y, rate.gamma)) } else { R = was ? (now[0] - was[0]) / dt : 0; U = was ? ((now[1] - was[1] + 540) % 360 - 180) / dt : 0 }
    was = now; const k = exp(-dt / HOLD), fast = max(abs(R), abs(U)); side = side * k + R * dt; lift = lift * k + U * dt
    if (fast < 140) roll += (now[0] - roll) * .4 // 正在大力翻的時候，不要連帶轉彎
    lean = lean === undefined ? now[1] : lean + (now[1] - lean) * (1 - exp(-dt / .45)) // 取平均，搖手機時才不會一下站一下躺
    calm = fast < 60 ? calm + dt : 0; wait -= dt; if (busy && wait <= 0 && calm > .07) busy = false
    let move = ''; const a = abs(side) / (SIDE * hard), b = lift / (UP * hard)
    // 翻完一定會翻回來：要等手停下來才認下一次；而且要翻過正中間才算，回正不算
    if (!busy && max(a, b) > 1) { if (b > a) move = 'up'; else if (sign(side) * (now[0] - zero) > 4) move = side < 0 ? 'left' : 'right' }
    if (move) { busy = true; wait = .3; side = lift = 0 }
    // 甩手機：翻得夠快，或整支手機來回晃。左右甩是 punch，上下甩是 kick
    const e = has ? [acc.x, acc.y, acc.z] : raw.map((v, i) => v - g[i]), ax = e[0] * c - e[1] * d, j = exp(-dt / .1); gx = gx * j + abs(ax) * dt; gy = gy * j + hypot(e[0] * d + e[1] * c, e[2]) * dt; rest -= dt
    let swing = move ? move === 'up' ? 'kick' : 'punch' : ''
    if (!swing && rest <= 0) { const turn = max(a, abs(lift) / (UP * hard)); if (turn > .8 || gx + gy > SWING * hard) swing = (turn > .45 ? a > abs(lift) / (UP * hard) : gx > gy) ? 'punch' : 'kick' }
    if (swing) { rest = .35; gx = gy = 0 }
    return { roll, pitch: lean, push, move, swing } // pitch：平放 0 度，直拿 90 度
  }
}
