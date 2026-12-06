import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import { isFirebaseConfigured } from '@/services/firebase';
import { runSynchronization, type SyncRunResult } from '@/sync/syncEngine';

interface SyncContextValue {
  isOnline: boolean;
  isSyncing: boolean;
  pendingCount: number;
  failedCount: number;
  conflictCount: number;
  pendingUploadsCount: number;
  lastSyncAt: string | null;
  lastSyncMessage: string | null;
  firebaseReady: boolean;
  triggerSync: () => Promise<SyncRunResult>;
}

const SyncContext = createContext<SyncContextValue | null>(null);

export function SyncProvider({ children }: { children: React.ReactNode }) {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);

  const ops = useLiveQuery(() => db.sync_operations.toArray(), [], []);
  const blobs = useLiveQuery(() => db.local_blobs.toArray(), [], []);
  const lastSyncMeta = useLiveQuery(() => db.sync_meta.get('last_sync_at'), [], undefined);

  const pendingCount = ops.filter((o) => o.status === 'pending' || o.status === 'in_flight').length;
  const failedCount = ops.filter((o) => o.status === 'failed').length;
  const conflictCount = ops.filter((o) => o.status === 'conflict').length;
  const pendingUploadsCount = blobs.filter((b) => !b.uploaded).length;

  const triggerSync = useCallback(async (): Promise<SyncRunResult> => {
    setIsSyncing(true);
    try {
      const res = await runSynchronization(true);
      if (!res.executed && res.reason) {
        setLastSyncMessage(res.reason);
      } else if (res.executed) {
        setLastSyncMessage(
          `Synchronisé : ${res.syncedCount} opération(s)` +
            (res.failedCount > 0 ? `, ${res.failedCount} échec(s)` : '') +
            (res.conflictCount > 0 ? `, ${res.conflictCount} conflit(s)` : '')
        );
      }
      return res;
    } finally {
      setIsSyncing(false);
    }
  }, []);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void triggerSync();
    };
    const handleOffline = () => {
      setIsOnline(false);
    };

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [triggerSync]);

  return (
    <SyncContext.Provider
      value={{
        isOnline,
        isSyncing,
        pendingCount,
        failedCount,
        conflictCount,
        pendingUploadsCount,
        lastSyncAt: lastSyncMeta?.value ?? null,
        lastSyncMessage,
        firebaseReady: isFirebaseConfigured,
        triggerSync,
      }}
    >
      {children}
    </SyncContext.Provider>
  );
}

export function useSync(): SyncContextValue {
  const ctx = useContext(SyncContext);
  if (!ctx) throw new Error('useSync must be used inside SyncProvider');
  return ctx;
}

