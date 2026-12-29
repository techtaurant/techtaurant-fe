'use client';

import { useRealtimeConnection } from '@/features/realtime/model/use-realtime-connection';

export function RealtimeConnection() {
  useRealtimeConnection();

  return null;
}
