import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '@/db/database';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { SyncProvider } from '@/context/SyncContext';
import { AppShell } from '@/components/layout/AppShell';
import { AuthScreen } from '@/modules/auth/AuthScreen';
import { DashboardPage } from '@/modules/dashboard/DashboardPage';
import { ProjectsPage } from '@/modules/projects/ProjectsPage';
import { TasksPage } from '@/modules/tasks/TasksPage';
import { PlanningPage } from '@/modules/planning/PlanningPage';
import { DeliveriesPage } from '@/modules/deliveries/DeliveriesPage';
import { InventoryPage } from '@/modules/inventory/InventoryPage';
import { SuppliersPage } from '@/modules/suppliers/SuppliersPage';
import { TeamsPage } from '@/modules/teams/TeamsPage';
import { DocumentsPage } from '@/modules/documents/DocumentsPage';
import { InspectionsPage } from '@/modules/inspections/InspectionsPage';
import { ReservationsPage } from '@/modules/reservations/ReservationsPage';
import { ReportsPage } from '@/modules/reports/ReportsPage';
import { NotificationsPage } from '@/modules/notifications/NotificationsPage';
import { AdministrationPage } from '@/modules/admin/AdministrationPage';
import type { ModuleKey } from '@/types/domain';

function AuthenticatedApp() {
  const { user, loading, can } = useAuth();
  const [activeModule, setActiveModule] = useState<ModuleKey>('dashboard');
  const [globalSearch, setGlobalSearch] = useState('');

  const unreadNotifications = useLiveQuery(
    () =>
      user
        ? db.notifications
            .where('user_id')
            .equals(user.id)
            .filter((n) => !n.deleted_at && !n.is_read)
            .count()
        : 0,
    [user?.id],
    0
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-900 text-white">
        <p className="text-sm font-medium">Chargement de Chantier Manager...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  return (
    <AppShell
      activeModule={activeModule}
      onNavigate={setActiveModule}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      unreadNotificationsCount={unreadNotifications}
    >
      {activeModule === 'dashboard' && (
        <DashboardPage globalSearch={globalSearch} onNavigate={setActiveModule} />
      )}
      {activeModule === 'projects' && (
        <ProjectsPage globalSearch={globalSearch} onNavigateModule={setActiveModule} />
      )}
      {activeModule === 'tasks' && <TasksPage globalSearch={globalSearch} />}
      {activeModule === 'planning' && can('planning', 'read') && <PlanningPage />}
      {activeModule === 'deliveries' && can('deliveries', 'read') && <DeliveriesPage />}
      {activeModule === 'inventory' && can('inventory', 'read') && <InventoryPage />}
      {activeModule === 'suppliers' && can('suppliers', 'read') && <SuppliersPage />}
      {activeModule === 'teams' && can('teams', 'read') && <TeamsPage />}
      {activeModule === 'documents' && can('documents', 'read') && <DocumentsPage />}
      {activeModule === 'inspections' && can('inspections', 'read') && <InspectionsPage />}
      {activeModule === 'reservations' && can('reservations', 'read') && <ReservationsPage />}
      {activeModule === 'reports' && can('reports', 'read') && <ReportsPage />}
      {activeModule === 'notifications' && can('notifications', 'read') && <NotificationsPage />}
      {activeModule === 'administration' && can('administration', 'read') && (
        <AdministrationPage />
      )}
    </AppShell>
  );
}

export default function App() {
  return (
    <SyncProvider>
      <AuthProvider>
        <AuthenticatedApp />
      </AuthProvider>
    </SyncProvider>
  );
}
