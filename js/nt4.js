/**
 * NT4Client — NetworkTables 4 WebSocket client
 *
 * Protocol: ws://[ip]:5810/nt/[clientName]
 * Subprotocols: v4.1.networktables.first.wpi.edu, networktables.first.wpi.edu
 * Binary frames:  msgpack arrays [topicId/pubuid, timestamp_us, typeCode, value]
 * Text frames:    JSON arrays of {method, params} objects
 *
 * IMPORTANT:
 *   - Server→Client data uses server-assigned topic IDs
 *   - Client→Server data uses client-assigned pubuid (not the server topic ID)
 *   - Binary frames may contain multiple concatenated msgpack values; use decodeMulti
 */
class NT4Client {
  // NT4 type name → integer type code mapping
  static TYPE_CODES = {
    'boolean':  0, 'double':   1, 'int':      2, 'float':    3,
    'string':   4, 'raw':      5,
    'boolean[]':16, 'double[]':17, 'int[]':   18, 'float[]': 19, 'string[]': 20
  };

  static RTT_TOPIC_ID = -1;
  static WS_SUBPROTOCOLS = [
    'v4.1.networktables.first.wpi.edu',
    'networktables.first.wpi.edu'
  ];

  constructor({ onConnect, onDisconnect, onTopicAnnounce, onTopicUnannounce, onData } = {}) {
    this._ws = null;
    this._connected = false;

    // Topic maps: populated from server "announce" messages
    this._topicsById   = new Map();   // id → {id, name, type, properties, pubuid?}
    this._topicsByName = new Map();   // name → same object

    // Publisher tracking (client-side)
    this._publishers  = new Map();    // pubuid → {name, type, announced}
    this._nextPubUid  = 1;

    // Subscription tracking
    this._subscriptions = new Map();  // subuid → params
    this._nextSubUid    = 1;

    // Values queued before publisher announcement ACK
    this._pubQueue = new Map();       // pubuid → [value, ...]

    // Time sync (Cristian's algorithm)
    this._serverTimeOffset = 0n;      // BigInt microseconds
    this._rttInterval = null;

    // Reconnection
    this._targetAddr     = null;
    this._shouldReconnect = false;
    this._reconnectDelay  = 500;
    this._reconnectTimer  = null;

    // Callbacks
    this._cb = {
      connect:     onConnect        || (() => {}),
      disconnect:  onDisconnect     || (() => {}),
      announce:    onTopicAnnounce  || (() => {}),
      unannounce:  onTopicUnannounce|| (() => {}),
      data:        onData           || (() => {}),
    };
  }

  get connected() { return this._connected; }

  // ── Connection ───────────────────────────────────────────────────────────

  connect(serverAddr) {
    this._targetAddr      = serverAddr;
    this._shouldReconnect = true;
    this._reconnectDelay  = 500;
    this._connectNow();
  }

  disconnect() {
    this._shouldReconnect = false;
    clearTimeout(this._reconnectTimer);
    clearInterval(this._rttInterval);
    if (this._ws) {
      this._ws.onclose = null; // suppress reconnect on manual disconnect
      this._ws.close();
      this._ws = null;
    }
    this._connected = false;
    this._topicsById.clear();
    this._topicsByName.clear();
    this._cb.disconnect();
  }

  _connectNow() {
    const url = `ws://${this._targetAddr}:5810/nt/TuningWizard`;
    try {
      const ws = new WebSocket(url, NT4Client.WS_SUBPROTOCOLS);
      ws.binaryType = 'arraybuffer'; // CRITICAL: must be arraybuffer, not blob
      ws.onopen    = () => this._onOpen();
      ws.onclose   = (e) => this._onClose(e);
      ws.onerror   = (e) => console.warn('[NT4] WS error:', e.message || e);
      ws.onmessage = (e) => this._onMessage(e);
      this._ws = ws;
    } catch (err) {
      console.error('[NT4] Failed to open WebSocket:', err);
      this._scheduleReconnect();
    }
  }

  _onOpen() {
    console.log('[NT4] Connected');
    this._connected      = true;
    this._reconnectDelay = 500;

    // Begin time synchronization
    this._sendRTT();
    clearInterval(this._rttInterval);
    this._rttInterval = setInterval(() => this._sendRTT(), 5000);

    // Replay subscriptions (from before connect or after reconnect)
    for (const [, params] of this._subscriptions) {
      this._sendJSON([{ method: 'subscribe', params }]);
    }

    // Replay publisher announcements; clear announced flags so we re-queue
    for (const [pubuid, pub] of this._publishers) {
      pub.announced = false;
      this._sendJSON([{ method: 'publish',
        params: { name: pub.name, pubuid, type: pub.type, properties: {} } }]);
    }

    this._cb.connect();
  }

