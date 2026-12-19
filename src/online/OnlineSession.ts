/**
 * Online prototype transport (phase 1).
 *
 * Host-authoritative rooms over a free public MQTT broker (WebSocket).
 * Chosen over pure WebRTC P2P because phone-to-phone P2P often fails behind
 * mobile NAT without a TURN server; an MQTT relay always connects and the
 * game is turn-based, so relay latency is fine. Guests send action intents,
 * the host runs the real game logic and broadcasts authoritative state.
 *
 * Topics (room code = 4 chars):
 *   cyparty-online/<code>/to-host            guests -> host
 *   cyparty-online/<code>/to-guest/<client>  host -> one guest
 *   cyparty-online/<code>/broadcast          host -> all guests
 * Presence is heartbeat-based (ping every 4s, drop after 14s silence).
 *
 * Dev override: ?broker=local connects to ws://127.0.0.1:8883 (local broker).
 */

export type OnlineRole = 'host' | 'guest';

export interface OnlineMessage {
  type: string;
  [key: string]: unknown;
}

const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
// Cloudflare Worker relay (preferred). Fill after `wrangler deploy`, e.g.
// 'wss://cyparty-online.<your-subdomain>.workers.dev'. Empty = MQTT only.
// Overrides: ?server=wss://... or localStorage 'cyparty-online-server'.
export const DEFAULT_SERVER_URL = 'wss://cyparty-online.s410338.workers.dev';
function serverUrl(): string {
  try {
    const q = new URLSearchParams(window.location.search).get('server');
    if (q) return q.replace(/\/$/, '');
    const saved = window.localStorage.getItem('cyparty-online-server');
    if (saved) return saved.replace(/\/$/, '');
  } catch { /* ignore */ }
  return DEFAULT_SERVER_URL;
}

const BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];

export function generateRoomCode(): string {
  let code = '';
  for (let i = 0; i < 4; i += 1) {
    code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  }
  return code;
}

export interface OnlineSessionEvents {
  onMessage: (peerId: string, msg: OnlineMessage) => void;
  onPeerConnected: (peerId: string) => void;
  onPeerDisconnected: (peerId: string) => void;
  onError: (message: string) => void;
  onBrokerDisconnected: () => void;
  /** Broker reconnected after a drop; guest should re-hello to reclaim seat. */
  onBrokerReconnected?: () => void;
}

/** Persistent per-device identity so a refreshed/reconnected guest can
 * reclaim its seat in the same room. */
export function onlineIdentity(): string {
  try {
    let id = window.localStorage.getItem('cyparty-online-identity');
    if (!id) {
      id = `g${Math.random().toString(36).slice(2, 12)}`;
      window.localStorage.setItem('cyparty-online-identity', id);
    }
    return id;
  } catch {
    return `g${Math.random().toString(36).slice(2, 12)}`;
  }
}

// --- Minimal MQTT 3.1.1 client (QoS 0 publish/subscribe over WebSocket) ---

function encodeRemainingLength(len: number): number[] {
  const out: number[] = [];
  let n = len;
  do {
    let byte = n % 128;
    n = Math.floor(n / 128);
    if (n > 0) byte |= 128;
    out.push(byte);
  } while (n > 0);
  return out;
}

function encodeString(str: string): number[] {
  const bytes = new TextEncoder().encode(str);
  return [(bytes.length >> 8) & 0xff, bytes.length & 0xff, ...bytes];
}

function packet(header: number, body: number[]): Uint8Array<ArrayBuffer> {
  return new Uint8Array([header, ...encodeRemainingLength(body.length), ...body]);
}

class MqttClient {
  private ws: WebSocket | null = null;
  private buffer = new Uint8Array(0);
  private packetId = 1;
  onMessage: ((topic: string, payload: string) => void) | null = null;
  onClose: (() => void) | null = null;

