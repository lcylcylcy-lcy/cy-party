// cyparty online relay — Cloudflare Workers + Durable Objects.
// One Durable Object per room code. Pure message relay, mirrors the old
// MQTT topic semantics so the game logic (host coordination) is unchanged:
//   guest --{route:'to-host'}--> host
//   host  --{route:'broadcast'}--> all guests
//   host  --{route:'to-guest', to:<clientId>}--> one guest
// Payload forwarded verbatim is `msg` (JSON object with `from` set by client).
// Presence: server notifies host {type:'__peer_left',from} / guests
// {type:'__host_left',from:'host'} on socket close; client heartbeat
// (__ping) still flows through the same routes as a backstop.

export class Room {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get('role') === 'host' ? 'host' : 'guest';
    const id = (url.searchParams.get('id') || 'guest').slice(0, 64);
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('expected websocket', { status: 426 });
    }
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    // Hibernation API: idle rooms cost nothing while waiting.
    this.state.acceptWebSocket(server);
    server.serializeAttachment({ role, id });
    // Replace any stale socket for the same identity (reconnect reclaim).
    for (const ws of this.state.getWebSockets()) {
      if (ws === server) continue;
      const att = ws.deserializeAttachment();
      if (att && att.role === role && att.id === id) {
        try { ws.close(4000, 'replaced'); } catch { /* ignore */ }
      }
    }
    return new Response(null, { status: 101, webSocket: client });
  }

  peers() {
    return this.state.getWebSockets().map((ws) => ({
      ws,
      ...(ws.deserializeAttachment() || { role: 'guest', id: '?' }),
    }));
  }

  webSocketMessage(ws, raw) {
    let env;
    try { env = JSON.parse(raw); } catch { return; }
    const att = ws.deserializeAttachment() || {};
    const payload = JSON.stringify(env.msg ?? {});
    const targets = this.peers().filter((p) => {
      if (p.ws === ws) return false;
      if (env.route === 'to-host') return p.role === 'host';
      if (env.route === 'broadcast') return p.role === 'guest';
      if (env.route === 'to-guest') return p.role === 'guest' && p.id === env.to;
      return false;
    });
    // Only the host may broadcast / address guests; only guests write to host.
    if (att.role === 'guest' && env.route !== 'to-host') return;
    if (att.role === 'host' && env.route === 'to-host') return;
    for (const t of targets) {
      try { t.ws.send(payload); } catch { /* dead socket, close handler cleans */ }
    }
  }

  webSocketClose(ws) {
    const att = ws.deserializeAttachment() || {};
    const note = att.role === 'host'
      ? JSON.stringify({ type: '__host_left', from: 'host' })
      : JSON.stringify({ type: '__peer_left', from: att.id });
    for (const p of this.peers()) {
      if (p.ws === ws) continue;
      if (att.role === 'host' ? p.role === 'guest' : p.role === 'host') {
        try { p.ws.send(note); } catch { /* ignore */ }
      }
    }
  }

  webSocketError(ws) {
    this.webSocketClose(ws);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/health') return new Response('ok');
    const match = url.pathname.match(/^\/room\/([A-Za-z0-9]{4})$/);
    if (!match) return new Response('not found', { status: 404 });
    const code = match[1].toUpperCase();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    return stub.fetch(request);
  },
};
