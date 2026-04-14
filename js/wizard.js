/**
 * Wizard step definitions and router.
 * Each step: { id, title, icon, requiresConnection?, render(el), teardown?() }
 * render() populates the step panel and returns a teardown function (optional).
 */

const Wizard = (() => {

  // ── Step definitions ────────────────────────────────────────────────────
  const STEPS = [
    { id: 0, title: 'Welcome',        icon: '🚀', render: renderWelcome },
    { id: 1, title: 'Connect',        icon: '📡', render: renderConnect },
    { id: 2, title: 'System Setup',   icon: '⚙️',  render: renderSetup },
    { id: 3, title: 'NT Mapping',     icon: '🗺️',  render: renderMapping },
    { id: 4, title: 'Open Loop',      icon: '🔄', render: renderOpenLoop,   requiresConnection: true },
    { id: 5, title: 'Feed Forward',   icon: '⚡', render: renderFeedForward, requiresConnection: true },
    { id: 6, title: 'PID Tuning',     icon: '🎯', render: renderPID,         requiresConnection: true },
    { id: 7, title: 'Motion Profile', icon: '📈', render: renderMotion,      requiresConnection: true },
    { id: 8, title: 'Export',         icon: '💾', render: renderExport },
  ];

  let currentTeardown = null;

  // ── Navigation ───────────────────────────────────────────────────────────

  function init() {
    _buildNav();
    goTo(0);
  }

  function _buildNav() {
    const nav = document.getElementById('step-nav');
    nav.innerHTML = '';
    STEPS.forEach(step => {
      const btn = document.createElement('button');
      btn.className = 'step-nav-btn';
      btn.dataset.step = step.id;
      btn.innerHTML = `<span class="step-icon">${step.icon}</span><span class="step-label">${step.title}</span>`;
      btn.addEventListener('click', () => {
        // Only allow navigating to steps up to maxReached
        if (step.id <= AppState.maxReached) goTo(step.id);
      });
      nav.appendChild(btn);
    });
  }

  function goTo(stepId) {
    if (stepId < 0 || stepId >= STEPS.length) return;
    const step = STEPS[stepId];

    // Connection guard
    if (step.requiresConnection && !AppState.connected) {
      _showToast('Connect to the robot before entering this step.', 'warning');
      return;
    }

    // Teardown previous step
    if (typeof currentTeardown === 'function') {
      try { currentTeardown(); } catch (e) { console.warn('[Wizard] Teardown error:', e); }
      currentTeardown = null;
    }

    AppState.currentStep = stepId;
    AppState.maxReached  = Math.max(AppState.maxReached, stepId);

    // Update nav
    document.querySelectorAll('.step-nav-btn').forEach(btn => {
      const id = parseInt(btn.dataset.step, 10);
      btn.classList.toggle('active',   id === stepId);
      btn.classList.toggle('done',     id < stepId);
      btn.classList.toggle('locked',   id > AppState.maxReached);
    });

    // Render step
    const panel = document.getElementById('step-panel');
    panel.innerHTML = '';
    currentTeardown = step.render(panel) || null;

    // Scroll panel to top
    panel.scrollTop = 0;

    // Update prev/next buttons
    _updateNavButtons();
  }

  function _updateNavButtons() {
    const btnPrev = document.getElementById('btn-prev');
    const btnNext = document.getElementById('btn-next');
    btnPrev.disabled = AppState.currentStep === 0;
    btnNext.disabled = AppState.currentStep >= STEPS.length - 1;
    btnNext.textContent = AppState.currentStep === STEPS.length - 2 ? 'Finish →' : 'Next →';
  }

  function next() {
    const step = STEPS[AppState.currentStep];
    // Basic validation
    if (step.validate && !step.validate()) return;
    goTo(AppState.currentStep + 1);
  }

  function prev() { goTo(AppState.currentStep - 1); }

  // ── Shared UI helpers ────────────────────────────────────────────────────

  function _showToast(msg, type = 'info') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast toast-${type} show`;
    clearTimeout(_showToast._timer);
    _showToast._timer = setTimeout(() => el.classList.remove('show'), 3500);
  }

  function _makeSlider({ key, schema, onChange }) {
    const row = document.createElement('div');
    row.className = 'gain-row';
    const val = AppState.gains[key] ?? schema.default ?? 0;
    row.innerHTML = `
      <div class="gain-header">
        <label class="gain-label">${schema.label}</label>
        <input type="number" class="gain-input" data-key="${key}"
               value="${val}" min="${schema.min}" max="${schema.max}" step="${schema.step}">
      </div>
      <div class="gain-slider-wrap">
        <span class="gain-min">${schema.min}</span>
        <input type="range" class="gain-slider" data-key="${key}"
               value="${val}" min="${schema.min}" max="${schema.max}" step="${schema.step}">
        <span class="gain-max">${schema.max}</span>
      </div>
      ${schema.help ? `<p class="gain-help">${schema.help}</p>` : ''}`;

    const slider = row.querySelector('.gain-slider');
    const input  = row.querySelector('.gain-input');

    const update = (v) => {
      const n = parseFloat(v);
      if (isNaN(n)) return;
      AppState.gains[key] = n;
      slider.value = n;
      input.value  = n;
      onChange?.(key, n);
    };

    slider.addEventListener('input',  (e) => update(e.target.value));
    input.addEventListener('change',  (e) => update(e.target.value));
    return row;
  }

  function _sectionHeader(text, icon = '') {
    const h = document.createElement('h3');
    h.className = 'section-header';
    h.textContent = `${icon} ${text}`.trim();
    return h;
  }

  function _infoBox(text, type = 'info') {
    const d = document.createElement('div');
    d.className = `info-box info-${type}`;
    d.innerHTML = text;
    return d;
  }

  // ── Step 0: Welcome ──────────────────────────────────────────────────────
  function renderWelcome(el) {
    el.innerHTML = `
      <div class="step-intro">
        <div class="hero-icon">🤖</div>
        <h1>FRC Tuning Wizard</h1>
        <p class="hero-subtitle">Step-by-step PID, Motion Magic, and Smart Motion tuning<br>
           with live NetworkTables visualization.</p>
      </div>

      <div class="card">
        <h3>What this tool does</h3>
        <ul class="feature-list">
          <li>📡 Connects to your robot via NetworkTables 4</li>
          <li>📈 Visualizes setpoint, measurement, output, and error in real time</li>
          <li>🎯 Guides you through FF tuning → PID tuning → Motion Profile</li>
          <li>💾 Exports ready-to-paste Java &amp; C++ code for Phoenix 6, Phoenix 5, SparkMAX, and WPILib</li>
        </ul>
      </div>

      <div class="card card-warning">
        <h3>⚠️ Safety Checklist</h3>
        <p>Before proceeding, verify all of the following:</p>
        <div class="checklist" id="safety-checklist">
          <label class="check-item"><input type="checkbox" data-check> Robot is secured on blocks or safely elevated</label>
          <label class="check-item"><input type="checkbox" data-check> Area around the robot is clear of people and obstacles</label>
          <label class="check-item"><input type="checkbox" data-check> Driver Station is connected (for emergency disable)</label>
          <label class="check-item"><input type="checkbox" data-check> A team member is ready to press the spacebar to disable at any time</label>
          <label class="check-item"><input type="checkbox" data-check> Robot code is deployed and running with NT4 enabled</label>
        </div>
      </div>

      <div class="step-actions">
        <button id="btn-welcome-start" class="btn btn-primary btn-lg" disabled>
          I understand — Get Started →
        </button>
      </div>`;

    const startBtn = el.querySelector('#btn-welcome-start');
    const checks = el.querySelectorAll('[data-check]');
    const updateStart = () => {
      const allChecked = [...checks].every(c => c.checked);
      startBtn.disabled = !allChecked;
    };
    checks.forEach(c => c.addEventListener('change', updateStart));
    startBtn.addEventListener('click', () => goTo(1));
  }

  // ── Step 1: Connect ──────────────────────────────────────────────────────
  function renderConnect(el) {
    const ip = AppState.robotIp || teamNumberToIP(AppState.teamNumber) || '';
    el.innerHTML = `
      <h2>Connect to Robot</h2>
      <p class="step-desc">Enter your team number or a manual IP to connect via NetworkTables 4.</p>

      <div class="card">
        <div class="form-group">
          <label>Team Number</label>
          <div class="input-row">
            <input type="number" id="team-number" class="form-input" placeholder="2283"
                   value="${AppState.teamNumber}" min="1" max="99999">
            <span class="computed-ip" id="computed-ip">${ip ? 'IP: ' + ip : ''}</span>
          </div>
        </div>

        <div class="form-group">
          <label class="toggle-label">
            <input type="checkbox" id="manual-ip-toggle" ${AppState.robotIp ? 'checked' : ''}>
            Manual IP override
          </label>
          <input type="text" id="manual-ip" class="form-input"
                 placeholder="10.22.83.2" value="${AppState.robotIp || ''}"
                 style="display:${AppState.robotIp ? 'block' : 'none'}">
        </div>

        <div class="form-group">
          <label>
            <input type="checkbox" id="sim-mode-toggle">
            Simulation mode (connect to localhost)
          </label>
        </div>

        <div class="connect-row">
          <button id="btn-connect" class="btn btn-primary">Connect</button>
          <button id="btn-disconnect" class="btn btn-danger" style="display:none">Disconnect</button>
          <div class="conn-badge" id="conn-badge">
            <span class="dot" id="conn-dot"></span>
            <span id="conn-text">Not connected</span>
          </div>
        </div>
      </div>

      <div class="card" id="conn-info-panel" style="${AppState.connected ? '' : 'display:none'}">
        <h3>✅ Connected</h3>
        <p>Topics seen on this robot:</p>
        <div id="topic-list" class="topic-list">Scanning…</div>
      </div>

      <div class="card">
        <h3>Troubleshooting</h3>
        <ul class="help-list">
          <li>Robot must be running WPILib 2023+ (NT4 required)</li>
          <li>Laptop must be connected to the robot's radio (or Ethernet)</li>
          <li>Disable any VPN or firewall that might block port 5810</li>
          <li>Team 2283 → IP: 10.22.83.2  |  Team 254 → 10.2.54.2</li>
        </ul>
      </div>`;

    // Live IP preview
    const teamInput = el.querySelector('#team-number');
    const ipSpan    = el.querySelector('#computed-ip');
    const manualToggle = el.querySelector('#manual-ip-toggle');
    const manualInput  = el.querySelector('#manual-ip');
    const simToggle    = el.querySelector('#sim-mode-toggle');

    teamInput.addEventListener('input', () => {
      const computed = teamNumberToIP(teamInput.value);
      ipSpan.textContent = computed ? 'IP: ' + computed : '';
      AppState.teamNumber = teamInput.value;
    });

    manualToggle.addEventListener('change', () => {
      manualInput.style.display = manualToggle.checked ? 'block' : 'none';
    });

    // Connect / disconnect logic
    const btnConnect    = el.querySelector('#btn-connect');
    const btnDisconnect = el.querySelector('#btn-disconnect');
    const connDot       = el.querySelector('#conn-dot');
    const connText      = el.querySelector('#conn-text');
    const connInfo      = el.querySelector('#conn-info-panel');

    const updateStatus = () => {
      if (AppState.connected) {
        connDot.className  = 'dot dot-green';
        connText.textContent = `Connected to ${AppState.robotIp}`;
        btnConnect.style.display    = 'none';
        btnDisconnect.style.display = 'inline-block';
        connInfo.style.display = '';
      } else {
        connDot.className  = 'dot';
        connText.textContent = 'Not connected';
        btnConnect.style.display    = 'inline-block';
        btnDisconnect.style.display = 'none';
        connInfo.style.display = 'none';
      }
    };
    updateStatus();

    const onConnected    = () => { updateStatus(); _updateNavButtons(); };
    const onDisconnected = () => { updateStatus(); _updateNavButtons(); };
    AppState.on('connected',    onConnected);
    AppState.on('disconnected', onDisconnected);

    btnConnect.addEventListener('click', () => {
      let ip;
      if (simToggle.checked) {
        ip = 'localhost';
      } else if (manualToggle.checked && manualInput.value.trim()) {
        ip = manualInput.value.trim();
        AppState.robotIp = ip;
      } else {
        ip = teamNumberToIP(teamInput.value);
        if (!ip) { _showToast('Enter a valid team number.', 'warning'); return; }
        AppState.robotIp = ip;
      }
      AppState.saveConfig();
      window._nt4?.disconnect();
      window._nt4?.connect(ip);
      connDot.className = 'dot dot-yellow';
      connText.textContent = `Connecting to ${ip}…`;
    });

    btnDisconnect.addEventListener('click', () => {
      window._nt4?.disconnect();
    });

    // Topic list
    const topicList = el.querySelector('#topic-list');
    let topicSet = new Set();
    const onAnnounce = (name) => {
      topicSet.add(name);
      const names = [...topicSet].sort().slice(0, 30);
      topicList.innerHTML = names.map(n => `<code class="topic-code">${n}</code>`).join('');
      if (topicSet.size > 30) topicList.innerHTML += `<span class="muted">…and ${topicSet.size - 30} more</span>`;
    };
    AppState.on('topicAnnounce', onAnnounce);

    return () => {
      AppState.off('connected',    onConnected);
      AppState.off('disconnected', onDisconnected);
      AppState.off('topicAnnounce', onAnnounce);
    };
  }

  // ── Step 2: System Setup ─────────────────────────────────────────────────
  function renderSetup(el) {
    const ctrl = AppState.controllerType || '';
    const mech = AppState.mechanismType  || '';
    const mode = AppState.controlMode    || '';

    el.innerHTML = `
      <h2>System Configuration</h2>
      <p class="step-desc">Tell the wizard about your mechanism and motor controller.</p>

      <div class="card">
        <h3>Mechanism Type</h3>
        <div class="btn-grid" id="mechanism-grid">
          ${[
            ['flywheel','🌀','Flywheel / Shooter'],
            ['arm',     '💪','Arm / Wrist'],
            ['elevator','⬆️', 'Elevator / Lift'],
            ['drive',   '🚗','Drive'],
            ['other',   '🔧','Other'],
          ].map(([v,icon,label]) =>
            `<button class="btn-choice ${mech===v?'active':''}" data-mechanism="${v}">
              <span class="choice-icon">${icon}</span>${label}</button>`
          ).join('')}
        </div>
      </div>

      <div class="card">
        <h3>Motor Controller</h3>
        <select id="controller-select" class="form-select">
          <option value="">-- Select controller --</option>
          ${Object.entries(Controllers).map(([k,c]) =>
            `<option value="${k}" ${ctrl===k?'selected':''}>${c.label}</option>`
          ).join('')}
        </select>
      </div>

      <div class="card" id="mode-card" style="${ctrl ? '' : 'display:none'}">
        <h3>Control Mode</h3>
        <select id="mode-select" class="form-select">
          <option value="">-- Select mode --</option>
        </select>
        <p class="help-text" id="mode-help"></p>
      </div>

      <div class="step-actions">
        <button id="btn-setup-next" class="btn btn-primary">Confirm & Continue →</button>
      </div>`;

    const mechBtns = el.querySelectorAll('[data-mechanism]');
    const ctrlSel  = el.querySelector('#controller-select');
    const modeCard = el.querySelector('#mode-card');
    const modeSel  = el.querySelector('#mode-select');

    const MODE_HELP = {
      position:    'PID control that tracks a position setpoint (in rotations or other position units).',
      velocity:    'PID control that tracks a velocity setpoint (in RPS or RPM).',
      motionmagic: 'Trapezoidal / S-curve motion profile that plans velocity &amp; acceleration automatically.',
      smartmotion: 'REV Smart Motion — similar to Motion Magic but for SparkMAX controllers.',
    };

    const populateModes = (controllerKey) => {
      const c = Controllers[controllerKey];
      if (!c) { modeCard.style.display = 'none'; return; }
      modeCard.style.display = '';
      modeSel.innerHTML = '<option value="">-- Select mode --</option>' +
        c.controlModes.map(m =>
          `<option value="${m.value}" ${AppState.controlMode===m.value?'selected':''}>${m.label}</option>`
        ).join('');
    };

    mechBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        mechBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        AppState.mechanismType = btn.dataset.mechanism;
      });
    });

    ctrlSel.addEventListener('change', () => {
      AppState.controllerType = ctrlSel.value;
      AppState.controlMode    = null;
      populateModes(ctrlSel.value);
    });

    modeSel.addEventListener('change', () => {
      AppState.controlMode = modeSel.value;
      el.querySelector('#mode-help').innerHTML = MODE_HELP[modeSel.value] || '';
    });

    if (ctrl) populateModes(ctrl);

    el.querySelector('#btn-setup-next').addEventListener('click', () => {
      if (!AppState.mechanismType)  { _showToast('Select a mechanism type.', 'warning'); return; }
      if (!AppState.controllerType) { _showToast('Select a motor controller.', 'warning'); return; }
      if (!AppState.controlMode)    { _showToast('Select a control mode.', 'warning'); return; }
      AppState.saveConfig();
      goTo(3);
    });
  }

  // ── Step 3: NT Mapping ───────────────────────────────────────────────────
  function renderMapping(el) {
    const prefix = AppState.ntPrefix;

    const TOPIC_DEFS = [
      { key: 'measurement', label: 'Measurement',    desc: 'Encoder position or velocity read from the robot.' },
      { key: 'setpoint',    label: 'Setpoint',       desc: 'Target value (position or velocity). Can be written by this wizard.' },
      { key: 'output',      label: 'Motor Output',   desc: 'Raw motor output (−1 to 1). Optional but recommended.' },
      { key: 'error',       label: 'Error',          desc: 'Setpoint − Measurement. Calculated by robot or here.' },
    ];

    el.innerHTML = `
      <h2>NetworkTables Topic Mapping</h2>
      <p class="step-desc">Configure which NT4 topics to read from your robot. Keys are relative to the prefix.</p>

      <div class="card">
        <div class="form-group">
          <label>Topic Prefix</label>
          <input type="text" id="nt-prefix" class="form-input" value="${prefix}" placeholder="/TuningWizard/">
        </div>
        <div id="topic-rows">
          ${TOPIC_DEFS.map(t => `
          <div class="topic-row">
            <div class="topic-row-label">
              <strong>${t.label}</strong>
              <span class="muted">${t.desc}</span>
            </div>
            <div class="topic-row-right">
              <input type="text" class="form-input topic-key-input" data-topickey="${t.key}"
                     value="${AppState.topicKeys[t.key] || t.key}">
              <code class="topic-full" id="full-${t.key}">${prefix}${AppState.topicKeys[t.key] || t.key}</code>
              <span class="topic-status" id="status-${t.key}">⬛</span>
            </div>
          </div>`).join('')}
        </div>
      </div>

      <div class="card">
        <h3>Sample Robot Code</h3>
        <p class="muted">Add these lines to your robot code. Adjust variable names as needed.</p>
        <div class="tab-bar" id="code-tabs">
          <button class="tab active" data-lang="java">Java</button>
          <button class="tab" data-lang="cpp">C++</button>
        </div>
        <pre class="code-block" id="sample-java">// In your Robot or Subsystem class:
NetworkTableInstance nt = NetworkTableInstance.getDefault();
NetworkTable table = nt.getTable("TuningWizard");

// In periodic():
table.getEntry("measurement").setDouble(encoder.getPosition());
table.getEntry("setpoint").setDouble(controller.getSetpoint());
table.getEntry("output").setDouble(motor.get());
table.getEntry("error").setDouble(controller.getSetpoint() - encoder.getPosition());</pre>
        <pre class="code-block" id="sample-cpp" style="display:none">// In your header:
#include &lt;networktables/NetworkTable.h&gt;
#include &lt;networktables/NetworkTableInstance.h&gt;

auto nt = nt::NetworkTableInstance::GetDefault();
auto table = nt.GetTable("TuningWizard");

// In Periodic():
table->GetEntry("measurement").SetDouble(encoder.GetPosition());
table->GetEntry("setpoint").SetDouble(controller.GetSetpoint());
table->GetEntry("output").SetDouble(motor.Get());
table->GetEntry("error").SetDouble(controller.GetSetpoint() - encoder.GetPosition());</pre>
      </div>

      <div class="step-actions">
        <button id="btn-map-next" class="btn btn-primary">Subscribe & Continue →</button>
      </div>`;

    const prefixInput = el.querySelector('#nt-prefix');
    const keyInputs   = el.querySelectorAll('.topic-key-input');

    const updatePreviews = () => {
      const pfx = prefixInput.value.endsWith('/') ? prefixInput.value : prefixInput.value + '/';
      keyInputs.forEach(inp => {
        const k = inp.dataset.topickey;
        el.querySelector(`#full-${k}`).textContent = pfx + inp.value;
        AppState.topicKeys[k] = inp.value;
      });
      AppState.ntPrefix = prefixInput.value;
    };

    prefixInput.addEventListener('input', updatePreviews);
    keyInputs.forEach(i => i.addEventListener('input', updatePreviews));

    // Topic existence indicators
    const updateStatuses = (name) => {
      TOPIC_DEFS.forEach(t => {
        const full = AppState.topicName(t.key);
        const exists = window._nt4?.hasTopic(full);
        el.querySelector(`#status-${t.key}`).textContent = exists ? '🟢' : '⬛';
      });
    };
    AppState.on('topicAnnounce', updateStatuses);
    updateStatuses();

    // Code tabs
    el.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        el.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        el.querySelector('#sample-java').style.display = tab.dataset.lang === 'java' ? '' : 'none';
        el.querySelector('#sample-cpp').style.display  = tab.dataset.lang === 'cpp'  ? '' : 'none';
      });
    });

    el.querySelector('#btn-map-next').addEventListener('click', () => {
      AppState.saveConfig();
      // Subscribe to the configured topics via NT4
      window.App?.subscribeTopics();
      goTo(4);
    });

    return () => AppState.off('topicAnnounce', updateStatuses);
  }

  // ── Step 4: Open Loop Test ───────────────────────────────────────────────
  function renderOpenLoop(el) {
    let olPubUid = null;

    el.innerHTML = `
      <h2>Open Loop Test</h2>
      <p class="step-desc">Drive the motor open-loop to verify direction and observe the maximum velocity.</p>

      ${_infoBox('<strong>⚠️ Enable the robot carefully.</strong> Someone must be ready to disable immediately. Start with low output percentages.', 'warning').outerHTML}

      <div class="card">
        <h3>Manual Open Loop Control</h3>
        <div class="form-group">
          <label>Output: <strong id="ol-pct">0%</strong></label>
          <input type="range" id="ol-slider" class="big-slider"
                 min="-100" max="100" value="0" step="1">
        </div>
        <div class="btn-row">
          <button class="btn btn-sm" data-olval="-25">−25%</button>
          <button class="btn btn-sm" data-olval="0">STOP</button>
          <button class="btn btn-sm" data-olval="25">+25%</button>
          <button class="btn btn-sm" data-olval="50">+50%</button>
          <button class="btn btn-sm" data-olval="75">+75%</button>
        </div>
        <p class="muted">⚠️ Release slider or click STOP when finished testing.</p>
      </div>

      <div class="card">
        <h3>Observations</h3>
        <div class="form-row">
          <div class="form-group">
            <label>Observed Max Velocity</label>
            <div class="input-row">
              <input type="number" id="max-vel-obs" class="form-input"
                     value="${AppState.maxObservedVelocity || ''}" placeholder="e.g. 100">
              <button class="btn btn-sm" id="btn-capture-vel">Capture from chart</button>
            </div>
            <p class="muted">Read the peak measurement value from the chart above.</p>
          </div>
        </div>

        <div class="form-group">
          <label>Motor direction at positive output:</label>
          <div class="btn-row">
            <button class="btn ${AppState.direction===1?'btn-primary':'btn-sm'}" id="btn-dir-fwd">✓ Correct (forward)</button>
            <button class="btn ${AppState.direction===-1?'btn-danger':'btn-sm'}"  id="btn-dir-rev">✗ Reversed (need to invert)</button>
          </div>
          <div id="dir-hint" class="info-box info-warning" style="${AppState.direction===-1?'':'display:none'}">
            Motor is inverted. In your robot code, call <code>motor.setInverted(true)</code> (SparkMAX) or
            <code>motor.setInverted(InvertedValue.Clockwise_Positive)</code> (Phoenix 6).
          </div>
        </div>
      </div>

      <div class="step-actions">
        <button id="btn-ol-next" class="btn btn-primary">Continue →</button>
      </div>`;

    // Publish open-loop setpoint
    const olTopic = AppState.ntPrefix.replace(/\/$/, '') + '/openLoopOutput';
    olPubUid = window._nt4?.startPublish(olTopic, 'double');

    const slider  = el.querySelector('#ol-slider');
    const pctSpan = el.querySelector('#ol-pct');

    const setOutput = (v) => {
      const pct = parseInt(v, 10);
      slider.value = pct;
      pctSpan.textContent = pct + '%';
      AppState.openLoopOutput = pct / 100;
      if (olPubUid != null) window._nt4?.publish(olPubUid, pct / 100);
    };

    slider.addEventListener('input',  e => setOutput(e.target.value));
    slider.addEventListener('change', e => setOutput(e.target.value));

    el.querySelectorAll('[data-olval]').forEach(btn => {
      btn.addEventListener('click', () => setOutput(btn.dataset.olval));
    });

    // Capture max velocity from latest measurement
    el.querySelector('#btn-capture-vel').addEventListener('click', () => {
      const buf = AppState.telemetry.measurement;
      if (!buf.length) { _showToast('No measurement data yet — wait for data.', 'warning'); return; }
      const maxVal = Math.max(...buf.map(p => Math.abs(p.y)));
      el.querySelector('#max-vel-obs').value = maxVal.toFixed(2);
      AppState.maxObservedVelocity = maxVal;
      _showToast(`Max velocity captured: ${maxVal.toFixed(2)}`, 'success');
    });

    el.querySelector('#btn-dir-fwd').addEventListener('click', () => {
      AppState.direction = 1;
      el.querySelector('#btn-dir-fwd').className = 'btn btn-primary';
      el.querySelector('#btn-dir-rev').className = 'btn btn-sm';
      el.querySelector('#dir-hint').style.display = 'none';
    });
    el.querySelector('#btn-dir-rev').addEventListener('click', () => {
      AppState.direction = -1;
      el.querySelector('#btn-dir-fwd').className = 'btn btn-sm';
      el.querySelector('#btn-dir-rev').className = 'btn btn-danger';
      el.querySelector('#dir-hint').style.display = '';
    });

    el.querySelector('#btn-ol-next').addEventListener('click', () => {
      const v = el.querySelector('#max-vel-obs').value;
      if (v) AppState.maxObservedVelocity = parseFloat(v);
      // Stop motor before continuing
      setOutput(0);
      goTo(5);
    });

    return () => {
      // Stop motor output on teardown
      if (olPubUid != null) window._nt4?.publish(olPubUid, 0);
    };
  }

  // ── Step 5: Feed Forward ─────────────────────────────────────────────────
  function renderFeedForward(el) {
    const ctrl = getController();
    const hasFF = ctrl?.GAIN_SCHEMA.some(g => g.group === 'feedforward');
    const isPhoenix6 = AppState.controllerType === 'phoenix6';
    const maxVel = AppState.maxObservedVelocity || 100;

    el.innerHTML = `
      <h2>Feed Forward Tuning</h2>
      <p class="step-desc">Feed forward reduces the burden on PID by predicting the required output.
         Tune this <em>before</em> PID gains.</p>

      ${!hasFF ? `<div class="card"><p>Your selected controller (${ctrl?.label}) does not use feed-forward gains.
        <a href="#" id="btn-skip-ff">Skip to PID →</a></p></div>` : ''}

      ${hasFF ? `
      <div class="card">
        <h3>kS — Static Friction</h3>
        <p>kS is the minimum output needed to overcome friction and start moving from rest.</p>
        <div class="guided-steps">
          <p>1. Slowly increase the test output below until the motor <em>just barely</em> starts moving.</p>
          <p>2. Read the value and click "Record as kS".</p>
        </div>
        <div class="form-group">
          <label>Test Output: <strong id="ks-pct">0%</strong></label>
          <input type="range" id="ks-test-slider" class="big-slider" min="0" max="50" value="0" step="0.5">
          <button class="btn btn-sm" id="btn-record-ks">Record as kS</button>
        </div>
        <div class="form-group">
          <label>kS value ${isPhoenix6 ? '(V)' : ''}</label>
          <input type="number" id="ks-input" class="form-input" step="0.01"
                 value="${AppState.gains.kS ?? 0}">
        </div>
      </div>

      <div class="card">
        <h3>kV — Velocity Feed Forward ${isPhoenix6 ? '(V/rps)' : ''}</h3>
        <p>kV is the output needed to maintain a constant velocity. </p>
        ${isPhoenix6
          ? `<p>Formula: <code>kV = (12 − kS) / maxVelocity_rps</code></p>`
          : `<p>Formula: <code>kFF = 1 / maxRPM</code> (SparkMAX) or <code>kF = 1023 / maxVelSensorUnits_per_100ms</code> (Phoenix 5)</p>`}
        <button class="btn btn-sm" id="btn-calc-kv">
          Calculate from max velocity (${maxVel.toFixed ? maxVel.toFixed(1) : maxVel})
        </button>
        <div class="form-group">
          <label>${isPhoenix6 ? 'kV' : AppState.controllerType === 'sparkmax' ? 'kFF' : 'kF'} value</label>
          <input type="number" id="kv-input" class="form-input" step="0.0001"
                 value="${AppState.gains.kV ?? AppState.gains.kFF ?? AppState.gains.kF ?? 0}">
        </div>
      </div>

      ${isPhoenix6 && (AppState.mechanismType === 'arm' || AppState.mechanismType === 'elevator') ? `
      <div class="card">
        <h3>kG — Gravity Compensation (V)</h3>
        <p>${AppState.mechanismType === 'arm'
          ? 'For arms: kG is the voltage at horizontal position that holds against gravity.'
          : 'For elevators: kG is the constant voltage to hold against gravity.'}</p>
        <p>Tune by holding the mechanism at the gravity-loaded position and increasing kG until it holds steady.</p>
        <div class="form-group">
          <label>kG value (V)</label>
          <input type="number" id="kg-input" class="form-input" step="0.01"
                 value="${AppState.gains.kG ?? 0}">
        </div>
      </div>` : ''}

      <div class="step-actions">
        <button id="btn-ff-apply" class="btn btn-secondary">Apply to Robot</button>
        <button id="btn-ff-next" class="btn btn-primary">Continue to PID →</button>
      </div>` : ''}`;

    if (!hasFF) {
      el.querySelector('#btn-skip-ff')?.addEventListener('click', (e) => { e.preventDefault(); goTo(6); });
      return;
    }

    // kS guided test
    const ksTestSlider = el.querySelector('#ks-test-slider');
    const ksPct        = el.querySelector('#ks-pct');
    const ksInput      = el.querySelector('#ks-input');

    const olTopic  = AppState.ntPrefix.replace(/\/$/, '') + '/openLoopOutput';
    const ksPubUid = window._nt4?.startPublish(olTopic, 'double');

    ksTestSlider.addEventListener('input', e => {
      const v = parseFloat(e.target.value);
      ksPct.textContent = v.toFixed(1) + '%';
      if (ksPubUid != null) window._nt4?.publish(ksPubUid, v / 100);
    });

    el.querySelector('#btn-record-ks').addEventListener('click', () => {
      const v = parseFloat(ksTestSlider.value);
      ksInput.value = isPhoenix6 ? (v / 100 * 12).toFixed(3) : (v / 100).toFixed(4);
      AppState.gains.kS = parseFloat(ksInput.value);
      // Stop motor
      ksTestSlider.value = 0; ksPct.textContent = '0%';
      if (ksPubUid != null) window._nt4?.publish(ksPubUid, 0);
      _showToast('kS recorded: ' + ksInput.value, 'success');
    });

    ksInput.addEventListener('change', e => { AppState.gains.kS = parseFloat(e.target.value); });

    // kV calculation
    el.querySelector('#btn-calc-kv').addEventListener('click', () => {
      const ks = parseFloat(ksInput.value) || 0;
      let kv = 0;
      if (isPhoenix6) {
        kv = maxVel > 0 ? (12 - ks) / maxVel : 0;
        el.querySelector('#kv-input').value = kv.toFixed(4);
        AppState.gains.kV = kv;
      } else if (AppState.controllerType === 'sparkmax') {
        kv = maxVel > 0 ? 1 / maxVel : 0;
        el.querySelector('#kv-input').value = kv.toFixed(6);
        AppState.gains.kFF = kv;
      } else {
        kv = maxVel > 0 ? 1023 / maxVel : 0;
        el.querySelector('#kv-input').value = kv.toFixed(4);
        AppState.gains.kF = kv;
      }
      _showToast('Feed forward calculated!', 'success');
    });

    const kvInput = el.querySelector('#kv-input');
    kvInput?.addEventListener('change', e => {
      const v = parseFloat(e.target.value);
      if (isPhoenix6)                          AppState.gains.kV  = v;
      else if (AppState.controllerType === 'sparkmax') AppState.gains.kFF = v;
      else                                     AppState.gains.kF  = v;
    });

    const kgInput = el.querySelector('#kg-input');
    kgInput?.addEventListener('change', e => { AppState.gains.kG = parseFloat(e.target.value); });

    el.querySelector('#btn-ff-apply').addEventListener('click', () => {
      window.App?.publishGains();
      _showToast('Feed forward applied to robot.', 'success');
    });

    el.querySelector('#btn-ff-next').addEventListener('click', () => {
      AppState.gains.kS = parseFloat(ksInput?.value) || 0;
      const kv = parseFloat(kvInput?.value) || 0;
      if (isPhoenix6)                          AppState.gains.kV  = kv;
      else if (AppState.controllerType === 'sparkmax') AppState.gains.kFF = kv;
      else                                     AppState.gains.kF  = kv;
      AppState.saveGains();
      goTo(6);
    });

    return () => {
      if (ksPubUid != null) window._nt4?.publish(ksPubUid, 0);
    };
  }

  // ── Step 6: PID Tuning ───────────────────────────────────────────────────
  function renderPID(el) {
    const ctrl = getController();
    if (!ctrl) { el.innerHTML = '<p class="error">No controller selected. Go back to System Setup.</p>'; return; }

    const pidGains = ctrl.GAIN_SCHEMA.filter(g => g.group === 'pid');

    el.innerHTML = `
      <h2>PID Tuning</h2>
      <p class="step-desc">Tune proportional, integral, and derivative gains with live feedback.</p>

      <div class="card">
        <h3>Gain Controls</h3>
        <div class="gain-toggle-row">
          <label class="toggle-label">
            <input type="checkbox" id="auto-apply-toggle" checked>
            Auto-apply (send to robot on slider change)
          </label>
          <button class="btn btn-sm" id="btn-apply-pid">Apply Now</button>
          <button class="btn btn-sm btn-danger" id="btn-zero-pid">Zero All</button>
        </div>
        <div id="pid-gains-container"></div>
      </div>

      <div class="card">
        <h3>Step Response Test</h3>
        <p class="muted">Sets the setpoint to zero, waits, then jumps to the target. Watch the chart for overshoot and settling time.</p>
        <div class="form-row">
          <div class="form-group">
            <label>Zero position</label>
            <input type="number" id="sp-zero" class="form-input" value="0" step="0.1">
          </div>
          <div class="form-group">
            <label>Target setpoint</label>
            <input type="number" id="sp-target" class="form-input"
                   value="${AppState.maxObservedVelocity ? (AppState.maxObservedVelocity * 0.5).toFixed(1) : 10}" step="0.1">
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="btn-step">▶ Run Step Response</button>
          <button class="btn btn-sm" id="btn-clear-chart">Clear Chart</button>
        </div>
        <div id="step-result" class="info-box info-info" style="display:none"></div>
      </div>

      <div class="card">
        <h3>Tuning Guide</h3>
        <table class="tuning-guide-table">
          <tr><th>Symptom</th><th>Cause</th><th>Fix</th></tr>
          <tr><td>Slow / doesn't reach target</td><td>kP too low</td><td>Increase kP</td></tr>
          <tr><td>Oscillates around target</td><td>kP too high, kD too low</td><td>Decrease kP or increase kD</td></tr>
          <tr><td>Overshoot then settles</td><td>kP high, no kD</td><td>Add kD to damp</td></tr>
          <tr><td>Constant offset from target</td><td>FF not tuned or kI needed</td><td>Tune FF first; then add small kI</td></tr>
          <tr><td>High-frequency buzz/vibration</td><td>kD too high</td><td>Decrease kD</td></tr>
          <tr><td>Slow windup then overshoot</td><td>kI too high</td><td>Decrease kI substantially</td></tr>
        </table>
      </div>

      <div class="step-actions">
        ${AppState.controlMode === 'motionmagic' || AppState.controlMode === 'smartmotion'
          ? '<button id="btn-pid-next" class="btn btn-primary">Continue to Motion Profile →</button>'
          : '<button id="btn-pid-next" class="btn btn-primary">Continue to Export →</button>'}
      </div>`;

    // Build gain sliders
    const gainsContainer = el.querySelector('#pid-gains-container');
    const autoApplyToggle = el.querySelector('#auto-apply-toggle');

    const doApply = () => {
      window.App?.publishGains();
      AppState.saveGains();
    };

    pidGains.forEach(schema => {
      const row = _makeSlider({
        key: schema.key, schema,
        onChange: () => { if (autoApplyToggle.checked) doApply(); },
      });
      gainsContainer.appendChild(row);
    });

    el.querySelector('#btn-apply-pid').addEventListener('click', doApply);
    el.querySelector('#btn-zero-pid').addEventListener('click', () => {
      pidGains.forEach(s => { AppState.gains[s.key] = 0; });
      el.querySelectorAll('.gain-slider, .gain-input').forEach(inp => inp.value = 0);
      if (autoApplyToggle.checked) doApply();
    });

    // Setpoint publishing
    let spPubUid = null;
    const spTopic = AppState.topicName('setpoint');
    spPubUid = window._nt4?.startPublish(spTopic, 'double');

    el.querySelector('#btn-step').addEventListener('click', async () => {
      const zero   = parseFloat(el.querySelector('#sp-zero').value)   || 0;
      const target = parseFloat(el.querySelector('#sp-target').value) || 0;
      const resultBox = el.querySelector('#step-result');
      resultBox.style.display = 'none';

      Charts.clearAll();
      Charts.addAnnotation('start');

      // Set to zero
      if (spPubUid != null) window._nt4?.publish(spPubUid, zero);
      await _sleep(500);

      // Step to target
      const stepTime = Date.now();
      Charts.addAnnotation('step');
      if (spPubUid != null) window._nt4?.publish(spPubUid, target);

      // Collect response data for 3 seconds
      await _sleep(3000);

      // Analyze response
      const buf = AppState.telemetry.measurement;
      const recent = buf.filter(p => p.x >= stepTime);
      if (recent.length > 5) {
        const peak = Math.max(...recent.map(p => Math.abs(p.y)));
        const finalVal = recent.slice(-5).reduce((s,p) => s + p.y, 0) / 5;
        const overshoot = target !== 0 ? ((peak - Math.abs(target)) / Math.abs(target) * 100).toFixed(1) : '—';
        const ssErr = Math.abs(finalVal - target).toFixed(3);
        resultBox.innerHTML = `📊 Peak: <strong>${peak.toFixed(3)}</strong> | Overshoot: <strong>${overshoot}%</strong> | Steady-state error: <strong>${ssErr}</strong>`;
        resultBox.style.display = '';
      }
    });

    el.querySelector('#btn-clear-chart').addEventListener('click', () => Charts.clearAll());

    el.querySelector('#btn-pid-next').addEventListener('click', () => {
      AppState.saveGains();
      const nextStep = (AppState.controlMode === 'motionmagic' || AppState.controlMode === 'smartmotion') ? 7 : 8;
      goTo(nextStep);
    });

    return () => {
      if (spPubUid != null) window._nt4?.stopPublish(spPubUid);
    };
  }

  // ── Step 7: Motion Profile ───────────────────────────────────────────────
  function renderMotion(el) {
    const ctrl = getController();
    if (!ctrl || !ctrl.MOTION_SCHEMA.length) {
      el.innerHTML = `<div class="card"><p>No motion profile parameters for this controller.
        <a href="#" id="skip-mp">Continue to Export →</a></p></div>`;
      el.querySelector('#skip-mp')?.addEventListener('click', e => { e.preventDefault(); goTo(8); });
      return;
    }

    const maxVel  = AppState.maxObservedVelocity || 100;
    const motionNT = {};

    el.innerHTML = `
      <h2>Motion Profile</h2>
      <p class="step-desc">Configure the motion profile that limits velocity and acceleration for smooth, controlled motion.</p>

      <div class="card">
        <div class="info-box info-info">
          <strong>Tip:</strong> Start with cruise velocity at ~50% of your observed max (${(maxVel * 0.5).toFixed(1)}) and acceleration
          at 2–3× the cruise velocity. Tune conservatively first, then increase for performance.
        </div>
        <div id="motion-params-container"></div>
      </div>

      <div class="card">
        <h3>Profile Test</h3>
        <div class="form-row">
          <div class="form-group">
            <label>Target Setpoint</label>
            <input type="number" id="mp-target" class="form-input" value="10" step="0.1">
          </div>
          <div class="form-group">
            <label>Return to</label>
            <input type="number" id="mp-return" class="form-input" value="0" step="0.1">
          </div>
        </div>
        <div class="btn-row">
          <button class="btn btn-primary" id="btn-mp-test">▶ Run Profile Test</button>
          <button class="btn btn-sm"      id="btn-mp-clear">Clear</button>
        </div>
      </div>

      <div class="card">
        <h3>Profile Tuning Guide</h3>
        <ul class="help-list">
          <li><strong>Motor slips / stutters:</strong> Reduce acceleration — mechanism can't handle the requested rate.</li>
          <li><strong>Very slow response:</strong> Increase cruise velocity and/or acceleration.</li>
          <li><strong>Overshoots at end:</strong> Reduce cruise velocity or increase deceleration (Phoenix 6 jerk).</li>
          <li><strong>Jerk (Phoenix 6):</strong> Set to cruiseVelocity × 10 for a mild S-curve. 0 = trapezoidal.</li>
        </ul>
      </div>

      <div class="step-actions">
        <button id="btn-mp-apply" class="btn btn-secondary">Apply to Robot</button>
        <button id="btn-mp-next"  class="btn btn-primary">Continue to Export →</button>
      </div>`;

    const container = el.querySelector('#motion-params-container');
    const autoApply = true;

    ctrl.MOTION_SCHEMA.forEach(schema => {
      const val = AppState.motionParams[schema.key] ?? schema.default ?? 0;
      AppState.motionParams[schema.key] = val;

      const row = document.createElement('div');
      row.className = 'gain-row';
      row.innerHTML = `
        <div class="gain-header">
          <label class="gain-label">${schema.label}</label>
          <input type="number" class="gain-input" data-mpkey="${schema.key}"
                 value="${val}" min="${schema.min}" max="${schema.max}" step="${schema.step}">
        </div>
        <div class="gain-slider-wrap">
          <span class="gain-min">${schema.min}</span>
          <input type="range" class="gain-slider" data-mpkey="${schema.key}"
                 value="${val}" min="${schema.min}" max="${schema.max}" step="${schema.step}">
          <span class="gain-max">${schema.max}</span>
        </div>
        ${schema.help ? `<p class="gain-help">${schema.help}</p>` : ''}`;

      const slider = row.querySelector('.gain-slider');
      const input  = row.querySelector('.gain-input');
      const update = (v) => {
        const n = parseFloat(v);
        AppState.motionParams[schema.key] = n;
        slider.value = n; input.value = n;
        if (autoApply) window.App?.publishMotionParams();
      };
      slider.addEventListener('input',  e => update(e.target.value));
      input.addEventListener('change',  e => update(e.target.value));
      container.appendChild(row);
    });

    // Profile test
    let spPubUid = null;
    const spTopic = AppState.topicName('setpoint');
    spPubUid = window._nt4?.startPublish(spTopic, 'double');

    el.querySelector('#btn-mp-test').addEventListener('click', async () => {
      const target = parseFloat(el.querySelector('#mp-target').value) || 10;
      const ret    = parseFloat(el.querySelector('#mp-return').value) || 0;
      Charts.clearAll();
      if (spPubUid != null) { window._nt4?.publish(spPubUid, ret); }
      await _sleep(500);
      Charts.addAnnotation('go');
      if (spPubUid != null) { window._nt4?.publish(spPubUid, target); }
      await _sleep(3000);
      Charts.addAnnotation('return');
      if (spPubUid != null) { window._nt4?.publish(spPubUid, ret); }
    });

    el.querySelector('#btn-mp-clear').addEventListener('click', () => Charts.clearAll());
    el.querySelector('#btn-mp-apply').addEventListener('click', () => {
      window.App?.publishMotionParams();
      AppState.saveMotionParams();
      _showToast('Motion params applied.', 'success');
    });

    el.querySelector('#btn-mp-next').addEventListener('click', () => {
      AppState.saveMotionParams();
      goTo(8);
    });

    return () => { if (spPubUid != null) window._nt4?.stopPublish(spPubUid); };
  }

  // ── Step 8: Export ───────────────────────────────────────────────────────
  function renderExport(el) {
    const ctrl = getController();

    const generateCode = (lang) => {
      if (!ctrl) return '// No controller selected.';
      const g = AppState.gains;
      const m = AppState.motionParams;
      const mech = AppState.mechanismType;
      return lang === 'java' ? ctrl.exportJava(g, m, mech) : ctrl.exportCpp(g, m, mech);
    };

    const renderGainTable = () => {
      const ctrl = getController();
      if (!ctrl) return '<p>No controller selected.</p>';
      const all = [...(ctrl.GAIN_SCHEMA || []), ...(ctrl.MOTION_SCHEMA || [])];
      return `<table class="summary-table">
        <tr><th>Parameter</th><th>Value</th></tr>
        ${all.map(s => {
          const v = AppState.gains[s.key] ?? AppState.motionParams[s.key] ?? s.default ?? 0;
          return `<tr><td>${s.label}</td><td><strong>${parseFloat(v).toFixed(4)}</strong></td></tr>`;
        }).join('')}
      </table>`;
    };

    el.innerHTML = `
      <h2>Export Configuration</h2>
      <p class="step-desc">Copy the final gains into your robot code.</p>

      <div class="card">
        <h3>Tuned Parameters</h3>
        ${renderGainTable()}
      </div>

      <div class="card">
        <div class="tab-bar" id="export-tabs">
          <button class="tab active" data-lang="java">Java</button>
          <button class="tab"        data-lang="cpp">C++</button>
          <button class="tab"        data-lang="json">JSON</button>
        </div>
        <div class="code-wrap">
          <button class="btn btn-sm copy-btn" id="btn-copy-code">Copy</button>
          <pre class="code-block" id="export-code">${escapeHtml(generateCode('java'))}</pre>
        </div>
      </div>

      <div class="card">
        <h3>Save / Load Configuration</h3>
        <div class="btn-row">
          <button class="btn btn-sm" id="btn-save-json">Download config.json</button>
          <label class="btn btn-sm" style="cursor:pointer">
            Load config.json <input type="file" id="load-json-input" accept=".json" style="display:none">
          </label>
        </div>
      </div>

      <div class="card card-success">
        <h3>🎉 Tuning Complete!</h3>
        <p>Paste the code above into your robot project, rebuild, and re-deploy. Run a final validation test after deploying.</p>
        <p><strong>Next steps:</strong> Fine-tune on the field if needed. Gains may need slight adjustment when the robot is on the ground vs. on blocks.</p>
      </div>`;

    let currentLang = 'java';

    el.querySelectorAll('.tab').forEach(tab => {
      tab.addEventListener('click', () => {
        el.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
        tab.classList.add('active');
        currentLang = tab.dataset.lang;
        const codeEl = el.querySelector('#export-code');
        if (currentLang === 'json') {
          const cfg = { gains: AppState.gains, motionParams: AppState.motionParams,
                        controller: AppState.controllerType, mode: AppState.controlMode,
                        mechanism: AppState.mechanismType };
          codeEl.textContent = JSON.stringify(cfg, null, 2);
        } else {
          codeEl.textContent = generateCode(currentLang);
        }
      });
    });

    el.querySelector('#btn-copy-code').addEventListener('click', () => {
      const code = el.querySelector('#export-code').textContent;
      navigator.clipboard.writeText(code).then(
        () => _showToast('Copied to clipboard!', 'success'),
        () => _showToast('Copy failed — select text manually.', 'warning'),
      );
    });

    el.querySelector('#btn-save-json').addEventListener('click', () => {
      const cfg = {
        gains: AppState.gains, motionParams: AppState.motionParams,
        controller: AppState.controllerType, mode: AppState.controlMode,
        mechanism: AppState.mechanismType, ntPrefix: AppState.ntPrefix,
        teamNumber: AppState.teamNumber,
      };
      const blob = new Blob([JSON.stringify(cfg, null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `tuning-${AppState.mechanismType || 'config'}.json`;
      a.click();
    });

    el.querySelector('#load-json-input').addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;
      file.text().then(text => {
        try {
          const cfg = JSON.parse(text);
          if (cfg.gains)        Object.assign(AppState.gains,       cfg.gains);
          if (cfg.motionParams) Object.assign(AppState.motionParams, cfg.motionParams);
          if (cfg.controller)   AppState.controllerType = cfg.controller;
          if (cfg.mode)         AppState.controlMode    = cfg.mode;
          if (cfg.mechanism)    AppState.mechanismType  = cfg.mechanism;
          if (cfg.ntPrefix)     AppState.ntPrefix       = cfg.ntPrefix;
          AppState.saveGains(); AppState.saveMotionParams(); AppState.saveConfig();
          _showToast('Configuration loaded!', 'success');
          el.querySelector('.summary-table').outerHTML = renderGainTable();
        } catch (err) { _showToast('Invalid JSON file.', 'danger'); }
      });
    });
  }

  // ── Utilities ────────────────────────────────────────────────────────────
  function _sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

  function escapeHtml(s) {
    return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  }

  return { init, goTo, next, prev, showToast: (msg, type) => _showToast(msg, type) };
})();