  connect(url: string, clientId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url, 'mqtt');
      ws.binaryType = 'arraybuffer';
      this.ws = ws;
      const timeout = window.setTimeout(() => reject(new Error('連線逾時')), 30000);
      ws.onopen = () => {
        const body = [
          ...encodeString('MQTT'),
          4, // protocol level 3.1.1
          0x02, // clean session
          0, 30, // keepalive 30s
          ...encodeString(clientId),
        ];
        ws.send(packet(0x10, body));
      };
      ws.onmessage = (event) => {
        const data = new Uint8Array(event.data as ArrayBuffer);
        const merged = new Uint8Array(this.buffer.length + data.length);
        merged.set(this.buffer);
        merged.set(data, this.buffer.length);
        this.buffer = merged;
        this.drain((type) => {
          if (type === 2) {
            // CONNACK
            window.clearTimeout(timeout);
            resolve();
          }
        });
      };
      ws.onerror = () => {
        window.clearTimeout(timeout);
        reject(new Error('無法連到連線服務'));
      };
      ws.onclose = () => this.onClose?.();
    });
  }

  private drain(onPacketType?: (type: number) => void): void {
    for (;;) {
      if (this.buffer.length < 2) return;
      let multiplier = 1;
      let remaining = 0;
      let pos = 1;
      let byte = 0;
      do {
        if (pos >= this.buffer.length) return;
        byte = this.buffer[pos];
        remaining += (byte & 0x7f) * multiplier;
        multiplier *= 128;
        pos += 1;
      } while (byte & 0x80);
      if (this.buffer.length < pos + remaining) return;
      const header = this.buffer[0];
      const body = this.buffer.slice(pos, pos + remaining);
      this.buffer = this.buffer.slice(pos + remaining);
      const type = header >> 4;
      onPacketType?.(type);
      if (type === 3) {
        // PUBLISH
        const topicLen = (body[0] << 8) | body[1];
        const topic = new TextDecoder().decode(body.slice(2, 2 + topicLen));
        const payload = new TextDecoder().decode(body.slice(2 + topicLen));
        this.onMessage?.(topic, payload);
      }
    }
  }

  subscribe(topic: string): void {
    const id = this.packetId++;
    const body = [(id >> 8) & 0xff, id & 0xff, ...encodeString(topic), 0];
    this.ws?.send(packet(0x82, body));
  }

  publish(topic: string, payload: string): void {
    const body = [...encodeString(topic), ...new TextEncoder().encode(payload)];
    this.ws?.send(packet(0x30, body));
  }

  ping(): void {
    this.ws?.send(packet(0xc0, []));
  }

  close(): void {
    try {
      this.ws?.send(packet(0xe0, []));
    } catch {
      /* ignore */
    }
    this.ws?.close();
    this.ws = null;
  }
}

// --- Room session on top of MQTT ---

export class OnlineSession {
  readonly role: OnlineRole;
  roomCode: string;
  readonly clientId: string;
  private mqtt = new MqttClient();
  private ws: WebSocket | null = null;
  private mode: 'ws' | 'mqtt' = 'mqtt';
  private events: OnlineSessionEvents;
  private peers = new Set<string>();
  private lastSeen = new Map<string, number>();
  private heartbeatTimer: number | null = null;
  private destroyed = false;
  private hostSeenAt = 0;

  constructor(role: OnlineRole, roomCode: string, events: OnlineSessionEvents) {
    this.role = role;
    this.roomCode = roomCode.toUpperCase();
    this.events = events;
    this.clientId = role === 'host' ? 'host' : onlineIdentity();
  }

  private topic(suffix: string): string {
    return `cyparty-online/${this.roomCode}/${suffix}`;
  }

  private async connectBroker(): Promise<void> {
    const params = new URLSearchParams(window.location.search);
    const urls =
      params.get('broker') === 'local' ? ['ws://127.0.0.1:8883'] : BROKERS;
    let lastError: Error | null = null;
    for (const url of urls) {
      try {
        await this.mqtt.connect(url, `cyparty-${this.roomCode}-${this.clientId}-${Date.now().toString(36)}`);
        return;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error('連線失敗');
        this.mqtt = new MqttClient();
      }
    }
    throw lastError ?? new Error('連線失敗');
  }

  private handlePayload(payload: string): void {
      let msg: OnlineMessage & { from?: string };
      try {
        msg = JSON.parse(payload);
      } catch {
        return;
      }
      const from = msg.from ?? 'host';
      if (msg.type === '__peer_left' && this.role === 'host') {
        if (this.peers.delete(from)) this.events.onPeerDisconnected(from);
        return;
      }
      if (msg.type === '__host_left' && this.role === 'guest') {
        this.events.onPeerDisconnected('host');
        return;
      }
      if (msg.type === '__ping') {
        if (this.role === 'host' && from !== 'host') {
          if (!this.peers.has(from)) {
            this.peers.add(from);
            this.events.onPeerConnected(from);
          }
          this.lastSeen.set(from, Date.now());
        } else if (this.role === 'guest' && from === 'host') {
          this.hostSeenAt = Date.now();
        }
        return;
      }
      if (this.role === 'host' && from !== 'host') {
        if (!this.peers.has(from)) {
          this.peers.add(from);
          this.events.onPeerConnected(from);
        }
        this.lastSeen.set(from, Date.now());
      }
      if (this.role === 'guest') this.hostSeenAt = Date.now();
      this.events.onMessage(from, msg);
  }

  private wireMessages(): void {
    this.mqtt.onMessage = (_topic, payload) => this.handlePayload(payload);
    this.mqtt.onClose = () => {
      if (this.destroyed) return;
      this.events.onBrokerDisconnected();
      void this.reconnectBroker();
    };
  }

