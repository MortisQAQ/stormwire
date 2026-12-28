import { createRoomHub, maxClients } from '../server/rooms.ts'

// The adapter only needs these additions to the standard browser/Node fetch types.
interface Env {
  ALLOWED_ORIGIN: string
  ROOMS: {
    idFromName(name: string): unknown
    get(id: unknown): { fetch(request: Request): Promise<Response> }
  }
}
declare const WebSocketPair: new () => {
  0: WebSocket
  1: WebSocket & { accept(): void }
}

function reply(text: string, status: number) {
  return new Response(text, { status, headers: { 'Cache-Control': 'no-store' } })
}

export default {
  fetch(request: Request, env: Env) {
    const url = new URL(request.url)
    if (request.method !== 'GET') return reply('Method not allowed', 405)
    if (url.pathname === '/health') return reply('Stormwire OK', 200)
    if (url.pathname !== '/wire' || url.search) return reply('Not found', 404)
    if (request.headers.get('Upgrade')?.toLowerCase() !== 'websocket')
      return reply('WebSocket required', 426)
    if (!env.ALLOWED_ORIGIN || request.headers.get('Origin') !== env.ALLOWED_ORIGIN)
      return reply('Origin not allowed', 403)

    // One bounded room registry across every edge. A guessed code cannot
    // allocate another Durable Object. Empty lobbies leave no persistent data.
    const id = env.ROOMS.idFromName('stormwire-v1')
    return env.ROOMS.get(id).fetch(request)
  },
}

export class StormwireRooms {
  private last = 0
  private hub = createRoomHub(() => (this.last = Math.max(this.last, Date.now())))
  private tick?: ReturnType<typeof setInterval>
  private cleanup?: ReturnType<typeof setInterval>

  private schedule() {
    if (this.hub.playing && !this.tick) {
      this.tick = setInterval(() => {
        this.hub.advance()
        if (!this.hub.playing) this.schedule()
      }, 60)
    } else if (!this.hub.playing && this.tick) {
      clearInterval(this.tick)
      this.tick = undefined
    }
    if (this.hub.size && !this.cleanup) {
      this.cleanup = setInterval(() => {
        this.hub.sweep()
        this.schedule()
      }, 15000)
    } else if (!this.hub.size && this.cleanup) {
      clearInterval(this.cleanup)
      this.cleanup = undefined
    }
  }

  fetch() {
    if (this.hub.size >= maxClients) return reply('All seats in use', 503)
    const { 0: client, 1: socket } = new WebSocketPair()
    socket.accept()
    const peer = this.hub.connect({
      send(json) {
        if (socket.readyState === WebSocket.OPEN) socket.send(json)
      },
      close(code, reason) {
        if (socket.readyState === WebSocket.OPEN) socket.close(code, reason)
      },
    })
    const disconnect = () => {
      peer.close()
      this.schedule()
    }
    socket.addEventListener('message', (event) => {
      peer.message(event.data)
      this.schedule()
    })
    socket.addEventListener('close', disconnect)
    socket.addEventListener('error', disconnect)
    this.schedule()
    const init: ResponseInit & { webSocket: WebSocket } = { status: 101, webSocket: client }
    return new Response(null, init)
  }
}
