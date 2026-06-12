import type { Device, HistoryPoint } from '../types';

const BASE = '/api';

async function fetchJSON<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`API error ${res.status}: ${await res.text()}`);
  const json = await res.json();
  return json.data as T;
}

export const api = {
  getDevices: () => fetchJSON<Device[]>(`${BASE}/devices`),
  getDevice: (imei: string) => fetchJSON<Device>(`${BASE}/devices/${imei}`),
  getHistory: (imei: string, limit = 200) =>
    fetchJSON<HistoryPoint[]>(`${BASE}/devices/${imei}/history?limit=${limit}`),
  getHealth: () => fetch(`${BASE}/health`).then(r => r.json()),
};