  private connectWs(): Promise<void> {
    return new Promise((resolve, reject) => {
      const base = serverUrl();
      if (!base) { reject(new Error('no server')); return; }
      const ws = new WebSocket(
        `${base}/room/${this.roomCode}?role=${this.role}&id=${encodeURIComponent(this.clientId)}`,
      );
      const timeout = window.setTimeout(() => { try { ws.close(); } catch { /* */ } reject(new Error('連線逾時')); }, 4000);
      ws.onopen = () => { window.clearTimeout(timeout); this.ws = ws; this.mode = 'ws'; resolve(); };
      ws.onerror = () => { window.clearTimeout(timeout); reject(new Error('無法連到連線服務')); };
      ws.onmessage = (e) => this.handlePayload(String(e.data));
      ws.onclose = () => {
        if (this.destroyed || this.mode !== 'ws') return;
        this.ws = null;
        this.events.onBrokerDisconnected();
        void this.reconnectWs();
      };
    });
  }

  private async reconnectWs(): Promise<void> {
    if (this.reconnecting || this.destroyed) return;
    this.reconnecting = true;
    for (let attempt = 0; attempt < 20 && !this.destroyed; attempt += 1) {
      await new Promise((r) => window.setTimeout(r, Math.min(1000 * (attempt + 1), 5000)));
      try {
        await this.connectWs();
        if (this.role === 'guest') this.hostSeenAt = Date.now();
        this.reconnecting = false;
        this.events.onBrokerReconnected?.();
        return;
      } catch { /* retry */ }
    }
    this.reconnecting = false;
  }

  private sendRaw(route: string, to: string | undefined, msg: OnlineMessage): void {
    const full = { ...msg, from: this.clientId };
    if (this.mode === 'ws' && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ route, to, msg: full }));
      return;
    }
    const suffix = route === 'to-host' ? 'to-host' : route === 'broadcast' ? 'broadcast' : `to-guest/${to}`;
    this.mqtt.publish(this.topic(suffix), JSON.stringify(full));
  }

  private startHeartbeat(): void {
    this.heartbeatTimer = window.setInterval(() => {
      if (this.mode === 'mqtt') this.mqtt.ping();
      if (this.role === 'host') {
        this.sendRaw('broadcast', undefined, { type: '__ping' });
        const now = Date.now();
        this.peers.forEach((peerId) => {
          if (now - (this.lastSeen.get(peerId) ?? 0) > 25000) {
            this.peers.delete(peerId);
            this.events.onPeerDisconnected(peerId);
          }
        });
      } else {
        this.sendRaw('to-host', undefined, { type: '__ping' });
        if (this.hostSeenAt > 0 && Date.now() - this.hostSeenAt > 25000) {
          this.hostSeenAt = 0;
          this.events.onPeerDisconnected('host');
        }
      }
    }, 3000);
  }

  private reconnecting = false;
  private async reconnectBroker(): Promise<void> {
    if (this.reconnecting || this.destroyed) return;
    this.reconnecting = true;
    for (let attempt = 0; attempt < 20 && !this.destroyed; attempt += 1) {
      await new Promise((r) => window.setTimeout(r, Math.min(1000 * (attempt + 1), 5000)));
      try {
        this.mqtt = new MqttClient();
        this.wireMessages();
        await this.connectBroker();
        if (this.role === 'host') {
          this.mqtt.subscribe(this.topic('to-host'));
        } else {
          this.mqtt.subscribe(this.topic(`to-guest/${this.clientId}`));
          this.mqtt.subscribe(this.topic('broadcast'));
          this.hostSeenAt = Date.now();
        }
        this.reconnecting = false;
        this.events.onBrokerReconnected?.();
        return;
      } catch {
        /* retry */
      }
    }
    this.reconnecting = false;
  }

  async startHost(): Promise<void> {
    this.wireMessages();
    try { await this.connectWs(); this.startHeartbeat(); return; } catch { this.mode = 'mqtt'; }
    await this.connectBroker();
    this.mqtt.subscribe(this.topic('to-host'));
    this.startHeartbeat();
  }

  async startGuest(): Promise<void> {
    this.wireMessages();
    try {
      await this.connectWs();
      this.hostSeenAt = Date.now();
      this.startHeartbeat();
      this.events.onPeerConnected('host');
      return;
    } catch { this.mode = 'mqtt'; }
    await this.connectBroker();
    this.mqtt.subscribe(this.topic(`to-guest/${this.clientId}`));
    this.mqtt.subscribe(this.topic('broadcast'));
    this.hostSeenAt = Date.now();
    this.startHeartbeat();
    // Announce presence; App sends hello on peer-connected. For MQTT the
    // "connection" is ready immediately.
    this.events.onPeerConnected('host');
  }

  sendTo(peerId: string, msg: OnlineMessage): void {
    this.sendRaw('to-guest', peerId, msg);
  }

  broadcast(msg: OnlineMessage): void {
    this.sendRaw('broadcast', undefined, msg);
  }

  sendToHost(msg: OnlineMessage): void {
    this.sendRaw('to-host', undefined, msg);
  }

  destroy(): void {
    this.destroyed = true;
    if (this.heartbeatTimer) window.clearInterval(this.heartbeatTimer);
    this.mqtt.close();
    try { this.ws?.close(); } catch { /* ignore */ }
    this.ws = null;
  }
}
