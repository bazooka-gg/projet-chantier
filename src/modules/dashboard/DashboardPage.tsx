import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Activity,
  AlertCircle,
  AlertTriangle,
  Bell,
  Building2,
  CheckCircle2,
  Clock,
  RefreshCw,
  Truck,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { db } from '@/db/database';
import { useAuth } from '@/context/AuthContext';
import { useSync } from '@/context/SyncContext';
import { TASK_STATUS_LABELS } from '@/config/constants';
import type { ModuleKey } from '@/types/domain';

interface DashboardPageProps {
  globalSearch: string;
  onNavigate: (module: ModuleKey) => void;
}

export function DashboardPage({ globalSearch, onNavigate }: DashboardPageProps) {
  const { user, canViewProject } = useAuth();
  const { isOnline, isSyncing, pendingCount, failedCount, conflictCount, lastSyncAt, triggerSync } =
    useSync();

  const [selectedProjectId, setSelectedProjectId] = useState<string>('all');
  const [selectedUserId, setSelectedUserId] = useState<string>('all');
  const [selectedDate, setSelectedDate] = useState<string>('');

  const allProjects = useLiveQuery(() => db.projects.filter((p) => !p.deleted_at).toArray(), [], []);
  const allTasks = useLiveQuery(() => db.tasks.filter((t) => !t.deleted_at).toArray(), [], []);
  const allDeliveries = useLiveQuery(
    () => db.delivery_notes.filter((d) => !d.deleted_at).toArray(),
    [],
    []
  );
  const allReservations = useLiveQuery(
    () => db.reservations.filter((r) => !r.deleted_at).toArray(),
    [],
    []
  );
  const allUsers = useLiveQuery(() => db.users.filter((u) => !u.deleted_at).toArray(), [], []);
  const recentLogs = useLiveQuery(
    () => db.activity_logs.orderBy('timestamp').reverse().limit(12).toArray(),
    [],
    []
  );
  const recentNotifications = useLiveQuery(
    () => db.notifications.filter((n) => !n.deleted_at).reverse().limit(6).toArray(),
    [],
    []
  );

  const visibleProjects = useMemo(() => {
    const q = globalSearch.trim().toLowerCase();
    return allProjects.filter((p) => {
      if (!canViewProject(p.id)) return false;
      if (selectedUserId !== 'all' && p.project_manager_id !== selectedUserId && p.site_manager_id !== selectedUserId) {
        return false;
      }
      if (q && !p.name.toLowerCase().includes(q) && !p.reference.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allProjects, canViewProject, selectedUserId, globalSearch]);

  const filteredProjects = useMemo(() => {
    if (selectedProjectId === 'all') return visibleProjects;
    return visibleProjects.filter((p) => p.id === selectedProjectId);
  }, [visibleProjects, selectedProjectId]);

  const todayStr = new Date().toISOString().slice(0, 10);

  const filteredTasks = useMemo(() => {
    const allowedIds = new Set(filteredProjects.map((p) => p.id));
    return allTasks.filter((t) => {
      if (!allowedIds.has(t.project_id)) return false;
      if (selectedUserId !== 'all' && t.assigned_employee_id !== selectedUserId) return false;
      if (selectedDate && t.deadline !== selectedDate && t.start_date !== selectedDate) return false;
      return true;
    });
  }, [allTasks, filteredProjects, selectedUserId, selectedDate]);

  const kpis = useMemo(() => {
    const totalProjects = filteredProjects.length;
    const activeProjects = filteredProjects.filter((p) => p.status === 'en_cours').length;
    const completedProjects = filteredProjects.filter((p) => p.status === 'termine').length;
    const delayedProjects = filteredProjects.filter(
      (p) => p.status === 'en_cours' && p.expected_end_date && p.expected_end_date < todayStr
    ).length;

    const tasksTodo = filteredTasks.filter((t) => t.status === 'a_faire').length;
    const tasksInProgress = filteredTasks.filter((t) => t.status === 'en_cours').length;
    const overdueTasks = filteredTasks.filter(
      (t) => t.status !== 'termine' && t.deadline && t.deadline < todayStr
    ).length;

    const allowedIds = new Set(filteredProjects.map((p) => p.id));
    const deliveriesToday = allDeliveries.filter(
      (d) => allowedIds.has(d.project_id) && d.delivery_date === todayStr
    ).length;
    const pendingValidations = allDeliveries.filter(
      (d) =>
        allowedIds.has(d.project_id) &&
        (d.status === 'en_attente_reception' ||
          d.status === 'recu_partiellement' ||
          d.status === 'recu_completement')
    ).length;
    const openReservations = allReservations.filter(
      (r) => allowedIds.has(r.project_id) && (r.status === 'ouverte' || r.status === 'en_cours')
    ).length;

    return {
      totalProjects,
      activeProjects,
      completedProjects,
      delayedProjects,
      tasksTodo,
      tasksInProgress,
      overdueTasks,
      deliveriesToday,
      pendingValidations,
      openReservations,
    };
  }, [filteredProjects, filteredTasks, allDeliveries, allReservations, todayStr]);

  const chartData = useMemo(() => {
    return (Object.keys(TASK_STATUS_LABELS) as Array<keyof typeof TASK_STATUS_LABELS>).map(
      (statusKey) => ({
        name: TASK_STATUS_LABELS[statusKey].label,
        total: filteredTasks.filter((t) => t.status === statusKey).length,
      })
    );
  }, [filteredTasks]);

  return (
    <div className="space-y-6">
      {/* Header & Sync Banner */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">Tableau de bord</h1>
          <p className="text-sm text-slate-500">
            Vue d’ensemble opérationnelle de vos chantiers — Connecté en tant que{' '}
            <span className="font-medium text-slate-700">{user?.full_name}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium ${
              isOnline
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-amber-200 bg-amber-50 text-amber-800'
            }`}
          >
            <span
              className={`h-2 w-2 rounded-full ${isOnline ? 'bg-emerald-500' : 'bg-amber-500'}`}
            />
            <span>{isOnline ? 'En ligne' : 'Hors ligne'}</span>
            <span className="text-slate-400">|</span>
            <span>{pendingCount} en attente</span>
            {(failedCount > 0 || conflictCount > 0) && (
              <span className="font-semibold text-rose-700">
                ({failedCount + conflictCount} alerte)
              </span>
            )}
          </div>
          <button
            type="button"
            disabled={!isOnline || isSyncing}
            onClick={() => void triggerSync()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-blue-700 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            Synchroniser
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Chantier</label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="all">Tous les chantiers</option>
            {visibleProjects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.reference} — {p.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Responsable</label>
          <select
            value={selectedUserId}
            onChange={(e) => setSelectedUserId(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          >
            <option value="all">Tous les responsables</option>
            {allUsers.map((u) => (
              <option key={u.id} value={u.id}>
                {u.full_name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-semibold text-slate-600">Date ciblée</label>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm focus:border-blue-500 focus:bg-white focus:outline-none"
          />
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-5">
        <KpiCard
          label="Total chantiers"
          value={kpis.totalProjects}
          icon={Building2}
          tone="slate"
          onClick={() => onNavigate('projects')}
        />
        <KpiCard
          label="Chantiers actifs"
          value={kpis.activeProjects}
          icon={Wrench}
          tone="blue"
          onClick={() => onNavigate('projects')}
        />
        <KpiCard
          label="Chantiers terminés"
          value={kpis.completedProjects}
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => onNavigate('projects')}
        />
        <KpiCard
          label="Chantiers en retard"
          value={kpis.delayedProjects}
          icon={AlertCircle}
          tone="rose"
          onClick={() => onNavigate('projects')}
        />
        <KpiCard
          label="Tâches à réaliser"
          value={kpis.tasksTodo}
          icon={Clock}
          tone="slate"
          onClick={() => onNavigate('tasks')}
        />
        <KpiCard
          label="Tâches en cours"
          value={kpis.tasksInProgress}
          icon={Activity}
          tone="blue"
          onClick={() => onNavigate('tasks')}
        />
        <KpiCard
          label="Tâches en retard"
          value={kpis.overdueTasks}
          icon={AlertTriangle}
          tone="rose"
          onClick={() => onNavigate('tasks')}
        />
        <KpiCard
          label="Livraisons du jour"
          value={kpis.deliveriesToday}
          icon={Truck}
          tone="blue"
          onClick={() => onNavigate('deliveries')}
        />
        <KpiCard
          label="BL à valider"
          value={kpis.pendingValidations}
          icon={Truck}
          tone="amber"
          onClick={() => onNavigate('deliveries')}
        />
        <KpiCard
          label="Réserves ouvertes"
          value={kpis.openReservations}
          icon={AlertTriangle}
          tone="amber"
          onClick={() => onNavigate('reservations')}
        />
      </div>

      {/* Chart + Recent Activity & Notifications */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Répartition des tâches par statut
              </h2>
              <p className="text-xs text-slate-500">
                Dernière synchronisation :{' '}
                {lastSyncAt ? new Date(lastSyncAt).toLocaleString('fr-FR') : 'Locale uniquement'}
              </p>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 10, right: 16, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" tick={{ fontSize: 12, fill: '#475569' }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12, fill: '#475569' }} />
                <Tooltip />
                <Bar dataKey="total" name="Tâches" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Activity className="h-4 w-4 text-blue-600" />
              Activités récentes
            </h2>
            {recentLogs.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune activité enregistrée pour le moment.</p>
            ) : (
              <ul className="space-y-3">
                {recentLogs.slice(0, 5).map((log) => (
                  <li key={log.id} className="border-l-2 border-blue-500 pl-3 text-xs">
                    <p className="font-medium text-slate-800">{log.details}</p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      {log.actor_name} • {new Date(log.timestamp).toLocaleString('fr-FR')}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-5">
            <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
              <Bell className="h-4 w-4 text-amber-600" />
              Notifications récentes
            </h2>
            {recentNotifications.length === 0 ? (
              <p className="text-xs text-slate-500">Aucune notification récente.</p>
            ) : (
              <ul className="space-y-2.5">
                {recentNotifications.map((n) => (
                  <li key={n.id} className="rounded-lg bg-slate-50 p-2.5 text-xs">
                    <p className="font-semibold text-slate-800">{n.title}</p>
                    <p className="text-slate-600">{n.message}</p>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
  tone,
  onClick,
}: {
  label: string;
  value: number;
  icon: typeof Building2;
  tone: 'slate' | 'blue' | 'emerald' | 'rose' | 'amber';
  onClick: () => void;
}) {
  const toneClasses = {
    slate: 'bg-slate-100 text-slate-700',
    blue: 'bg-blue-50 text-blue-700',
    emerald: 'bg-emerald-50 text-emerald-700',
    rose: 'bg-rose-50 text-rose-700',
    amber: 'bg-amber-50 text-amber-700',
  }[tone];

  return (
    <button
      type="button"
      onClick={onClick}
      className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 text-left transition hover:border-blue-300 hover:shadow-sm"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-slate-500">{label}</span>
        <span className={`rounded-lg p-1.5 ${toneClasses}`}>
          <Icon className="h-4 w-4" />
        </span>
      </div>
      <p className="mt-3 text-2xl font-bold text-slate-900">{value}</p>
    </button>
  );
}

