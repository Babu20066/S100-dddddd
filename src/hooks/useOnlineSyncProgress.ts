/**
 * React hook for subscribing to live Online Sync & Offline Verification progress (0% - 100%)
 */

import { useState, useEffect, useCallback } from 'react';
import {
  onlineSyncProgressEngine,
  OnlineSyncProgressSnapshot,
  SyncTriggerSource
} from '../services/onlineSyncProgressEngine';

export function useOnlineSyncProgress() {
  const [snapshot, setSnapshot] = useState<OnlineSyncProgressSnapshot>(() =>
    onlineSyncProgressEngine.getSnapshot()
  );

  useEffect(() => {
    return onlineSyncProgressEngine.subscribe(setSnapshot);
  }, []);

  const runSync = useCallback(
    async (trigger: SyncTriggerSource = 'MANUAL_FULL', forceCloudFetch = true) => {
      return await onlineSyncProgressEngine.runOnlineCheckAndSync(trigger, forceCloudFetch);
    },
    []
  );

  return {
    ...snapshot,
    runSync
  };
}
