import { useState } from 'react';

interface Props {
  onBack: () => void;
}

const SERVER_IP   = '3.83.234.33';
const TCP_PORT    = '5000';
const DASHBOARD   = `http://${SERVER_IP}:8080`;

// ─── copy-to-clipboard button ────────────────────────────────────────────────
function CopyBtn({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      onClick={() => { navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1800); }}
      title="Copy"
      style={{
        marginLeft: 8, padding: '2px 8px', fontSize: 10, fontWeight: 700,
        borderRadius: 4, border: 'none', cursor: 'pointer',
        background: copied ? '#16a34a' : '#334155', color: copied ? '#dcfce7' : '#94a3b8',
        transition: 'background 0.2s, color 0.2s', flexShrink: 0,
      }}
    >{copied ? '✓ Copied' : 'Copy'}</button>
  );
}

// ─── SMS command row ─────────────────────────────────────────────────────────
function Cmd({ cmd, note }: { cmd: string; note: string }) {
  return (
    <div style={{ marginBottom: 10 }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        background: '#0f172a', borderRadius: 6, padding: '9px 14px',
        fontFamily: 'monospace', fontSize: 13, color: '#7dd3fc',
        border: '1px solid #1e3a5f',
      }}>
        <span>{cmd}</span>
        <CopyBtn text={cmd} />
      </div>
      <div style={{ fontSize: 12, color: '#64748b', marginTop: 4, paddingLeft: 2 }}>{note}</div>
    </div>
  );
}

// ─── step block ──────────────────────────────────────────────────────────────
function Step({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
      <div style={{
        width: 28, height: 28, borderRadius: '50%', background: '#3b82f6',
        color: 'white', fontWeight: 800, fontSize: 13,
        display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
        marginTop: 2,
      }}>{n}</div>
      <div style={{ flex: 1 }}>
        <div style={{ fontWeight: 700, fontSize: 14, color: '#0f172a', marginBottom: 8 }}>{title}</div>
        {children}
      </div>
    </div>
  );
}

