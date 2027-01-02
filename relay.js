// 手機送來的操作要先過濾才轉給大螢幕；網址也只放行單純的檔名。從 server.js 分出來，測試才能直接驗
const word = v => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 40)
export const goodId = id => /^[\w-]{8,40}$/.test(id) && !(id in {})
/** 手機 → 大螢幕的格式。jump、hop、shake、attack 都是「按過幾次」，漏接一包也不會少按，重送也不會多按 */
export const relay = m => ({
  id: m.id,
  name: String(m.name || '').trim().slice(0, 8) || '玩家',
  look: word(m.look), start: word(m.start), pose: word(m.pose), ready: m.ready === true, dash: m.dash === true,
  steer: Math.max(-1, Math.min(1, +m.steer || 0)), dir: m.dir < 0 ? -1 : 1, aim: Math.sign(+m.aim || 0),
  jump: m.jump >>> 0, hop: m.hop >>> 0, shake: m.shake >>> 0, attack: m.attack >>> 0,
})
const TYPE = { js: 'text/javascript', html: 'text/html', css: 'text/css', bin: 'application/octet-stream', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json', glb: 'model/gltf-binary' }, PAGE = { '/': 'docs/party.html', '/phone': 'docs/phone.html', '/play': 'docs/index.html', '/cast': 'make/cast.html' }
// 網頁都在 docs/（GitHub Pages 用的也是同一份）。只收單純的檔名，擋掉 .. 跳出資料夾
export const find = path => { if (PAGE[path]) return [PAGE[path], 'text/html']; const m = path.match(/^\/((?:(?:vendor|photo|kit)\/)?[\w.-]+\.(\w+))$/); return m && TYPE[m[2]] ? [`docs/${m[1]}`, TYPE[m[2]]] : /^\/jsm(\/\w+)+\.js$/.test(path) && [`node_modules/three/examples${path}`, TYPE.js] }
