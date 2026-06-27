import { useEffect, useRef, useState } from 'react';
import type { Device, VehicleStatus } from '../types';

interface ModelInfo {
  name: string;
  protocol: string;
  gen: '2G' | '4G' | '?';
  genColor: string;
}

function resolveModel(code: number | null, imei: string): ModelInfo {
  // Teltonika FMB120 — identified by model_code or by IMEI TAC 35061207
  if (code === 0xFB12 || imei.startsWith('350612')) {
    return { name: 'FMB120', protocol: 'Teltonika Codec 8', gen: '4G', genColor: '#0891b2' };
  }
  switch (code) {
    case 0x3710: return { name: 'JC371', protocol: 'JT/T 808',         gen: '4G', genColor: '#0891b2' };
    case 0x1810: return { name: 'JC181', protocol: 'JT/T 808',         gen: '4G', genColor: '#0891b2' };
    case 0x1820: return { name: 'JC182', protocol: 'JT/T 808',         gen: '4G', genColor: '#0891b2' };
    case 0x4500: return { name: 'JC450', protocol: 'JT/T 808',         gen: '4G', genColor: '#0891b2' };
    case 0x4510: return { name: 'JC451', protocol: 'JT/T 808',         gen: '4G', genColor: '#0891b2' };
    case 0x5004: return { name: 'JC261', protocol: 'Jimi IoT V1.2.8', gen: '4G', genColor: '#2563eb' };
    case 0x8066: return { name: 'GT06N', protocol: 'Concox V5',       gen: '2G', genColor: '#7c3aed' };
    case 0x808D: return { name: 'GT06E', protocol: 'Concox V5',       gen: '2G', genColor: '#7c3aed' };
    default: return {
      name: code != null ? `0x${code.toString(16).toUpperCase().padStart(4, '0')}` : 'Unknown',
      protocol: 'Concox V5',
      gen: '?',
      genColor: '#6b7280',
    };
  }
}

interface Props {
  device: Device;
  selected: boolean;
  onClick: () => void;
}

const STATUS_CONFIG: Record<VehicleStatus, { label: string; color: string; bg: string; dot: string; ring: string }> = {
  moving:  { label: 'Moving',  color: '#15803d', bg: '#dcfce7', dot: '#22c55e', ring: 'rgba(34,197,94,0.4)' },
  idle:    { label: 'Idle',    color: '#92400e', bg: '#fef3c7', dot: '#f59e0b', ring: 'rgba(245,158,11,0.4)' },
  parked:  { label: 'Parked',  color: '#991b1b', bg: '#fee2e2', dot: '#ef4444', ring: 'rgba(239,68,68,0.4)' },
  unknown: { label: 'Unknown', color: '#374151', bg: '#f3f4f6', dot: '#9ca3af', ring: 'rgba(156,163,175,0.4)' },
};

const FLASH_KEYFRAMES = `
@keyframes tp-card-flash {
  0%   { outline: 3px solid rgba(59,130,246,0.7); outline-offset: 1px; }
  100% { outline: 3px solid transparent;          outline-offset: 4px; }
}
@keyframes tp-dot-pulse {
  0%, 100% { transform: scale(1);   opacity: 1; }
  50%       { transform: scale(1.6); opacity: 0.7; }
}
`;