// ─── section heading ─────────────────────────────────────────────────────────
function SectionHead({ id, badge, badgeColor, title, subtitle }: {
  id: string; badge: string; badgeColor: string; title: string; subtitle: string;
}) {
  return (
    <div id={id} style={{ marginBottom: 24, paddingTop: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
        <span style={{
          padding: '3px 10px', borderRadius: 999, fontSize: 11, fontWeight: 800,
          background: badgeColor + '18', color: badgeColor, border: `1px solid ${badgeColor}44`,
          letterSpacing: '0.05em',
        }}>{badge}</span>
      </div>
      <div style={{ fontSize: 20, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>{title}</div>
      <div style={{ fontSize: 13, color: '#64748b' }}>{subtitle}</div>
      <div style={{ height: 1, background: '#e2e8f0', marginTop: 16 }} />
    </div>
  );
}

// ─── info box ─────────────────────────────────────────────────────────────────
function InfoBox({ color, label, children }: { color: string; label: string; children: React.ReactNode }) {
  return (
    <div style={{
      background: color + '0d', border: `1px solid ${color}33`,
      borderRadius: 8, padding: '12px 16px', marginBottom: 16,
    }}>
      <div style={{ fontSize: 11, fontWeight: 800, color, letterSpacing: '0.06em', marginBottom: 6 }}>{label}</div>
      <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.7 }}>{children}</div>
    </div>
  );
}

// ─── APN table ────────────────────────────────────────────────────────────────
function APNTable() {
  const rows = [
    { carrier: 'Airtel',       apn: 'airtelgprs.com',    cmd: 'APN,airtelgprs.com#'    },
    { carrier: 'Jio',          apn: 'jionet',             cmd: 'APN,jionet#'             },
    { carrier: 'Vodafone / Vi',apn: 'www',                cmd: 'APN,www#'                },
    { carrier: 'BSNL',         apn: 'bsnlnet',            cmd: 'APN,bsnlnet#'            },
    { carrier: 'BSNL (Alt)',   apn: 'bsnlmobile',         cmd: 'APN,bsnlmobile#'         },
    { carrier: 'Idea',         apn: 'internet',           cmd: 'APN,internet#'           },
  ];
  return (
    <div style={{ overflowX: 'auto', marginBottom: 16 }}>
      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
        <thead>
          <tr style={{ background: '#f1f5f9' }}>
            {['Carrier', 'APN', 'SMS Command'].map(h => (
              <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 700, color: '#374151', borderBottom: '1px solid #e2e8f0', fontSize: 11, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={r.carrier} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
              <td style={{ padding: '8px 12px', color: '#374151', borderBottom: '1px solid #f1f5f9' }}>{r.carrier}</td>
              <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: '#0369a1', borderBottom: '1px solid #f1f5f9' }}>{r.apn}</td>
              <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>
                <div style={{ display: 'flex', alignItems: 'center', fontFamily: 'monospace', fontSize: 12, color: '#7dd3fc', background: '#0f172a', padding: '4px 8px', borderRadius: 4, gap: 6 }}>
                  <span style={{ flex: 1 }}>{r.cmd}</span>
                  <CopyBtn text={r.cmd} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ─── main ─────────────────────────────────────────────────────────────────────
export function DocsPage({ onBack }: Props) {
  const sections = [
    { id: 'server',      label: 'Server Details' },
    { id: 'gt06',        label: 'GT06N / GT06E' },
    { id: 'jc261',       label: 'JC261 (4G Dashcam)' },
    { id: 'apn',         label: 'APN Reference' },
    { id: 'verify',      label: 'Verifying Connection' },
    { id: 'troubleshoot',label: 'Troubleshooting' },
    { id: 'protocols',   label: 'Protocol Reference' },
  ];

  const scrollTo = (id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div style={{
      height: '100vh', display: 'flex', flexDirection: 'column',
      fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
      background: '#f8fafc', overflow: 'hidden',
    }}>
      {/* Header */}
      <header style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '0 24px', height: 56, flexShrink: 0,
        background: '#0f172a', color: 'white',
        boxShadow: '0 2px 8px rgba(0,0,0,0.2)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <svg width="28" height="28" viewBox="0 0 28 28" fill="none">
            <circle cx="14" cy="14" r="13" fill="#3b82f6" />
            <polygon points="14,4 18,18 14,15 10,18" fill="white" />
          </svg>
          <span style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em' }}>TrackPilot</span>
          <span style={{ background: '#1e3a5f', color: '#93c5fd', fontSize: 11, padding: '2px 8px', borderRadius: 999, fontWeight: 600 }}>
            Device Setup Guide
          </span>
        </div>
        <button
          onClick={onBack}
          style={{
            background: '#1e293b', border: '1px solid #334155',
            color: '#94a3b8', padding: '6px 16px', borderRadius: 6,
            cursor: 'pointer', fontSize: 13, fontWeight: 600,
            display: 'flex', alignItems: 'center', gap: 6,
          }}
        >
          ← Dashboard
        </button>
      </header>

      {/* Body */}
      <div style={{ display: 'flex', flex: 1, overflow: 'hidden' }}>

        {/* TOC sidebar */}
        <aside style={{
          width: 220, flexShrink: 0,
          borderRight: '1px solid #e2e8f0',
          background: '#fff', padding: '24px 0',
          overflowY: 'auto',
        }}>
          <div style={{ padding: '0 20px 12px', fontSize: 10, fontWeight: 800, color: '#94a3b8', letterSpacing: '0.1em', textTransform: 'uppercase' }}>
            Contents
          </div>
          {sections.map(s => (
            <button
              key={s.id}
              onClick={() => scrollTo(s.id)}
              style={{
                display: 'block', width: '100%', textAlign: 'left',
                padding: '8px 20px', border: 'none', background: 'none',
                fontSize: 13, color: '#374151', cursor: 'pointer',
                borderLeft: '2px solid transparent',
                transition: 'color 0.15s, border-color 0.15s',
              }}
              onMouseEnter={e => { (e.target as HTMLElement).style.color = '#3b82f6'; (e.target as HTMLElement).style.borderLeftColor = '#3b82f6'; }}
              onMouseLeave={e => { (e.target as HTMLElement).style.color = '#374151'; (e.target as HTMLElement).style.borderLeftColor = 'transparent'; }}
            >
              {s.label}
            </button>
          ))}
        </aside>

        {/* Content */}
        <main style={{ flex: 1, overflowY: 'auto', padding: '32px 40px', maxWidth: 860 }}>

          {/* ── Server Details ── */}
          <div id="server" style={{ marginBottom: 40 }}>
            <div style={{ fontSize: 26, fontWeight: 800, color: '#0f172a', marginBottom: 4 }}>Device Setup Guide</div>
            <div style={{ fontSize: 14, color: '#64748b', marginBottom: 24 }}>
              Step-by-step connection instructions for every supported GPS device.
            </div>

            <div style={{
              background: '#0f172a', borderRadius: 12, padding: 24, marginBottom: 8,
              display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16,
            }}>
              {[
                { label: 'Server IP',   value: SERVER_IP,   copy: true  },
                { label: 'TCP Port',    value: TCP_PORT,    copy: true  },
                { label: 'Dashboard',   value: DASHBOARD,   copy: true  },
              ].map(item => (
                <div key={item.label}>
                  <div style={{ fontSize: 10, color: '#475569', fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 6 }}>{item.label}</div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontFamily: 'monospace', fontSize: 14, fontWeight: 700, color: '#7dd3fc' }}>{item.value}</span>
                    {item.copy && <CopyBtn text={item.value} />}
                  </div>
                </div>
              ))}
            </div>
            <div style={{ fontSize: 12, color: '#94a3b8', paddingLeft: 2 }}>
              All GPS devices connect to the same TCP port 5000. The dashboard is accessible from any browser.
            </div>
          </div>

          {/* ── GT06N / GT06E ── */}
          <div style={{ marginBottom: 48 }}>
            <SectionHead
              id="gt06"
              badge="CONCOX V5 · 2G"
              badgeColor="#7c3aed"
              title="GT06N / GT06E"
              subtitle="2G GPS tracker. Configured entirely via SMS commands sent to the device's SIM number."
            />

            <InfoBox color="#f59e0b" label="BEFORE YOU START">
              Insert an active SIM with mobile data. Power the device. Wait ~30 seconds for it to register on the GSM network before sending any SMS commands.
            </InfoBox>

            <Step n={1} title="Set the APN (mobile data gateway)">
              <div style={{ fontSize: 13, color: '#374151', marginBottom: 10, lineHeight: 1.7 }}>
                Send an SMS to the device's SIM number. Replace the APN with your carrier's value — see the <button onClick={() => scrollTo('apn')} style={{ color: '#3b82f6', background: 'none', border: 'none', cursor: 'pointer', padding: 0, fontSize: 13, textDecoration: 'underline' }}>APN reference table</button> below.
              </div>
              <Cmd cmd="APN,airtelgprs.com#" note="Replace airtelgprs.com with your SIM carrier's APN" />
            </Step>

            <Step n={2} title="Point the device at the TrackPilot server">
              <Cmd cmd={`ADMINIP,${SERVER_IP},${TCP_PORT}#`} note="Sets the server IP and TCP port. Device will reconnect on next reboot." />
            </Step>

            <Step n={3} title="Set the GPS reporting interval">
              <Cmd cmd="TIMER,10,30#" note="GPS upload every 10 seconds · Heartbeat every 30 seconds. Adjust as needed." />
              <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.7, marginTop: 4 }}>
                Format: <code style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: 3 }}>TIMER,&lt;gps_seconds&gt;,&lt;heartbeat_seconds&gt;#</code><br />
                Recommended: <strong>10,30</strong> for real-time · <strong>30,60</strong> for battery saving · <strong>60,120</strong> for minimal data usage.
              </div>
            </Step>

            <Step n={4} title="Reboot the device">
              <Cmd cmd="RESET#" note="Forces the device to reconnect with the new settings." />
            </Step>

            <Step n={5} title="Verify settings (optional)">
              <Cmd cmd="PARAM#" note="Device replies with current APN, server IP, timer, and IMEI." />
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                After RESET, the device should appear in the dashboard within 60 seconds.
              </div>
            </Step>
          </div>

          {/* ── JC261 ── */}
          <div style={{ marginBottom: 48 }}>
            <SectionHead
              id="jc261"
              badge="JIMI IOT V1.2.8 · 4G"
              badgeColor="#2563eb"
              title="JC261 — 4G AI Dashcam"
              subtitle="4G LTE dashcam / GPS tracker by Jimi IoT. Uses the same binary packet protocol as the GT06 series."
            />

            <InfoBox color="#3b82f6" label="ABOUT THIS DEVICE">
              The JC261 supports the same Concox-compatible packet structure (Login 0x01 · GPS 0x22 · Heartbeat 0x13) and connects to the same TCP port 5000. No separate server is needed.
            </InfoBox>

            <InfoBox color="#f59e0b" label="BEFORE YOU START">
              The JC261 is a 4G device — insert a 4G-capable SIM (Airtel, Jio, Vi). Wire the device to a 9–30V DC power supply (direct vehicle power or bench PSU). The blue LED indicates power; wait for the LED to stabilize before sending commands.
            </InfoBox>

            <Step n={1} title="Set the APN">
              <Cmd cmd="APN,airtelgprs.com#" note="Or your carrier's APN — see the APN reference table." />
            </Step>

            <Step n={2} title="Point at the TrackPilot server">
              <div style={{ fontSize: 13, color: '#374151', marginBottom: 10, lineHeight: 1.7 }}>
                The JC261 uses <code style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: 3 }}>ADMINIP</code>. If you see <em>"SERVER set fail, parameter 3 is not valid"</em>, ignore the SERVER command — use ADMINIP only.
              </div>
              <Cmd cmd={`ADMINIP,${SERVER_IP},${TCP_PORT}#`} note="Primary command — works on all JC261 firmware versions." />
            </Step>

            <Step n={3} title="Set the GPS reporting interval">
              <Cmd cmd="TIMER,10,30#" note="GPS every 10 seconds · Heartbeat every 30 seconds." />
            </Step>

            <Step n={4} title="Reboot the device">
              <Cmd cmd="RESET#" note="Device will reboot, acquire GPS fix, and connect to the server." />
            </Step>

            <Step n={5} title="Get the IMEI">
              <div style={{ fontSize: 13, color: '#374151', marginBottom: 10, lineHeight: 1.7 }}>
                The IMEI is printed on the device label (15-digit number). It is also transmitted automatically in the Login packet — the dashboard will display it immediately on first connection.
              </div>
              <Cmd cmd="IMEI#" note="Device replies with its 15-digit IMEI number via SMS." />
            </Step>
          </div>

          {/* ── APN Reference ── */}
          <div style={{ marginBottom: 48 }}>
            <SectionHead
              id="apn"
              badge="REFERENCE"
              badgeColor="#0891b2"
              title="APN Reference — Indian Carriers"
              subtitle="Send the SMS command to the device's SIM number. The device must be powered on."
            />
            <APNTable />
            <div style={{ fontSize: 12, color: '#64748b', lineHeight: 1.7 }}>
              If your carrier is not listed, contact them for the correct APN value. Enterprise SIMs (IoT/M2M) often use custom APNs provided separately.
            </div>
          </div>

          {/* ── Verifying Connection ── */}
          <div style={{ marginBottom: 48 }}>
            <SectionHead
              id="verify"
              badge="VERIFICATION"
              badgeColor="#16a34a"
              title="Verifying Connection"
              subtitle="Confirm the device reached the server before closing the job."
            />

            <Step n={1} title="Open the dashboard">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#0f172a', borderRadius: 6, padding: '9px 14px' }}>
                <span style={{ fontFamily: 'monospace', fontSize: 13, color: '#7dd3fc', flex: 1 }}>{DASHBOARD}</span>
                <CopyBtn text={DASHBOARD} />
              </div>
            </Step>

            <Step n={2} title="Watch for the device to appear">
              <div style={{ fontSize: 13, color: '#374151', lineHeight: 1.7 }}>
                Within 60 seconds of <code style={{ background: '#f1f5f9', padding: '1px 5px', borderRadius: 3 }}>RESET#</code>, a new device card will appear in the sidebar automatically — no page refresh needed. The card shows the IMEI, online status, engine state, and last known GPS coordinates.
              </div>
            </Step>

            <Step n={3} title="Check the raw server logs (optional)">
              <div style={{ fontSize: 13, color: '#374151', marginBottom: 10, lineHeight: 1.7 }}>
                From any terminal with SSH access, watch live connections:
              </div>
              <Cmd cmd={`ssh -i ~/.ssh/github_vaibhav ubuntu@${SERVER_IP} "sudo docker logs trackpilot-backend -f"`} note="Shows Login, Heartbeat, and GPS packets as they arrive." />
              <div style={{ fontSize: 12, color: '#64748b', marginTop: 4 }}>
                A successful connection looks like:<br />
                <code style={{ fontFamily: 'monospace', fontSize: 11, color: '#0f172a', background: '#f1f5f9', padding: '2px 6px', borderRadius: 3 }}>
                  Login: IMEI=355172106790288, serial=1
                </code>
              </div>
            </Step>
          </div>

          {/* ── Troubleshooting ── */}
          <div style={{ marginBottom: 48 }}>
            <SectionHead
              id="troubleshoot"
              badge="TROUBLESHOOTING"
              badgeColor="#dc2626"
              title="Troubleshooting"
              subtitle="Ordered by most common cause."
            />

            {[
              {
                problem: 'Device does not appear on dashboard after RESET',
                causes: [
                  'APN is wrong — the device cannot open a data connection. Try PARAM# to check the current APN.',
                  'Server IP/port not set — confirm ADMINIP was acknowledged (device sends back "ADMINIP OK").',
                  'SIM has no data balance or is not 4G-capable (for JC261).',
                  'Port 5000 was temporarily blocked — check AWS Security Group for inbound TCP 5000 from 0.0.0.0/0.',
                ],
              },
              {
                problem: '"SERVER set fail, parameter 3 is not valid IP or URL"',
                causes: [
                  'This device does not support the SERVER command format. Use ADMINIP instead.',
                  'Some firmware versions require a password prefix: 666666ADMINIP,IP,PORT#',
                ],
              },
              {
                problem: 'Device connects but drops immediately (Session removed: unidentified socket)',
                causes: [
                  'The Login packet is malformed or uses an unsupported protocol variant.',
                  'The device firmware is too old — update firmware via the manufacturer app.',
                ],
              },
              {
                problem: 'GPS coordinates never appear (only Heartbeat packets)',
                causes: [
                  'Device has no satellite fix — move it outdoors with a clear sky for 2–3 minutes.',
                  'Vehicle is parked underground or in a covered garage.',
                  'Engine is off — Concox devices only send GPS when ACC is HIGH (engine on).',
                ],
              },
              {
                problem: 'State shows "Moving" when engine is off',
                causes: [
                  'Some firmware versions send time-interval GPS packets (uploadMode=0x00) even when ACC=OFF.',
                  'The server prioritises ACC state — Engine OFF always forces Parked.',
                ],
              },
              {
                problem: 'Dashboard shows "Disconnected"',
                causes: [
                  'Backend container was recently restarted — reload nginx: sudo docker exec trackpilot-frontend nginx -s reload',
                  'Browser WebSocket blocked by a corporate proxy — try a different network.',
                ],
              },
            ].map(item => (
              <div key={item.problem} style={{ marginBottom: 20 }}>
                <div style={{ fontWeight: 700, fontSize: 13, color: '#0f172a', marginBottom: 8 }}>
                  ⚠ {item.problem}
                </div>
                <ul style={{ margin: 0, paddingLeft: 20 }}>
                  {item.causes.map(c => (
                    <li key={c} style={{ fontSize: 13, color: '#374151', lineHeight: 1.7, marginBottom: 4 }}>{c}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          {/* ── Protocol Reference ── */}
          <div style={{ marginBottom: 48 }}>
            <SectionHead
              id="protocols"
              badge="TECHNICAL"
              badgeColor="#475569"
              title="Protocol Reference"
              subtitle="Packet types handled by the TrackPilot TCP server on port 5000."
            />

            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                <thead>
                  <tr style={{ background: '#f1f5f9' }}>
                    {['Hex', 'Packet Type', 'Direction', 'ACK', 'Used for'].map(h => (
                      <th key={h} style={{ padding: '8px 12px', textAlign: 'left', fontWeight: 700, color: '#374151', borderBottom: '1px solid #e2e8f0', fontSize: 11, letterSpacing: '0.05em', textTransform: 'uppercase' }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {[
                    { hex: '0x01', name: 'Login',            dir: 'Device → Server', ack: 'Yes', use: 'IMEI registration, model code, timezone' },
                    { hex: '0x13', name: 'Heartbeat',        dir: 'Device → Server', ack: 'Yes', use: 'Keepalive, battery, GSM signal, ACC state' },
                    { hex: '0x22', name: 'GPS Location',     dir: 'Device → Server', ack: 'No',  use: 'Lat/lon, speed, course, satellites, upload mode' },
                    { hex: '0x26', name: 'Alarm',            dir: 'Device → Server', ack: 'Yes', use: 'Vibration, SOS, ACC on/off events' },
                    { hex: '0x80', name: 'Command',          dir: 'Server → Device', ack: 'Yes', use: 'Remote control (future use)' },
                    { hex: '0x94', name: 'Info Transmission',dir: 'Device → Server', ack: 'No',  use: 'Voltage, temperature, extended info' },
                  ].map((r, i) => (
                    <tr key={r.hex} style={{ background: i % 2 === 0 ? '#fff' : '#f8fafc' }}>
                      <td style={{ padding: '8px 12px', fontFamily: 'monospace', color: '#7c3aed', fontWeight: 700, borderBottom: '1px solid #f1f5f9' }}>{r.hex}</td>
                      <td style={{ padding: '8px 12px', fontWeight: 600, color: '#0f172a', borderBottom: '1px solid #f1f5f9' }}>{r.name}</td>
                      <td style={{ padding: '8px 12px', color: '#64748b', borderBottom: '1px solid #f1f5f9', fontSize: 12 }}>{r.dir}</td>
                      <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>
                        <span style={{
                          padding: '2px 8px', borderRadius: 999, fontSize: 11, fontWeight: 700,
                          background: r.ack === 'Yes' ? '#dcfce7' : '#f1f5f9',
                          color: r.ack === 'Yes' ? '#16a34a' : '#6b7280',
                        }}>{r.ack}</span>
                      </td>
                      <td style={{ padding: '8px 12px', color: '#374151', borderBottom: '1px solid #f1f5f9', fontSize: 12 }}>{r.use}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div style={{ marginTop: 20, fontSize: 13, color: '#64748b', lineHeight: 1.8 }}>
              <strong style={{ color: '#374151' }}>Frame format (0x7878):</strong>{' '}
              <code style={{ fontFamily: 'monospace', background: '#f1f5f9', padding: '2px 6px', borderRadius: 3, fontSize: 12 }}>
                [78 78] [LEN:1] [PROTO:1] [PAYLOAD:N] [SERIAL:2] [CRC-ITU:2] [0D 0A]
              </code>
              <br />
              <strong style={{ color: '#374151' }}>Long frame (0x7979):</strong>{' '}
              <code style={{ fontFamily: 'monospace', background: '#f1f5f9', padding: '2px 6px', borderRadius: 3, fontSize: 12 }}>
                [79 79] [LEN:2] [PROTO:1] [PAYLOAD:N] [SERIAL:2] [CRC-ITU:2] [0D 0A]
              </code>
            </div>
          </div>

        </main>
      </div>
    </div>
  );
}