  _onClose(e) {
    console.log(`[NT4] Disconnected (${e.code})`);
    this._connected = false;
    this._topicsById.clear();
    this._topicsByName.clear();
    clearInterval(this._rttInterval);
    this._cb.disconnect();
    if (this._shouldReconnect) this._scheduleReconnect();
  }

  _scheduleReconnect() {
    clearTimeout(this._reconnectTimer);
    const delay = this._reconnectDelay;
    console.log(`[NT4] Reconnect in ${delay}ms`);
    this._reconnectTimer = setTimeout(() => this._connectNow(), delay);
    this._reconnectDelay = Math.min(delay * 2, 30000);
  }

  // ── Message handling ─────────────────────────────────────────────────────

  _onMessage(event) {
    if (typeof event.data === 'string') {
      // JSON text frame — one or more {method, params} objects
      try {
        const msgs = JSON.parse(event.data);
        const arr  = Array.isArray(msgs) ? msgs : [msgs];
        for (const m of arr) this._handleText(m);
      } catch (e) { console.error('[NT4] JSON parse error:', e); }
    } else {
      // Binary frame — one or more concatenated msgpack arrays
      try {
        const buf = new Uint8Array(event.data);
        for (const frame of MsgPack.decodeMulti(buf)) {
          this._handleBinary(frame);
        }
      } catch (e) { console.error('[NT4] Binary decode error:', e); }
    }
  }

  _handleText(msg) {
    const { method, params } = msg;
    switch (method) {
      case 'announce': {
        const topic = {
          id:         params.id,
          name:       params.name,
          type:       params.type,
          properties: params.properties || {},
          pubuid:     params.pubuid,    // defined only when we published this topic
        };
        this._topicsById.set(params.id, topic);
        this._topicsByName.set(params.name, topic);

        // If this ACKs one of our publish requests, flush the pending queue
        if (params.pubuid != null && this._publishers.has(params.pubuid)) {
          const pub = this._publishers.get(params.pubuid);
          pub.announced = true;
          const queued = this._pubQueue.get(params.pubuid) || [];
          this._pubQueue.delete(params.pubuid);
          for (const value of queued) {
            this._sendValue(params.pubuid, pub.type, value);
          }
        }

        this._cb.announce(params.name, params.type);
        break;
      }
      case 'unannounce': {
        const topic = this._topicsById.get(params.id);
        if (topic) {
          this._topicsByName.delete(topic.name);
          this._topicsById.delete(params.id);
          this._cb.unannounce(topic.name);
        }
        break;
      }
      case 'properties': {
        const topic = this._topicsByName.get(params.name);
        if (topic) Object.assign(topic.properties, params.update);
        break;
      }
    }
  }

  _handleBinary(frame) {
    if (!Array.isArray(frame) || frame.length !== 4) return;
    const [topicId, timestamp, typeCode, value] = frame;

    if (topicId === NT4Client.RTT_TOPIC_ID) {
      // RTT sync response: [-1, serverTimeUs, 2, clientSentUs]
      const nowUs        = BigInt(Math.round(performance.now() * 1000));
      const clientSentUs = typeof value     === 'bigint' ? value     : BigInt(Math.round(Number(value)));
      const serverTimeUs = typeof timestamp === 'bigint' ? timestamp : BigInt(Math.round(Number(timestamp)));
      const rtt          = nowUs - clientSentUs;
      this._serverTimeOffset = serverTimeUs + rtt / 2n - nowUs;
      return;
    }

    const topic = this._topicsById.get(topicId);
    if (!topic) return;

    // Convert timestamp from microseconds to milliseconds for Date-based math
    const tsMs = typeof timestamp === 'bigint'
      ? Number(timestamp) / 1000
      : Number(timestamp) / 1000;

    this._cb.data(topic.name, value, tsMs, topic.type);
  }

  // ── Internal send helpers ─────────────────────────────────────────────────

  _sendJSON(data) {
    if (this._ws?.readyState === WebSocket.OPEN) {
      this._ws.send(JSON.stringify(data));
    }
  }

  _sendBinary(arr) {
    if (this._ws?.readyState === WebSocket.OPEN) {
      this._ws.send(MsgPack.encode(arr));
    }
  }

