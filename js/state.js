/**
 * Central application state and micro event-bus.
 * All modules read from and write to this shared object.
 */
const AppState = {
  // ── Connection ─────────────────────────────────────────────────────────
  teamNumber:  localStorage.getItem('tw_team') || '',
  robotIp:     null,
  connected:   false,

  // ── Wizard navigation ─────────────────────────────────────────────────
  currentStep: 0,
  maxReached:  0,  // highest step visited

  // ── System configuration ──────────────────────────────────────────────
  mechanismType:  localStorage.getItem('tw_mechanism') || null, // flywheel|arm|elevator|drive|other
  controllerType: localStorage.getItem('tw_controller') || null, // phoenix6|phoenix5|sparkmax|wpilib
  controlMode:    localStorage.getItem('tw_mode') || null,        // position|velocity|motionmagic|smartmotion

  // ── NT topic mapping ──────────────────────────────────────────────────
  ntPrefix: localStorage.getItem('tw_prefix') || '/TuningWizard/',
  topicKeys: {
    measurement: 'measurement',
    setpoint:    'setpoint',
    output:      'output',
    error:       'error',
  },

  // ── Characterization data ─────────────────────────────────────────────
  maxObservedVelocity: null,
  direction:           1,    // 1 or -1

  // ── Gains (keyed by gain name, e.g. kP, kI, kD, kS, kV ...) ─────────
  gains: JSON.parse(localStorage.getItem('tw_gains') || '{}'),

  // ── Motion profile params ─────────────────────────────────────────────
  motionParams: JSON.parse(localStorage.getItem('tw_motion') || '{}'),

  // ── Live telemetry ring buffers ────────────────────────────────────────
  // Each entry: { x: timestamp_ms, y: value }
  telemetry: {
    setpoint:    [],
    measurement: [],
    output:      [],
    error:       [],
  },

  TELEMETRY_WINDOW_MS: 15000, // how much history to keep

  // ── Publisher UIDs (set by NT4 client) ───────────────────────────────
  pubUids: {}, // topicName → pubuid

  // ── Safety: open-loop duty cycle setpoint ────────────────────────────
  openLoopOutput: 0,

  // ── Event bus ────────────────────────────────────────────────────────
  _listeners: new Map(),

  on(event, cb) {
    if (!this._listeners.has(event)) this._listeners.set(event, new Set());
    this._listeners.get(event).add(cb);
  },
  off(event, cb) {
    this._listeners.get(event)?.delete(cb);
  },
  emit(event, data) {
    const handlers = this._listeners.get(event);
    if (!handlers) return;
    for (const cb of handlers) {
      try { cb(data); } catch (e) { console.error(`[State] Event handler error (${event}):`, e); }
    }
  },

  // ── Convenience helpers ───────────────────────────────────────────────

  /** Full NT topic name: prefix + key name. */
  topicName(key) {
    const prefix = this.ntPrefix.endsWith('/') ? this.ntPrefix : this.ntPrefix + '/';
    return prefix + (this.topicKeys[key] || key);
  },

  /** Push a telemetry point into the ring buffer for a given channel. */
  pushTelemetry(channel, value, timestampMs) {
    const buf = this.telemetry[channel];
    if (!buf) return;
    const t = timestampMs || Date.now();
    buf.push({ x: t, y: value });
    // Trim old entries
    const cutoff = t - this.TELEMETRY_WINDOW_MS;
    let start = 0;
    while (start < buf.length && buf[start].x < cutoff) start++;
    if (start > 0) buf.splice(0, start);
    this.emit('telemetry', { channel, value, t });
  },

  /** Persist gain values to localStorage. */
  saveGains() {
    localStorage.setItem('tw_gains', JSON.stringify(this.gains));
  },

  saveMotionParams() {
    localStorage.setItem('tw_motion', JSON.stringify(this.motionParams));
  },

  saveConfig() {
    if (this.teamNumber)    localStorage.setItem('tw_team',       this.teamNumber);
    if (this.mechanismType) localStorage.setItem('tw_mechanism',  this.mechanismType);
    if (this.controllerType)localStorage.setItem('tw_controller', this.controllerType);
    if (this.controlMode)   localStorage.setItem('tw_mode',       this.controlMode);
    if (this.ntPrefix)      localStorage.setItem('tw_prefix',     this.ntPrefix);
  },
};
