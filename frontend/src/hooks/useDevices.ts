import { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import type { Device, GPSUpdate } from '../types';

export function useDevices() {
  const [devices, setDevices] = useState<Record<string, Device>>({});
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const updateDevice = useCallback((partial: Partial<Device> & { imei: string }) => {
    setDevices(prev => {
      const existing = prev[partial.imei];
      if (!existing) return prev;
      return { ...prev, [partial.imei]: { ...existing, ...partial } };
    });
  }, []);

  useEffect(() => {
    const socket = getSocket();

    api.getDevices()
      .then(list => {
        const map: Record<string, Device> = {};
        list.forEach(d => { map[d.imei] = d; });
        setDevices(map);
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('initial-state', ({ devices: list }: { devices: Device[] }) => {
      const map: Record<string, Device> = {};
      list.forEach(d => { map[d.imei] = d; });
      setDevices(map);
      setLoading(false);
    });

    socket.on('gps-update', (update: Partial<GPSUpdate> & { imei: string }) => {
      setDevices(prev => {
        const existing = prev[update.imei];
        if (!existing) return prev;
        // Only overwrite fields that are actually present in the update
        const patch: Partial<Device> = {
          status: update.status ?? existing.status,
          last_seen: (update.timestamp as string | null) ?? existing.last_seen,
          online: true,
          acc_on: update.accOn ?? existing.acc_on,
        };
        if (update.latitude  != null) patch.latitude   = update.latitude;
        if (update.longitude != null) patch.longitude  = update.longitude;
        if (update.speed     != null) patch.speed      = update.speed;
        if (update.course    != null) patch.course     = update.course;
        if (update.satellites != null) patch.satellites = update.satellites;
        return { ...prev, [update.imei]: { ...existing, ...patch } };
      });
    });

    socket.on('device-acc', ({ imei, accOn, timestamp }: { imei: string; accOn: boolean; timestamp?: string }) => {
      // Never set status to undefined — only force parked when engine turns OFF
      const patch: Partial<Device> & { imei: string } = { imei, acc_on: accOn };
      if (!accOn) patch.status = 'parked';
      if (timestamp) patch.last_seen = timestamp;
      updateDevice(patch);
    });

    socket.on('engine-event', ({ imei, event }: { imei: string; event: string }) => {
      updateDevice({ imei, acc_on: event === 'on', status: event === 'on' ? 'idle' : 'parked' });
    });

    socket.on('device-online', ({ imei }: { imei: string }) => {
      updateDevice({ imei, online: true });
    });

    socket.on('device-offline', ({ imei }: { imei: string }) => {
      updateDevice({ imei, online: false, status: 'unknown' });
    });

    return () => {
      socket.off('connect');
      socket.off('disconnect');
      socket.off('initial-state');
      socket.off('gps-update');
      socket.off('device-online');
      socket.off('device-offline');
      socket.off('device-acc');
      socket.off('engine-event');
    };
  }, [updateDevice]);

  return {
    devices: Object.values(devices),
    connected,
    loading,
  };
}
