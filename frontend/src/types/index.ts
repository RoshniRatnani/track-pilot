export type VehicleStatus = 'moving' | 'idle' | 'parked' | 'unknown';

export interface Device {
  id: number;
  imei: string;
  online: boolean;
  approved: boolean;
  last_seen: string | null;
  latitude: number | null;
  longitude: number | null;
  speed: number | null;
  course: number | null;
  satellites: number | null;
  status: VehicleStatus;
  acc_on: boolean | null;
  model_code: number | null;
  created_at: string;
  updated_at: string;
}

export interface GPSUpdate {
  imei: string;
  timestamp: string;
  latitude: number;
  longitude: number;
  speed: number;
  course: number;
  satellites: number;
  status: VehicleStatus;
  accOn: boolean;
}

export interface HistoryPoint {
  id: number;
  timestamp: string;
  latitude: number;
  longitude: number;
  speed: number;
  course: number;
  satellites: number;
}
