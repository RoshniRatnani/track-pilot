interface Props {
  connected: boolean;
  totalDevices: number;
  onlineDevices: number;
}

export function StatusBar({ connected, totalDevices, onlineDevices }: Props) {
  return (
    <div style={{
      display: 'flex', alignItems: 'center', gap: '20px',
      padding: '0 4px', fontSize: '13px',
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <span style={{
          width: 8, height: 8, borderRadius: '50%',
          background: connected ? '#22c55e' : '#ef4444',
          display: 'inline-block',
          animation: connected ? 'pulse 2s infinite' : 'none',
        }} />
        <span style={{ color: connected ? '#15803d' : '#dc2626', fontWeight: 600 }}>
          {connected ? 'Live' : 'Disconnected'}
        </span>
      </div>
      <div style={{ color: '#6b7280' }}>
        <span style={{ fontWeight: 700, color: '#1f2937' }}>{onlineDevices}</span>/{totalDevices} online
      </div>
    </div>
  );
}
