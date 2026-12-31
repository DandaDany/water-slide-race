// 音效全部即時合成，不用音檔。瀏覽器要先有一次點擊或按鍵才准出聲
let A, out, noise, rush, rushF
export function wake() {
  if (A) return A.resume(); A = new AudioContext(); out = A.createGain(); out.gain.value = .5; out.connect(A.destination)
  noise = A.createBuffer(1, A.sampleRate * 2, A.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
  const s = A.createBufferSource(); s.buffer = noise; s.loop = true; rushF = A.createBiquadFilter(); rushF.type = 'bandpass'; rushF.Q.value = .5; rush = A.createGain(); rush.gain.value = 0; s.connect(rushF).connect(rush).connect(out); s.start()
}
const env = (g, v, t, len) => { g.gain.setValueAtTime(.0001, t); g.gain.linearRampToValueAtTime(v, t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + len) }
function tone(f0, f1, len, v = .2, type = 'sine', wait = 0) { const t = A.currentTime + wait, o = A.createOscillator(), g = A.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len); env(g, v, t, len); o.connect(g).connect(out); o.start(t); o.stop(t + len + .02) }
function hiss(f, len, v = .3, q = .8, wait = 0) { const t = A.currentTime + wait, s = A.createBufferSource(), b = A.createBiquadFilter(), g = A.createGain(); s.buffer = noise; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(f * .4, t + len); env(g, v, t, len); s.connect(b).connect(g).connect(out); s.start(t, Math.random()); s.stop(t + len) }
const tune = (n, gap, v = .13, type = 'triangle') => n.forEach((f, i) => tone(f, f, gap * 1.8, v, type, i * gap))
const PLAY = {
  hit: () => { tone(170, 60, .22, .4, 'square'); hiss(900, .2, .35) }, bump: () => { tone(260, 120, .16, .3); tone(520, 180, .1, .12, 'square') }, food: () => tune([660, 880, 1175], .06), boost: () => { tone(180, 900, .5, .16, 'sawtooth'); hiss(2400, .6, .3) }, perfect: () => { tune([784, 988, 1319, 1568], .055, .16); hiss(3200, .5, .22) },
  land: () => hiss(1300, .35, .45), splash: () => { hiss(700, .7, .75, .4); hiss(2600, .45, .4) }, edge: () => { tone(300, 200, .2, .2, 'square'); hiss(1000, .25, .3) }, sea: () => { tone(900, 140, .9, .2); hiss(700, .9, .5, .5, .5) }, stuck: () => tune([392, 330, 294], .09, .15, 'square'), free: () => tune([523, 784], .07), block: () => { tone(1200, 700, .25, .2, 'square') },
  octopus: () => { tone(80, 190, .9, .4, 'sawtooth'); hiss(400, .9, .4) }, aliens: () => { for (let i = 0; i < 6; i++) tone(500 + i * 60, 1100 + i * 60, .16, .12, 'sine', i * .13) }, wave: () => hiss(500, 1.6, .7, .4), jet: () => { tone(90, 420, .8, .25, 'sawtooth'); hiss(1800, .9, .35) }, boom: () => { tone(120, 34, .7, .6); hiss(500, .8, .7, .4) },
  aimed: () => tune([988, 740, 988], .08, .13, 'square'), item: () => tune([587, 740, 880], .07), count: () => tone(523, 523, .18, .3, 'triangle'), go: () => { tone(1047, 1047, .5, .3, 'triangle'); hiss(2000, .5, .3) }, win: () => tune([523, 659, 784, 1047, 784, 1047], .11, .17), no: () => tone(200, 150, .2, .2, 'square'),
}
export const play = n => A?.state === 'running' && PLAY[n]?.()
/** 水聲跟著速度變大變尖 */
export const flow = v => { if (A?.state !== 'running') return; rush.gain.setTargetAtTime(Math.min(.34, v * .0062), A.currentTime, .12); rushF.frequency.setTargetAtTime(380 + v * 32, A.currentTime, .12) }
