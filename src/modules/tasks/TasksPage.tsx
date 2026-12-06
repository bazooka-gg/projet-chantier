import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  CheckSquare,
  Kanban,
  Plus,
  Table as TableIcon,
} from 'lucide-react';
import { db } from '@/db/database';
import { buildNewBaseRecord, saveEntityWithSync } from '@/db/repositories';
import { TASK_PRIORITY_LABELS, TASK_STATUS_LABELS } from '@/config/constants';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { TaskDetailModal } from './TaskDetailModal';
import type { Task, TaskStatus } from '@/types/domain';

const taskSchema = z.object({
  project_id: z.string().min(1, 'Chantier requis'),
  lot_id: z.string().optional(),
  building_id: z.string().optional(),
  floor_id: z.string().optional(),
  zone_id: z.string().optional(),
  title: z.string().min(2, 'Titre requis'),
  description: z.string().optional(),
  assigned_employee_id: z.string().optional(),
  priority: z.enum(['basse', 'moyenne', 'haute', 'urgente']),
  status: z.enum(['a_faire', 'en_cours', 'en_attente', 'termine', 'bloque']),
  start_date: z.string().min(1, 'Date de début requise'),
  deadline: z.string().min(1, 'Échéance requise'),
  progress: z.coerce.number().min(0).max(100),
  is_recurring: z.boolean().optional(),
  recurrence_rule: z.string().optional(),
});

type TaskFormValues = z.infer<typeof taskSchema>;

