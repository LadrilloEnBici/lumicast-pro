import type { DisplayMode, SyncMessage } from '../types/studio';

const CHANNEL_NAME = 'lumicast-pro-sync-v1';

export class StudioSyncHub {
  readonly clientId: string;
  private bc: BroadcastChannel | null = null;
  private ws: WebSocket | null = null;
  private listeners = new Set<(msg: SyncMessage) => void>();
  private statusListeners = new Set<(connected: { broadcast: boolean; websocket: boolean; peers: number }) => void>();
  private peerIds = new Set<string>();
  private reconnectTimer: number | null = null;
  private role: DisplayMode;
  private destroyed = false;

  constructor(role: DisplayMode) {
    this.role = role;
    this.clientId = `lc-${Math.random().toString(36).slice(2, 10)}`;

    if (typeof BroadcastChannel !== 'undefined') {
      this.bc = new BroadcastChannel(CHANNEL_NAME);
      this.bc.onmessage = (ev: MessageEvent<SyncMessage>) => {
        this.handleIncoming(ev.data);
      };
    }

    this.connectWebSocket();
    this.emitStatus();
  }

  private connectWebSocket() {
    if (this.destroyed || typeof window === 'undefined') return;
    try {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/lumicast-ws`;
      const ws = new WebSocket(url);
      this.ws = ws;

      ws.onopen = () => {
        this.emitStatus();
        this.send({ type: 'PING', senderId: this.clientId });
      };

      ws.onmessage = (ev) => {
        try {
          const parsed = JSON.parse(String(ev.data)) as SyncMessage;
          this.handleIncoming(parsed);
        } catch {
          // ignore malformed frames
        }
      };

      ws.onclose = () => {
        this.ws = null;
        this.emitStatus();
        if (!this.destroyed) {
          this.reconnectTimer = window.setTimeout(() => this.connectWebSocket(), 3000);
        }
      };

      ws.onerror = () => {
        // handled on close
      };
    } catch {
      this.ws = null;
    }
  }

  private handleIncoming(msg: SyncMessage) {
    if (!msg || msg.senderId === this.clientId) return;

    if (msg.type === 'PING') {
      this.peerIds.add(msg.senderId);
      this.send({ type: 'PONG', senderId: this.clientId, role: this.role });
      this.emitStatus();
    } else if (msg.type === 'PONG') {
      this.peerIds.add(msg.senderId);
      this.emitStatus();
    } else {
      this.peerIds.add(msg.senderId);
    }

    for (const cb of this.listeners) {
      cb(msg);
    }
  }

  send(msg: SyncMessage) {
    if (this.bc) {
      try {
        this.bc.postMessage(msg);
      } catch {
        // ignore serialization error
      }
    }
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        // ignore
      }
    }
  }

  onMessage(cb: (msg: SyncMessage) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  onStatus(cb: (status: { broadcast: boolean; websocket: boolean; peers: number }) => void): () => void {
    this.statusListeners.add(cb);
    cb(this.getStatus());
    return () => this.statusListeners.delete(cb);
  }

  getStatus() {
    return {
      broadcast: this.bc !== null,
      websocket: this.ws !== null && this.ws.readyState === WebSocket.OPEN,
      peers: this.peerIds.size,
    };
  }

  private emitStatus() {
    const status = this.getStatus();
    for (const cb of this.statusListeners) {
      cb(status);
    }
  }

  ping() {
    this.send({ type: 'PING', senderId: this.clientId });
  }

  destroy() {
    this.destroyed = true;
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
    }
    this.bc?.close();
    this.ws?.close();
    this.listeners.clear();
    this.statusListeners.clear();
  }
}
