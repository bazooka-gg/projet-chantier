import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Building2, Calendar, MapPin, Pencil, Plus } from 'lucide-react';
import { db } from '@/db/database';
import { createProjectWithDefaultLots, saveEntityWithSync } from '@/db/repositories';
import { PROJECT_STATUS_LABELS } from '@/config/constants';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { Modal } from '@/components/ui/Modal';
import { ProjectWorkspace } from './ProjectWorkspace';
import type { ModuleKey, Project, ProjectStatus } from '@/types/domain';

const projectSchema = z.object({
  reference: z.string().min(2, 'Référence requise'),
  name: z.string().min(2, 'Nom du chantier requis'),
  client: z.string().min(2, 'Client requis'),
  address: z.string().min(3, 'Adresse requise'),
  project_manager_id: z.string().min(1, 'Conducteur de travaux requis'),
  site_manager_id: z.string().min(1, 'Chef de chantier requis'),
  start_date: z.string().min(1, 'Date de début requise'),
  expected_end_date: z.string().min(1, 'Date de fin prévue requise'),
  status: z.enum(['preparation', 'en_cours', 'suspendu', 'termine', 'archive']),
  description: z.string().optional(),
});

type ProjectFormValues = z.infer<typeof projectSchema>;

export function ProjectsPage({
  globalSearch,
  onNavigateModule,
}: {
  globalSearch: string;
  onNavigateModule: (module: ModuleKey) => void;
}) {
  const { user, can, canViewProject } = useAuth();
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<Project | null>(null);

  const projects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const users = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);

  const filteredProjects = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return projects.filter((p) => {
      if (!canViewProject(p.id)) return false;
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !p.reference.toLowerCase().includes(q) &&
        !p.client.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [projects, canViewProject, statusFilter, globalSearch]);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
  });

  function openCreateModal() {
    setEditingProject(null);
    const today = new Date().toISOString().slice(0, 10);
    reset({
      reference: `CH-${new Date().getFullYear()}-${String(projects.length + 1).padStart(3, '0')}`,
      name: '',
      client: '',
      address: '',
      project_manager_id: user?.id ?? users[0]?.id ?? '',
      site_manager_id: user?.id ?? users[0]?.id ?? '',
      start_date: today,
      expected_end_date: today,
      status: 'preparation',
      description: '',
    });
    setModalOpen(true);
  }

  function openEditModal(project: Project) {
    setEditingProject(project);
    reset({
      reference: project.reference,
      name: project.name,
      client: project.client,
      address: project.address,
      project_manager_id: project.project_manager_id,
      site_manager_id: project.site_manager_id,
      start_date: project.start_date,
      expected_end_date: project.expected_end_date,
      status: project.status,
      description: project.description,
    });
    setModalOpen(true);
  }

  async function onSubmit(values: ProjectFormValues) {
    const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };
    if (editingProject) {
      const updated: Project = {
        ...editingProject,
        ...values,
        description: values.description ?? '',
        actual_end_date:
          values.status === 'termine' && !editingProject.actual_end_date
            ? new Date().toISOString().slice(0, 10)
            : editingProject.actual_end_date,
      };
      await saveEntityWithSync(
        db.projects,
        'projects',
        'update',
        updated,
        actor,
        `Mise à jour du chantier "${updated.name}"`,
        updated.id
      );
    } else {
      await createProjectWithDefaultLots(
        {
          ...values,
          description: values.description ?? '',
          actual_end_date: null,
        },
        actor
      );
    }
    setModalOpen(false);
  }

  const activeProject = selectedProjectId
    ? projects.find((p) => p.id === selectedProjectId) ?? null
    : null;

  if (activeProject) {
    return (
      <ProjectWorkspace
        project={activeProject}
        onBack={() => setSelectedProjectId(null)}
        onNavigateModule={onNavigateModule}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Chantiers</h1>
          <p className="text-sm text-slate-500">
            Gestion des chantiers, lots techniques, bâtiments, niveaux et zones
          </p>
        </div>

        {can('projects', 'create') && (
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Nouveau chantier
          </button>
        )}
      </div>

      {/* Status Filter Pills */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('all')}
          className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
            statusFilter === 'all'
              ? 'bg-navy-900 text-white'
              : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
          }`}
        >
          Tous ({projects.length})
        </button>
        {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((st) => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              statusFilter === st
                ? 'bg-navy-900 text-white'
                : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            {PROJECT_STATUS_LABELS[st].label}
          </button>
        ))}
      </div>

      {/* Projects Grid */}
      {filteredProjects.length === 0 ? (
        <EmptyState
          icon={Building2}
          title="Aucun chantier enregistré"
          description="Créez votre premier chantier pour initialiser ses lots techniques, bâtiments, zones et tâches."
          action={
            can('projects', 'create') ? (
              <button
                type="button"
                onClick={openCreateModal}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" />
                Créer un chantier
              </button>
            ) : undefined
          }
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filteredProjects.map((project) => {
            const st = PROJECT_STATUS_LABELS[project.status];
            return (
              <div
                key={project.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5 transition hover:border-blue-300 hover:shadow-sm"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                      {project.reference}
                    </span>
                    <Badge className={st.color}>{st.label}</Badge>
                  </div>
                  <h3 className="mt-3 text-base font-bold text-slate-900">{project.name}</h3>
                  <p className="mt-0.5 text-xs font-medium text-slate-600">
                    Client : {project.client}
                  </p>
                  <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    <span className="truncate">{project.address}</span>
                  </p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-slate-500">
                    <Calendar className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    {project.start_date} → {project.expected_end_date}
                  </p>
                </div>

                <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setSelectedProjectId(project.id)}
                    className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                  >
                    Ouvrir l’espace chantier →
                  </button>
                  {can('projects', 'update') && (
                    <button
                      type="button"
                      onClick={() => openEditModal(project)}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      title="Modifier le chantier"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingProject ? 'Modifier le chantier' : 'Nouveau chantier'}
        subtitle={
          editingProject
            ? editingProject.reference
            : 'Les 8 lots techniques standards seront initialisés automatiquement.'
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Référence unique
              </label>
              <input
                {...register('reference')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.reference && (
                <p className="mt-1 text-xs text-rose-600">{errors.reference.message}</p>
              )}
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Statut</label>
              <select
                {...register('status')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {(Object.keys(PROJECT_STATUS_LABELS) as ProjectStatus[]).map((st) => (
                  <option key={st} value={st}>
                    {PROJECT_STATUS_LABELS[st].label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">
              Nom du chantier
            </label>
            <input
              {...register('name')}
              placeholder="Ex: Centre Hospitalier Régional — Extension Nord"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
            {errors.name && <p className="mt-1 text-xs text-rose-600">{errors.name.message}</p>}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Client</label>
              <input
                {...register('client')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.client && (
                <p className="mt-1 text-xs text-rose-600">{errors.client.message}</p>
              )}
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">Adresse</label>
              <input
                {...register('address')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              {errors.address && (
                <p className="mt-1 text-xs text-rose-600">{errors.address.message}</p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Conducteur de travaux
              </label>
              <select
                {...register('project_manager_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Chef de chantier
              </label>
              <select
                {...register('site_manager_id')}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.full_name}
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
              <label className="mb-1 block text-xs font-semibold text-slate-700">
                Fin prévue
              </label>
              <input
                type="date"
                {...register('expected_end_date')}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-semibold text-slate-700">Description</label>
            <textarea
              rows={3}
              {...register('description')}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
            >
              {editingProject ? 'Enregistrer' : 'Créer le chantier'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

