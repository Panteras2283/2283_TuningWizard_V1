/**
 * Main application — wires NT4, state, charts, and wizard together.
 * Runs after all other scripts are loaded.
 */

const App = (() => {

  let _nt4 = null;
  let _subUid = null;

  // Published topic UIDs for gains / motion params
  const _gainPubs    = {};  // gainKey → pubuid
  const _motionPubs  = {};  // paramKey → pubuid
  const _statusPubs  = {};  // 'enable' → pubuid

  function init() {
    // Create the NT4 client
    _nt4 = new NT4Client({
      onConnect()    { _onConnect(); },
      onDisconnect() { _onDisconnect(); },
      onTopicAnnounce(name, type) { AppState.emit('topicAnnounce', { name, type }); },
      onTopicUnannounce(name)     { AppState.emit('topicUnannounce', { name }); },
      onData(name, value, tsMs, type) { _onData(name, value, tsMs, type); },
    });
    window._nt4 = _nt4;

    // Expose App globally
    window.App = {
      subscribeTopics,
      publishGains,
      publishMotionParams,
    };

    // Init UI modules
    Charts.init();
    Wizard.init();

    // Wire nav buttons
    document.getElementById('btn-prev').addEventListener('click', () => Wizard.prev());
    document.getElementById('btn-next').addEventListener('click', () => Wizard.next());

    // Window resize → redraw charts
    window.addEventListener('resize', () => Charts.forceRender());

    // Header connection status
    AppState.on('connected',    () => _updateHeaderStatus());
    AppState.on('disconnected', () => _updateHeaderStatus());

    // Time window selector
    document.querySelectorAll('[data-window]').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('[data-window]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        Charts.setWindow(parseInt(btn.dataset.window, 10) * 1000);
      });
    });

    _updateHeaderStatus();
    console.log('[App] FRC Tuning Wizard initialized');
  }

  // ── NT4 callbacks ──────────────────────────────────────────────────────

  function _onConnect() {
    AppState.connected = true;
    AppState.emit('connected', null);
    Wizard.showToast('Connected to robot!', 'success');
    _updateHeaderStatus();
    // Re-subscribe if topics were already configured
    if (AppState.ntPrefix) subscribeTopics();
  }

  function _onDisconnect() {
    AppState.connected = false;
    AppState.emit('disconnected', null);
    _updateHeaderStatus();
  }

  function _onData(name, value, tsMs, type) {
    // Map NT topic to telemetry channel
    const channels = {
      [AppState.topicName('measurement')]: 'measurement',
      [AppState.topicName('setpoint')]:    'setpoint',
      [AppState.topicName('output')]:      'output',
      [AppState.topicName('error')]:       'error',
    };

    const channel = channels[name];
    if (channel && typeof value === 'number') {
      AppState.pushTelemetry(channel, value, tsMs || Date.now());
    }

    // Computed error if not published by robot
    if (channel === 'measurement' || channel === 'setpoint') {
      const mBuf = AppState.telemetry.measurement;
      const sBuf = AppState.telemetry.setpoint;
      if (mBuf.length && sBuf.length &&
          AppState.telemetry.error.length < mBuf.length) {
        const m = mBuf[mBuf.length - 1].y;
        const s = sBuf[sBuf.length - 1].y;
        AppState.pushTelemetry('error', s - m, tsMs || Date.now());
      }
    }

    // Header live value
    if (channel) _updateLiveValues();
  }

  // ── Subscribe to configured NT topics ─────────────────────────────────

  function subscribeTopics() {
    if (_subUid != null) {
      _nt4.unsubscribe(_subUid);
      _subUid = null;
    }
    if (!_nt4.connected) return;

    const prefix = AppState.ntPrefix.endsWith('/')
      ? AppState.ntPrefix
      : AppState.ntPrefix + '/';

    // Subscribe to the entire prefix at 50 Hz
    _subUid = _nt4.subscribePrefix(prefix, { periodic: 0.02 });

    // Also announce gain publishers
    _republishGains();
    _republishMotion();
  }

  // ── Publish gains to robot ─────────────────────────────────────────────

  function _gainTopic(key) {
    const base = AppState.ntPrefix.replace(/\/$/, '');
    return `${base}/gains/${key}`;
  }

  function _motionTopic(key) {
    const base = AppState.ntPrefix.replace(/\/$/, '');
    return `${base}/motion/${key}`;
  }

  function _republishGains() {
    const ctrl = getController();
    if (!ctrl) return;
    for (const schema of ctrl.GAIN_SCHEMA) {
      const k = schema.key;
      if (!_gainPubs[k]) {
        _gainPubs[k] = _nt4.startPublish(_gainTopic(k), 'double');
      }
    }
  }

  function _republishMotion() {
    const ctrl = getController();
    if (!ctrl) return;
    for (const schema of ctrl.MOTION_SCHEMA) {
      const k = schema.key;
      if (!_motionPubs[k]) {
        _motionPubs[k] = _nt4.startPublish(_motionTopic(k), 'double');
      }
    }
  }

  function publishGains() {
    if (!_nt4.connected) { Wizard.showToast('Not connected to robot.', 'warning'); return; }
    _republishGains();
    const ctrl = getController();
    if (!ctrl) return;
    for (const schema of ctrl.GAIN_SCHEMA) {
      const k = schema.key;
      const v = AppState.gains[k] ?? schema.default ?? 0;
      if (_gainPubs[k] != null) {
        _nt4.publish(_gainPubs[k], parseFloat(v));
      }
    }
    AppState.saveGains();
  }

  function publishMotionParams() {
    if (!_nt4.connected) return;
    _republishMotion();
    const ctrl = getController();
    if (!ctrl) return;
    for (const schema of ctrl.MOTION_SCHEMA) {
      const k = schema.key;
      const v = AppState.motionParams[k] ?? schema.default ?? 0;
      if (_motionPubs[k] != null) {
        _nt4.publish(_motionPubs[k], parseFloat(v));
      }
    }
    AppState.saveMotionParams();
  }

  // ── Header UI ──────────────────────────────────────────────────────────

  function _updateHeaderStatus() {
    const dot    = document.getElementById('header-conn-dot');
    const label  = document.getElementById('header-conn-label');
    const ripple = document.getElementById('header-ripple');
    if (!dot || !label) return;

    if (AppState.connected) {
      dot.className   = 'status-dot dot-green';
      label.textContent = AppState.robotIp || 'Connected';
      ripple.style.display = '';
    } else {
      dot.className   = 'status-dot';
      label.textContent = 'Disconnected';
      ripple.style.display = 'none';
    }
  }

  function _updateLiveValues() {
    const get = (ch) => {
      const buf = AppState.telemetry[ch];
      return buf.length ? buf[buf.length - 1].y : null;
    };
    const fmt = (v) => v != null ? v.toFixed(3) : '—';

    const el = (id) => document.getElementById(id);
    el('live-meas')  && (el('live-meas').textContent  = fmt(get('measurement')));
    el('live-sp')    && (el('live-sp').textContent    = fmt(get('setpoint')));
    el('live-out')   && (el('live-out').textContent   = fmt(get('output')));
    el('live-err')   && (el('live-err').textContent   = fmt(get('error')));
  }

  return { init };
})();

// ── Boot ────────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  if (typeof Chart === 'undefined') {
    document.getElementById('chart-fallback').style.display = 'flex';
    console.warn('[App] Chart.js not loaded. Charts disabled. Download chart.js for offline use.');
  }
  App.init();
});
