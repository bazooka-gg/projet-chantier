import React, { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Building2,
  CheckSquare,
  Layers,
  MapPin,
  Plus,
  Wrench,
} from 'lucide-react';
import { db } from '@/db/database';
import {
  buildNewBaseRecord,
  createBuilding,
  createFloor,
  createZone,
  saveEntityWithSync,
} from '@/db/repositories';
import { PROJECT_STATUS_LABELS, TASK_STATUS_LABELS } from '@/config/constants';
import { useAuth } from '@/context/AuthContext';
import { Badge } from '@/components/ui/Badge';
import type { ModuleKey, Project, TechnicalLot } from '@/types/domain';

type WorkspaceTab =
  | 'lots'
  | 'buildings'
  | 'floors'
  | 'zones'
  | 'teams'
  | 'tasks'
  | 'deliveries'
  | 'inventory'
  | 'documents'
  | 'inspections'
  | 'reservations'
  | 'reports';

const WORKSPACE_TABS: Array<{ key: WorkspaceTab; label: string }> = [
  { key: 'lots', label: 'Lots techniques' },
  { key: 'buildings', label: 'Bâtiments' },
  { key: 'floors', label: 'Niveaux' },
  { key: 'zones', label: 'Zones & locaux' },
  { key: 'teams', label: 'Équipes' },
  { key: 'tasks', label: 'Tâches' },
  { key: 'deliveries', label: 'Livraisons' },
  { key: 'inventory', label: 'Stock' },
  { key: 'documents', label: 'Documents' },
  { key: 'inspections', label: 'Contrôles qualité' },
  { key: 'reservations', label: 'Réserves' },
  { key: 'reports', label: 'Rapports' },
];

