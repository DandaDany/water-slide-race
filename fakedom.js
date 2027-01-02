// 測試用的小型 DOM：讀真正的 HTML 建出元素，讓 node 可以直接執行 pad.js。只做遊戲用得到的部分，不算排版也不畫圖
const VOID = new Set(['meta', 'link', 'input', 'img', 'br'])
class Target {
  on = {}
  addEventListener(n, f) { (this.on[n] ??= []).push(f) }
  removeEventListener(n, f) { this.on[n] = (this.on[n] || []).filter(q => q !== f) }
  /** 觸發事件；回傳有沒有被 preventDefault */
  fire(type, o = {}) { const e = { type, target: this, button: 0, defaultPrevented: false, preventDefault() { this.defaultPrevented = true }, stopPropagation() {}, ...o }; this['on' + type]?.(e); for (const f of [...this.on[type] || []]) f(e); return e.defaultPrevented }
}
export class El extends Target {
  constructor(tag = 'div') {
    super(); this.tagName = tag.toUpperCase(); this.nodes = []; this.parentNode = null; this.attrs = {}; this.dataset = {}; this.hidden = false; this.captured = []; const cls = new Set(); this.cls = cls
    this.style = { setProperty(k, v) { this[k] = v } }; this.classList = { add: (...a) => a.forEach(c => cls.add(c)), remove: (...a) => a.forEach(c => cls.delete(c)), contains: c => cls.has(c), toggle: (c, on = !cls.has(c)) => (on ? cls.add(c) : cls.delete(c), on) }
  }
  get className() { return [...this.cls].join(' ') } set className(v) { this.cls.clear(); for (const c of v.split(/\s+/)) if (c) this.cls.add(c) }
  get children() { return this.nodes.filter(n => n instanceof El) } get lastChild() { return this.nodes.at(-1) } get childNodes() { return this.nodes }
  get textContent() { return this.nodes.map(n => n instanceof El ? n.textContent : n).join('') } set textContent(v) { this.nodes = v === '' ? [] : [String(v)] }
  get previousElementSibling() { const a = this.parentNode.children; return a[a.indexOf(this) - 1] || null }
  get offsetWidth() { return 100 } get clientWidth() { return 360 } get clientHeight() { return 420 }
  append(...a) { for (const n of a) { if (n instanceof El) { n.remove(); n.parentNode = this } this.nodes.push(n instanceof El ? n : String(n)) } }
  replaceChildren(...a) { for (const n of this.children) n.parentNode = null; this.nodes = []; this.append(...a) }
  remove() { if (this.parentNode) this.parentNode.nodes = this.parentNode.nodes.filter(n => n !== this); this.parentNode = null }
  setAttribute(k, v) { this.attrs[k] = String(v) } getAttribute(k) { return this.attrs[k] ?? null }
  click() { this.fire('click') } animate() {} setPointerCapture(i) { this.captured.push(i) }
  getContext() { return this.ctx ??= new Proxy({ canvas: this, fillText: s => (this.texts ??= []).push(s) }, { get: (t, k) => k in t ? t[k] : () => ({ addColorStop() {}, data: [], width: 0 }), set: (t, k, v) => (t[k] = v, true) }) }
  all() { return this.children.flatMap(c => [c, ...c.all()]) }
  is(s) { const m = s.match(/^([a-z]+)?((?:[#.][\w-]+|\[[\w-]+\])*)$/i); if (!m) throw new Error('看不懂的選擇器 ' + s); return (!m[1] || this.tagName === m[1].toUpperCase()) && (m[2].match(/[#.][\w-]+|\[[\w-]+\]/g) || []).every(q => q[0] === '#' ? this.id === q.slice(1) : q[0] === '.' ? this.cls.has(q.slice(1)) : q.slice(1, -1) in this.attrs) }
  querySelectorAll(s) { const parts = s.trim().split(/\s+/); return this.all().filter(e => { if (!e.is(parts.at(-1))) return false; let i = parts.length - 2; for (let p = e.parentNode; p && i >= 0; p = p.parentNode) if (p.is(parts[i])) i--; return i < 0 }) }
  querySelector(s) { return this.querySelectorAll(s)[0] || null }
}
/** 讀 HTML 文字，回傳 document 的替身 */
export function makeDocument(html) {
  const doc = new Target(), root = new El('html'), stack = [root]; let body = null
  html = html.replace(/<!--[\s\S]*?-->|<!doctype[^>]*>/gi, '').replace(/<(script|style|title)\b[\s\S]*?<\/\1>/gi, '')
  for (const [, close, tag, attrs, text] of html.matchAll(/<(\/?)([a-z][\w-]*)((?:\s+[\w-]+(?:="[^"]*"|=[^\s>]+)?)*)\s*\/?>|([^<]+)/gi)) {
    if (text !== undefined) { if (text.trim()) stack.at(-1).append(text.trim()); continue }
    if (close) { const i = stack.findLastIndex(e => e.tagName === tag.toUpperCase()); if (i > 0) stack.length = i; continue }
    if (tag === 'html') continue; const e = new El(tag); stack.at(-1).append(e); if (tag === 'body') body = e; if (!VOID.has(tag)) stack.push(e)
    for (const [, k, a, b] of attrs.matchAll(/([\w-]+)(?:="([^"]*)"|=([^\s>]+))?/g)) { const v = a ?? b ?? ''; e.attrs[k] = v; if (k === 'id') e.id = v; if (k === 'class') e.className = v; if (k === 'hidden') e.hidden = true; if (k.startsWith('data-')) e.dataset[k.slice(5)] = v }
  }
  return Object.assign(doc, { body: body || root, documentElement: root, hidden: false, getElementById: id => root.all().find(e => e.id === id) || null, querySelector: s => root.querySelector(s), querySelectorAll: s => root.querySelectorAll(s), createElement: t => new El(t), createElementNS: (_, t) => new El(t) })
}
/** 裝到全域，pad.js 才讀得到。回傳 { doc, win }；win.fire('keydown', …) 可以模擬鍵盤 */
export function install(html) {
  const doc = makeDocument(html), win = new Target(), bag = new Map(), store = { getItem: k => bag.get(k) ?? null, setItem: (k, v) => bag.set(k, String(v)), removeItem: k => bag.delete(k) }, set = (k, v) => Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true })
  set('document', doc); set('sessionStorage', store); set('localStorage', store); set('screen', { width: 390, height: 780, orientation: { angle: 0, type: 'portrait-primary' } }); set('matchMedia', () => ({ matches: false })); set('isSecureContext', true); set('location', { search: '', hostname: 'localhost' }); set('innerWidth', 390); set('innerHeight', 780); set('devicePixelRatio', 1)
  set('addEventListener', win.addEventListener.bind(win)); set('window', globalThis); set('self', globalThis); return { doc, win }
}
