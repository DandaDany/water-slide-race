// 只負責轉送：手機用 POST 送操作並取回狀態，大螢幕用 SSE 收操作。
// 不用 WebSocket，因為 iOS 對自簽憑證的 wss 常會直接拒絕，一般請求則可以手動放行。
import http from 'node:http'
import https from 'node:https'
import os from 'node:os'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import QRCode from 'qrcode'

const PORT = +process.env.PORT || 8090
const TLS_PORT = +process.env.TLS_PORT || 8443
const root = new URL('.', import.meta.url)
const ip = process.env.HOST_IP || Object.entries(os.networkInterfaces())
  .filter(([name]) => !/^(utun|bridge|awdl|llw)/.test(name))
  .flatMap(([, list]) => list).find(a => a.family === 'IPv4' && !a.internal)?.address || '127.0.0.1'
const phoneUrl = `https://${ip}:${TLS_PORT}/phone`
const touchUrl = `http://${ip}:${PORT}/phone`

function certificate() {
  const dir = new URL('.cert/', root)
  const key = new URL(`${ip}.key`, dir), crt = new URL(`${ip}.crt`, dir), cnf = new URL('openssl.cnf', dir)
  if (!existsSync(crt)) {
    mkdirSync(dir, { recursive: true, mode: 0o700 })
    writeFileSync(cnf, `[req]\ndistinguished_name=dn\nx509_extensions=ext\nprompt=no\n[dn]\nCN=${ip}\n[ext]\nsubjectAltName=IP:${ip}\nextendedKeyUsage=serverAuth\n`)
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365',
      '-config', decodeURIComponent(cnf.pathname), '-keyout', decodeURIComponent(key.pathname), '-out', decodeURIComponent(crt.pathname)], { stdio: 'pipe' })
  }
  return { key: readFileSync(key), cert: readFileSync(crt) }
}

// 網頁都在 docs/（GitHub Pages 用的也是同一份）。只收單純的檔名，擋掉 .. 跳出資料夾
const TYPE = { js: 'text/javascript', html: 'text/html', css: 'text/css', bin: 'application/octet-stream', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', json: 'application/json' }, PAGE = { '/': 'docs/party.html', '/phone': 'docs/phone.html', '/play': 'docs/index.html', '/cast': 'make/cast.html' }
const find = path => { if (PAGE[path]) return [PAGE[path], 'text/html']; const m = path.match(/^\/((?:(?:vendor|photo)\/)?[\w.-]+\.(\w+))$/); return m && TYPE[m[2]] ? [`docs/${m[1]}`, TYPE[m[2]]] : /^\/jsm(\/\w+)+\.js$/.test(path) && [`node_modules/three/examples${path}`, TYPE.js] }
const qr = await QRCode.toString(phoneUrl, { type: 'svg', margin: 1 })

let screen = null, state = { phase: 'offline', players: {} }

const isLocal = req => /^(::1|(::ffff:)?127\.0\.0\.1)$/.test(req.socket.remoteAddress || '')

const word = v => String(v ?? '').replace(/[^\w-]/g, '').slice(0, 40)

async function body(req) {
  let text = ''
  for await (const chunk of req) if ((text += chunk).length > 20000) throw new Error('too large')
  return JSON.parse(text)
}

async function handle(req, res) {
  const path = req.url.split('?')[0]
  const send = (type, data, code = 200) => res.writeHead(code, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store' }).end(data)
  try {
    if (req.method === 'POST' && path === '/input') {
      const m = await body(req)
      if (!/^[\w-]{8,40}$/.test(m.id) || m.id in {}) return send('text/plain', 'bad id', 400)
      screen?.write(`data: ${JSON.stringify({
        id: m.id,
        name: String(m.name || '').trim().slice(0, 8) || '玩家',
        look: word(m.look), start: word(m.start), pose: word(m.pose), ready: m.ready === true,
        steer: Math.max(-1, Math.min(1, +m.steer || 0)), dir: m.dir < 0 ? -1 : 1, aim: Math.sign(+m.aim || 0),
        jump: m.jump >>> 0, hop: m.hop >>> 0, shake: m.shake >>> 0, shoot: m.shoot >>> 0, kick: m.kick >>> 0, punch: m.punch >>> 0, target: word(m.target),
      })}\n\n`)
      return send('application/json', JSON.stringify({ phase: screen ? state.phase : 'offline', stage: state.stage, me: state.players[m.id] }))
    }
    if (path === '/events' || path === '/state') {
      if (!isLocal(req)) return send('text/plain', '大螢幕只能在這台電腦上開', 403)
      if (path === '/state' && req.method === 'POST') { state = await body(req); return send('text/plain', '') }
      screen?.end()
      screen = res
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' }).write(':ok\n\n')
      return req.on('close', () => { if (screen === res) screen = null })
    }
    if (path === '/qr.svg') return send('image/svg+xml', qr)
    if (path === '/urls') return send('application/json', JSON.stringify({ phoneUrl, touchUrl }))
    const file = find(path)
    if (!file) return send('text/plain', 'not found', 404)
    if (!existsSync(new URL(file[0], root))) return send('text/plain', 'not found', 404)
    send(file[1], readFileSync(new URL(file[0], root)))
  } catch (e) {
    if (!res.headersSent) send('text/plain', 'bad request', 400)
  }
}

http.createServer(handle).listen(PORT)
https.createServer(certificate(), handle).listen(TLS_PORT)
console.log(`大螢幕：  http://localhost:${PORT}\n手機體感：${phoneUrl}\n手機觸控：${touchUrl}（不用過憑證警告，但沒有體感）`)
