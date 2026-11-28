import { useEffect, useMemo, useState } from 'react';
import { INCIDENT_PRESETS } from './data/presets';
import { sanitizeLogsLocally } from './utils/sanitizer';
import {
  checkOnDeviceAvailability,
  executeHybridInference,
  getEnvironmentDiagnostics,
  InferenceMode,
  InferenceSource,
} from './services/hybridAi';

function formatSourceLabel(source) {
  if (source === InferenceSource.ON_DEVICE) return 'ON_DEVICE (Gemini Nano)';
  if (source === InferenceSource.IN_CLOUD) return 'IN_CLOUD (Firebase Fallback)';
  return 'IDLE';
}

export default function App() {
  const [theme, setTheme] = useState('light');
  const [rawInput, setRawInput] = useState(INCIDENT_PRESETS[0].content);
  const [selectedPresetId, setSelectedPresetId] = useState(INCIDENT_PRESETS[0].id);
  const [routingMode, setRoutingMode] = useState(InferenceMode.PREFER_ON_DEVICE);
  const [activeTab, setActiveTab] = useState('output');

  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [onDeviceInfo, setOnDeviceInfo] = useState({ status: 'checking', api: 'none' });
  const [diagnostics, setDiagnostics] = useState(() => getEnvironmentDiagnostics());

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [aiResult, setAiResult] = useState(null);
  const [copied, setCopied] = useState(false);

  const [telemetry, setTelemetry] = useState({
    onDeviceCalls: 0,
    cloudCalls: 0,
    lastLatencyMs: null,
    lastSource: null,
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
  }, [theme]);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    checkOnDeviceAvailability().then(setOnDeviceInfo);
    setDiagnostics(getEnvironmentDiagnostics());

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const sanitization = useMemo(() => sanitizeLogsLocally(rawInput), [rawInput]);

  function handleSelectPreset(preset) {
    setSelectedPresetId(preset.id);
    setRawInput(preset.content);
    setErrorMsg('');
  }

  function handleClear() {
    setSelectedPresetId('');
    setRawInput('');
    setAiResult(null);
    setErrorMsg('');
  }

  async function handleRun(taskType, overrideMode) {
    setActiveTab('output');
    if (!rawInput.trim()) {
      setErrorMsg('Paste a server log, error trace, or config snippet before running triage.');
      return;
    }

    const modeToUse = overrideMode || routingMode;
    setLoading(true);
    setErrorMsg('');

    try {
      const res = await executeHybridInference({
        mode: modeToUse,
        sanitizedLog: sanitization.sanitizedText,
        taskType,
      });

      setAiResult({ ...res, taskType });
      setTelemetry((prev) => ({
        onDeviceCalls:
          prev.onDeviceCalls + (res.inferenceSource === InferenceSource.ON_DEVICE ? 1 : 0),
        cloudCalls:
          prev.cloudCalls + (res.inferenceSource === InferenceSource.IN_CLOUD ? 1 : 0),
        lastLatencyMs: res.latencyMs,
        lastSource: res.inferenceSource,
      }));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Inference failed unexpectedly.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCopyOutput() {
    if (!aiResult?.text) return;
    try {
      await navigator.clipboard.writeText(aiResult.text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setErrorMsg('Clipboard access denied by browser.');
    }
  }

  const isLocalReady =
    onDeviceInfo.status === 'readily' || onDeviceInfo.status === 'available';

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-inner">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M12 2L4 6v6c0 5.5 3.4 10.6 8 12 4.6-1.4 8-6.5 8-12V6l-8-4z" />
                <path d="M9 12h6M12 9v6" />
              </svg>
            </span>
            <div>
              <h1 className="brand-title">AirGap Ops</h1>
              <p className="brand-subtitle">
                Zero-Leak Hybrid AI Incident Triage and Config Copilot
              </p>
            </div>
          </div>

          <div className="status-strip">
            <span className={`status-chip ${isLocalReady ? 'local' : ''}`}>
              On-Device AI: {onDeviceInfo.status}
            </span>
            <span className={`status-chip ${diagnostics.appCheckActive ? 'cloud' : ''}`}>
              App Check: {diagnostics.appCheckActive ? 'Enforced' : 'Pending Key'}
            </span>
            <span className={`status-chip ${isOnline ? 'cloud' : 'warn'}`}>
              Network: {isOnline ? 'Online' : 'Offline (Air-Gapped)'}
            </span>
            <button
              type="button"
              className="theme-btn"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label={`Switch to ${theme === 'light' ? 'dark' : 'light'} mode`}
            >
              {theme === 'light' ? 'Dark Mode' : 'Light Mode'}
            </button>
          </div>
        </div>
      </header>

      <main className="main-container">
        {!diagnostics.firebaseConfigured && (
          <section className="config-banner" aria-label="Environment setup notice">
            <p>
              <strong>Cloud fallback is not connected yet:</strong> Configure{' '}
              <code>.env</code> with your Firebase Web App credentials to enable Firebase AI
              Logic cloud fallback and App Check. Local Chrome Gemini Nano still runs offline
              when enabled in <code>chrome://flags</code>.
            </p>
            <button
              type="button"
              className="btn-small"
              onClick={() => setActiveTab('diagnostics')}
            >
              Open Setup Checklist
            </button>
          </section>
        )}

        <section className="telemetry-bar" aria-label="Hybrid telemetry counters">
          <div className="metric-box">
            <span className="metric-label">Secrets Redacted Locally</span>
            <span className="metric-value">{sanitization.totalRedacted}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">On-Device Runs ($0)</span>
            <span className="metric-value">{telemetry.onDeviceCalls}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Cloud Fallback Runs</span>
            <span className="metric-value">{telemetry.cloudCalls}</span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Last Latency</span>
            <span className="metric-value">
              {telemetry.lastLatencyMs !== null ? `${telemetry.lastLatencyMs} ms` : 'N/A'}
            </span>
          </div>
          <div className="metric-box">
            <span className="metric-label">Last Route</span>
            <span className="metric-value">
              {telemetry.lastSource === InferenceSource.ON_DEVICE
                ? 'ON_DEVICE'
                : telemetry.lastSource === InferenceSource.IN_CLOUD
                ? 'IN_CLOUD'
                : 'READY'}
            </span>
          </div>
        </section>

        <div className="workbench-grid">
          <section className="panel" aria-labelledby="input-panel-title">
            <div className="panel-header">
              <h2 id="input-panel-title" className="panel-title">
                1. Incident Input and Routing Policy
              </h2>
              <button type="button" className="btn-small" onClick={handleClear}>
                Clear Input
              </button>
            </div>

            <div className="field-group">
              <span className="field-label">
                Sample Incident Logs
                <span className="field-hint">Includes dummy secrets for redaction demo</span>
              </span>
              <div className="preset-row" role="group" aria-label="Incident presets">
                {INCIDENT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className="preset-btn"
                    aria-pressed={selectedPresetId === preset.id}
                    onClick={() => handleSelectPreset(preset)}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="field-group">
              <label htmlFor="raw-log-input" className="field-label">
                Raw Log, Stack Trace, or Config
                <span className="field-hint">Sanitized locally before cloud egress</span>
              </label>
              <textarea
                id="raw-log-input"
                className="log-input"
                value={rawInput}
                onChange={(e) => {
                  setRawInput(e.target.value);
                  setSelectedPresetId('');
                }}
                placeholder="Paste Nginx logs, Kubernetes events, .env secrets, or Cisco configs..."
              />
            </div>

            <div className="field-group">
              <label htmlFor="routing-mode-select" className="field-label">
                Firebase AI Logic Inference Mode
                <span className="field-hint">Controls local vs cloud fallback</span>
              </label>
              <select
                id="routing-mode-select"
                className="routing-select"
                value={routingMode}
                onChange={(e) => setRoutingMode(e.target.value)}
              >
                <option value={InferenceMode.PREFER_ON_DEVICE}>
                  Auto Hybrid (PREFER_ON_DEVICE): Gemini Nano first, cloud fallback
                </option>
                <option value={InferenceMode.ONLY_ON_DEVICE}>
                  Strict Air-Gap (ONLY_ON_DEVICE): Local browser only, 0 network egress
                </option>
                <option value={InferenceMode.ONLY_IN_CLOUD}>
                  Cloud Fallback (ONLY_IN_CLOUD): Sanitized payload to Gemini Cloud
                </option>
              </select>
            </div>

            <div className="action-row">
              <button
                type="button"
                className="btn-primary"
                disabled={loading}
                onClick={() => handleRun('triage')}
              >
                {loading ? 'Running Inference...' : 'Run Hybrid Triage'}
              </button>
              <button
                type="button"
                className="btn-secondary"
                disabled={loading}
                onClick={() => handleRun('deep_rca', InferenceMode.ONLY_IN_CLOUD)}
              >
                Escalate Sanitized to Cloud RCA
              </button>
            </div>
          </section>

          <section className="panel" aria-labelledby="output-panel-title">
            <div className="panel-header">
              <h2 id="output-panel-title" className="panel-title">
                2. Privacy Shield and Diagnostics
              </h2>
              {aiResult?.text && (
                <button type="button" className="btn-small" onClick={handleCopyOutput}>
                  {copied ? 'Copied' : 'Copy Output'}
                </button>
              )}
            </div>

            <div className="tabs" role="tablist" aria-label="Result views">
              <button
                type="button"
                role="tab"
                className="tab-btn"
                aria-selected={activeTab === 'output'}
                onClick={() => setActiveTab('output')}
              >
                AI Triage Output
              </button>
              <button
                type="button"
                role="tab"
                className="tab-btn"
                aria-selected={activeTab === 'diff'}
                onClick={() => setActiveTab('diff')}
              >
                Privacy Redaction Diff ({sanitization.totalRedacted})
              </button>
              <button
                type="button"
                role="tab"
                className="tab-btn"
                aria-selected={activeTab === 'diagnostics'}
                onClick={() => setActiveTab('diagnostics')}
              >
                Setup and Diagnostics
              </button>
            </div>

            {activeTab === 'output' && (
              <div>
                {errorMsg && (
                  <div className="error-state" role="alert">
                    <strong>Inference Error:</strong> {errorMsg}
                  </div>
                )}

                {loading && (
                  <div className="loading-state" role="status" aria-live="polite">
                    <strong>Executing hybrid inference pipeline...</strong>
                    <p>
                      Checking local model availability and sanitizing sensitive tokens before
                      generating remediation steps.
                    </p>
                  </div>
                )}

                {!loading && !errorMsg && !aiResult && (
                  <div className="empty-state">
                    <strong>Ready for incident triage.</strong>
                    <p>
                      Select a sample incident or paste your own logs, then run{' '}
                      <strong>Run Hybrid Triage</strong> to execute locally on Gemini Nano (or
                      fall back to cloud Gemini).
                    </p>
                  </div>
                )}

                {!loading && aiResult && (
                  <div>
                    <div className="output-meta">
                      <span
                        className={`status-chip ${
                          aiResult.inferenceSource === InferenceSource.ON_DEVICE
                            ? 'local'
                            : 'cloud'
                        }`}
                      >
                        Source: {formatSourceLabel(aiResult.inferenceSource)}
                      </span>
                      <span className="status-chip">
                        {aiResult.via} | {aiResult.latencyMs} ms
                      </span>
                    </div>
                    <div className="output-body">{aiResult.text}</div>
                  </div>
                )}
              </div>
            )}

            {activeTab === 'diff' && (
              <div>
                {sanitization.totalRedacted === 0 ? (
                  <div className="empty-state">
                    <strong>No credentials or internal IPs detected in current input.</strong>
                    <p>
                      Paste a log containing AWS keys, database passwords, Bearer tokens, or
                      RFC1918 private IPs to verify the local redaction filter.
                    </p>
                  </div>
                ) : (
                  <>
                    <ul className="redaction-list" aria-label="Detected sensitive items">
                      {sanitization.redactions.map((item, idx) => (
                        <li key={`${item.type}-${idx}`} className="redaction-item">
                          <span>
                            <strong>{item.type}</strong> ({item.preview})
                          </span>
                          <span>Replaced with {item.replacement}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="diff-grid">
                      <div className="diff-pane">
                        <h3>Raw Input (Stays Local Only)</h3>
                        <pre className="diff-code">{rawInput}</pre>
                      </div>
                      <div className="diff-pane">
                        <h3>Sanitized Payload (Cloud Safe)</h3>
                        <pre className="diff-code">{sanitization.sanitizedText}</pre>
                      </div>
                    </div>
                  </>
                )}
              </div>
            )}

            {activeTab === 'diagnostics' && (
              <div>
                <table className="diag-table">
                  <thead>
                    <tr>
                      <th>Check</th>
                      <th>Status</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td>Chrome Prompt API</td>
                      <td className="diag-code">{onDeviceInfo.status}</td>
                      <td>
                        Enable <code>#prompt-api-for-gemini-nano</code> and{' '}
                        <code>#optimization-guide-on-device-model</code> in{' '}
                        <code>chrome://flags</code>
                      </td>
                    </tr>
                    <tr>
                      <td>Firebase AI Logic Config</td>
                      <td className="diag-code">
                        {diagnostics.firebaseConfigured ? 'Configured' : 'Missing .env'}
                      </td>
                      <td>Project ID: {diagnostics.projectId}</td>
                    </tr>
                    <tr>
                      <td>Firebase App Check</td>
                      <td className="diag-code">
                        {diagnostics.appCheckActive ? 'Active (reCAPTCHA v3)' : 'Not active'}
                      </td>
                      <td>Required to protect cloud fallback endpoints from unauthorized calls</td>
                    </tr>
                    <tr>
                      <td>Cloud Fallback Model</td>
                      <td className="diag-code">{diagnostics.cloudModelName}</td>
                      <td>Uses Gemini Developer API (Spark Free Tier compatible)</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
