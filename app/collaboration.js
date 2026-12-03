/**
 * Collaboration Tunnel & Google Docs-style Version History Manager.
 * Supports:
 *  - Cross-machine & cross-browser P2P sync via WebRTC DataChannels (PeerJS)
 *  - Instant same-browser tab sync via BroadcastChannel
 *  - Optional WebSocket room relay (?collabWs=ws://...)
 *  - Co-editing between multiple humans and a connected WebMCP AI Agent
 *  - Full Change Tracking / Version History with one-click Restore
 */

const ANIMAL_ADJECTIVES = [
  'Cosmic', 'Bouncy', 'Sneaky', 'Jolly', 'Dizzy', 'Sleepy',
  'Mighty', 'Nifty', 'Witty', 'Zesty', 'Clever', 'Snazzy',
  'Turbo', 'Fuzzy', 'Chill', 'Sassy', 'Quirky', 'Dapper',
  'Groovy', 'Perky', 'Fluffy', 'Speedy', 'Curious', 'Nimble'
];

const ANIMAL_NAMES = [
  'Capybara', 'Platypus', 'Axolotl', 'Narwhal', 'Quokka', 'Chameleon',
  'Wombat', 'Pangolin', 'Otter', 'Alpaca', 'Flamingo', 'Hedgehog',
  'Penguin', 'Raccoon', 'Sloth', 'Manatee', 'Meerkat', 'Toucan',
  'Koala', 'Fennec', 'Badger', 'Dolphin', 'Puffin', 'Lemur'
];

const PEER_COLORS = [
  '#2563eb', '#dc2626', '#059669', '#d97706',
  '#7c3aed', '#db2777', '#0891b2', '#65a30d',
  '#ea580c', '#4f46e5', '#0d9488', '#be185d'
];

export function generateFunnyAnimalName() {
  const adj = ANIMAL_ADJECTIVES[Math.floor(Math.random() * ANIMAL_ADJECTIVES.length)];
  const animal = ANIMAL_NAMES[Math.floor(Math.random() * ANIMAL_NAMES.length)];
  return `${adj} ${animal}`;
}

export function pickPeerColor() {
  return PEER_COLORS[Math.floor(Math.random() * PEER_COLORS.length)];
}

function uid(prefix = 'v') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function generateSessionId() {
  return 'sess-' + Math.random().toString(36).slice(2, 8);
}

const CURSOR_STORAGE_KEY = 'codiagram_collab_cursors_enabled';
const CURSOR_THROTTLE_MS = 45;
const CURSOR_STALE_MS = 15000;

function readInitialCursorsEnabled() {
  try {
    if (typeof localStorage === 'undefined') return true;
    const raw = localStorage.getItem(CURSOR_STORAGE_KEY);
    if (raw === 'false') return false;
  } catch { /* ignore */ }
  return true;
}

export class CollaborationManager {
  constructor({ getActiveType, serializeActive, applyRemoteState, onStatusChange, onCursorUpdate }) {
    this._getActiveType = getActiveType;
    this._serializeActive = serializeActive;
    this._applyRemoteState = applyRemoteState;
    this._onStatusChange = onStatusChange || (() => {});
    this._onCursorUpdate = onCursorUpdate || (() => {});

    this._peerId = uid('peer');
    this._peerName = generateFunnyAnimalName();
    this._hasCustomName = false;
    this._peerColor = pickPeerColor();
    this._sessionId = null;
    this._channel = null;
    this._ws = null;
    this._rtcPeer = null;
    this._rtcConns = new Set();
    this._rtcRole = null; // 'host' | 'guest' | null
    this._seenMsgIds = new Set();
    this._peers = new Map();
    this._remoteCursors = new Map();
    this._cursorsEnabled = readInitialCursorsEnabled();
    this._mutedCursorPeers = new Set();
    this._lastCursorSentAt = 0;
    this._versions = [];
    this._suppressBroadcast = false;
    this._lastSerialized = null;
  }

  getSessionId() {
    return this._sessionId;
  }

  getPeerName() {
    return this._peerName;
  }

  getPeerColor() {
    return this._peerColor;
  }

  isCursorsEnabled() {
    return this._cursorsEnabled;
  }