export function TasksPage({ globalSearch }: { globalSearch: string }) {
  const { user, can, canViewProject } = useAuth();
  const [viewMode, setViewMode] = useState<'kanban' | 'table' | 'calendar'>('kanban');
  const [filterProjectId, setFilterProjectId] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [filterUserId, setFilterUserId] = useState<string>('all');
  const [onlyOverdue, setOnlyOverdue] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const lots = useLiveQuery(() => db.technical_lots.filter((l) => !l.deleted_at).toArray(), [], []);
  const buildings = useLiveQuery(() => db.buildings.filter((b) => !b.deleted_at).toArray(), [], []);
  const floors = useLiveQuery(() => db.floors.filter((f) => !f.deleted_at).toArray(), [], []);
  const zones = useLiveQuery(() => db.zones.filter((z) => !z.deleted_at).toArray(), [], []);
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);
  const tasks = useLiveQuery(() => db.tasks.filter((t) => !t.deleted_at).toArray(), [], []);

  const accessibleProjects = useMemo(
    () => projects.filter((p) => canViewProject(p.id)),
    [projects, canViewProject]
  );

  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredTasks = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    const allowedIds = new Set(accessibleProjects.map((p) => p.id));

    return tasks.filter((t) => {
      if (!allowedIds.has(t.project_id)) return false;
      if (filterProjectId !== 'all' && t.project_id !== filterProjectId) return false;
      if (filterStatus !== 'all' && t.status !== filterStatus) return false;
      if (filterUserId !== 'all' && t.assigned_employee_id !== filterUserId) return false;
      if (onlyOverdue && !(t.status !== 'termine' && t.deadline < todayStr)) return false;
      if (q && !t.title.toLowerCase().includes(q) && !t.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [
    tasks,
    accessibleProjects,
    filterProjectId,
    filterStatus,
    filterUserId,
    onlyOverdue,
    globalSearch,
    todayStr,
  ]);

  const {
    register,
    handleSubmit,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<TaskFormValues>({
    resolver: zodResolver(taskSchema),
  });

  const formProjectId = watch('project_id');
  const formIsRecurring = watch('is_recurring');

  function openCreateModal() {
    reset({
      project_id: accessibleProjects[0]?.id ?? '',
      lot_id: '',
      building_id: '',
      floor_id: '',
      zone_id: '',
      title: '',
      description: '',
      assigned_employee_id: user?.id ?? '',
      priority: 'moyenne',
      status: 'a_faire',
      start_date: todayStr,
      deadline: todayStr,
      progress: 0,
      is_recurring: false,
      recurrence_rule: 'hebdomadaire',
    });
    setCreateOpen(true);
  }

  async function onSubmit(values: TaskFormValues) {
    const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
    const newTask: Task = {
      ...buildNewBaseRecord(actor.userId),
      project_id: values.project_id,
      lot_id: values.lot_id || null,
      building_id: values.building_id || null,
      floor_id: values.floor_id || null,
      zone_id: values.zone_id || null,
      title: values.title,
      description: values.description ?? '',
      assigned_employee_id: values.assigned_employee_id || null,
      assigned_team_id: null,
      priority: values.priority,
      status: values.status,
      start_date: values.start_date,
      deadline: values.deadline,
      completion_date: values.status === 'termine' ? todayStr : null,
      progress: values.status === 'termine' ? 100 : values.progress,
      is_recurring: Boolean(values.is_recurring),
      recurrence_rule: values.is_recurring ? values.recurrence_rule || 'hebdomadaire' : null,
      dependency_task_ids: [],
      validated_at: null,
      validated_by: null,
    };

    await saveEntityWithSync(
      db.tasks,
      'tasks',
      'create',
      newTask,
      actor,
      `Création de la tâche "${newTask.title}"`,
      newTask.project_id
    );
    setCreateOpen(false);
  }

  const activeTask = activeTaskId ? tasks.find((t) => t.id === activeTaskId) ?? null : null;

  // Calendar month cells for current month
  const calendarDays = useMemo(() => {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    return Array.from({ length: daysInMonth }, (_, idx) => {
      const dayNum = idx + 1;
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(dayNum).padStart(2, '0')}`;
      return {
        dayNum,
        dateStr,
        items: filteredTasks.filter((t) => t.deadline === dateStr),
      };
    });
  }, [filteredTasks]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Travaux et tâches</h1>
          <p className="text-sm text-slate-500">
            Suivi terrain par chantier, lot technique, bâtiment et zone
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1">
            <button
              type="button"
              onClick={() => setViewMode('kanban')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'kanban' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <Kanban className="h-3.5 w-3.5" /> Kanban
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'table' ? 'bg-navy-900 text-white' : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <TableIcon className="h-3.5 w-3.5" /> Tableau
            </button>
            <button
              type="button"
              onClick={() => setViewMode('calendar')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold ${
                viewMode === 'calendar'
                  ? 'bg-navy-900 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              <CalendarIcon className="h-3.5 w-3.5" /> Calendrier
            </button>
          </div>

          {can('tasks', 'create') && accessibleProjects.length > 0 && (
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
            >
              <Plus className="h-4 w-4" /> Nouvelle tâche
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-4">
        <select
          value={filterProjectId}
          onChange={(e) => setFilterProjectId(e.target.value)}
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
          value={filterStatus}
          onChange={(e) => setFilterStatus(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="all">Tous les statuts</option>
          {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((st) => (
            <option key={st} value={st}>
              {TASK_STATUS_LABELS[st].label}
            </option>
          ))}
        </select>

        <select
          value={filterUserId}
          onChange={(e) => setFilterUserId(e.target.value)}
          className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
        >
          <option value="all">Tous les intervenants</option>
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.full_name}
            </option>
          ))}
        </select>

        <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700">
          <input
            type="checkbox"
            checked={onlyOverdue}
            onChange={(e) => setOnlyOverdue(e.target.checked)}
            className="h-4 w-4 accent-rose-600"
          />
          <span>En retard uniquement</span>
        </label>
      </div>

      {/* Content */}
      {accessibleProjects.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="Créez d’abord un chantier"
          description="Les tâches sont rattachées à un chantier et à ses lots techniques."
        />
      ) : filteredTasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="Aucune tâche trouvée"
          description="Créez une tâche ou ajustez vos filtres."
          action={
            can('tasks', 'create') ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Créer une tâche
              </button>
            ) : undefined
          }
        />
      ) : viewMode === 'kanban' ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 xl:grid-cols-5">
          {(Object.keys(TASK_STATUS_LABELS) as TaskStatus[]).map((statusKey) => {
            const colTasks = filteredTasks.filter((t) => t.status === statusKey);
            const meta = TASK_STATUS_LABELS[statusKey];
            return (
              <div
                key={statusKey}
                className="flex flex-col rounded-xl border border-slate-200 bg-slate-100/70 p-3"
              >
                <div className="mb-3 flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className={`h-2.5 w-2.5 rounded-full ${meta.dot}`} />
                    <h3 className="text-xs font-bold uppercase tracking-wide text-slate-700">
                      {meta.label}
                    </h3>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-slate-600">
                    {colTasks.length}
                  </span>
                </div>

                <div className="space-y-2.5">
                  {colTasks.map((t) => {
                    const proj = projects.find((p) => p.id === t.project_id);
                    const lot = lots.find((l) => l.id === t.lot_id);
                    const overdue = t.status !== 'termine' && t.deadline < todayStr;
                    const pr = TASK_PRIORITY_LABELS[t.priority];

                    return (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setActiveTaskId(t.id)}
                        className="w-full rounded-lg border border-slate-200 bg-white p-3 text-left shadow-2xs transition hover:border-blue-400"
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-mono text-[11px] font-semibold text-slate-500">
                            {proj?.reference}
                          </span>
                          <Badge className={pr.color}>{pr.label}</Badge>
                        </div>
                        <p className="mt-1.5 text-sm font-semibold text-slate-900">{t.title}</p>
                        {lot && <p className="mt-0.5 text-[11px] text-blue-700">{lot.name}</p>}
                        <div className="mt-3 flex items-center justify-between text-[11px]">
                          <span
                            className={`flex items-center gap-1 ${
                              overdue ? 'font-semibold text-rose-600' : 'text-slate-500'
                            }`}
                          >
                            {overdue && <AlertTriangle className="h-3 w-3" />}
                            {t.deadline}
                          </span>
                          <span className="font-semibold text-slate-700">{t.progress}%</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500">
              <tr>
                <th className="px-4 py-3">Tâche</th>
                <th className="px-4 py-3">Chantier / Lot</th>
                <th className="px-4 py-3">Statut</th>
                <th className="px-4 py-3">Priorité</th>
                <th className="px-4 py-3">Échéance</th>
                <th className="px-4 py-3">Avancement</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredTasks.map((t) => {
                const proj = projects.find((p) => p.id === t.project_id);
                const lot = lots.find((l) => l.id === t.lot_id);
                const st = TASK_STATUS_LABELS[t.status];
                const pr = TASK_PRIORITY_LABELS[t.priority];
                const overdue = t.status !== 'termine' && t.deadline < todayStr;
                return (
                  <tr
                    key={t.id}
                    onClick={() => setActiveTaskId(t.id)}
                    className="cursor-pointer hover:bg-slate-50"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">{t.title}</td>
                    <td className="px-4 py-3 text-xs text-slate-600">
                      <p className="font-semibold text-slate-800">{proj?.reference}</p>
                      {lot && <p>{lot.name}</p>}
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={st.color}>{st.label}</Badge>
                    </td>
                    <td className="px-4 py-3">
                      <Badge className={pr.color}>{pr.label}</Badge>
                    </td>
                    <td
                      className={`px-4 py-3 text-xs ${
                        overdue ? 'font-semibold text-rose-600' : 'text-slate-600'
                      }`}
                    >
                      {t.deadline}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full bg-blue-600"
                            style={{ width: `${t.progress}%` }}
                          />
                        </div>
                        <span className="text-xs font-semibold text-slate-700">{t.progress}%</span>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white p-4">
          <h2 className="mb-3 text-sm font-semibold text-slate-800">
            Calendrier des échéances —{' '}
            {new Date().toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })}
          </h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
            {calendarDays.map((day) => (
              <div
                key={day.dateStr}
                className={`min-h-24 rounded-lg border p-2 ${
                  day.dateStr === todayStr ? 'border-blue-500 bg-blue-50/40' : 'border-slate-200'
                }`}
              >
                <p className="text-xs font-bold text-slate-700">{day.dayNum}</p>
                <div className="mt-1 space-y-1">
                  {day.items.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTaskId(item.id)}
                      className="block w-full truncate rounded bg-blue-600 px-1.5 py-0.5 text-left text-[10px] font-medium text-white hover:bg-blue-700"
                    >
                      {item.title}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Nouvelle tâche"
        subtitle="Enregistrement immédiat dans IndexedDB et mise en file de synchronisation"
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Chantier</label>
              <select
                {...register('project_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {accessibleProjects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.reference} — {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Lot technique
              </label>
              <select
                {...register('lot_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Optionnel --</option>
                {lots
                  .filter((l) => l.project_id === formProjectId)
                  .map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Bâtiment</label>
              <select
                {...register('building_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">--</option>
                {buildings
                  .filter((b) => b.project_id === formProjectId)
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Niveau</label>
              <select
                {...register('floor_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">--</option>
                {floors
                  .filter((f) => f.project_id === formProjectId)
                  .map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Zone</label>
              <select
                {...register('zone_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">--</option>
                {zones
                  .filter((z) => z.project_id === formProjectId)
                  .map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Titre de la tâche
            </label>
            <input
              {...register('title')}
              placeholder="Ex: Pose des volets de désenfumage R+2"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.title && <p className="mt-1 text-xs text-rose-600">{errors.title.message}</p>}
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={2}
              {...register('description')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Assigné à</label>
              <select
                {...register('assigned_employee_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">Non assigné</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Priorité</label>
              <select
                {...register('priority')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(TASK_PRIORITY_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Statut</label>
              <select
                {...register('status')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {Object.entries(TASK_STATUS_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Date de début
              </label>
              <input
                type="date"
                {...register('start_date')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Échéance</label>
              <input
                type="date"
                {...register('deadline')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
              <input type="checkbox" {...register('is_recurring')} className="h-4 w-4" />
              Tâche récurrente
            </label>
            {formIsRecurring && (
              <select
                {...register('recurrence_rule')}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
              >
                <option value="quotidienne">Quotidienne</option>
                <option value="hebdomadaire">Hebdomadaire</option>
                <option value="mensuelle">Mensuelle</option>
              </select>
            )}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              Créer la tâche
            </button>
          </div>
        </form>
      </Modal>

      <TaskDetailModal task={activeTask} onClose={() => setActiveTaskId(null)} />
    </div>
  );
}

