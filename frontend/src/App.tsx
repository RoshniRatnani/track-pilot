import { useState, Component, type ReactNode } from 'react';
import { useDevices } from './hooks/useDevices';
import { MapView } from './components/MapView';
import { DeviceCard } from './components/DeviceCard';
import { StatusBar } from './components/StatusBar';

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

function Dashboard() {
  const { devices, connected, loading } = useDevices();
  const [selectedIMEI, setSelectedIMEI] = useState<string | null>(null);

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
        <StatusBar connected={connected} totalDevices={devices.length} onlineDevices={onlineCount} />
      </header>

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
                  Connect a GPS device or run the simulator to see live data here.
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
  return (
    <ErrorBoundary>
      <Dashboard />
    </ErrorBoundary>
  );
}
