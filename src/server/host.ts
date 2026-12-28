import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { performance } from 'node:perf_hooks'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { WebSocketServer, WebSocket } from 'ws'
import { basePort } from '../core/protocol.ts'
import { createRoomHub, maxClients, maxMessageBytes } from './rooms.ts'

const html = readFileSync(join(__dirname, 'index.html'))
const host = process.env.HOST || '127.0.0.1'
const port = Number(process.env.PORT || basePort)
const server = createServer((req, res) => {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Referrer-Policy', 'no-referrer')
  if (req.method !== 'GET' && req.method !== 'HEAD') return res.writeHead(405).end()
  if (req.url === '/health')
    return res.writeHead(200, { 'Content-Type': 'text/plain' }).end('Stormwire OK')
  if (req.url?.split('?')[0] !== '/' && req.url?.split('?')[0] !== '/index.html')
    return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': html.byteLength })
  res.end(req.method === 'HEAD' ? undefined : html)
})

const hub = createRoomHub(() => performance.now())
const wss = new WebSocketServer({
  noServer: true,
  maxPayload: maxMessageBytes,
  perMessageDeflate: false,
})
server.on('upgrade', (req, socket, head) => {
  let same = false
  try {
    same = new URL(req.headers.origin || '').host === req.headers.host
  } catch {}
  if (!same || req.url !== '/wire' || hub.size >= maxClients) {
    socket.destroy()
    return
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req))
})

const alive = new WeakSet<WebSocket>()
wss.on('connection', (ws) => {
  alive.add(ws)
  const peer = hub.connect({
    send(json) {
      if (ws.readyState === WebSocket.OPEN && ws.bufferedAmount < 512000) ws.send(json)
    },
    close(code, reason) {
      ws.close(code, reason)
    },
  })
  ws.on('message', (data, binary) => peer.message(binary ? null : data.toString()))
  ws.on('pong', () => {
    alive.add(ws)
  })
  ws.on('error', () => ws.terminate())
  ws.on('close', peer.close)
})
setInterval(hub.advance, 60).unref()
setInterval(() => {
  hub.sweep()
  for (const ws of wss.clients) {
    if (!alive.delete(ws)) ws.terminate()
    else if (ws.readyState === WebSocket.OPEN) ws.ping()
  }
}, 25000).unref()
server.listen(port, host, () => {
  const address = server.address()
  const bound = typeof address === 'object' && address ? address.port : port
  if (host !== '0.0.0.0') {
    console.log('Stormwire • http://' + host + ':' + bound + '/')
    return
  }
  console.log('Stormwire - host and guests should use the same LAN address.')
  console.log('Local only: http://127.0.0.1:' + bound + '/')
  for (const addresses of Object.values(networkInterfaces())) {
    for (const a of addresses ?? []) {
      if (
        a.family !== 'IPv4' ||
        a.internal ||
        !/^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)
      )
        continue
      console.log('LAN: http://' + a.address + ':' + bound + '/')
    }
  }
})