function formatRelativeTime(dateStr: string | null, now: number): string {
  if (!dateStr) return 'Never';
  const diff = now - new Date(dateStr).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 2) return 'just now';
  if (secs < 60) return `${secs}s ago`;
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ago`;
}

/** Ticks every `ms` milliseconds so relative timestamps stay fresh. */
function useTick(ms = 2000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function DeviceCard({ device, selected, onClick }: Props) {
  const cfg = STATUS_CONFIG[device.status] || STATUS_CONFIG.unknown;
  const model = resolveModel(device.model_code, device.imei);
  const prevStatusRef = useRef(device.status);
  const [flashing, setFlashing] = useState(false);
  const now = useTick(2000);

  useEffect(() => {
    if (prevStatusRef.current !== device.status) {
      prevStatusRef.current = device.status;
      setFlashing(true);
      const t = setTimeout(() => setFlashing(false), 700);
      return () => clearTimeout(t);
    }
  }, [device.status]);

  return (
    <>
      <style>{FLASH_KEYFRAMES}</style>
      <div
        onClick={onClick}
        style={{
          padding: '14px 16px',
          borderRadius: '10px',
          border: `2px solid ${selected ? '#3b82f6' : '#e5e7eb'}`,
          background: selected ? '#eff6ff' : '#ffffff',
          cursor: 'pointer',
          transition: 'border-color 0.15s ease, background 0.15s ease, box-shadow 0.15s ease',
          boxShadow: selected ? '0 0 0 3px rgba(59,130,246,0.15)' : '0 1px 3px rgba(0,0,0,0.07)',
          animation: flashing ? 'tp-card-flash 0.7s ease-out' : 'none',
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
            {/* Status badge with smooth color transition */}
            <span style={{
              display: 'inline-flex', alignItems: 'center', gap: '5px',
              padding: '3px 10px', borderRadius: '999px',
              background: cfg.bg, color: cfg.color, fontSize: '12px', fontWeight: 700,
              transition: 'background 0.4s ease, color 0.4s ease',
              boxShadow: flashing ? `0 0 0 4px ${cfg.ring}` : 'none',
            }}>
              <span style={{
                width: 7, height: 7, borderRadius: '50%', background: cfg.dot, display: 'inline-block',
                transition: 'background 0.4s ease',
                animation: flashing ? 'tp-dot-pulse 0.6s ease-out' : 'none',
              }} />
              {cfg.label}
            </span>
            {/* Online dot */}
            <span style={{
              width: 8, height: 8, borderRadius: '50%',
              background: device.online ? '#22c55e' : '#d1d5db',
              display: 'inline-block',
              boxShadow: device.online ? '0 0 0 2px rgba(34,197,94,0.3)' : 'none',
              transition: 'background 0.3s ease',
            }} title={device.online ? 'Online' : 'Offline'} />
          </div>
        </div>

        {/* Model + Protocol row */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginBottom: '10px', flexWrap: 'wrap' }}>
          {/* Model name */}
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px',
            padding: '2px 8px', borderRadius: '5px',
            background: '#f1f5f9', border: '1px solid #e2e8f0',
            fontSize: '11px', fontWeight: 700, color: '#1e293b',
          }}>
            <svg width="10" height="10" viewBox="0 0 16 16" fill="none" style={{ flexShrink: 0 }}>
              <rect x="1" y="3" width="14" height="10" rx="2" stroke="#64748b" strokeWidth="1.5"/>
              <circle cx="5" cy="8" r="1.5" fill="#64748b"/>
              <line x1="8" y1="6" x2="13" y2="6" stroke="#64748b" strokeWidth="1.2" strokeLinecap="round"/>
              <line x1="8" y1="8" x2="13" y2="8" stroke="#64748b" strokeWidth="1.2" strokeLinecap="round"/>
              <line x1="8" y1="10" x2="11" y2="10" stroke="#64748b" strokeWidth="1.2" strokeLinecap="round"/>
            </svg>
            {model.name}
          </span>
          {/* Protocol */}
          <span style={{
            padding: '2px 8px', borderRadius: '5px',
            background: '#f8fafc', border: '1px solid #e2e8f0',
            fontSize: '11px', fontWeight: 500, color: '#475569', fontFamily: 'monospace',
          }}>
            {model.protocol}
          </span>
          {/* Generation badge */}
          <span style={{
            padding: '2px 7px', borderRadius: '5px',
            background: model.genColor + '18',
            border: `1px solid ${model.genColor}44`,
            fontSize: '11px', fontWeight: 700, color: model.genColor,
          }}>
            {model.gen}
          </span>
        </div>

        {/* Engine status */}
        <div style={{ marginBottom: '10px' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '5px',
            padding: '3px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: 700,
            background: device.acc_on ? '#dcfce7' : '#f3f4f6',
            color: device.acc_on ? '#15803d' : '#6b7280',
            transition: 'background 0.4s ease, color 0.4s ease',
          }}>
            <span style={{
              width: 7, height: 7, borderRadius: '50%',
              background: device.acc_on ? '#22c55e' : '#9ca3af',
              display: 'inline-block',
              transition: 'background 0.4s ease',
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
          <Stat label="Last seen" value={formatRelativeTime(device.last_seen, now)} />
        </div>
      </div>
    </>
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
