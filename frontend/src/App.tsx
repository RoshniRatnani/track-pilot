import { useState, Component, type ReactNode } from 'react';
import { useDevices } from './hooks/useDevices';
import { MapView } from './components/MapView';
import { DeviceCard } from './components/DeviceCard';
import { StatusBar } from './components/StatusBar';
import { DocsPage } from './pages/DocsPage';
import type { Device } from './types';

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null };
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, fontFamily: 'monospace', color: '#991b1b', background: '#fef2f2', height: '100vh' }}>
          <strong>Something crashed.</strong>
          <pre style={{ marginTop: 12, fontSize: 12, whiteSpace: 'pre-wrap' }}>
            {(this.state.error as Error).message}
          </pre>
          <button onClick={() => window.location.reload()} style={{ marginTop: 16, padding: '8px 16px', cursor: 'pointer' }}>
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

// ---------------------------------------------------------------------------
// Pending approval panel
// ---------------------------------------------------------------------------

function resolveModelName(code: number | null): string {
  switch (code) {
    case 0x3710: return 'JC371';
    case 0x5004: return 'JC261';
    case 0x8066: return 'GT06N';
    case 0x808D: return 'GT06E';
    case 0xFB12: return 'FMB120';
    default: return code != null ? `0x${code.toString(16).toUpperCase().padStart(4, '0')}` : 'Unknown';
  }
}

