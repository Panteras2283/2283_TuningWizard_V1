/**
 * Real-time Chart.js chart management.
 * Two charts: main (setpoint + measurement) and secondary (output + error).
 * Uses a dirty-flag + requestAnimationFrame loop for ~30 FPS updates.
 * Data is fed from AppState.telemetry ring buffers.
 */

const Charts = (() => {
  let mainChart = null;
  let subChart  = null;
  let dirty     = false;
  let windowMs  = 10000; // rolling window in ms
  let annotations = []; // vertical line annotations for step response

  const COLORS = {
    setpoint:    '#22c55e',
    measurement: '#3b82f6',
    output:      '#f59e0b',
    error:       '#ef4444',
  };

  const commonDatasetOptions = {
    pointRadius: 0,
    borderWidth: 2,
    tension: 0,
    parsing: false,
  };

  function init() {
    if (typeof Chart === 'undefined') {
      console.warn('[Charts] Chart.js not loaded — charts disabled');
      return;
    }
    const mainCtx = document.getElementById('mainChart')?.getContext('2d');
    const subCtx  = document.getElementById('subChart')?.getContext('2d');
    if (!mainCtx || !subCtx) {
      console.error('[Charts] Canvas elements not found');
      return;
    }

    Chart.defaults.color = '#8b949e';
    Chart.defaults.borderColor = 'rgba(255,255,255,0.06)';

    mainChart = new Chart(mainCtx, {
      type: 'line',
      data: {
        datasets: [
          {
            ...commonDatasetOptions,
            label: 'Setpoint',
            data: [],
            borderColor: COLORS.setpoint,
            backgroundColor: COLORS.setpoint + '18',
            fill: false,
          },
          {
            ...commonDatasetOptions,
            label: 'Measurement',
            data: [],
            borderColor: COLORS.measurement,
            backgroundColor: COLORS.measurement + '18',
            fill: false,
          },
        ]
      },
      options: {
        animation: false,
        normalized: true,
        parsing: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            type: 'linear',
            ticks: {
              maxTicksLimit: 8,
              callback: (v) => {
                const rel = (v - Date.now()) / 1000;
                return rel.toFixed(1) + 's';
              },
            },
            grid: { color: 'rgba(255,255,255,0.04)' },
          },
          y: {
            grid: { color: 'rgba(255,255,255,0.04)' },
            ticks: { maxTicksLimit: 8 },
          },
        },
        plugins: {
          legend: {
            labels: { color: '#c9d1d9', boxWidth: 14, padding: 12 }
          },
          tooltip: {
            callbacks: {
              title: (items) => {
                const rel = ((items[0]?.parsed.x || 0) - Date.now()) / 1000;
                return rel.toFixed(2) + 's';
              },
              label: (item) => `${item.dataset.label}: ${item.parsed.y?.toFixed(4)}`,
            }
          },
        },
      },
    });

    subChart = new Chart(subCtx, {
      type: 'line',
      data: {
        datasets: [
          {
            ...commonDatasetOptions,
            label: 'Output',
            data: [],
            borderColor: COLORS.output,
            yAxisID: 'yOut',
          },
          {
            ...commonDatasetOptions,
            label: 'Error',
            data: [],
            borderColor: COLORS.error,
            borderDash: [4, 3],
            yAxisID: 'yErr',
          },
        ]
      },
      options: {
        animation: false,
        normalized: true,
        parsing: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        scales: {
          x: {
            type: 'linear',
            ticks: {
              maxTicksLimit: 8,
              callback: (v) => ((v - Date.now()) / 1000).toFixed(1) + 's',
            },
            grid: { color: 'rgba(255,255,255,0.04)' },
          },
          yOut: {
            position: 'left',
            min: -1, max: 1,
            grid: { color: 'rgba(255,255,255,0.04)' },
            ticks: { color: COLORS.output, maxTicksLimit: 6 },
            title: { display: true, text: 'Output', color: COLORS.output },
          },
          yErr: {
            position: 'right',
            grid: { drawOnChartArea: false },
            ticks: { color: COLORS.error, maxTicksLimit: 6 },
            title: { display: true, text: 'Error', color: COLORS.error },
          },
        },
        plugins: {
          legend: {
            labels: { color: '#c9d1d9', boxWidth: 14, padding: 12 }
          },
        },
      },
    });

    // Subscribe to state telemetry events
    AppState.on('telemetry', () => { dirty = true; });

    // Start render loop
    requestAnimationFrame(_renderLoop);
  }

  let _lastRender = 0;
  function _renderLoop(ts) {
    if (dirty && ts - _lastRender > 33) { // ~30 FPS cap
      _render();
      _lastRender = ts;
      dirty = false;
    }
    requestAnimationFrame(_renderLoop);
  }

  function _render() {
    if (!mainChart || !subChart) return;

    const now = Date.now();
    const min = now - windowMs;
    const max = now;

    const tel = AppState.telemetry;

    mainChart.data.datasets[0].data = tel.setpoint;
    mainChart.data.datasets[1].data = tel.measurement;
    mainChart.options.scales.x.min  = min;
    mainChart.options.scales.x.max  = max;
    mainChart.update('none');

    subChart.data.datasets[0].data = tel.output;
    subChart.data.datasets[1].data = tel.error;
    subChart.options.scales.x.min  = min;
    subChart.options.scales.x.max  = max;
    subChart.update('none');
  }

  /** Force an immediate render even if not dirty (e.g., after window size change). */
  function forceRender() {
    dirty = true;
  }

  /** Clear all chart data (e.g., when starting a new test). */
  function clearAll() {
    for (const key of Object.keys(AppState.telemetry)) {
      AppState.telemetry[key].length = 0;
    }
    dirty = true;
  }

  /** Set the rolling window size. */
  function setWindow(ms) {
    windowMs = ms;
    dirty = true;
  }

  /** Annotate the chart at the current timestamp (for step response markers). */
  function addAnnotation(label) {
    const t = Date.now();
    annotations.push({ t, label });
    // Keep only annotations in the visible window
    annotations = annotations.filter(a => a.t > Date.now() - windowMs * 2);
    dirty = true;
  }

  return { init, forceRender, clearAll, setWindow, addAnnotation };
})();
