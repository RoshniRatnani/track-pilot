import { useEffect, useState, useCallback } from 'react';
import { api } from '../services/api';
import { getSocket } from '../services/socket';
import type { Device, GPSUpdate } from '../types';

export function useDevices() {
  const [devices, setDevices] = useState<Record<string, Device>>({});
  const [pendingDevices, setPendingDevices] = useState<Device[]>([]);
  const [connected, setConnected] = useState(false);
  const [loading, setLoading] = useState(true);

  const updateDevice = useCallback((partial: Partial<Device> & { imei: string }) => {
    setDevices(prev => {
      const existing = prev[partial.imei];
      if (!existing) return prev;
      return { ...prev, [partial.imei]: { ...existing, ...partial } };
    });
  }, []);

  const refreshPending = useCallback(() => {
    api.getPendingDevices().then(setPendingDevices).catch(console.error);
  }, []);

  const approveDevice = useCallback(async (imei: string) => {
    const approved = await api.approveDevice(imei);
    // Move from pending to approved list
    setPendingDevices(prev => prev.filter(d => d.imei !== imei));
    setDevices(prev => ({ ...prev, [imei]: { ...approved, online: prev[imei]?.online ?? approved.online } }));
  }, []);

  useEffect(() => {
    const socket = getSocket();

    Promise.all([api.getDevices(), api.getPendingDevices()])
      .then(([list, pending]) => {
        const map: Record<string, Device> = {};
        list.forEach(d => { map[d.imei] = d; });
        setDevices(map);
        setPendingDevices(pending);
      })
      .catch(console.error)
      .finally(() => setLoading(false));

    socket.on('connect', () => setConnected(true));
    socket.on('disconnect', () => setConnected(false));

    socket.on('initial-state', ({ devices: list, pendingDevices: pending = [] }: { devices: Device[]; pendingDevices?: Device[] }) => {
      const map: Record<string, Device> = {};
      list.forEach(d => { map[d.imei] = d; });
      setDevices(map);
      setPendingDevices(pending);
      setLoading(false);
    });

    socket.on('gps-update', (update: Partial<GPSUpdate> & { imei: string }) => {
      setDevices(prev => {
        const existing = prev[update.imei];
        if (!existing) return prev;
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

    // A new/unapproved device connected — refresh the pending list
    socket.on('device-pending', () => {
      api.getPendingDevices().then(setPendingDevices).catch(console.error);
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
      socket.off('device-pending');
    };
  }, [updateDevice, refreshPending]);

  return {
    devices: Object.values(devices),
    pendingDevices,
    connected,
    loading,
    approveDevice,
  };
}
