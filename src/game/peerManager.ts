import PeerPkg, { type DataConnection } from 'peerjs';
import { generateRoomCode, isValidRoomCode, sanitizeRoomCode } from './roomCode';
import type { KartConfig, NetMessage, PeerNetStatus } from './types';

function createPeerInstance(id?: string): PeerPkg {
  const GlobalPeer =
    typeof window !== 'undefined'
      ? (window as unknown as { Peer?: typeof PeerPkg }).Peer
      : undefined;
  const Ctor = GlobalPeer ?? PeerPkg;
  return id ? new Ctor(id, { debug: 0 }) : new Ctor({ debug: 0 });
}

const PEER_PREFIX = 'apex3d-';
const CONNECT_TIMEOUT_MS = 10000;
const HEARTBEAT_INTERVAL_MS = 2000;
const HEARTBEAT_TIMEOUT_MS = 7500;

export interface PeerCallbacks {
  onStatusChange: (status: PeerNetStatus, roomCode: string, errorText?: string) => void;
  onPeerConnected: (peerId: string) => void;
  onPeerDisconnected: (peerId: string) => void;
  onMessage: (fromPeerId: string, msg: NetMessage) => void;
}

export class PeerRoomManager {
  private peer: PeerPkg | null = null;
  private conns = new Map<string, DataConnection>();
  private lastPongAt = new Map<string, number>();
  private callbacks: PeerCallbacks;
  private role: 'host' | 'guest' | null = null;
  private roomCode = '';
  private heartbeatTimer: number | null = null;
  private connectTimeoutTimer: number | null = null;
  private destroyed = false;

  constructor(callbacks: PeerCallbacks) {
    this.callbacks = callbacks;
  }

  public getRoomCode(): string {
    return this.roomCode;
  }

  public getMyPeerId(): string {
    return this.peer?.id ?? '';
  }

  public hostRoom(attempt = 0): void {
    this.cleanupPeerOnly();
    this.destroyed = false;
    this.role = 'host';

    const code = generateRoomCode();
    this.roomCode = code;
    this.callbacks.onStatusChange('creating', code);

    const peer = createPeerInstance(`${PEER_PREFIX}${code}`);
    this.peer = peer;

    peer.on('open', () => {
      if (this.destroyed) return;
      this.callbacks.onStatusChange('waiting', code);
      this.startHeartbeatLoop();
    });

    peer.on('connection', (conn) => {
      if (this.destroyed) {
        conn.close();
        return;
      }
      this.attachConnection(conn);
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const errType = (err as { type?: string }).type ?? '';
      if (errType === 'unavailable-id' && attempt < 5) {
        this.hostRoom(attempt + 1);
        return;
      }
      this.callbacks.onStatusChange('error', code, `通信エラー: ${err.message || errType || 'Peer接続失敗'}`);
    });
  }

  public joinRoom(rawCode: string, myName: string, myKart: KartConfig): void {
    const code = sanitizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      this.callbacks.onStatusChange('error', code, '6文字の正しいルームコードを入力してください');
      return;
    }

    this.cleanupPeerOnly();
    this.destroyed = false;
    this.role = 'guest';
    this.roomCode = code;
    this.callbacks.onStatusChange('connecting', code);

    const peer = createPeerInstance();
    this.peer = peer;

    this.connectTimeoutTimer = window.setTimeout(() => {
      if (this.destroyed) return;
      if (this.conns.size === 0) {
        this.cleanupPeerOnly();
        this.callbacks.onStatusChange('error', code, 'ホストへの接続がタイムアウトしました。コードをご確認ください。');
      }
    }, CONNECT_TIMEOUT_MS);

    peer.on('open', () => {
      if (this.destroyed) return;
      const hostId = `${PEER_PREFIX}${code}`;
      const conn = peer.connect(hostId, { reliable: true });
      this.attachConnection(conn, () => {
        this.sendTo(conn.peer, { type: 'join_hello', name: myName, kart: myKart });
      });
      this.startHeartbeatLoop();
    });