  setCursorsEnabled(enabled) {
    const next = Boolean(enabled);
    this._cursorsEnabled = next;
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(CURSOR_STORAGE_KEY, String(next));
      }
    } catch { /* ignore */ }
    if (!next && this._sessionId) {
      this.broadcastCursorLeave();
    }
    this._notifyCursors();
    this._notify();
    return this._cursorsEnabled;
  }

  isPeerCursorMuted(peerId) {
    return this._mutedCursorPeers.has(peerId);
  }

  setPeerCursorMuted(peerId, muted) {
    if (!peerId) return false;
    if (muted) {
      this._mutedCursorPeers.add(peerId);
    } else {
      this._mutedCursorPeers.delete(peerId);
    }
    this._notifyCursors();
    this._notify();
    return this._mutedCursorPeers.has(peerId);
  }

  togglePeerCursorMuted(peerId) {
    return this.setPeerCursorMuted(peerId, !this._mutedCursorPeers.has(peerId));
  }

  getRemoteCursors() {
    if (!this._cursorsEnabled) return [];
    const now = Date.now();
    const result = [];
    for (const [ id, cursor ] of this._remoteCursors.entries()) {
      if (now - cursor.updatedAt > CURSOR_STALE_MS) {
        this._remoteCursors.delete(id);
        continue;
      }
      if (this._mutedCursorPeers.has(id)) continue;
      result.push({ ...cursor });
    }
    return result;
  }

  broadcastCursor({ x, y, diagramType }) {
    if (!this._sessionId || !this._cursorsEnabled) return;
    const now = Date.now();
    if (now - this._lastCursorSentAt < CURSOR_THROTTLE_MS) return;
    this._lastCursorSentAt = now;
    this._broadcast({
      type: 'cursor',
      peerId: this._peerId,
      name: this._peerName,
      color: this._peerColor,
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
      diagramType
    });
  }

  broadcastCursorLeave() {
    if (!this._sessionId) return;
    this._broadcast({
      type: 'cursor-leave',
      peerId: this._peerId
    });
  }

  setPeerName(name) {
    if (name && name.trim()) {
      const trimmed = name.trim();
      if (trimmed !== this._peerName) {
        this._peerName = trimmed;
        this._hasCustomName = true;
      }
      this._broadcast({ type: 'presence', peer: this._selfPeer() });
      this._notify();
    }
  }

  rerollAnimalName() {
    let next = generateFunnyAnimalName();
    if (next === this._peerName) {
      next = generateFunnyAnimalName();
    }
    this._peerName = next;
    this._hasCustomName = false;
    if (this._sessionId) {
      this._broadcast({ type: 'presence', peer: this._selfPeer() });
    }
    this._notify();
    return this._peerName;
  }

  getPeers() {
    return [ this._selfPeer(), ...Array.from(this._peers.values()) ];
  }

  getVersions() {
    return [ ...this._versions ];
  }

  getShareUrl() {
    if (typeof window === 'undefined') return '';
    const url = new URL(window.location.href);
    if (this._sessionId) {
      url.searchParams.set('session', this._sessionId);
    }
    return url.toString();
  }

  _selfPeer() {
    return {
      id: this._peerId,
      name: this._peerName,
      color: this._peerColor,
      kind: 'human',
      isSelf: true
    };
  }

  startSession(sessionId = null, wsRelayUrl = null) {
    this.leaveSession();
    this._sessionId = (sessionId && sessionId.trim()) || generateSessionId();

    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('session', this._sessionId);
      window.history.replaceState({}, '', url.toString());
    }

    if (typeof BroadcastChannel !== 'undefined') {
      this._channel = new BroadcastChannel(`diagram-collab:${this._sessionId}`);
      this._channel.onmessage = (ev) => this._handleMessage(ev.data);
    }

    this._initPeerRtc(this._sessionId);

    if (wsRelayUrl) {
      this._connectWsRelay(wsRelayUrl);
    }

    this._broadcast({ type: 'hello', peer: this._selfPeer() });
    this._notify();
    return this._sessionId;
  }

  leaveSession() {
    if (this._channel) {
      this._broadcast({ type: 'bye', peerId: this._peerId });
      this._channel.close();
      this._channel = null;
    }
    if (this._ws) {
      this._ws.close();
      this._ws = null;
    }
    for (const conn of this._rtcConns) {
      try { conn.close(); } catch { /* ignore */ }
    }
    this._rtcConns.clear();
    if (this._rtcPeer) {
      try { this._rtcPeer.destroy(); } catch { /* ignore */ }
      this._rtcPeer = null;
    }
    this._rtcRole = null;
    this._peers.clear();
    this._remoteCursors.clear();
    this._seenMsgIds.clear();
    this._sessionId = null;
    this._notifyCursors();
    this._notify();
  }

  _initPeerRtc(sessionId) {
    if (typeof window === 'undefined' || typeof window.Peer !== 'function') return;

    const safeId = sessionId.replace(/[^a-zA-Z0-9_-]/g, '_');
    const hostPeerId = `dcollab-host-${safeId}`;
    const expectedSession = sessionId;

    const attachConn = (conn, isHost) => {
      this._rtcConns.add(conn);
      conn.on('open', () => {
        if (this._sessionId !== expectedSession) return;
        const helloPacket = {
          msgId: uid('msg'),
          type: 'hello',
          peer: this._selfPeer(),
          senderId: this._peerId,
          sessionId: this._sessionId
        };
        try { conn.send(helloPacket); } catch { /* ignore */ }
      });
      conn.on('data', (data) => {
        if (this._sessionId !== expectedSession) return;
        if (isHost) {

          // Relay to all other connected guests in star topology
          for (const other of this._rtcConns) {
            if (other !== conn && other.open) {
              try { other.send(data); } catch { /* ignore */ }
            }
          }
        }
        this._handleMessage(data);
      });
      conn.on('close', () => {
        this._rtcConns.delete(conn);
      });
      conn.on('error', () => {
        this._rtcConns.delete(conn);
      });
    };

    const startGuest = () => {
      if (this._sessionId !== expectedSession) return;
      this._rtcRole = 'guest';
      const guestPeer = new window.Peer();
      this._rtcPeer = guestPeer;
      guestPeer.on('open', () => {
        if (this._sessionId !== expectedSession) return;
        const conn = guestPeer.connect(hostPeerId, { reliable: true });
        attachConn(conn, false);
      });
      guestPeer.on('error', (err) => {
        console.warn('[Collab] Guest PeerJS error:', err?.type || err);
      });
    };

    const hostPeer = new window.Peer(hostPeerId);
    this._rtcPeer = hostPeer;
    this._rtcRole = 'host';

    hostPeer.on('open', () => {
      if (this._sessionId !== expectedSession) return;
      this._notify();
    });

    hostPeer.on('connection', (conn) => {
      if (this._sessionId !== expectedSession) return;
      attachConn(conn, true);
    });

    hostPeer.on('error', (err) => {
      if (err?.type === 'unavailable-id') {
        try { hostPeer.destroy(); } catch { /* ignore */ }
        startGuest();
      } else {
        console.warn('[Collab] Host PeerJS error:', err?.type || err);
      }
    });
  }

  _connectWsRelay(wsRelayUrl) {
    try {
      const sep = wsRelayUrl.includes('?') ? '&' : '?';
      this._ws = new WebSocket(`${wsRelayUrl}${sep}session=${encodeURIComponent(this._sessionId)}`);
      this._ws.onopen = () => {
        this._broadcast({ type: 'hello', peer: this._selfPeer() });
      };
      this._ws.onmessage = (ev) => {
        try {
          this._handleMessage(JSON.parse(ev.data));
        } catch { /* ignore */ }
      };
    } catch (err) {
      console.warn('[Collab] WS relay connection failed:', err);
    }
  }

  _broadcast(msg) {
    const packet = {
      msgId: msg.msgId || uid('msg'),
      ...msg,
      senderId: this._peerId,
      sessionId: this._sessionId
    };
    if (this._channel) {
      try {
        this._channel.postMessage(packet);
      } catch { /* ignore */ }
    }
    for (const conn of this._rtcConns) {
      if (conn.open) {
        try { conn.send(packet); } catch { /* ignore */ }
      }
    }
    if (this._ws && this._ws.readyState === WebSocket.OPEN) {
      try {
        this._ws.send(JSON.stringify(packet));
      } catch { /* ignore */ }
    }
  }

  async _handleMessage(msg) {
    if (!msg || msg.senderId === this._peerId || msg.sessionId !== this._sessionId) return;
    if (msg.msgId) {
      if (this._seenMsgIds.has(msg.msgId)) return;
      this._seenMsgIds.add(msg.msgId);
      if (this._seenMsgIds.size > 500) {
        const first = this._seenMsgIds.values().next().value;
        this._seenMsgIds.delete(first);
      }
    }

    if (msg.type === 'hello') {
      if (msg.peer) this._peers.set(msg.peer.id, msg.peer);

      // Send current diagram + version history (or presence if no diagram yet) to the newly joined peer
      const current = await this._serializeActive();
      this._broadcast({
        type: 'welcome-state',
        targetId: msg.senderId,
        peer: this._selfPeer(),
        peers: this.getPeers().filter((p) => !p.isSelf),
        diagramType: current?.diagramType || null,
        payload: current?.payload || null,
        versions: this._versions
      });
      this._notify();
      return;
    }

    if (msg.type === 'presence') {
      if (msg.peer) {
        this._peers.set(msg.peer.id, msg.peer);
        const existingCursor = this._remoteCursors.get(msg.peer.id);
        if (existingCursor) {
          existingCursor.name = msg.peer.name;
          if (msg.peer.color) existingCursor.color = msg.peer.color;
          this._notifyCursors();
        }
      }
      this._notify();
      return;
    }

    if (msg.type === 'cursor') {
      if (!this._cursorsEnabled) return;
      const peerId = msg.peerId || msg.senderId;
      const peerInfo = this._peers.get(peerId);
      this._remoteCursors.set(peerId, {
        peerId,
        name: msg.name || peerInfo?.name || 'Collaborator',
        color: msg.color || peerInfo?.color || '#2563eb',
        x: msg.x,
        y: msg.y,
        diagramType: msg.diagramType,
        updatedAt: Date.now()
      });
      this._notifyCursors();
      return;
    }

    if (msg.type === 'cursor-leave') {
      const peerId = msg.peerId || msg.senderId;
      if (this._remoteCursors.delete(peerId)) {
        this._notifyCursors();
      }
      return;
    }

    if (msg.type === 'bye') {
      this._peers.delete(msg.peerId);
      if (this._remoteCursors.delete(msg.peerId)) {
        this._notifyCursors();
      }
      this._notify();
      return;
    }

    if (msg.type === 'welcome-state') {
      if (msg.targetId && msg.targetId !== this._peerId) return;
      if (msg.peer) this._peers.set(msg.peer.id, msg.peer);
      if (Array.isArray(msg.peers)) {
        for (const p of msg.peers) {
          if (p && p.id && p.id !== this._peerId) {
            this._peers.set(p.id, p);
          }
        }
      }
      if (Array.isArray(msg.versions) && msg.versions.length > this._versions.length) {
        this._versions = msg.versions;
      }
      if (msg.payload) {
        await this._applyWithoutEcho(msg.diagramType, msg.payload);
      }
      this._notify();
      return;
    }

    if (msg.type === 'state-sync') {
      if (msg.version) {
        this._versions.push(msg.version);
      }
      await this._applyWithoutEcho(msg.diagramType, msg.payload);
      this._notify();
    }
  }

  async _applyWithoutEcho(diagramType, payload) {
    this._suppressBroadcast = true;
    try {
      this._lastSerialized = `${diagramType}:${payload}`;
      await this._applyRemoteState(diagramType, payload);
    } finally {
      this._suppressBroadcast = false;
    }
  }

  async recordLocalChange({ summary = 'Diagram updated', author = null, authorType = 'human' } = {}) {
    if (this._suppressBroadcast) return null;
    const current = await this._serializeActive();
    if (!current || !current.payload) return null;

    const fingerprint = `${current.diagramType}:${current.payload}`;
    if (fingerprint === this._lastSerialized) return null;
    this._lastSerialized = fingerprint;

    const version = {
      id: uid('ver'),
      number: this._versions.length + 1,
      timestamp: new Date().toISOString(),
      author: author || (authorType === 'agent' ? 'AI Agent (WebMCP)' : this._peerName),
      authorType,
      diagramType: current.diagramType,
      summary,
      payload: current.payload
    };

    this._versions.push(version);
    if (this._versions.length > 100) {
      this._versions.shift();
    }

    if (this._sessionId) {
      this._broadcast({
        type: 'state-sync',
        diagramType: current.diagramType,
        payload: current.payload,
        version
      });
    }

    this._notify();
    return version;
  }

  async restoreVersion(versionId) {
    const target = this._versions.find((v) => v.id === versionId);
    if (!target) {
      throw new Error(`Version "${versionId}" not found`);
    }

    await this._applyWithoutEcho(target.diagramType, target.payload);

    const restoredEntry = {
      id: uid('ver'),
      number: this._versions.length + 1,
      timestamp: new Date().toISOString(),
      author: this._peerName,
      authorType: 'human',
      diagramType: target.diagramType,
      summary: `Restored v${target.number} (${target.summary})`,
      payload: target.payload
    };
    this._versions.push(restoredEntry);

    if (this._sessionId) {
      this._broadcast({
        type: 'state-sync',
        diagramType: target.diagramType,
        payload: target.payload,
        version: restoredEntry
      });
    }

    this._notify();
    return restoredEntry;
  }

  registerAgentPresence(connected) {
    if (connected) {
      this._peers.set('agent-webmcp', { id: 'agent-webmcp', name: 'AI Agent (WebMCP)', kind: 'agent' });
    } else {
      this._peers.delete('agent-webmcp');
    }
    this._notify();
  }

  _notifyCursors() {
    this._onCursorUpdate(this.getRemoteCursors());
  }

  _notify() {
    this._onStatusChange({
      sessionId: this._sessionId,
      rtcRole: this._rtcRole,
      peers: this.getPeers(),
      versions: this.getVersions(),
      shareUrl: this.getShareUrl(),
      cursorsEnabled: this._cursorsEnabled,
      mutedCursorPeers: Array.from(this._mutedCursorPeers)
    });
  }
}
