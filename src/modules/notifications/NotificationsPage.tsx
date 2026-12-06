import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Bell, CheckCheck, RefreshCw } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import type { AppNotification } from '@/types/domain';

export function NotificationsPage() {
  const { user } = useAuth();

  const notifications = useLiveQuery(
    () =>
      user
        ? db.notifications
            .where('user_id')
            .equals(user.id)
            .filter((n) => !n.deleted_at)
            .reverse()
            .toArray()
        : [],
    [user?.id],
    []
  );

  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.deleted_at).toArray(), [], []);
  const deliveries = useLiveQuery(
    () => db.delivery_notes.filter((d) => !d.deleted_at).toArray(),
    [],
    []
  );
  const reservations = useLiveQuery(
    () => db.reservations.filter((r) => !r.deleted_at).toArray(),
    [],
    []
  );
  const materials = useLiveQuery(() => db.materials.filter((m) => !m.deleted_at).toArray(), [], []);
  const movements = useLiveQuery(
    () => db.inventory_movements.filter((m) => !m.deleted_at).toArray(),
    [],
    []
  );
  const syncErrors = useLiveQuery(
    () => db.sync_operations.where('status').anyOf(['failed', 'conflict']).toArray(),
    [],
    []
  );

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
  const todayStr = new Date().toISOString().slice(0, 10);

  const calculatedStock = useMemo(() => {
    const totals = new Map<string, number>();
    for (const m of materials) totals.set(m.id, 0);
    for (const mv of movements) {
      const cur = totals.get(mv.material_id) ?? 0;
      if (mv.movement_type === 'entry' || mv.movement_type === 'return') {
        totals.set(mv.material_id, cur + mv.quantity);
      } else if (mv.movement_type === 'exit') {
        totals.set(mv.material_id, cur - mv.quantity);
      } else if (mv.movement_type === 'correction') {
        totals.set(mv.material_id, cur + mv.quantity);
      }
    }
    return totals;
  }, [materials, movements]);

  async function scanAndGenerateAlerts() {
    if (!user) return;
    const existingKeys = new Set(notifications.map((n) => `${n.type}:${n.entity_id}`));

    const candidates: Array<Omit<AppNotification, keyof ReturnType<typeof buildNewBaseRecord>>> = [];

    for (const t of tasks) {
      if (t.status !== 'termine' && t.deadline < todayStr) {
        candidates.push({
          user_id: user.id,
          type: 'task_overdue',
          title: 'Tâche en retard',
          message: `La tâche "${t.title}" a dépassé son échéance (${t.deadline}).`,
          entity_type: 'tasks',
          entity_id: t.id,
          project_id: t.project_id,
          is_read: false,
        });
      }
    }

    for (const d of deliveries) {
      if (d.status === 'en_attente_reception' || d.status === 'recu_partiellement') {
        candidates.push({
          user_id: user.id,
          type: 'delivery_pending',
          title: 'BL en attente de validation',
          message: `Le bon de livraison ${d.bl_reference} attend réception ou validation.`,
          entity_type: 'delivery_notes',
          entity_id: d.id,
          project_id: d.project_id,
          is_read: false,
        });
      }
    }

    for (const m of materials) {
      const qty = calculatedStock.get(m.id) ?? 0;
      if (qty <= m.min_stock_threshold) {
        candidates.push({
          user_id: user.id,
          type: 'low_stock',
          title: 'Stock bas',
          message: `${m.designation} (${m.reference}) : ${qty} ${m.unit} restants (seuil : ${m.min_stock_threshold}).`,
          entity_type: 'materials',
          entity_id: m.id,
          project_id: null,
          is_read: false,
        });
      }
    }

    for (const r of reservations) {
      if (r.status !== 'levee' && r.deadline < todayStr) {
        candidates.push({
          user_id: user.id,
          type: 'reservation_deadline',
          title: 'Échéance de réserve dépassée',
          message: `La réserve ${r.reference} devait être levée le ${r.deadline}.`,
          entity_type: 'reservations',
          entity_id: r.id,
          project_id: r.project_id,
          is_read: false,
        });
      }
    }

    for (const err of syncErrors) {
      candidates.push({
        user_id: user.id,
        type: 'sync_error',
        title: 'Erreur ou conflit de synchronisation',
        message: `${err.entity_type} : ${err.last_error ?? err.status}`,
        entity_type: 'sync_operations',
        entity_id: err.id,
        project_id: null,
        is_read: false,
      });
    }

    for (const cand of candidates) {
      const key = `${cand.type}:${cand.entity_id}`;
      if (existingKeys.has(key)) continue;
      const rec: AppNotification = {
        ...buildNewBaseRecord(actor.userId),
        ...cand,
      };
      await saveEntityWithSync(
        db.notifications,
        'notifications',
        'create',
        rec,
        actor,
        `Notification générée : ${rec.title}`,
        rec.project_id
      );
    }
  }

  async function markAllRead() {
    for (const n of notifications.filter((x) => !x.is_read)) {
      await saveEntityWithSync(
        db.notifications,
        'notifications',
        'update',
        { ...n, is_read: true },
        actor,
        `Notification marquée lue`
      );
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Notifications</h1>
          <p className="text-sm text-slate-500">
            Alertes locales et synchronisées (retards, livraisons, stocks bas, réserves, sync)
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => void scanAndGenerateAlerts()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Analyser les alertes
          </button>
          {notifications.some((n) => !n.is_read) && (
            <button
              type="button"
              onClick={() => void markAllRead()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
            >
              <CheckCheck className="h-3.5 w-3.5" /> Tout marquer comme lu
            </button>
          )}
        </div>
      </div>

      {notifications.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="Aucune notification"
          description="Cliquez sur « Analyser les alertes » pour détecter les tâches en retard, stocks bas ou validations en attente."
        />
      ) : (
        <div className="space-y-2.5">
          {notifications.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-3 rounded-xl border p-4 ${
                n.is_read ? 'border-slate-200 bg-white' : 'border-blue-200 bg-blue-50/40'
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{n.title}</span>
                  {!n.is_read && (
                    <Badge className="bg-blue-100 text-blue-800 border-blue-200">Nouveau</Badge>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-700">{n.message}</p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {new Date(n.created_at).toLocaleString('fr-FR')}
                </p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