    peer.on('error', (err) => {
      if (this.destroyed) return;
      const errType = (err as { type?: string }).type ?? '';
      if (this.connectTimeoutTimer) {
        window.clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      const msg =
        errType === 'peer-unavailable'
          ? '指定されたルームが見つかりません'
          : `接続エラー: ${err.message || errType || '接続に失敗しました'}`;
      this.callbacks.onStatusChange('error', code, msg);
    });
  }

  private attachConnection(conn: DataConnection, onOpenExtra?: () => void): void {
    conn.on('open', () => {
      if (this.destroyed) {
        conn.close();
        return;
      }
      if (this.connectTimeoutTimer) {
        window.clearTimeout(this.connectTimeoutTimer);
        this.connectTimeoutTimer = null;
      }
      this.conns.set(conn.peer, conn);
      this.lastPongAt.set(conn.peer, Date.now());
      this.callbacks.onStatusChange('connected', this.roomCode);
      this.callbacks.onPeerConnected(conn.peer);
      onOpenExtra?.();
    });

    conn.on('data', (raw) => {
      if (this.destroyed) return;
      const msg = raw as NetMessage;
      if (!msg || typeof msg !== 'object' || !('type' in msg)) return;

      this.lastPongAt.set(conn.peer, Date.now());

      if (msg.type === 'ping') {
        this.sendTo(conn.peer, { type: 'pong', sentAt: msg.sentAt });
        return;
      }
      if (msg.type === 'pong') {
        return;
      }

      this.callbacks.onMessage(conn.peer, msg);
    });

    conn.on('close', () => {
      this.handleDisconnect(conn.peer);
    });

    conn.on('error', () => {
      this.handleDisconnect(conn.peer);
    });
  }

  private handleDisconnect(peerId: string): void {
    if (!this.conns.has(peerId)) return;
    this.conns.delete(peerId);
    this.lastPongAt.delete(peerId);
    this.callbacks.onPeerDisconnected(peerId);
    if (!this.destroyed && this.conns.size === 0) {
      this.callbacks.onStatusChange(
        this.role === 'host' ? 'waiting' : 'disconnected',
        this.roomCode,
        this.role === 'guest' ? 'ホストとの接続が切断されました' : undefined
      );
    }
  }

  private startHeartbeatLoop(): void {
    if (this.heartbeatTimer) {
      window.clearInterval(this.heartbeatTimer);
    }
    this.heartbeatTimer = window.setInterval(() => {
      const now = Date.now();
      for (const [peerId, conn] of this.conns.entries()) {
        const last = this.lastPongAt.get(peerId) ?? now;
        if (now - last > HEARTBEAT_TIMEOUT_MS) {
          conn.close();
          this.handleDisconnect(peerId);
          continue;
        }
        if (conn.open) {
          conn.send({ type: 'ping', sentAt: now } satisfies NetMessage);
        }
      }
    }, HEARTBEAT_INTERVAL_MS);
  }

  public sendTo(peerId: string, msg: NetMessage): void {
    const conn = this.conns.get(peerId);
    if (conn && conn.open) {
      try {
        conn.send(msg);
      } catch {
        // Ignore transient send failures
      }
    }
  }

  public broadcast(msg: NetMessage): void {
    for (const conn of this.conns.values()) {
      if (conn.open) {
        try {
          conn.send(msg);
        } catch {
          // Ignore transient send failures
        }
      }
    }
  }

  private cleanupPeerOnly(): void {
    if (this.heartbeatTimer) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    if (this.connectTimeoutTimer) {
      window.clearTimeout(this.connectTimeoutTimer);
      this.connectTimeoutTimer = null;
    }
    for (const conn of this.conns.values()) {
      try {
        conn.close();
      } catch {
        // Ignore
      }
    }
    this.conns.clear();
    this.lastPongAt.clear();
    if (this.peer) {
      try {
        this.peer.destroy();
      } catch {
        // Ignore
      }
      this.peer = null;
    }
  }

  public destroy(): void {
    this.destroyed = true;
    this.cleanupPeerOnly();
    this.role = null;
    this.roomCode = '';
  }
}
