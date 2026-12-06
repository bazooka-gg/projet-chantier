import { doc, runTransaction } from 'firebase/firestore';
import { ref, uploadBytes } from 'firebase/storage';
import { db } from '@/db/database';
import { newId, nowIso } from '@/db/repositories';
import { firebaseStorage, firestoreDb, isFirebaseConfigured } from '@/services/firebase';
import type { SyncConflict, SyncOperation } from '@/types/domain';

export interface SyncRunResult {
  executed: boolean;
  reason?: string;
  syncedCount: number;
  failedCount: number;
  conflictCount: number;
}

const RETRY_DELAYS_MS = [5000, 15000, 45000, 120000, 300000];

function computeNextRetry(retryCount: number): string {
  const delay = RETRY_DELAYS_MS[Math.min(retryCount, RETRY_DELAYS_MS.length - 1)];
  return new Date(Date.now() + delay).toISOString();
}

let isSyncRunning = false;

/**
 * Runs a real synchronization cycle against Firebase Firestore & Storage.
 * Never simulates success when offline or when Firebase is unconfigured.
 */
export async function runSynchronization(forceManual = false): Promise<SyncRunResult> {
  if (isSyncRunning) {
    return { executed: false, reason: 'Synchronisation déjà en cours.', syncedCount: 0, failedCount: 0, conflictCount: 0 };
  }

  if (!navigator.onLine) {
    return { executed: false, reason: 'Appareil hors ligne. Les modifications restent en file locale.', syncedCount: 0, failedCount: 0, conflictCount: 0 };
  }

  if (!isFirebaseConfigured || !firestoreDb) {
    return {
      executed: false,
      reason: 'Backend Firebase non configuré (.env). Les opérations restent sauvegardées dans IndexedDB.',
      syncedCount: 0,
      failedCount: 0,
      conflictCount: 0,
    };
  }

  isSyncRunning = true;
  let syncedCount = 0;
  let failedCount = 0;
  let conflictCount = 0;

  try {
    // 1. Upload pending local blobs (photos / attachments) before referencing them
    if (firebaseStorage) {
      const pendingBlobs = await db.local_blobs.where('uploaded').equals(0).toArray().catch(async () => {
        const all = await db.local_blobs.toArray();
        return all.filter((b) => !b.uploaded);
      });

      for (const blobRec of pendingBlobs) {
        try {
          const storagePath = `uploads/${blobRec.entity_type}/${blobRec.entity_id}/${blobRec.key}_${blobRec.file_name}`;
          const storageRef = ref(firebaseStorage, storagePath);
          await uploadBytes(storageRef, blobRec.blob, { contentType: blobRec.mime_type });
          await db.local_blobs.update(blobRec.key, {
            uploaded: true,
            storage_path: storagePath,
          });
        } catch (err) {
          console.error('Blob upload error:', err);
          failedCount += 1;
        }
      }
    }

    // 2. Push pending or eligible failed operations in FIFO order
    const now = nowIso();
    const candidates = await db.sync_operations
      .where('status')
      .anyOf(['pending', 'failed'])
      .sortBy('created_at');

    for (const op of candidates) {
      if (op.status === 'failed' && !forceManual && op.next_retry_at && op.next_retry_at > now) {
        continue;
      }

      const result = await pushSingleOperation(op);
      if (result === 'completed') syncedCount += 1;
      else if (result === 'conflict') conflictCount += 1;
      else failedCount += 1;
    }

    if (syncedCount > 0 || (failedCount === 0 && conflictCount === 0)) {
      await db.sync_meta.put({ key: 'last_sync_at', value: nowIso() });
    }

    return { executed: true, syncedCount, failedCount, conflictCount };
  } finally {
    isSyncRunning = false;
  }
}

