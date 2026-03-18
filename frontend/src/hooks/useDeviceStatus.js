import { useState, useEffect, useRef, useCallback } from 'react';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:3000';
const OFFLINE_THRESHOLD_MS = 30000; // 30 seconds without update = offline

/**
 * Custom hook: connects to Socket.io, listens for `device_status` and `device_discovered` events.
 * Returns a Map of device statuses, a helper function, and newly discovered devices.
 */
export default function useDeviceStatus() {
  const [statusMap, setStatusMap] = useState({});
  const [discoveredDevices, setDiscoveredDevices] = useState([]);
  const ioRef = useRef(null);

  useEffect(() => {
    let socket = null;
    async function connect() {
      try {
        const { io } = await import('socket.io-client');
        socket = io(API_BASE, { path: '/socket.io', transports: ['websocket', 'polling'] });
        ioRef.current = socket;

        socket.on('device_status', (data) => {
          if (!data?.device_id) return;
          setStatusMap(prev => ({
            ...prev,
            [data.device_id]: {
              online: data.online ?? true,
              last_seen_at: data.last_seen_at || new Date().toISOString(),
            },
          }));
        });

        // Listen for newly discovered devices
        socket.on('device_discovered', (data) => {
          if (!data?.device_id) return;
          setDiscoveredDevices(prev => {
            // Avoid duplicates
            if (prev.some(d => d.device_id === data.device_id)) return prev;
            return [...prev, data];
          });
        });

        socket.on('connect_error', (err) => {
          console.warn('Socket.io connection error:', err.message);
        });
      } catch (err) {
        console.warn('Socket.io import failed:', err.message);
      }
    }
    connect();

    return () => {
      if (socket) socket.disconnect();
      ioRef.current = null;
    };
  }, []);

  // Clear discovered list (after user acknowledges)
  const clearDiscovered = useCallback(() => {
    setDiscoveredDevices([]);
  }, []);

  /**
   * Check if a device is online. Uses both WebSocket live data
   * and falls back to mqtt.last_seen_at from DB data.
   */
  const isDeviceOnline = useCallback((device) => {
    if (!device) return false;
    const deviceId = device.device_id;

    // Check WebSocket live status first
    const wsStatus = statusMap[deviceId];
    if (wsStatus) {
      const elapsed = Date.now() - new Date(wsStatus.last_seen_at).getTime();
      return elapsed < OFFLINE_THRESHOLD_MS;
    }

    // Fallback: check mqtt.last_seen_at from DB
    const mqttLastSeen = device.mqtt?.last_seen_at;
    if (mqttLastSeen) {
      const elapsed = Date.now() - new Date(mqttLastSeen).getTime();
      return elapsed < OFFLINE_THRESHOLD_MS;
    }

    return false;
  }, [statusMap]);

  return { statusMap, isDeviceOnline, discoveredDevices, clearDiscovered };
}
