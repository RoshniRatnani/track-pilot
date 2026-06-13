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
  const { mapRef, ready } = useGoogleMap(containerRef);
  const markersRef = useRef<Map<string, DeviceMarker>>(new Map());
  // Keep a ref to latest devices so zoom effect doesn't need devices as a dep
  const devicesRef = useRef(devices);
  devicesRef.current = devices;

  const getOrCreateMarker = useCallback(
    (device: Device) => {
      const map = mapRef.current;
      if (!map) return null;
      const existing = markersRef.current.get(device.imei);
      if (existing) return existing;
      if (device.latitude == null || device.longitude == null) return null;
      const m = new DeviceMarker(map, device);
      markersRef.current.set(device.imei, m);
      return m;
    },
    [mapRef]
  );

  // Update/create markers when devices change
  useEffect(() => {
    if (!ready || !mapRef.current) return;

    const seen = new Set<string>();
    for (const device of devices) {
      seen.add(device.imei);
      const marker = getOrCreateMarker(device);
      if (marker) marker.update(device);
    }

    for (const [imei, marker] of markersRef.current) {
      if (!seen.has(imei)) {
        marker.remove();
        markersRef.current.delete(imei);
      }
    }
  }, [devices, ready, mapRef, getOrCreateMarker]);

  // Zoom + center when a device is selected.
  // setZoom FIRST then setCenter — both are synchronous.
  // Uses devicesRef so this only fires on selectedIMEI change, not every GPS update.
  useEffect(() => {
    if (!selectedIMEI || !ready || !mapRef.current) return;
    const device = devicesRef.current.find(d => d.imei === selectedIMEI);
    if (device?.latitude != null && device?.longitude != null) {
      mapRef.current.setZoom(18);
      mapRef.current.setCenter({ lat: device.latitude, lng: device.longitude });
    }
  }, [selectedIMEI, ready, mapRef]);

  return (
    <div
      ref={containerRef}
      style={{ width: '100%', height: '100%', borderRadius: '8px' }}
    />
  );
}