  _sendRTT() {
    if (this._ws?.readyState !== WebSocket.OPEN) return;
    const clientUs = BigInt(Math.round(performance.now() * 1000));
    // RTT probe: [topicId=-1, timestamp=0, typeCode=2(int), value=clientTimeUs]
    this._sendBinary([NT4Client.RTT_TOPIC_ID, 0, NT4Client.TYPE_CODES['int'], clientUs]);
  }

  _sendValue(pubuid, type, value) {
    const tsUs     = BigInt(Math.round(performance.now() * 1000)) + this._serverTimeOffset;
    const typeCode = NT4Client.TYPE_CODES[type] ?? NT4Client.TYPE_CODES['double'];
    // Binary publish uses pubuid (client-assigned), NOT the server topic ID
    this._sendBinary([pubuid, tsUs, typeCode, value]);
  }

  // ── Subscribe API ─────────────────────────────────────────────────────────

  /**
   * Subscribe to one or more exact topic names.
   * Returns subuid; call unsubscribe(subuid) to cancel.
   */
  subscribe(topics, options = {}) {
    const subuid = this._nextSubUid++;
    const params = {
      topics:  Array.isArray(topics) ? topics : [topics],
      subuid,
      options: {
        periodic:   options.periodic   ?? 0.02,
        all:        options.all        ?? false,
        topicsonly: options.topicsonly ?? false,
        prefix:     options.prefix     ?? false,
      }
    };
    this._subscriptions.set(subuid, params);
    this._sendJSON([{ method: 'subscribe', params }]);
    return subuid;
  }

  /**
   * Subscribe to all topics under a prefix (e.g., "/TuningWizard/").
   */
  subscribePrefix(prefix, options = {}) {
    return this.subscribe([prefix], { ...options, prefix: true });
  }

  unsubscribe(subuid) {
    this._subscriptions.delete(subuid);
    this._sendJSON([{ method: 'unsubscribe', params: { subuid } }]);
  }

  // ── Publish API ───────────────────────────────────────────────────────────

  /**
   * Announce a topic for publishing. Returns pubuid.
   * Call publish(pubuid, value) to send values.
   */
  startPublish(topicName, type) {
    // Check if already announced
    for (const [uid, pub] of this._publishers) {
      if (pub.name === topicName) return uid;
    }
    const pubuid = this._nextPubUid++;
    this._publishers.set(pubuid, { name: topicName, type, announced: false });
    this._pubQueue.set(pubuid, []);
    this._sendJSON([{ method: 'publish',
      params: { name: topicName, pubuid, type, properties: {} } }]);
    return pubuid;
  }

  stopPublish(pubuid) {
    if (!this._publishers.has(pubuid)) return;
    this._sendJSON([{ method: 'unpublish', params: { pubuid } }]);
    this._publishers.delete(pubuid);
    this._pubQueue.delete(pubuid);
  }

  /**
   * Send a value for a previously announced topic.
   * If the announcement ACK hasn't arrived yet, the value is queued (max 5).
   */
  publish(pubuid, value) {
    const pub = this._publishers.get(pubuid);
    if (!pub) return;
    if (!pub.announced) {
      const q = this._pubQueue.get(pubuid) || [];
      q.push(value);
      if (q.length > 5) q.shift(); // keep only latest values in queue
      this._pubQueue.set(pubuid, q);
      return;
    }
    this._sendValue(pubuid, pub.type, value);
  }

  /**
   * Convenience: announce (if needed) and immediately publish a value.
   * Use startPublish() + publish() for performance-critical code paths.
   */
  setValue(topicName, type, value) {
    let pubuid = null;
    for (const [uid, pub] of this._publishers) {
      if (pub.name === topicName) { pubuid = uid; break; }
    }
    if (pubuid === null) pubuid = this.startPublish(topicName, type);
    this.publish(pubuid, value);
  }

  /** Whether a topic with the given name has been announced by the server. */
  hasTopic(name) { return this._topicsByName.has(name); }

  /** Get announced topic type, or null. */
  getTopicType(name) { return this._topicsByName.get(name)?.type ?? null; }

  /** Current estimated server time in microseconds. */
  get serverTimeUs() {
    return BigInt(Math.round(performance.now() * 1000)) + this._serverTimeOffset;
  }
}

/** Convert FRC team number to robot IP address. */
function teamNumberToIP(team) {
  const n = parseInt(team, 10);
  if (!isNaN(n) && n > 0) {
    const te = Math.floor(n / 100);
    const am = n % 100;
    return `10.${te}.${am}.2`;
  }
  return null;
}
