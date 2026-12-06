import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, CalendarDays, GitBranch, Users } from 'lucide-react';
import { db } from '@/db/database';
import { TASK_STATUS_LABELS } from '@/config/constants';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';

type PlanningHorizon = 'day' | 'week' | 'month' | 'gantt';

export function PlanningPage() {
  const { canViewProject } = useAuth();
  const [horizon, setHorizon] = useState<PlanningHorizon>('gantt');
  const [projectFilter, setProjectFilter] = useState<string>('all');
  const [employeeFilter, setEmployeeFilter] = useState<string>('all');
  const [referenceDate, setReferenceDate] = useState<string>(new Date().toISOString().slice(0, 10));

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.deleted_at).toArray(), [], []);
  const employees = useLiveQuery(() => db.employees.filter((e) => !e.deleted_at).toArray(), [], []);
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredTasks = useMemo(() => {
    const allowed = new Set(accessibleProjects.map((p) => p.id));
    return tasks
      .filter((t) => {
        if (!allowed.has(t.project_id)) return false;
        if (projectFilter !== 'all' && t.project_id !== projectFilter) return false;
        if (employeeFilter !== 'all' && t.assigned_employee_id !== employeeFilter) return false;

        if (horizon === 'day') {
          return t.start_date <= referenceDate && t.deadline >= referenceDate;
        }
        if (horizon === 'week') {
          const ref = new Date(referenceDate);
          const weekEnd = new Date(ref);
          weekEnd.setDate(ref.getDate() + 6);
          const endStr = weekEnd.toISOString().slice(0, 10);
          return t.deadline >= referenceDate && t.start_date <= endStr;
        }
        if (horizon === 'month') {
          const ym = referenceDate.slice(0, 7);
          return t.start_date.startsWith(ym) || t.deadline.startsWith(ym);
        }
        return true;
      })
      .sort((a, b) => a.start_date.localeCompare(b.start_date));
  }, [accessibleProjects, tasks, projectFilter, employeeFilter, horizon, referenceDate]);

  // Compute Gantt timeline bounds
  const ganttBounds = useMemo(() => {
    if (filteredTasks.length === 0) return { minMs: 0, spanDays: 1 };
    const starts = filteredTasks.map((t) => new Date(t.start_date).getTime());
    const ends = filteredTasks.map((t) => new Date(t.deadline).getTime());
    const minMs = Math.min(...starts);
    const maxMs = Math.max(...ends);
    const spanDays = Math.max(1, Math.ceil((maxMs - minMs) / 86400000) + 1);
    return { minMs, spanDays };
  }, [filteredTasks]);

  function getPlannedProgress(start: string, end: string): number {
    const s = new Date(start).getTime();
    const e = new Date(end).getTime();
    const now = new Date(todayStr).getTime();
    if (now <= s) return 0;
    if (now >= e) return 100;
    return Math.round(((now - s) / Math.max(1, e - s)) * 100);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Planning</h1>
          <p className="text-sm text-slate-500">
            Planification journalière, hebdomadaire, mensuelle, diagramme de Gantt et suivi des retards
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
          {(
            [
              ['gantt', 'Gantt'],
              ['day', 'Jour'],
              ['week', 'Semaine'],
              ['month', 'Mois'],
            ] as Array<[PlanningHorizon, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setHorizon(key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition ${
                horizon === key ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="all">Tous les chantiers</option>
          {accessibleProjects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.reference} — {p.name}
            </option>
          ))}
        </select>

        <select
          value={employeeFilter}
          onChange={(e) => setEmployeeFilter(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="all">Tous les intervenants</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
          {employees.map((e) => (
            <option key={e.id} value={e.id}>
              {e.full_name} (Employé)
            </option>
          ))}
        </select>

        <input
          type="date"
          value={referenceDate}
          onChange={(e) => setReferenceDate(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        />
      </div>

      {filteredTasks.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Aucune tâche planifiée sur cette période"
          description="Créez des tâches dans le module Travaux et tâches pour les visualiser dans le planning et le diagramme de Gantt."
        />
      ) : horizon === 'gantt' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">
              Diagramme de Gantt ({filteredTasks.length} tâches)
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-500">
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-600" /> Réel
              </span>
              <span className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> En retard
              </span>
            </div>
          </div>

          <div className="min-w-[680px] space-y-3">
            {filteredTasks.map((t) => {
              const startOffsetDays = Math.max(
                0,
                Math.floor((new Date(t.start_date).getTime() - ganttBounds.minMs) / 86400000)
              );
              const durationDays = Math.max(
                1,
                Math.ceil(
                  (new Date(t.deadline).getTime() - new Date(t.start_date).getTime()) / 86400000
                ) + 1
              );
              const leftPct = (startOffsetDays / ganttBounds.spanDays) * 100;
              const widthPct = Math.max(4, (durationDays / ganttBounds.spanDays) * 100);
              const overdue = t.status !== 'termine' && t.deadline < todayStr;
              const plannedPct = getPlannedProgress(t.start_date, t.deadline);

              return (
                <div key={t.id} className="grid grid-cols-12 items-center gap-3">
                  <div className="col-span-4 truncate text-xs">
                    <p className="truncate font-semibold text-slate-900">{t.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {t.start_date} → {t.deadline} (Prévu {plannedPct}% / Réel {t.progress}%)
                    </p>
                  </div>
                  <div className="col-span-8">
                    <div className="relative h-7 rounded-lg bg-slate-100">
                      <div
                        style={{ left: `${leftPct}%`, width: `${Math.min(100 - leftPct, widthPct)}%` }}
                        className={`absolute top-1 bottom-1 flex items-center overflow-hidden rounded-md px-2 text-[10px] font-semibold text-white ${
                          overdue ? 'bg-rose-500' : 'bg-blue-600'
                        }`}
                      >
                        <span className="truncate">{t.progress}%</span>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((t) => {
            const proj = projects.find((p) => p.id === t.project_id);
            const st = TASK_STATUS_LABELS[t.status];
            const overdue = t.status !== 'termine' && t.deadline < todayStr;
            const plannedPct = getPlannedProgress(t.start_date, t.deadline);
            const assignee =
              users.find((u) => u.id === t.assigned_employee_id)?.full_name ??
              employees.find((e) => e.id === t.assigned_employee_id)?.full_name ??
              'Non assigné';

            return (
              <div
                key={t.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-500">
                      {proj?.reference}
                    </span>
                    <Badge className={st.color}>{st.label}</Badge>
                    {overdue && (
                      <Badge className="bg-rose-100 text-rose-700 border-rose-200">
                        <AlertTriangle className="h-3 w-3" /> Retard détecté
                      </Badge>
                    )}
                  </div>
                  <p className="mt-1.5 text-sm font-bold text-slate-900">{t.title}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="flex items-center gap-1">
                      <Users className="h-3.5 w-3.5" /> {assignee}
                    </span>
                    <span>
                      Période : {t.start_date} → {t.deadline}
                    </span>
                    {t.dependency_task_ids.length > 0 && (
                      <span className="flex items-center gap-1 text-blue-600">
                        <GitBranch className="h-3.5 w-3.5" /> {t.dependency_task_ids.length}{' '}
                        dépendance(s)
                      </span>
                    )}
                  </div>
                </div>

                <div className="text-right text-xs">
                  <p className="text-slate-500">Prévu : {plannedPct}%</p>
                  <p className="font-bold text-blue-700">Réel : {t.progress}%</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

