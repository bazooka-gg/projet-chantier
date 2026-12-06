import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CheckCircle2, Plus } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { Reservation } from '@/types/domain';

const RES_STATUS_LABELS: Record<Reservation['status'], { label: string; color: string }> = {
  ouverte: { label: 'Ouverte', color: 'bg-rose-50 text-rose-700 border-rose-200' },
  en_cours: { label: 'En cours', color: 'bg-amber-50 text-amber-800 border-amber-200' },
  corrigee: { label: 'Corrigée', color: 'bg-blue-50 text-blue-700 border-blue-200' },
  levee: { label: 'Levée', color: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
};

export function ReservationsPage() {
  const { user, can, canViewProject } = useAuth();
  const [statusFilter, setStatusFilter] = useState('all');
  const [createOpen, setCreateOpen] = useState(false);

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const lots = useLiveQuery(() => db.technical_lots.filter((l) => !l.deleted_at).toArray(), [], []);
  const zones = useLiveQuery(() => db.zones.filter((z) => !z.deleted_at).toArray(), [], []);
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);
  const reservations = useLiveQuery(
    () => db.reservations.filter((r) => !r.deleted_at).reverse().toArray(),
    [],
    []
  );

  const [projectId, setProjectId] = useState('');
  const [lotId, setLotId] = useState('');
  const [zoneId, setZoneId] = useState('');
  const [description, setDescription] = useState('');
  const [responsibleId, setResponsibleId] = useState('');
  const [deadline, setDeadline] = useState(new Date().toISOString().slice(0, 10));
  const [correctiveAction, setCorrectiveAction] = useState('');

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const filteredReservations = useMemo(() => {
    const allowed = new Set(accessibleProjects.map((p) => p.id));
    return reservations.filter((r) => {
      if (!allowed.has(r.project_id)) return false;
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      return true;
    });
  }, [reservations, accessibleProjects, statusFilter]);

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) return;
    const ref = `RES-${new Date().getFullYear()}-${String(reservations.length + 1).padStart(4, '0')}`;
    const res: Reservation = {
      ...buildNewBaseRecord(actor.userId),
      reference: ref,
      project_id: projectId,
      lot_id: lotId || null,
      zone_id: zoneId || null,
      description: description.trim(),
      responsible_id: responsibleId || actor.userId,
      creation_date: new Date().toISOString().slice(0, 10),
      deadline,
      status: 'ouverte',
      corrective_action: correctiveAction.trim(),
      closure_date: null,
      validated_by: null,
    };

    await saveEntityWithSync(
      db.reservations,
      'reservations',
      'create',
      res,
      actor,
      `Création de la réserve ${ref}`,
      projectId
    );
    setCreateOpen(false);
    setDescription('');
    setCorrectiveAction('');
  }

  async function handleStatusChange(res: Reservation, nextStatus: Reservation['status']) {
    const updated: Reservation = {
      ...res,
      status: nextStatus,
      closure_date: nextStatus === 'levee' ? new Date().toISOString().slice(0, 10) : res.closure_date,
      validated_by: nextStatus === 'levee' ? actor.userId : res.validated_by,
    };
    await saveEntityWithSync(
      db.reservations,
      'reservations',
      'update',
      updated,
      actor,
      `Réserve ${res.reference} passée au statut ${RES_STATUS_LABELS[nextStatus].label}`,
      res.project_id
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Réserves</h1>
          <p className="text-sm text-slate-500">
            Suivi des non-conformités, actions correctives et levée des réserves
          </p>
        </div>

        {can('reservations', 'create') && accessibleProjects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setProjectId(accessibleProjects[0]?.id ?? '');
              setResponsibleId(user?.id ?? '');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Nouvelle réserve
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
            statusFilter === 'all'
              ? 'bg-navy-900 text-white'
              : 'border border-slate-200 bg-white text-slate-600'
          }`}
        >
          Toutes ({filteredReservations.length})
        </button>
        {(Object.keys(RES_STATUS_LABELS) as Reservation['status'][]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
              statusFilter === st
                ? 'bg-navy-900 text-white'
                : 'border border-slate-200 bg-white text-slate-600'
            }`}
          >
            {RES_STATUS_LABELS[st].label}
          </button>
        ))}
      </div>

      {filteredReservations.length === 0 ? (
        <EmptyState
          icon={AlertTriangle}
          title="Aucune réserve enregistrée"
          description="Créez une réserve lors d'une visite de contrôle et suivez sa levée jusqu'à validation."
        />
      ) : (
        <div className="space-y-3">
          {filteredReservations.map((r) => {
            const proj = projects.find((p) => p.id === r.project_id);
            const lot = lots.find((l) => l.id === r.lot_id);
            const resp = users.find((u) => u.id === r.responsible_id);
            const st = RES_STATUS_LABELS[r.status];

            return (
              <div
                key={r.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-700">
                      {r.reference}
                    </span>
                    <Badge className={st.color}>{st.label}</Badge>
                    <span className="text-xs text-slate-500">
                      {proj?.reference} {lot ? `• ${lot.name}` : ''}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{r.description}</p>
                  {r.corrective_action && (
                    <p className="text-xs text-slate-600">
                      Action corrective : {r.corrective_action}
                    </p>
                  )}
                  <p className="text-xs text-slate-500">
                    Responsable : {resp?.full_name ?? '-'} • Échéance : {r.deadline}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  {can('reservations', 'update') && r.status !== 'levee' && (
                    <select
                      value={r.status}
                      onChange={(e) =>
                        void handleStatusChange(r, e.target.value as Reservation['status'])
                      }
                      className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    >
                      <option value="ouverte">Ouverte</option>
                      <option value="en_cours">En cours</option>
                      <option value="corrigee">Corrigée</option>
                    </select>
                  )}
                  {can('reservations', 'validate') && r.status !== 'levee' && (
                    <button
                      type="button"
                      onClick={() => void handleStatusChange(r, 'levee')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" /> Lever la réserve
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Nouvelle réserve">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              required
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {accessibleProjects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.reference} — {p.name}
                </option>
              ))}
            </select>
            <select
              value={lotId}
              onChange={(e) => setLotId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Lot (optionnel)</option>
              {lots
                .filter((l) => l.project_id === projectId)
                .map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name}
                  </option>
                ))}
            </select>
            <select
              value={zoneId}
              onChange={(e) => setZoneId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Zone (optionnel)</option>
              {zones
                .filter((z) => z.project_id === projectId)
                .map((z) => (
                  <option key={z.id} value={z.id}>
                    {z.name}
                  </option>
                ))}
            </select>
          </div>

          <textarea
            required
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Description de la réserve constatée"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-2 gap-3">
            <select
              value={responsibleId}
              onChange={(e) => setResponsibleId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.full_name}
                </option>
              ))}
            </select>
            <input
              type="date"
              required
              value={deadline}
              onChange={(e) => setDeadline(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <input
            value={correctiveAction}
            onChange={(e) => setCorrectiveAction(e.target.value)}
            placeholder="Action corrective demandée"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm"
            >
              Annuler
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white"
            >
              Créer la réserve
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

