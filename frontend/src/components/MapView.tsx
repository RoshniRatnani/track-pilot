import { useEffect, useRef, useCallback } from 'react';
import { useGoogleMap } from '../hooks/useGoogleMap';
import { DeviceMarker } from './DeviceMarker';
import type { Device } from '../types';

interface Props {
  devices: Device[];
  selectedIMEI: string | null;
}

export function MapView({ devices, selectedIMEI }: Props) {
  const containerRef = useRef<HTMLDivElement>(null!);
  const { map, ready } = useGoogleMap(containerRef);
  const markersRef = useRef<Map<string, DeviceMarker>>(new Map());

  const getOrCreateMarker = useCallback(
    (device: Device) => {
      if (!map) return null;
      const existing = markersRef.current.get(device.imei);
      if (existing) return existing;
      if (device.latitude == null || device.longitude == null) return null;
      const m = new DeviceMarker(map, device);
      markersRef.current.set(device.imei, m);
      return m;
    },
    [map]
  );

  // Update/create markers when devices change
  useEffect(() => {
    if (!ready || !map) return;

    const seen = new Set<string>();
    for (const device of devices) {
      seen.add(device.imei);
      const marker = getOrCreateMarker(device);
      if (marker) marker.update(device);
    }

    // Remove markers for devices no longer in list
    for (const [imei, marker] of markersRef.current) {
      if (!seen.has(imei)) {
        marker.remove();
        markersRef.current.delete(imei);
      }
    }
  }, [devices, ready, map, getOrCreateMarker]);

  // Pan to selected device
  useEffect(() => {
    if (!selectedIMEI || !ready) return;
    const marker = markersRef.current.get(selectedIMEI);
    if (marker) marker.panTo();
  }, [selectedIMEI, ready]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', borderRadius: '8px' }}
    />
  );
}
