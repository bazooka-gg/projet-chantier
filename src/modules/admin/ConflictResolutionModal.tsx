import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Check } from 'lucide-react';
import { db } from '@/db/database';
import { resolveSyncConflict } from '@/sync/syncEngine';
import { useAuth } from '@/context/AuthContext';
import { Modal } from '@/components/ui/Modal';

export function ConflictResolutionModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { user } = useAuth();
  const conflicts = useLiveQuery(
    () => db.sync_conflicts.filter((c) => !c.resolved).toArray(),
    [],
    []
  );

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Résolution des conflits de synchronisation"
      subtitle="Aucun écrasement silencieux : choisissez la version à conserver pour chaque conflit."
      maxWidthClass="max-w-3xl"
    >
      {conflicts.length === 0 ? (
        <div className="flex flex-col items-center py-8 text-center">
          <Check className="h-8 w-8 text-emerald-600" />
          <p className="mt-2 text-sm font-semibold text-slate-800">
            Aucun conflit en attente de résolution.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {conflicts.map((c) => (
            <div key={c.id} className="rounded-xl border border-rose-200 bg-rose-50/40 p-4">
              <div className="flex items-center gap-2 text-sm font-bold text-rose-800">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  {c.entity_type} ({c.entity_id.slice(0, 8)}...)
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="mb-1 text-xs font-bold text-blue-700">Version locale</p>
                  <pre className="max-h-40 overflow-auto text-[11px] text-slate-700">
                    {JSON.stringify(c.local_snapshot, null, 2)}
                  </pre>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white p-3">
                  <p className="mb-1 text-xs font-bold text-emerald-700">Version serveur</p>
                  <pre className="max-h-40 overflow-auto text-[11px] text-slate-700">
                    {JSON.stringify(c.server_snapshot, null, 2)}
                  </pre>
                </div>
              </div>
              <div className="mt-3 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => void resolveSyncConflict(c, 'use_server', actor)}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Appliquer version serveur
                </button>
                <button
                  type="button"
                  onClick={() => void resolveSyncConflict(c, 'keep_local', actor)}
                  className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  Conserver ma version locale
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </Modal>
  );
}