function PendingPanel({
  devices,
  onApprove,
  onClose,
}: {
  devices: Device[];
  onApprove: (imei: string) => void;
  onClose: () => void;
}) {
  const [approving, setApproving] = useState<string | null>(null);

  async function handleApprove(imei: string) {
    setApproving(imei);
    try { await onApprove(imei); } finally { setApproving(null); }
  }

  return (
    <div style={{
      position: 'fixed', top: 56, right: 16, zIndex: 100,
      background: '#fff', border: '1px solid #e5e7eb',
      borderRadius: 10, boxShadow: '0 8px 32px rgba(0,0,0,0.14)',
      width: 340, overflow: 'hidden',
    }}>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '12px 16px', background: '#fef9c3', borderBottom: '1px solid #fde68a',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 14 }}>⚠️</span>
          <span style={{ fontSize: 13, fontWeight: 700, color: '#92400e' }}>
            {devices.length} device{devices.length !== 1 ? 's' : ''} awaiting approval
          </span>
        </div>
        <button
          onClick={onClose}
          style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 16, color: '#6b7280', lineHeight: 1 }}
        >
          ×
        </button>
      </div>

      {/* Device list */}
      <div style={{ maxHeight: 320, overflowY: 'auto' }}>
        {devices.map(d => (
          <div key={d.imei} style={{
            padding: '12px 16px', borderBottom: '1px solid #f1f5f9',
            display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
          }}>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: 11, color: '#6b7280', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>IMEI</div>
              <div style={{ fontSize: 12, fontWeight: 700, color: '#111827', fontFamily: 'monospace', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {d.imei}
              </div>
              <div style={{ fontSize: 11, color: '#9ca3af', marginTop: 2 }}>
                {resolveModelName(d.model_code)}
                <span style={{
                  marginLeft: 6, display: 'inline-flex', alignItems: 'center', gap: 3,
                  fontSize: 10, color: d.online ? '#15803d' : '#9ca3af',
                }}>
                  <span style={{ width: 5, height: 5, borderRadius: '50%', background: d.online ? '#22c55e' : '#d1d5db', display: 'inline-block' }} />
                  {d.online ? 'Online' : 'Offline'}
                </span>
              </div>
            </div>
            <button
              onClick={() => handleApprove(d.imei)}
              disabled={approving === d.imei}
              style={{
                flexShrink: 0,
                padding: '6px 14px', borderRadius: 6, border: 'none',
                background: approving === d.imei ? '#93c5fd' : '#3b82f6',
                color: 'white', fontSize: 12, fontWeight: 700,
                cursor: approving === d.imei ? 'wait' : 'pointer',
                transition: 'background 0.15s',
              }}
            >
              {approving === d.imei ? '...' : 'Approve'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Dashboard
// ---------------------------------------------------------------------------

function Dashboard({ onDocs }: { onDocs: () => void }) {
  const { devices, pendingDevices, connected, loading, approveDevice } = useDevices();
  const [selectedIMEI, setSelectedIMEI] = useState<string | null>(null);
  const [showPending, setShowPending] = useState(false);

  const onlineCount = devices.filter(d => d.online).length;

  return (
    <div style={{
      height: '100vh', width: '100vw', display: 'flex', flexDirection: 'column',
      background: '#f8fafc', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      overflow: 'hidden',
    }}>
      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', height: '56px', flexShrink: 0,
        background: '#0f172a', color: 'white',
        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <circle cx="14" cy="14" r="13" fill="#3b82f6" />
            <polygon points="14,4 18,18 14,15 10,18" fill="white" />
          </svg>
          <span style={{ fontWeight: 800, fontSize: '18px', letterSpacing: '-0.02em' }}>TrackPilot</span>
          <span style={{
            background: '#1e3a5f', color: '#93c5fd',
            fontSize: '11px', padding: '2px 8px', borderRadius: '999px', fontWeight: 600,
          }}>GPS Dashboard</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <StatusBar connected={connected} totalDevices={devices.length} onlineDevices={onlineCount} />

          {/* Pending approval badge */}
          {pendingDevices.length > 0 && (
            <button
              onClick={() => setShowPending(p => !p)}
              style={{
                display: 'flex', alignItems: 'center', gap: 6,
                background: showPending ? '#854d0e' : '#78350f',
                border: '1px solid #92400e',
                color: '#fde68a', padding: '5px 12px', borderRadius: 6,
                cursor: 'pointer', fontSize: 12, fontWeight: 700,
              }}
            >
              <span style={{
                background: '#f59e0b', color: '#000', borderRadius: '999px',
                width: 16, height: 16, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: 10, fontWeight: 800,
              }}>{pendingDevices.length}</span>
              Pending
            </button>
          )}

          <button
            onClick={onDocs}
            style={{
              background: '#1e293b', border: '1px solid #334155',
              color: '#94a3b8', padding: '5px 14px', borderRadius: 6,
              cursor: 'pointer', fontSize: 12, fontWeight: 600,
            }}
          >
            Setup Guide
          </button>
        </div>
      </header>

      {/* Pending panel overlay */}
      {showPending && pendingDevices.length > 0 && (
        <PendingPanel
          devices={pendingDevices}
          onApprove={approveDevice}
          onClose={() => setShowPending(false)}
        />
      )}

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>
        {/* Sidebar */}
        <aside style={{
          width: '320px', flexShrink: 0, display: 'flex', flexDirection: 'column',
          background: '#ffffff', borderRight: '1px solid #e5e7eb',
          overflow: 'hidden',
        }}>
          <div style={{ padding: '16px 16px 12px', borderBottom: '1px solid #f1f5f9' }}>
            <div style={{ fontSize: '13px', fontWeight: 700, color: '#374151', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
              Devices
            </div>
            <div style={{ fontSize: '12px', color: '#9ca3af', marginTop: '2px' }}>
              {devices.length} registered · {onlineCount} online
            </div>
          </div>

          <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            {loading ? (
              <div style={{ textAlign: 'center', color: '#9ca3af', padding: '40px 0', fontSize: '14px' }}>
                Loading devices...
              </div>
            ) : devices.length === 0 ? (
              <div style={{ textAlign: 'center', padding: '40px 16px' }}>
                <div style={{ fontSize: '32px', marginBottom: '12px' }}>📡</div>
                <div style={{ fontSize: '14px', fontWeight: 600, color: '#374151', marginBottom: '6px' }}>
                  No devices yet
                </div>
                <div style={{ fontSize: '12px', color: '#9ca3af', lineHeight: 1.6 }}>
                  Connect a GPS device to see live data here.
                  {pendingDevices.length > 0 && (
                    <span style={{ display: 'block', marginTop: 8, color: '#d97706', fontWeight: 600 }}>
                      {pendingDevices.length} device{pendingDevices.length !== 1 ? 's' : ''} waiting for approval ↗
                    </span>
                  )}
                </div>
              </div>
            ) : (
              devices.map(device => (
                <DeviceCard
                  key={device.imei}
                  device={device}
                  selected={selectedIMEI === device.imei}
                  onClick={() => setSelectedIMEI(prev => prev === device.imei ? null : device.imei)}
                />
              ))
            )}
          </div>

          {/* Legend */}
          <div style={{
            padding: '12px 16px', borderTop: '1px solid #f1f5f9',
            display: 'flex', gap: '12px', flexWrap: 'wrap',
          }}>
            {[
              { dot: '#22c55e', label: 'Moving' },
              { dot: '#f59e0b', label: 'Idle' },
              { dot: '#ef4444', label: 'Parked' },
              { dot: '#9ca3af', label: 'Unknown' },
            ].map(item => (
              <div key={item.label} style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', color: '#6b7280' }}>
                <span style={{ width: 8, height: 8, borderRadius: '50%', background: item.dot, display: 'inline-block' }} />
                {item.label}
              </div>
            ))}
          </div>
        </aside>

        {/* Map */}
        <main style={{ flex: 1, padding: '12px', overflow: 'hidden' }}>
          <MapView devices={devices} selectedIMEI={selectedIMEI} />
        </main>
      </div>

      <style>{`
        @keyframes pulse {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.5; }
        }
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { overflow: hidden; }
        ::-webkit-scrollbar { width: 5px; }
        ::-webkit-scrollbar-track { background: #f8fafc; }
        ::-webkit-scrollbar-thumb { background: #cbd5e1; border-radius: 3px; }
      `}</style>
    </div>
  );
}

export default function App() {
  const [page, setPage] = useState<'dashboard' | 'docs'>('dashboard');
  return (
    <ErrorBoundary>
      {page === 'docs'
        ? <DocsPage onBack={() => setPage('dashboard')} />
        : <Dashboard onDocs={() => setPage('docs')} />}
    </ErrorBoundary>
  );
}