export function ProjectWorkspace({
  project,
  onBack,
  onNavigateModule,
}: {
  project: Project;
  onBack: () => void;
  onNavigateModule: (module: ModuleKey) => void;
}) {
  const { user, can } = useAuth();
  const [tab, setTab] = useState<WorkspaceTab>('lots');

  const lots = useLiveQuery(
    () =>
      db.technical_lots
        .where('project_id')
        .equals(project.id)
        .filter((l) => !l.deleted_at)
        .sortBy('order'),
    [project.id],
    []
  );
  const buildings = useLiveQuery(
    () =>
      db.buildings
        .where('project_id')
        .equals(project.id)
        .filter((b) => !b.deleted_at)
        .toArray(),
    [project.id],
    []
  );
  const floors = useLiveQuery(
    () =>
      db.floors
        .where('project_id')
        .equals(project.id)
        .filter((f) => !f.deleted_at)
        .sortBy('level_number'),
    [project.id],
    []
  );
  const zones = useLiveQuery(
    () =>
      db.zones
        .where('project_id')
        .equals(project.id)
        .filter((z) => !z.deleted_at)
        .toArray(),
    [project.id],
    []
  );
  const projectTasks = useLiveQuery(
    () =>
      db.tasks
        .where('project_id')
        .equals(project.id)
        .filter((t) => !t.deleted_at)
        .toArray(),
    [project.id],
    []
  );

  // Forms state
  const [lotName, setLotName] = useState('');
  const [lotCode, setLotCode] = useState('');

  const [bldgName, setBldgName] = useState('');
  const [bldgCode, setBldgCode] = useState('');

  const [floorBuildingId, setFloorBuildingId] = useState('');
  const [floorName, setFloorName] = useState('');
  const [floorLevel, setFloorLevel] = useState('0');

  const [zoneFloorId, setZoneFloorId] = useState('');
  const [zoneName, setZoneName] = useState('');
  const [zoneCode, setZoneCode] = useState('');
  const [zoneType, setZoneType] = useState('Local technique');

  const canEditProject = can('projects', 'update');
  const actor = { userId: user?.id ?? 'system', userName: user?.full_name ?? 'Système' };

  async function handleAddLot(e: React.FormEvent) {
    e.preventDefault();
    if (!lotName.trim() || !lotCode.trim()) return;
    const newLot: TechnicalLot = {
      ...buildNewBaseRecord(actor.userId),
      project_id: project.id,
      name: lotName.trim(),
      code: lotCode.trim().toUpperCase(),
      is_custom: true,
      order: lots.length + 1,
    };
    await saveEntityWithSync(
      db.technical_lots,
      'technical_lots',
      'create',
      newLot,
      actor,
      `Ajout du lot personnalisé "${newLot.name}"`,
      project.id
    );
    setLotName('');
    setLotCode('');
  }

  async function handleAddBuilding(e: React.FormEvent) {
    e.preventDefault();
    if (!bldgName.trim() || !bldgCode.trim()) return;
    await createBuilding(project.id, bldgName.trim(), bldgCode.trim().toUpperCase(), actor);
    setBldgName('');
    setBldgCode('');
  }

  async function handleAddFloor(e: React.FormEvent) {
    e.preventDefault();
    const targetBuildingId = floorBuildingId || buildings[0]?.id;
    if (!targetBuildingId || !floorName.trim()) return;
    await createFloor(
      project.id,
      targetBuildingId,
      floorName.trim(),
      Number(floorLevel) || 0,
      actor
    );
    setFloorName('');
  }

  async function handleAddZone(e: React.FormEvent) {
    e.preventDefault();
    const targetFloorId = zoneFloorId || floors[0]?.id;
    const targetFloor = floors.find((f) => f.id === targetFloorId);
    if (!targetFloor || !zoneName.trim() || !zoneCode.trim()) return;
    await createZone(
      project.id,
      targetFloor.building_id,
      targetFloor.id,
      zoneName.trim(),
      zoneCode.trim().toUpperCase(),
      zoneType,
      actor
    );
    setZoneName('');
    setZoneCode('');
  }

  const statusMeta = PROJECT_STATUS_LABELS[project.status];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <button
          type="button"
          onClick={onBack}
          className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 hover:text-blue-700"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour à la liste des chantiers
        </button>

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700">
                {project.reference}
              </span>
              <Badge className={statusMeta.color}>{statusMeta.label}</Badge>
            </div>
            <h1 className="mt-2 text-2xl font-bold text-slate-900">{project.name}</h1>
            <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-500">
              <MapPin className="h-4 w-4 text-slate-400" />
              {project.address} — Client : <span className="font-medium text-slate-700">{project.client}</span>
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs sm:text-right">
            <div>
              <p className="text-slate-400">Début</p>
              <p className="font-semibold text-slate-800">{project.start_date}</p>
            </div>
            <div>
              <p className="text-slate-400">Fin prévue</p>
              <p className="font-semibold text-slate-800">{project.expected_end_date}</p>
            </div>
          </div>
        </div>
      </div>

      {/* 12-section Workspace Tabs */}
      <div className="flex gap-1.5 overflow-x-auto border-b border-slate-200 pb-2">
        {WORKSPACE_TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`shrink-0 rounded-lg px-3 py-2 text-xs font-semibold transition ${
              tab === t.key
                ? 'bg-navy-900 text-white'
                : 'bg-white text-slate-600 hover:bg-slate-100'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      {tab === 'lots' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Wrench className="h-4 w-4 text-blue-600" />
              Lots techniques ({lots.length})
            </h2>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {lots.map((lot) => (
                <div
                  key={lot.id}
                  className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-800">{lot.name}</p>
                    <p className="font-mono text-[11px] text-slate-500">{lot.code}</p>
                  </div>
                  <Badge className="bg-white text-slate-600 border-slate-200">
                    {lot.is_custom ? 'Personnalisé' : 'Standard'}
                  </Badge>
                </div>
              ))}
            </div>
          </div>

          {canEditProject && (
            <form
              onSubmit={handleAddLot}
              className="h-fit rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">Ajouter un lot personnalisé</h3>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Nom du lot</label>
                <input
                  type="text"
                  required
                  value={lotName}
                  onChange={(e) => setLotName(e.target.value)}
                  placeholder="Ex: GTC / GTB"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">Code</label>
                <input
                  type="text"
                  required
                  value={lotCode}
                  onChange={(e) => setLotCode(e.target.value)}
                  placeholder="Ex: GTC"
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase focus:border-blue-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Ajouter le lot
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'buildings' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Building2 className="h-4 w-4 text-blue-600" />
              Bâtiments ({buildings.length})
            </h2>
            {buildings.length === 0 ? (
              <p className="text-sm text-slate-500">Aucun bâtiment défini pour ce chantier.</p>
            ) : (
              <div className="space-y-2">
                {buildings.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                  >
                    <span className="font-medium text-slate-900">{b.name}</span>
                    <span className="font-mono text-xs text-slate-500">{b.code}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
          {canEditProject && (
            <form
              onSubmit={handleAddBuilding}
              className="h-fit rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">Nouveau bâtiment</h3>
              <input
                type="text"
                required
                value={bldgName}
                onChange={(e) => setBldgName(e.target.value)}
                placeholder="Nom (ex: Bâtiment A)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={bldgCode}
                onChange={(e) => setBldgCode(e.target.value)}
                placeholder="Code (ex: BAT-A)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
              <button
                type="submit"
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700"
              >
                <Plus className="h-4 w-4" /> Ajouter
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'floors' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <h2 className="mb-4 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Layers className="h-4 w-4 text-blue-600" />
              Niveaux et étages ({floors.length})
            </h2>
            {floors.length === 0 ? (
              <p className="text-sm text-slate-500">
                Ajoutez d’abord un bâtiment puis créez vos niveaux (Sous-sol, RDC, R+1...).
              </p>
            ) : (
              <div className="space-y-2">
                {floors.map((f) => {
                  const b = buildings.find((x) => x.id === f.building_id);
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{f.name}</p>
                        <p className="text-xs text-slate-500">{b?.name ?? 'Bâtiment'}</p>
                      </div>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                        Niveau {f.level_number}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {canEditProject && (
            <form
              onSubmit={handleAddFloor}
              className="h-fit rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">Nouveau niveau</h3>
              <select
                required
                value={floorBuildingId || buildings[0]?.id || ''}
                onChange={(e) => setFloorBuildingId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {buildings.length === 0 && <option value="">Aucun bâtiment disponible</option>}
                {buildings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={floorName}
                onChange={(e) => setFloorName(e.target.value)}
                placeholder="Ex: Rez-de-chaussée, R+1..."
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="number"
                required
                value={floorLevel}
                onChange={(e) => setFloorLevel(e.target.value)}
                placeholder="Numéro de niveau (ex: 0, 1, -1)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={buildings.length === 0}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> Ajouter le niveau
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'zones' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
            <h2 className="mb-4 text-base font-semibold text-slate-900">
              Zones et locaux ({zones.length})
            </h2>
            {zones.length === 0 ? (
              <p className="text-sm text-slate-500">Aucune zone définie.</p>
            ) : (
              <div className="space-y-2">
                {zones.map((z) => {
                  const f = floors.find((x) => x.id === z.floor_id);
                  return (
                    <div
                      key={z.id}
                      className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                    >
                      <div>
                        <p className="font-medium text-slate-900">{z.name}</p>
                        <p className="text-xs text-slate-500">
                          {f?.name ?? 'Niveau'} • {z.zone_type}
                        </p>
                      </div>
                      <span className="font-mono text-xs text-slate-500">{z.code}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          {canEditProject && (
            <form
              onSubmit={handleAddZone}
              className="h-fit rounded-xl border border-slate-200 bg-white p-5 space-y-3"
            >
              <h3 className="text-sm font-semibold text-slate-900">Nouvelle zone / local</h3>
              <select
                required
                value={zoneFloorId || floors[0]?.id || ''}
                onChange={(e) => setZoneFloorId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {floors.length === 0 && <option value="">Aucun niveau disponible</option>}
                {floors.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
              <input
                type="text"
                required
                value={zoneName}
                onChange={(e) => setZoneName(e.target.value)}
                placeholder="Nom (ex: Local TGBT)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                value={zoneCode}
                onChange={(e) => setZoneCode(e.target.value)}
                placeholder="Code (ex: Z-TGBT)"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm uppercase"
              />
              <input
                type="text"
                value={zoneType}
                onChange={(e) => setZoneType(e.target.value)}
                placeholder="Type de zone"
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                disabled={floors.length === 0}
                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" /> Ajouter la zone
              </button>
            </form>
          )}
        </div>
      )}

      {tab === 'tasks' && (
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-base font-semibold text-slate-900">
              <CheckSquare className="h-4 w-4 text-blue-600" />
              Tâches du chantier ({projectTasks.length})
            </h2>
            <button
              type="button"
              onClick={() => onNavigateModule('tasks')}
              className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700"
            >
              Ouvrir le module Tâches
            </button>
          </div>
          {projectTasks.length === 0 ? (
            <p className="text-sm text-slate-500">Aucune tâche créée pour ce chantier.</p>
          ) : (
            <div className="divide-y divide-slate-100">
              {projectTasks.map((t) => {
                const st = TASK_STATUS_LABELS[t.status];
                return (
                  <div key={t.id} className="flex items-center justify-between py-3">
                    <div>
                      <p className="text-sm font-medium text-slate-900">{t.title}</p>
                      <p className="text-xs text-slate-500">
                        Échéance : {t.deadline} • Avancement : {t.progress}%
                      </p>
                    </div>
                    <Badge className={st.color}>{st.label}</Badge>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {['teams', 'deliveries', 'inventory', 'documents', 'inspections', 'reservations', 'reports'].includes(
        tab
      ) && (
        <ProjectCrossModuleSummary
          projectId={project.id}
          tab={tab}
          onOpenModule={() => onNavigateModule(tab as ModuleKey)}
        />
      )}
    </div>
  );
}

function ProjectCrossModuleSummary({
  projectId,
  tab,
  onOpenModule,
}: {
  projectId: string;
  tab: WorkspaceTab;
  onOpenModule: () => void;
}) {
  const deliveries = useLiveQuery(
    () => db.delivery_notes.where('project_id').equals(projectId).filter((d) => !d.deleted_at).toArray(),
    [projectId],
    []
  );
  const documents = useLiveQuery(
    () => db.documents.where('project_id').equals(projectId).filter((d) => !d.deleted_at).toArray(),
    [projectId],
    []
  );
  const inspections = useLiveQuery(
    () => db.inspections.where('project_id').equals(projectId).filter((i) => !i.deleted_at).toArray(),
    [projectId],
    []
  );
  const reservations = useLiveQuery(
    () => db.reservations.where('project_id').equals(projectId).filter((r) => !r.deleted_at).toArray(),
    [projectId],
    []
  );
  const reports = useLiveQuery(
    () => db.daily_reports.where('project_id').equals(projectId).filter((r) => !r.deleted_at).toArray(),
    [projectId],
    []
  );
  const teams = useLiveQuery(
    () => db.teams.where('project_id').equals(projectId).filter((t) => !t.deleted_at).toArray(),
    [projectId],
    []
  );
  const locations = useLiveQuery(
    () => db.inventory_locations.where('project_id').equals(projectId).filter((l) => !l.deleted_at).toArray(),
    [projectId],
    []
  );

  const countMap: Record<string, number> = {
    teams: teams.length,
    deliveries: deliveries.length,
    inventory: locations.length,
    documents: documents.length,
    inspections: inspections.length,
    reservations: reservations.length,
    reports: reports.length,
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {WORKSPACE_TABS.find((t) => t.key === tab)?.label} ({countMap[tab] ?? 0})
          </h3>
          <p className="text-xs text-slate-500">
            Données synchronisées localement pour ce chantier.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenModule}
          className="rounded-lg bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
        >
          Ouvrir le module complet →
        </button>
      </div>
    </div>
  );
}

