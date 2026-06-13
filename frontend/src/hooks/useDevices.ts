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

    socket.on('gps-update', (update: GPSUpdate) => {
      setDevices(prev => {
        const existing = prev[update.imei];
        if (!existing) return prev;
        return {
          ...prev,
          [update.imei]: {
            ...existing,
            latitude: update.latitude,
            longitude: update.longitude,
            speed: update.speed,
            course: update.course,
            satellites: update.satellites,
            status: update.status,
            last_seen: update.timestamp,
            online: true,
            acc_on: update.accOn,
          },
        };
      });
    });

    socket.on('device-acc', ({ imei, accOn }: { imei: string; accOn: boolean }) => {
      updateDevice({ imei, acc_on: accOn });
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
    };
  }, [updateDevice]);

  return {
    devices: Object.values(devices),
    connected,
    loading,
  };
}
