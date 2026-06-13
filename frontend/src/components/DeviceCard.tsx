import type { Device, VehicleStatus } from '../types';

interface Props {
  device: Device;
  selected: boolean;
  onClick: () => void;
}

const STATUS_CONFIG: Record<VehicleStatus, { label: string; color: string; bg: string; dot: string }> = {
  moving:  { label: 'Moving',  color: '#15803d', bg: '#dcfce7', dot: '#22c55e' },
  idle:    { label: 'Idle',    color: '#92400e', bg: '#fef3c7', dot: '#f59e0b' },
  parked:  { label: 'Parked',  color: '#991b1b', bg: '#fee2e2', dot: '#ef4444' },
  unknown: { label: 'Unknown', color: '#374151', bg: '#f3f4f6', dot: '#9ca3af' },
};

function formatRelativeTime(dateStr: string | null): string {
  if (!dateStr) return 'Never';
  const diff = Date.now() - new Date(dateStr).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

export function DeviceCard({ device, selected, onClick }: Props) {
  const cfg = STATUS_CONFIG[device.status] || STATUS_CONFIG.unknown;

  return (
    <div
      onClick={onClick}
      style={{
        padding: '14px 16px',
        borderRadius: '10px',
        border: `2px solid ${selected ? '#3b82f6' : '#e5e7eb'}`,
        background: selected ? '#eff6ff' : '#ffffff',
        cursor: 'pointer',
        transition: 'all 0.15s ease',
        boxShadow: selected ? '0 0 0 3px rgba(59,130,246,0.15)' : '0 1px 3px rgba(0,0,0,0.07)',
      }}
    >
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '10px' }}>
        <div>
          <div style={{ fontSize: '11px', color: '#6b7280', fontWeight: 600, letterSpacing: '0.05em', textTransform: 'uppercase' }}>
            IMEI
          </div>
          <div style={{ fontSize: '13px', fontWeight: 700, color: '#111827', fontFamily: 'monospace' }}>
            {device.imei}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '5px',
            padding: '3px 10px', borderRadius: '999px',
            background: cfg.bg, color: cfg.color, fontSize: '12px', fontWeight: 700,
          }}>
            <span style={{ width: 7, height: 7, borderRadius: '50%', background: cfg.dot, display: 'inline-block' }} />
            {cfg.label}
          </span>
          <span style={{
            width: 8, height: 8, borderRadius: '50%',
            background: device.online ? '#22c55e' : '#d1d5db',
            display: 'inline-block',
            boxShadow: device.online ? '0 0 0 2px rgba(34,197,94,0.3)' : 'none',
          }} title={device.online ? 'Online' : 'Offline'} />
        </div>
      </div>

      {/* Engine status */}
      <div style={{ marginBottom: '10px' }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: '5px',
          padding: '3px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700,
          background: device.acc_on ? '#dcfce7' : '#f3f4f6',
          color: device.acc_on ? '#15803d' : '#6b7280',
        }}>
          <span style={{
            width: 7, height: 7, borderRadius: '50%',
            background: device.acc_on ? '#22c55e' : '#9ca3af',
            display: 'inline-block',
          }} />
          Engine {device.acc_on === null ? 'Unknown' : device.acc_on ? 'ON' : 'OFF'}
        </span>
      </div>

      {/* GPS Data Grid */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px 12px' }}>
        <Stat label="Speed" value={device.speed != null ? `${device.speed} km/h` : '—'} />
        <Stat label="Course" value={device.course != null ? `${device.course}°` : '—'} />
        <Stat label="Latitude" value={device.latitude?.toFixed(5) ?? '—'} mono />
        <Stat label="Longitude" value={device.longitude?.toFixed(5) ?? '—'} mono />
        <Stat label="Satellites" value={device.satellites?.toString() ?? '—'} />
        <Stat label="Last seen" value={formatRelativeTime(device.last_seen)} />
      </div>
    </div>
  );
}

function Stat({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <div style={{ fontSize: '10px', color: '#9ca3af', fontWeight: 600, letterSpacing: '0.04em', textTransform: 'uppercase' }}>
        {label}
      </div>
      <div style={{ fontSize: '13px', color: '#1f2937', fontWeight: 500, fontFamily: mono ? 'monospace' : undefined }}>
        {value}
      </div>
    </div>
  );
}
