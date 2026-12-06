import React, { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { FileDown, FileText, Plus } from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { useAuth } from '@/context/AuthContext';
import { generateDailyReportPdf } from '@/services/pdfGenerator';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import type { DailyReport } from '@/types/domain';

export function ReportsPage() {
  const { user, can, canViewProject } = useAuth();
  const [createOpen, setCreateOpen] = useState(false);

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const employees = useLiveQuery(() => db.employees.filter((e) => !e.deleted_at).toArray(), [], []);
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);
  const reports = useLiveQuery(
    () => db.daily_reports.filter((r) => !r.deleted_at).reverse().toArray(),
    [],
    []
  );

  const [projectId, setProjectId] = useState('');
  const [reportDate, setReportDate] = useState(new Date().toISOString().slice(0, 10));
  const [presentEmployeeIds, setPresentEmployeeIds] = useState<string[]>([]);
  const [workPerformed, setWorkPerformed] = useState('');
  const [tasksCompleted, setTasksCompleted] = useState('');
  const [tasksInProgress, setTasksInProgress] = useState('');
  const [deliveriesSummary, setDeliveriesSummary] = useState('');
  const [materialsUsed, setMaterialsUsed] = useState('');
  const [problems, setProblems] = useState('');
  const [reservationsSummary, setReservationsSummary] = useState('');
  const [generalComments, setGeneralComments] = useState('');

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const visibleReports = useMemo(() => {
    const allowed = new Set(accessibleProjects.map((p) => p.id));
    return reports.filter((r) => allowed.has(r.project_id));
  }, [reports, accessibleProjects]);

  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!projectId) return;

    const rep: DailyReport = {
      ...buildNewBaseRecord(actor.userId),
      project_id: projectId,
      report_date: reportDate,
      site_manager_id: actor.userId,
      present_employee_ids: presentEmployeeIds,
      work_performed: workPerformed.trim(),
      tasks_completed_summary: tasksCompleted.trim(),
      tasks_in_progress_summary: tasksInProgress.trim(),
      deliveries_summary: deliveriesSummary.trim(),
      materials_used_summary: materialsUsed.trim(),
      problems_encountered: problems.trim(),
      reservations_summary: reservationsSummary.trim(),
      general_comments: generalComments.trim(),
    };

    await saveEntityWithSync(
      db.daily_reports,
      'daily_reports',
      'create',
      rep,
      actor,
      `Rapport journalier du ${rep.report_date} créé`,
      projectId
    );
    setCreateOpen(false);
    setWorkPerformed('');
    setProblems('');
    setGeneralComments('');
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Rapports journaliers
          </h1>
          <p className="text-sm text-slate-500">
            Comptes-rendus quotidiens de chantier créés hors ligne et exportables en PDF
          </p>
        </div>

        {can('reports', 'create') && accessibleProjects.length > 0 && (
          <button
            type="button"
            onClick={() => {
              setProjectId(accessibleProjects[0]?.id ?? '');
              setCreateOpen(true);
            }}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" /> Nouveau rapport
          </button>
        )}
      </div>

      {visibleReports.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Aucun rapport journalier"
          description="Saisissez votre compte-rendu quotidien sur chantier (effectifs, travaux, livraisons, aléas) même sans connexion."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {visibleReports.map((rep) => {
            const proj = projects.find((p) => p.id === rep.project_id);
            const mgr = users.find((u) => u.id === rep.site_manager_id)?.full_name ?? '-';
            const presentNames = rep.present_employee_ids
              .map((id) => employees.find((e) => e.id === id)?.full_name)
              .filter((x): x is string => Boolean(x));

            return (
              <div key={rep.id} className="rounded-xl border border-slate-200 bg-white p-5">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-mono font-bold text-slate-700">{proj?.reference}</span>
                  <span>{rep.report_date}</span>
                </div>
                <h3 className="mt-2 text-base font-bold text-slate-900">{proj?.name}</h3>
                <p className="mt-1 text-xs text-slate-600">
                  Chef de chantier : {mgr} • Effectif présent : {rep.present_employee_ids.length}
                </p>
                <p className="mt-2 line-clamp-2 text-xs text-slate-700">{rep.work_performed}</p>
                <div className="mt-4 flex justify-end border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => generateDailyReportPdf(rep, proj, mgr, presentNames)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FileDown className="h-3.5 w-3.5" /> Exporter PDF
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouveau rapport journalier"
        maxWidthClass="max-w-3xl"
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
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
            <input
              type="date"
              required
              value={reportDate}
              onChange={(e) => setReportDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          {employees.length > 0 && (
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Employés présents
              </label>
              <div className="flex flex-wrap gap-2 rounded-lg border border-slate-200 p-2.5">
                {employees.map((e) => (
                  <label key={e.id} className="flex items-center gap-1.5 text-xs">
                    <input
                      type="checkbox"
                      checked={presentEmployeeIds.includes(e.id)}
                      onChange={(ev) =>
                        setPresentEmployeeIds((prev) =>
                          ev.target.checked
                            ? [...prev, e.id]
                            : prev.filter((id) => id !== e.id)
                        )
                      }
                    />
                    <span>{e.full_name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}

          <textarea
            required
            rows={2}
            value={workPerformed}
            onChange={(e) => setWorkPerformed(e.target.value)}
            placeholder="Travaux réalisés aujourd'hui"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <textarea
              rows={2}
              value={tasksCompleted}
              onChange={(e) => setTasksCompleted(e.target.value)}
              placeholder="Tâches terminées"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <textarea
              rows={2}
              value={tasksInProgress}
              onChange={(e) => setTasksInProgress(e.target.value)}
              placeholder="Tâches en cours"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={deliveriesSummary}
              onChange={(e) => setDeliveriesSummary(e.target.value)}
              placeholder="Livraisons reçues"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={materialsUsed}
              onChange={(e) => setMaterialsUsed(e.target.value)}
              placeholder="Matériaux utilisés"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              value={problems}
              onChange={(e) => setProblems(e.target.value)}
              placeholder="Problèmes rencontrés"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={reservationsSummary}
              onChange={(e) => setReservationsSummary(e.target.value)}
              placeholder="Réserves créées"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <textarea
            rows={2}
            value={generalComments}
            onChange={(e) => setGeneralComments(e.target.value)}
            placeholder="Commentaires généraux"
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
              Enregistrer le rapport
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