async function pushSingleOperation(op: SyncOperation): Promise<'completed' | 'conflict' | 'failed'> {
  if (!firestoreDb) return 'failed';

  await db.sync_operations.update(op.id, { status: 'in_flight', updated_at: nowIso() });

  try {
    const docRef = doc(firestoreDb, op.entity_type, op.entity_id);

    const outcome = await runTransaction(firestoreDb, async (tx) => {
      const snap = await tx.get(docRef);
      const serverData = snap.exists() ? snap.data() : null;

      // Idempotency check: if server already processed this exact operation_id, succeed cleanly
      if (serverData && serverData.last_operation_id === op.id) {
        return { status: 'completed' as const, serverData: null };
      }

      // Conflict detection: server version advanced beyond our base_version
      const serverVersion = typeof serverData?._version === 'number' ? serverData._version : 0;
      if (snap.exists() && serverVersion > op.base_version) {
        return { status: 'conflict' as const, serverData };
      }

      tx.set(
        docRef,
        {
          ...op.payload,
          _sync_status: 'synced',
          last_operation_id: op.id,
        },
        { merge: true }
      );
      return { status: 'completed' as const, serverData: null };
    });

    if (outcome.status === 'conflict') {
      const conflictRecord: SyncConflict = {
        id: newId(),
        operation_id: op.id,
        entity_type: op.entity_type,
        entity_id: op.entity_id,
        local_snapshot: op.payload,
        server_snapshot: (outcome.serverData ?? {}) as Record<string, unknown>,
        resolved: false,
        resolution: null,
        resolved_by: null,
        resolved_at: null,
        created_at: nowIso(),
      };
      await db.sync_conflicts.put(conflictRecord);
      await db.sync_operations.update(op.id, {
        status: 'conflict',
        last_error: 'Conflit de version détecté avec le serveur.',
        updated_at: nowIso(),
      });
      return 'conflict';
    }

    await db.sync_operations.update(op.id, {
      status: 'completed',
      last_error: null,
      updated_at: nowIso(),
    });
    return 'completed';
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Erreur réseau inconnue';
    const nextRetry = op.retry_count + 1;
    await db.sync_operations.update(op.id, {
      status: 'failed',
      retry_count: nextRetry,
      next_retry_at: computeNextRetry(nextRetry),
      last_error: message,
      updated_at: nowIso(),
    });
    return 'failed';
  }
}

export async function resolveSyncConflict(
  conflict: SyncConflict,
  resolution: 'keep_local' | 'use_server',
  actor: { userId: string; userName: string }
): Promise<void> {
  const now = nowIso();
  const table = db.table(conflict.entity_type);

  await db.transaction(
    'rw',
    [table, db.sync_conflicts, db.sync_operations, db.activity_logs],
    async () => {
      if (resolution === 'use_server') {
        await table.put({ ...conflict.server_snapshot, _sync_status: 'synced' });
        await db.sync_operations.update(conflict.operation_id, {
          status: 'completed',
          last_error: null,
          updated_at: now,
        });
      } else {
        const serverVer =
          typeof conflict.server_snapshot._version === 'number'
            ? conflict.server_snapshot._version
            : 1;
        const nextPayload = {
          ...conflict.local_snapshot,
          _version: serverVer + 1,
          _sync_status: 'pending',
          updated_at: now,
          updated_by: actor.userId,
        };
        await table.put(nextPayload);
        await db.sync_operations.update(conflict.operation_id, {
          status: 'pending',
          base_version: serverVer,
          payload: nextPayload,
          last_error: null,
          updated_at: now,
        });
      }

      await db.sync_conflicts.update(conflict.id, {
        resolved: true,
        resolution,
        resolved_by: actor.userId,
        resolved_at: now,
      });

      await db.activity_logs.add({
        id: newId(),
        project_id: null,
        entity_type: conflict.entity_type,
        entity_id: conflict.entity_id,
        action: 'conflict_resolved',
        actor_id: actor.userId,
        actor_name: actor.userName,
        details: `Conflit résolu (${resolution === 'keep_local' ? 'version locale conservée' : 'version serveur appliquée'})`,
        timestamp: now,
      });
    }
  );
}

