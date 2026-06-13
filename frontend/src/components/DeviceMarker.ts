/**
 * Manages a Google Maps marker for a single GPS device.
 * Updates position, rotation (course), and info window on GPS updates.
 */

import type { Device } from '../types';

const STATUS_COLORS: Record<string, string> = {
  moving: '#22c55e',
  idle: '#f59e0b',
  parked: '#ef4444',
  unknown: '#6b7280',
};

function buildMarkerSVG(color: string, course: number): string {
  const rotate = course || 0;
  return `
    <svg xmlns="http://www.w3.org/2000/svg" width="36" height="36" viewBox="0 0 36 36">
      <g transform="rotate(${rotate}, 18, 18)">
        <circle cx="18" cy="18" r="14" fill="${color}" stroke="white" stroke-width="2.5" opacity="0.9"/>
        <polygon points="18,4 22,22 18,19 14,22" fill="white" opacity="0.9"/>
      </g>
    </svg>
  `.trim();
}

export class DeviceMarker {
  private marker: google.maps.Marker;
  private infoWindow: google.maps.InfoWindow;
  private map: google.maps.Map;
  private imei: string;

  constructor(map: google.maps.Map, device: Device) {
    this.map = map;
    this.imei = device.imei;

    const color = STATUS_COLORS[device.status] || STATUS_COLORS.unknown;
    const svg = buildMarkerSVG(color, device.course || 0);

    this.marker = new google.maps.Marker({
      position: {
        lat: device.latitude || 0,
        lng: device.longitude || 0,
      },
      map,
      title: device.imei,
      icon: {
        url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
        scaledSize: new google.maps.Size(36, 36),
        anchor: new google.maps.Point(18, 18),
      },
      zIndex: device.online ? 100 : 50,
    });

    this.infoWindow = new google.maps.InfoWindow({
      content: this.buildInfoContent(device),
    });

    this.marker.addListener('click', () => {
      this.infoWindow.open(map, this.marker);
    });
  }

  update(device: Device) {
    if (device.latitude == null || device.longitude == null) return;

    const color = STATUS_COLORS[device.status] || STATUS_COLORS.unknown;
    const svg = buildMarkerSVG(color, device.course || 0);

    this.marker.setPosition({ lat: device.latitude, lng: device.longitude });
    this.marker.setIcon({
      url: `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`,
      scaledSize: new google.maps.Size(36, 36),
      anchor: new google.maps.Point(18, 18),
    });
    this.marker.setZIndex(device.online ? 100 : 50);
    this.infoWindow.setContent(this.buildInfoContent(device));
  }

  private buildInfoContent(device: Device): string {
    const lastSeen = device.last_seen
      ? new Date(device.last_seen).toLocaleString()
      : 'Never';
    const s = device.status || 'unknown';
    const statusLabel = s.charAt(0).toUpperCase() + s.slice(1);
    const color = STATUS_COLORS[device.status] || STATUS_COLORS.unknown;

    return `
      <div style="font-family:sans-serif;min-width:180px;padding:4px 0">
        <div style="font-weight:700;font-size:14px;margin-bottom:6px">IMEI: ${device.imei}</div>
        <div style="margin-bottom:4px">
          <span style="background:${color};color:white;padding:2px 8px;border-radius:999px;font-size:12px;font-weight:600">
            ${statusLabel}
          </span>
          <span style="margin-left:8px;color:${device.online ? '#22c55e' : '#ef4444'};font-size:12px">
            ${device.online ? '● Online' : '○ Offline'}
          </span>
        </div>
        <div style="font-size:12px;color:#374151;line-height:1.6">
          <div>Lat: ${device.latitude?.toFixed(6) || '—'}</div>
          <div>Lon: ${device.longitude?.toFixed(6) || '—'}</div>
          <div>Speed: ${device.speed ?? '—'} km/h</div>
          <div>Course: ${device.course ?? '—'}°</div>
          <div>Satellites: ${device.satellites ?? '—'}</div>
          <div>Last seen: ${lastSeen}</div>
        </div>
      </div>
    `;
  }

  panTo() {
    if (this.marker.getPosition()) {
      this.map.panTo(this.marker.getPosition()!);
      this.map.setZoom(18);
    }
  }

  remove() {
    this.marker.setMap(null);
    this.infoWindow.close();
  }
}
